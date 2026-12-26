import {
  Timestamp,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  OperationType,
  db,
  handleFirestoreError,
} from '../lib/firebase';
import { isValidAvatarUrl } from '../components/ui/UserAvatar';
import { emitOrgNotification } from './notificationService';
import {
  buildEventCommitteeMembers,
  buildTaskBackfillPatch,
  getLocalDateIso,
  getTaskAssigneeUid,
  matchesTaskDivision,
  matchesTaskEvent,
  matchesTaskProgram,
  syncEventDivisionCounts,
  type EntityDependencies,
} from '../lib/dateAndRelations';
import {
  isCoreOfficerRole,
  isOrgOwnerRole,
  type AccentTone,
  type AnnouncementItem,
  type CampusEvent,
  type Division,
  type DivisionMember,
  type DivisionNote,
  type DivisionPrivateConfig,
  type DivisionRole,
  type DocumentCategory,
  type DocumentItem,
  type DocumentVisibility,
  type EventCommitteeMember,
  type EventDivision,
  type EventRole,
  type EventStatus,
  type BudgetItemStatus,
  type EvaluationStatus,
  type KpiCategory,
  type KpiType,
  type MilestoneStatus,
  type Organization,
  type OrganizationBundle,
  type OrganizationMember,
  type OrganizationRole,
  type Program,
  type ProgramBudgetItem,
  type ProgramEvaluation,
  type ProgramKpi,
  type ProgramMilestone,
  type ProgramStatus,
  type ProgramStatusHistoryEntry,
  type ProgramTeamMember,
  type ProgramWorkspaceBundle,
  type RoleHistoryEntry,
  type RoleHistoryScope,
  type TaskAttachment,
  type TaskContextType,
  type TaskItem,
  type TaskPriority,
  type TaskStatus,
  type UserMembership,
  type UserProfile,
} from '../types/campus';

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const DIVISION_CODE_RE = /^[a-zA-Z0-9_-]{4,32}$/;

function clamp(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function makeId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}-${random}`;
}

function makeInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const arr = new Uint8Array(10);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i += 1) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(arr, (b) => alphabet[b % alphabet.length]).join('');
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function tsToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return new Date().toISOString();
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const uid = user.uid;
  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'info');
  const displayName = clamp(user.displayName || user.email?.split('@')[0] || 'Campus Member', 120);
  const initials = clamp(getInitials(displayName), 4);
  const email = clamp(user.email || '', 200);
  const rawPhoto = clamp(user.photoURL || '', 500);
  const photoURL = isValidAvatarUrl(rawPhoto) ? rawPhoto : '';

  try {
    const [existingUserSnap, existingPrivateSnap] = await Promise.all([
      getDoc(userRef),
      getDoc(privateRef),
    ]);

    const batch = writeBatch(db);
    let studentId = '';
    let faculty = '';
    let finalName = displayName;
    let finalInitials = initials;
    let finalPhotoURL = photoURL;

    if (!existingUserSnap.exists()) {
      batch.set(userRef, {
        uid,
        fullName: displayName,
        initials,
        studentId: '',
        faculty: '',
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = existingUserSnap.data();
      finalName = typeof data.fullName === 'string' && data.fullName ? data.fullName : displayName;
      finalInitials = typeof data.initials === 'string' && data.initials ? data.initials : initials;
      studentId = typeof data.studentId === 'string' ? data.studentId : '';
      faculty = typeof data.faculty === 'string' ? data.faculty : '';
      const existingPhoto = typeof data.photoURL === 'string' && isValidAvatarUrl(data.photoURL) ? data.photoURL : '';
      if (photoURL && existingPhoto !== photoURL) {
        batch.update(userRef, { photoURL, updatedAt: serverTimestamp() });
        finalPhotoURL = photoURL;
      } else {
        finalPhotoURL = existingPhoto;
      }
    }

    if (!existingPrivateSnap.exists() && email) {
      batch.set(privateRef, {
        uid,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (existingPrivateSnap.exists() && email && existingPrivateSnap.data().email !== email) {
      batch.update(privateRef, { email, updatedAt: serverTimestamp() });
    }

    await batch.commit();

    return {
      id: uid,
      fullName: finalName,
      email,
      studentId,
      faculty,
      initials: finalInitials,
      photoURL: finalPhotoURL || undefined,
      roleSummary: 'Verified Google Account',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: { fullName: string; studentId: string; faculty: string; photoURL?: string },
  options?: { orgIds?: string[] },
): Promise<{ fullName: string; initials: string; studentId: string; faculty: string }> {
  const fullName = clamp(updates.fullName || 'Campus Member', 120);
  const initials = clamp(getInitials(fullName), 4);
  const studentId = clamp(updates.studentId || '', 40);
  const faculty = clamp(updates.faculty || '', 120);
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      fullName,
      initials,
      studentId,
      faculty,
      updatedAt: serverTimestamp(),
    });

    // Propagate updated display identity to org member, joined divisions, and event committee docs (best-effort)
    const uniqueOrgIds = Array.from(
      new Set((options?.orgIds ?? []).filter((id) => typeof id === 'string' && SAFE_ID_RE.test(id))),
    ).slice(0, 10);

    await Promise.all(
      uniqueOrgIds.map(async (orgId) => {
        try {
          await updateDoc(doc(db, 'organizations', orgId, 'members', uid), {
            fullName,
            initials,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Member may no longer belong to org
          return;
        }
        try {
          const [divSnap, evtSnap] = await Promise.all([
            getDocs(query(collection(db, 'organizations', orgId, 'divisions'), limit(50))),
            getDocs(query(collection(db, 'organizations', orgId, 'events'), limit(50))),
          ]);
          const syncOps: Promise<unknown>[] = [];
          for (const d of divSnap.docs) {
            const selfRef = doc(db, 'organizations', orgId, 'divisions', d.id, 'members', uid);
            syncOps.push(
              getDoc(selfRef)
                .then((snap) => {
                  if (snap.exists()) {
                    return updateDoc(selfRef, { fullName, initials, updatedAt: serverTimestamp() });
                  }
                  return undefined;
                })
                .catch(() => undefined),
            );
          }
          for (const e of evtSnap.docs) {
            const cRef = doc(db, 'organizations', orgId, 'events', e.id, 'committee', uid);
            syncOps.push(
              getDoc(cRef)
                .then((snap) => {
                  if (snap.exists()) {
                    return updateDoc(cRef, { fullName, initials, updatedAt: serverTimestamp() });
                  }
                  return undefined;
                })
                .catch(() => undefined),
            );
          }
          await Promise.all(syncOps);
        } catch {
          // Keep profile update successful even if secondary sync skips
        }
      }),
    );

    return { fullName, initials, studentId, faculty };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Loads a member's private contact email strictly respecting Firestore rules
 * (`self`, `Organization Owner`, or `Admin`). Returns empty string if unauthorized or missing.
 */
export async function loadMemberPrivateContact(
  orgId: string,
  memberUid: string,
): Promise<string> {
  if (!SAFE_ID_RE.test(orgId) || !SAFE_ID_RE.test(memberUid)) return '';
  try {
    const snap = await getDoc(
      doc(db, 'organizations', orgId, 'members', memberUid, 'private', 'contact'),
    );
    if (!snap.exists()) return '';
    const email = snap.data().email;
    return typeof email === 'string' ? email : '';
  } catch {
    return '';
  }
}

export async function listUserMemberships(uid: string): Promise<UserMembership[]> {
  const path = `users/${uid}/memberships`;
  try {
    const q = query(collection(db, 'users', uid, 'memberships'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        orgId: String(data.orgId ?? d.id),
        orgName: String(data.orgName ?? 'Untitled Organization'),
        shortName: String(data.shortName ?? 'ORG'),
        role: (data.role as OrganizationRole) ?? 'Organization Member',
        period: String(data.period ?? ''),
        accentTone:
          data.accentTone === 'pink' || data.accentTone === 'mint'
            ? data.accentTone
            : 'violet',
        joinedAt: tsToIso(data.joinedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createOrganization(
  user: User,
  profile: UserProfile,
  input: {
    name: string;
    shortName: string;
    type: string;
    period: string;
    description: string;
    accentTone: 'violet' | 'pink' | 'mint';
    contactEmail?: string;
  },
): Promise<UserMembership> {
  const orgId = makeId('org');
  const inviteCode = makeInviteCode();
  const name = clamp(input.name, 120);
  const shortName = clamp(input.shortName, 24);
  const type = clamp(input.type || 'Student Organization', 80);
  const period = clamp(input.period || '2026 / 2027', 40);
  const description = clamp(input.description || 'Shared Orbyte organization workspace.', 600);
  const accentTone = input.accentTone || 'violet';
  const contactEmail = clamp(input.contactEmail || user.email || '', 200);

  try {
    const batch = writeBatch(db);
    const orgRef = doc(db, 'organizations', orgId);
    const memberRef = doc(db, 'organizations', orgId, 'members', user.uid);
    const memberContactRef = doc(db, 'organizations', orgId, 'members', user.uid, 'private', 'contact');
    const membershipRef = doc(db, 'users', user.uid, 'memberships', orgId);
    const inviteRef = doc(db, 'orgInvites', inviteCode);

    batch.set(orgRef, {
      id: orgId,
      name,
      shortName,
      type,
      period,
      description,
      accentTone,
      ownerUid: user.uid,
      inviteCode,
      ...(contactEmail ? { contactEmail } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(memberRef, {
      uid: user.uid,
      organizationId: orgId,
      fullName: clamp(profile.fullName, 120),
      initials: clamp(profile.initials, 4),
      organizationRole: 'Organization Owner',
      divisionName: 'Executive Board',
      status: 'Active',
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (user.email) {
      batch.set(memberContactRef, {
        uid: user.uid,
        email: clamp(user.email, 200),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(membershipRef, {
      orgId,
      orgName: name,
      shortName,
      role: 'Organization Owner',
      period,
      accentTone,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(inviteRef, {
      code: inviteCode,
      orgId,
      orgName: name,
      shortName,
      period,
      accentTone,
      createdBy: user.uid,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      orgId,
      orgName: name,
      shortName,
      role: 'Organization Owner',
      period,
      accentTone,
      joinedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organizations/${orgId}`);
  }
}

export async function seedStarterWorkspace(
  user: User,
  profile: UserProfile,
): Promise<UserMembership> {
  const orgId = makeId('org');
  const inviteCode = makeInviteCode();
  const orgName = 'HMPS Informatika';
  const shortName = 'HMPS IF';
  const period = '2026 / 2027';

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'organizations', orgId), {
      id: orgId,
      name: orgName,
      shortName,
      type: 'Department Student Association',
      period,
      description:
        'Shared workspace for academic programs, events, tasks, announcements, and collaborative files.',
      accentTone: 'violet',
      ownerUid: user.uid,
      inviteCode,
      ...(user.email ? { contactEmail: clamp(user.email, 200) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'organizations', orgId, 'members', user.uid), {
      uid: user.uid,
      organizationId: orgId,
      fullName: clamp(profile.fullName, 120),
      initials: clamp(profile.initials, 4),
      organizationRole: 'Organization Owner',
      divisionName: 'Executive Board',
      status: 'Active',
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (user.email) {
      batch.set(doc(db, 'organizations', orgId, 'members', user.uid, 'private', 'contact'), {
        uid: user.uid,
        email: clamp(user.email, 200),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'users', user.uid, 'memberships', orgId), {
      orgId,
      orgName,
      shortName,
      role: 'Organization Owner',
      period,
      accentTone: 'violet',
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'orgInvites', inviteCode), {
      code: inviteCode,
      orgId,
      orgName,
      shortName,
      period,
      accentTone: 'violet',
      createdBy: user.uid,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const divisions: {
      id: string;
      name: string;
      description: string;
      accentTone: AccentTone;
      coordinatorName: string;
      memberCount: number;
      joinCode: string;
    }[] = [
      {
        id: makeId('div'),
        name: 'Academic & Research',
        description: 'Workshops, study groups, and technical research programs.',
        accentTone: 'violet',
        coordinatorName: profile.fullName,
        memberCount: 1,
        joinCode: makeInviteCode().slice(0, 8),
      },
      {
        id: makeId('div'),
        name: 'Events & Community',
        description: 'Campus event logistics, rundowns, and partner outreach.',
        accentTone: 'mint',
        coordinatorName: profile.fullName,
        memberCount: 1,
        joinCode: makeInviteCode().slice(0, 8),
      },
      {
        id: makeId('div'),
        name: 'Media & Publication',
        description: 'Design guidelines, social campaigns, and documentation.',
        accentTone: 'pink',
        coordinatorName: profile.fullName,
        memberCount: 1,
        joinCode: makeInviteCode().slice(0, 8),
      },
    ];
    for (const d of divisions) {
      batch.set(doc(db, 'organizations', orgId, 'divisions', d.id), {
        id: d.id,
        organizationId: orgId,
        name: d.name,
        description: d.description,
        accentTone: d.accentTone,
        coordinatorName: clamp(d.coordinatorName, 120),
        memberCount: d.memberCount,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'organizations', orgId, 'divisions', d.id, 'private', 'config'), {
        divisionId: d.id,
        organizationId: orgId,
        joinCode: d.joinCode,
        active: true,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'organizations', orgId, 'divisionInvites', d.joinCode), {
        code: d.joinCode,
        organizationId: orgId,
        divisionId: d.id,
        divisionName: d.name,
        active: true,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'organizations', orgId, 'divisions', d.id, 'members', user.uid), {
        uid: user.uid,
        organizationId: orgId,
        divisionId: d.id,
        fullName: clamp(profile.fullName, 120),
        initials: clamp(profile.initials, 4),
        divisionRole: 'Division Coordinator',
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const prg1Id = makeId('prg');
    batch.set(doc(db, 'organizations', orgId, 'programs', prg1Id), {
      id: prg1Id,
      organizationId: orgId,
      name: 'Informatics Tech Week 2027',
      description: 'Flagship annual series connecting workshops, sprints, and student project showcases.',
      period: 'Jan - Mar 2027',
      picName: clamp(profile.fullName, 120),
      status: 'active',
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const evt1Id = makeId('evt');
    batch.set(doc(db, 'organizations', orgId, 'events', evt1Id), {
      id: evt1Id,
      organizationId: orgId,
      programId: prg1Id,
      programName: 'Informatics Tech Week 2027',
      name: 'Web Engineering Bootcamp',
      description: 'Two-day hands-on workshop introducing responsive apps and collaborative team workflows.',
      date: '2027-01-16',
      endDate: '2027-01-17',
      location: 'Auditorium Building C, Floor 3',
      status: 'preparation',
      eventLeaderName: clamp(profile.fullName, 120),
      eventLeaderUid: user.uid,
      committeeCount: 1,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const starterTasks = [
      {
        title: 'Upload Bootcamp Proposal PDF to Drive',
        description: 'Replace shared Google Drive links by uploading the finalized proposal directly to Documents.',
        priority: 'high' as TaskPriority,
        status: 'todo' as TaskStatus,
        dueDate: '2027-01-05',
        contextType: 'event' as TaskContextType,
        contextName: 'Web Engineering Bootcamp',
        divisionName: 'Events & Community',
      },
      {
        title: 'Share invite code with committee members',
        description: 'Open Members, copy the workspace invite code, and invite teammates to sign in with Google.',
        priority: 'medium' as TaskPriority,
        status: 'in_progress' as TaskStatus,
        dueDate: '2027-01-08',
        contextType: 'organization' as TaskContextType,
        contextName: orgName,
        divisionName: 'Academic & Research',
      },
    ];
    for (const t of starterTasks) {
      const taskId = makeId('tsk');
      batch.set(doc(db, 'organizations', orgId, 'tasks', taskId), {
        id: taskId,
        organizationId: orgId,
        title: clamp(t.title, 160),
        description: clamp(t.description, 1200),
        picUid: user.uid,
        assigneeUid: user.uid,
        picName: clamp(profile.fullName, 120),
        picInitials: clamp(profile.initials, 4),
        priority: t.priority,
        status: t.status,
        dueDate: t.dueDate,
        contextType: t.contextType,
        contextName: clamp(t.contextName, 140),
        divisionName: clamp(t.divisionName, 80),
        divisionId:
          t.divisionName === 'Events & Community' ? divisions[1].id : divisions[0].id,
        ...(t.contextType === 'event' ? { eventId: evt1Id } : {}),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const annId = makeId('ann');
    batch.set(doc(db, 'organizations', orgId, 'announcements', annId), {
      id: annId,
      organizationId: orgId,
      title: 'Welcome to the shared Orbyte Drive & Workspace',
      summary:
        'All proposals, meeting minutes, and event assets can now be uploaded to Documents. Create custom divisions with verification codes and share the org invite code from Members.',
      authorUid: user.uid,
      authorName: clamp(profile.fullName, 120),
      authorRole: 'Organization Owner',
      audience: 'All Members',
      pinned: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    // Create the starter event's real committee document after the event exists (matches rules exists() check).
    await setDoc(doc(db, 'organizations', orgId, 'events', evt1Id, 'committee', user.uid), {
      uid: user.uid,
      organizationId: orgId,
      eventId: evt1Id,
      divisionId: divisions[1].id,
      divisionName: divisions[1].name,
      fullName: clamp(profile.fullName, 120),
      initials: clamp(profile.initials, 4),
      eventRole: 'Event Leader',
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);

    return {
      orgId,
      orgName,
      shortName,
      role: 'Organization Owner',
      period,
      accentTone: 'violet',
      joinedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `organizations/${orgId}`);
  }
}

export async function joinOrganizationByCode(
  user: User,
  profile: UserProfile,
  rawCode: string,
): Promise<UserMembership> {
  const code = rawCode.replace(/\s+/g, '').toUpperCase();
  if (!SAFE_ID_RE.test(code)) {
    throw new Error('Please enter a valid invite code (letters, numbers, hyphen, or underscore).');
  }

  let inviteSnap;
  try {
    inviteSnap = await getDoc(doc(db, 'orgInvites', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `orgInvites/${code}`);
  }

  if (!inviteSnap.exists()) {
    throw new Error('Invite code not found. Double-check the code with your organization owner.');
  }
  const inv = inviteSnap.data();
  if (!inv.active) {
    throw new Error('This invite code is no longer active. Ask an organization manager for a new code.');
  }

  const orgId = String(inv.orgId);
  const orgName = clamp(String(inv.orgName || 'Organization'), 120) || 'Organization';
  const shortName = clamp(String(inv.shortName || 'ORG'), 24) || 'ORG';
  const period = clamp(String(inv.period || ''), 40);
  const accentTone: 'violet' | 'pink' | 'mint' =
    inv.accentTone === 'pink' || inv.accentTone === 'mint' ? inv.accentTone : 'violet';

  // Check the user's own membership pointer first (always owner-readable before joining)
  let existingMembershipSnap;
  try {
    existingMembershipSnap = await getDoc(doc(db, 'users', user.uid, 'memberships', orgId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${user.uid}/memberships/${orgId}`);
  }

  if (existingMembershipSnap.exists()) {
    const existingData = existingMembershipSnap.data();
    return {
      orgId,
      orgName: String(existingData.orgName || orgName),
      shortName: String(existingData.shortName || shortName),
      role: (existingData.role as OrganizationRole) || 'Organization Member',
      period: String(existingData.period || period),
      accentTone:
        existingData.accentTone === 'pink' || existingData.accentTone === 'mint'
          ? existingData.accentTone
          : accentTone,
      joinedAt: tsToIso(existingData.joinedAt),
    };
  }

  // Fallback check on the org member doc itself (now owner-readable) in case membership pointer is missing
  let existingMemberSnap;
  try {
    existingMemberSnap = await getDoc(doc(db, 'organizations', orgId, 'members', user.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `organizations/${orgId}/members/${user.uid}`);
  }

  const memberFullName =
    clamp(profile.fullName || user.displayName || user.email?.split('@')[0] || 'Campus Member', 120) ||
    'Campus Member';
  const memberInitials = clamp(profile.initials || getInitials(memberFullName), 4) || 'CM';

  try {
    const batch = writeBatch(db);
    const resolvedRole: OrganizationRole = existingMemberSnap.exists()
      ? ((existingMemberSnap.data().organizationRole as OrganizationRole) || 'Organization Member')
      : 'Organization Member';

    if (!existingMemberSnap.exists()) {
      batch.set(doc(db, 'organizations', orgId, 'members', user.uid), {
        uid: user.uid,
        organizationId: orgId,
        fullName: memberFullName,
        initials: memberInitials,
        organizationRole: 'Organization Member',
        divisionName: 'General Members',
        inviteCode: code,
        status: 'Active',
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (user.email && user.email.trim().length >= 3) {
        batch.set(doc(db, 'organizations', orgId, 'members', user.uid, 'private', 'contact'), {
          uid: user.uid,
          email: clamp(user.email, 200),
          updatedAt: serverTimestamp(),
        });
      }
    }

    batch.set(doc(db, 'users', user.uid, 'memberships', orgId), {
      orgId,
      orgName,
      shortName,
      role: resolvedRole,
      period,
      accentTone,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      orgId,
      orgName,
      shortName,
      role: resolvedRole,
      period,
      accentTone,
      joinedAt: existingMemberSnap.exists()
        ? tsToIso(existingMemberSnap.data().joinedAt)
        : new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `organizations/${orgId}/members/${user.uid}`);
  }
}

export async function rotateInviteCode(
  org: Organization,
  user: User,
): Promise<string> {
  const newCode = makeInviteCode();
  try {
    const batch = writeBatch(db);
    if (org.inviteCode && SAFE_ID_RE.test(org.inviteCode)) {
      batch.update(doc(db, 'orgInvites', org.inviteCode), {
        active: false,
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'orgInvites', newCode), {
      code: newCode,
      orgId: org.id,
      orgName: clamp(org.name, 120),
      shortName: clamp(org.shortName, 24),
      period: clamp(org.period, 40),
      accentTone: org.accentTone,
      createdBy: user.uid,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'organizations', org.id), {
      inviteCode: newCode,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return newCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orgInvites/${newCode}`);
  }
}

export async function loadOrganizationBundle(
  orgId: string,
  currentUid: string,
  currentRole: OrganizationRole,
): Promise<OrganizationBundle> {
  const orgPath = `organizations/${orgId}`;
  const isOwner = isOrgOwnerRole(currentRole);
  const isCoreOfficer = isCoreOfficerRole(currentRole);

  try {
    const orgSnap = await getDoc(doc(db, 'organizations', orgId));
    if (!orgSnap.exists()) {
      throw new Error('Organization not found or you do not have access.');
    }
    const orgData = orgSnap.data();

    const [
      membersSnap,
      divisionsSnap,
      programsSnap,
      eventsSnap,
      tasksSnap,
      announcementsSnap,
      baseDocsSnaps,
    ] = await Promise.all([
      getDocs(query(collection(db, 'organizations', orgId, 'members'), limit(100))),
      getDocs(query(collection(db, 'organizations', orgId, 'divisions'), limit(50))),
      getDocs(query(collection(db, 'organizations', orgId, 'programs'), limit(50))),
      getDocs(query(collection(db, 'organizations', orgId, 'events'), limit(50))),
      getDocs(query(collection(db, 'organizations', orgId, 'tasks'), limit(100))),
      getDocs(query(collection(db, 'organizations', orgId, 'announcements'), limit(50))),
      isOwner
        ? Promise.all([
            getDocs(query(collection(db, 'organizations', orgId, 'documents'), limit(100))),
          ])
        : isCoreOfficer
        ? Promise.all([
            // Non-owner Core Officers CANNOT list 'Private' docs uploaded by others (matches firestore.rules)
            getDocs(
              query(
                collection(db, 'organizations', orgId, 'documents'),
                where('visibility', 'in', ['All Members', 'Coordinators & Core', 'Division', 'Committee Only']),
                limit(100),
              ),
            ),
            getDocs(
              query(
                collection(db, 'organizations', orgId, 'documents'),
                where('uploadedByUid', '==', currentUid),
                limit(100),
              ),
            ),
          ])
        : Promise.all([
            getDocs(
              query(
                collection(db, 'organizations', orgId, 'documents'),
                where('visibility', '==', 'All Members'),
                limit(100),
              ),
            ),
            getDocs(
              query(
                collection(db, 'organizations', orgId, 'documents'),
                where('uploadedByUid', '==', currentUid),
                limit(100),
              ),
            ),
          ]),
    ]);

    const members: OrganizationMember[] = membersSnap.docs.map((d) => {
      const m = d.data();
      return {
        id: d.id,
        organizationId: orgId,
        fullName: String(m.fullName ?? 'Member'),
        initials: String(m.initials ?? 'M'),
        email: '',
        organizationRole: (m.organizationRole as OrganizationRole) ?? 'Organization Member',
        divisionName: String(m.divisionName ?? 'General Members'),
        activeEventRole: typeof m.activeEventRole === 'string' && m.activeEventRole ? m.activeEventRole : undefined,
        joinedAt: tsToIso(m.joinedAt),
        status: m.status === 'Inactive' ? 'Inactive' : m.status === 'Invited' ? 'Invited' : 'Active',
      };
    });

    const myMember = members.find((m) => m.id === currentUid);
    const resolvedRole = myMember?.organizationRole ?? currentRole;

    const tasks: TaskItem[] = tasksSnap.docs
      .map((d) => {
        const t = d.data();
        const picUid = String(t.picUid ?? '');
        const assigneeUid =
          typeof t.assigneeUid === 'string' && t.assigneeUid ? t.assigneeUid : undefined;
        const mapped: TaskItem = {
          id: d.id,
          organizationId: orgId,
          title: String(t.title ?? ''),
          description: String(t.description ?? ''),
          picUid,
          assigneeUid,
          picName: String(t.picName ?? 'Unassigned'),
          picInitials: String(t.picInitials ?? 'U'),
          priority: (t.priority as TaskPriority) ?? 'medium',
          status: (t.status as TaskStatus) ?? 'todo',
          startDate: typeof t.startDate === 'string' && t.startDate ? t.startDate : undefined,
          dueDate: String(t.dueDate ?? getLocalDateIso()),
          contextType: (t.contextType as TaskContextType) ?? 'organization',
          contextName: String(t.contextName ?? ''),
          divisionName: String(t.divisionName ?? 'General'),
          divisionId: typeof t.divisionId === 'string' && t.divisionId ? t.divisionId : undefined,
          programId: typeof t.programId === 'string' && t.programId ? t.programId : undefined,
          eventId: typeof t.eventId === 'string' && t.eventId ? t.eventId : undefined,
          milestoneId: typeof t.milestoneId === 'string' && t.milestoneId ? t.milestoneId : undefined,
          attachments: Array.isArray(t.attachments)
            ? t.attachments
                .filter((a: unknown): a is TaskAttachment => Boolean(a && typeof a === 'object' && 'url' in a))
                .map((a) => ({ label: String(a.label ?? ''), url: String(a.url ?? '') }))
                .slice(0, 10)
            : [],
          submissionEvidence: typeof t.submissionEvidence === 'string' && t.submissionEvidence ? t.submissionEvidence : undefined,
          submittedAt: t.submittedAt ? tsToIso(t.submittedAt) : undefined,
          reviewerUid: typeof t.reviewerUid === 'string' && t.reviewerUid ? t.reviewerUid : undefined,
          reviewerName: typeof t.reviewerName === 'string' && t.reviewerName ? t.reviewerName : undefined,
          reviewFeedback: typeof t.reviewFeedback === 'string' && t.reviewFeedback ? t.reviewFeedback : undefined,
          reviewedAt: t.reviewedAt ? tsToIso(t.reviewedAt) : undefined,
          createdBy: String(t.createdBy ?? ''),
          isAssignedToCurrentUser: false,
        };
        mapped.isAssignedToCurrentUser = getTaskAssigneeUid(mapped) === currentUid;
        return mapped;
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    const divisionMembershipResults = await Promise.all(
      divisionsSnap.docs.map(async (d) => {
        try {
          const selfSnap = await getDoc(
            doc(db, 'organizations', orgId, 'divisions', d.id, 'members', currentUid),
          );
          if (!selfSnap.exists()) {
            return { id: d.id, isMember: false, role: null as DivisionRole | null };
          }
          const role = selfSnap.data().divisionRole === 'Division Coordinator'
            ? ('Division Coordinator' as DivisionRole)
            : ('Division Member' as DivisionRole);
          return { id: d.id, isMember: true, role };
        } catch {
          return { id: d.id, isMember: false, role: null as DivisionRole | null };
        }
      }),
    );
    const divMembershipMap = new Map(divisionMembershipResults.map((r) => [r.id, r]));

    const rawDivRefList = divisionsSnap.docs.map((d) => ({
      id: d.id,
      name: String(d.data().name ?? ''),
    }));

    const divisions: Division[] = divisionsSnap.docs.map((d) => {
      const div = d.data();
      const name = String(div.name ?? '');
      const divTasks = tasks.filter((t) => matchesTaskDivision(t, { id: d.id, name }, rawDivRefList));
      const memInfo = divMembershipMap.get(d.id);
      const tone = div.accentTone;
      const accentTone: AccentTone =
        tone === 'pink' || tone === 'mint' || tone === 'yellow' ? tone : 'violet';
      return {
        id: d.id,
        organizationId: orgId,
        name,
        description: typeof div.description === 'string' ? div.description : '',
        coordinatorUid: typeof div.coordinatorUid === 'string' && div.coordinatorUid ? div.coordinatorUid : undefined,
        coordinatorName: String(div.coordinatorName ?? 'TBD'),
        accentTone,
        memberCount: Math.max(0, Number(div.memberCount ?? 0)),
        completedTasks: divTasks.filter((t) => t.status === 'done').length,
        totalTasks: divTasks.length,
        archivedAt: div.archivedAt ? tsToIso(div.archivedAt) : undefined,
        createdBy: String(div.createdBy ?? ''),
        isCurrentUserMember: Boolean(memInfo?.isMember),
        currentUserDivisionRole: memInfo?.role ?? null,
      };
    });

    // Load REAL event committee subcollections in parallel (never fabricate from org members!)
    const eventCommitteeLists = await Promise.all(
      eventsSnap.docs.map(async (d) => {
        try {
          const snap = await getDocs(
            query(collection(db, 'organizations', orgId, 'events', d.id, 'committee'), limit(100)),
          );
          const records: EventCommitteeMember[] = snap.docs.map((cd) => {
            const c = cd.data();
            const role: EventRole =
              c.eventRole === 'Event Leader'
                ? 'Event Leader'
                : c.eventRole === 'Event Division Coordinator'
                ? 'Event Division Coordinator'
                : 'Committee Member';
            return {
              uid: cd.id,
              organizationId: orgId,
              eventId: d.id,
              divisionId: String(c.divisionId ?? ''),
              divisionName: clamp(String(c.divisionName ?? 'Division'), 80),
              fullName: clamp(String(c.fullName ?? 'Member'), 120),
              initials: clamp(String(c.initials ?? 'M'), 4),
              eventRole: role,
              joinedAt: tsToIso(c.joinedAt),
            };
          });
          const selfRec = records.find((r) => r.uid === currentUid) ?? null;
          return {
            id: d.id,
            records,
            divisionId: selfRec?.divisionId || null,
            divisionName: selfRec?.divisionName || null,
            eventRole: selfRec?.eventRole ?? null,
          };
        } catch {
          return {
            id: d.id,
            records: [] as EventCommitteeMember[],
            divisionId: null as string | null,
            divisionName: null as string | null,
            eventRole: null as EventRole | null,
          };
        }
      }),
    );
    const eventCommitteeMap = new Map(eventCommitteeLists.map((r) => [r.id, r]));

    const rawEvtRefList = eventsSnap.docs.map((d) => ({
      id: d.id,
      name: String(d.data().name ?? ''),
    }));

    const rawEvents = eventsSnap.docs.map((d) => {
      const e = d.data();
      const name = String(e.name ?? '');
      const evtTasks = tasks.filter((t) => matchesTaskEvent(t, { id: d.id, name }, rawEvtRefList));
      const leaderUid = String(e.eventLeaderUid ?? '');
      const committeeInfo = eventCommitteeMap.get(d.id);
      const committeeDocs = committeeInfo?.records ?? [];
      const realCommitteeMembers = buildEventCommitteeMembers(committeeDocs, members, leaderUid);
      const rawDivisions: EventDivision[] = Array.isArray(e.eventDivisions)
        ? e.eventDivisions
            .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
            .map((item) => ({
              id: String(item.id ?? makeId('edv')),
              name: clamp(String(item.name ?? 'Division'), 80),
              coordinatorName: clamp(String(item.coordinatorName ?? 'TBD'), 120),
              memberCount: Math.max(0, Math.min(5000, Number(item.memberCount ?? 0) || 0)),
              completedTasks: Math.max(0, Number(item.completedTasks ?? 0) || 0),
              totalTasks: Math.max(0, Number(item.totalTasks ?? 0) || 0),
            }))
        : [];
      const syncedDivisions =
        committeeDocs.length > 0 ? syncEventDivisionCounts(rawDivisions, committeeDocs) : rawDivisions;

      return {
        id: d.id,
        organizationId: orgId,
        programId: typeof e.programId === 'string' && e.programId ? e.programId : null,
        programName: typeof e.programName === 'string' && e.programName ? e.programName : null,
        name,
        description: String(e.description ?? ''),
        date: String(e.date ?? ''),
        endDate: typeof e.endDate === 'string' && e.endDate ? e.endDate : undefined,
        location: String(e.location ?? ''),
        status: (e.status as EventStatus) ?? 'upcoming',
        eventLeaderName: String(e.eventLeaderName ?? ''),
        eventLeaderUid: leaderUid,
        currentUserEventRole:
          leaderUid === currentUid
            ? ('Event Leader' as const)
            : (committeeInfo?.eventRole ?? null),
        currentUserCommitteeDivisionId: committeeInfo?.divisionId ?? null,
        currentUserCommitteeDivisionName: committeeInfo?.divisionName ?? null,
        committeeCount:
          committeeDocs.length > 0 ? realCommitteeMembers.length : Math.max(0, Number(e.committeeCount ?? 0)),
        completedTasks: evtTasks.filter((t) => t.status === 'done').length,
        totalTasks: evtTasks.length,
        archivedAt: e.archivedAt ? tsToIso(e.archivedAt) : undefined,
        createdBy: String(e.createdBy ?? ''),
        eventDivisions: syncedDivisions,
        committeeMembers: realCommitteeMembers,
      };
    });
    const events: CampusEvent[] = rawEvents.sort((a, b) => a.date.localeCompare(b.date));

    const rawPrgRefList = programsSnap.docs.map((d) => ({
      id: d.id,
      name: String(d.data().name ?? ''),
    }));

    const programs: Program[] = programsSnap.docs.map((d) => {
      const p = d.data();
      const name = String(p.name ?? '');
      const prgTasks = tasks.filter((t) => matchesTaskProgram(t, { id: d.id, name }, rawPrgRefList));
      const linkedEventCount = events.filter((e) => !e.archivedAt && e.programId === d.id).length;
      return {
        id: d.id,
        organizationId: orgId,
        name,
        description: String(p.description ?? ''),
        background: typeof p.background === 'string' && p.background ? p.background : undefined,
        period: String(p.period ?? ''),
        startDate: typeof p.startDate === 'string' && p.startDate ? p.startDate : undefined,
        endDate: typeof p.endDate === 'string' && p.endDate ? p.endDate : undefined,
        picUid: typeof p.picUid === 'string' && p.picUid ? p.picUid : undefined,
        picName: String(p.picName ?? ''),
        divisionId: typeof p.divisionId === 'string' && p.divisionId ? p.divisionId : undefined,
        objectives: typeof p.objectives === 'string' && p.objectives ? p.objectives : undefined,
        targetBeneficiaries: typeof p.targetBeneficiaries === 'string' && p.targetBeneficiaries ? p.targetBeneficiaries : undefined,
        expectedOutput: typeof p.expectedOutput === 'string' && p.expectedOutput ? p.expectedOutput : undefined,
        expectedOutcome: typeof p.expectedOutcome === 'string' && p.expectedOutcome ? p.expectedOutcome : undefined,
        successIndicators: typeof p.successIndicators === 'string' && p.successIndicators ? p.successIndicators : undefined,
        baselineSummary: typeof p.baselineSummary === 'string' && p.baselineSummary ? p.baselineSummary : undefined,
        targetSummary: typeof p.targetSummary === 'string' && p.targetSummary ? p.targetSummary : undefined,
        measurementMethods: typeof p.measurementMethods === 'string' && p.measurementMethods ? p.measurementMethods : undefined,
        estimatedBudget: typeof p.estimatedBudget === 'number' ? p.estimatedBudget : undefined,
        realizedBudget: typeof p.realizedBudget === 'number' ? p.realizedBudget : undefined,
        risksAndMitigation: typeof p.risksAndMitigation === 'string' && p.risksAndMitigation ? p.risksAndMitigation : undefined,
        rejectionReason: typeof p.rejectionReason === 'string' && p.rejectionReason ? p.rejectionReason : undefined,
        submittedAt: p.submittedAt ? tsToIso(p.submittedAt) : undefined,
        approvedByUid: typeof p.approvedByUid === 'string' && p.approvedByUid ? p.approvedByUid : undefined,
        approvedAt: p.approvedAt ? tsToIso(p.approvedAt) : undefined,
        kpiTarget: typeof p.kpiTarget === 'number' ? p.kpiTarget : undefined,
        kpiCurrent: typeof p.kpiCurrent === 'number' ? p.kpiCurrent : undefined,
        archivedAt: p.archivedAt ? tsToIso(p.archivedAt) : undefined,
        updatedAt: p.updatedAt ? tsToIso(p.updatedAt) : undefined,
        status: (p.status as ProgramStatus) ?? 'planning',
        createdBy: String(p.createdBy ?? ''),
        linkedEventCount,
        completedTasks: prgTasks.filter((t) => t.status === 'done').length,
        totalTasks: prgTasks.length,
      };
    });

    // For non-core members, fetch scoped Division, Committee Only, and Coordinators & Core documents matching firestore.rules
    const extraDocsSnaps = isCoreOfficer
      ? []
      : await Promise.all([
          ...divisionMembershipResults
            .filter((r) => r.isMember)
            .slice(0, 10)
            .map((r) =>
              getDocs(
                query(
                  collection(db, 'organizations', orgId, 'documents'),
                  where('visibility', '==', 'Division'),
                  where('divisionId', '==', r.id),
                  limit(40),
                ),
              ).catch(() => null),
            ),
          ...eventCommitteeLists
            .filter((r) => r.eventRole !== null)
            .slice(0, 10)
            .map((r) =>
              getDocs(
                query(
                  collection(db, 'organizations', orgId, 'documents'),
                  where('visibility', '==', 'Committee Only'),
                  where('eventId', '==', r.id),
                  limit(40),
                ),
              ).catch(() => null),
            ),
          ...divisionMembershipResults
            .filter((r) => r.role === 'Division Coordinator')
            .slice(0, 10)
            .map((r) =>
              getDocs(
                query(
                  collection(db, 'organizations', orgId, 'documents'),
                  where('visibility', '==', 'Coordinators & Core'),
                  where('divisionId', '==', r.id),
                  limit(40),
                ),
              ).catch(() => null),
            ),
        ]);

    const docsById = new Map<string, DocumentItem>();
    for (const snap of [...baseDocsSnaps, ...extraDocsSnaps]) {
      if (!snap) continue;
      for (const d of snap.docs) {
        if (docsById.has(d.id)) continue;
        const docData = d.data();
        docsById.set(d.id, {
          id: d.id,
          organizationId: orgId,
          title: String(docData.title ?? docData.originalName ?? 'Untitled Document'),
          description: typeof docData.description === 'string' ? docData.description : '',
          folder: String(docData.folder ?? 'General'),
          category: (docData.category as DocumentCategory) ?? 'Archive',
          contextType: (docData.contextType as TaskContextType) ?? 'organization',
          contextName: String(docData.contextName ?? orgData.name ?? ''),
          divisionId: typeof docData.divisionId === 'string' && docData.divisionId ? docData.divisionId : undefined,
          programId: typeof docData.programId === 'string' && docData.programId ? docData.programId : undefined,
          eventId: typeof docData.eventId === 'string' && docData.eventId ? docData.eventId : undefined,
          fileId: String(docData.fileId ?? ''),
          originalName: String(docData.originalName ?? ''),
          mimeType: String(docData.mimeType ?? 'application/octet-stream'),
          fileType: String(docData.fileType ?? 'FILE'),
          sizeBytes: Number(docData.sizeBytes ?? 0),
          fileSize: String(docData.fileSize ?? '0 B'),
          uploadedByUid: String(docData.uploadedByUid ?? ''),
          uploadedBy: String(docData.uploadedBy ?? 'Member'),
          updatedByUid: typeof docData.updatedByUid === 'string' && docData.updatedByUid ? docData.updatedByUid : undefined,
          version: typeof docData.version === 'number' ? docData.version : undefined,
          archivedAt: docData.archivedAt ? tsToIso(docData.archivedAt) : undefined,
          updatedAt: tsToIso(docData.updatedAt),
          visibility: (docData.visibility as DocumentVisibility) ?? 'All Members',
        });
      }
    }
    const documents: DocumentItem[] = Array.from(docsById.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    );

    const announcements: AnnouncementItem[] = announcementsSnap.docs
      .map((d) => {
        const a = d.data();
        return {
          id: d.id,
          organizationId: orgId,
          title: String(a.title ?? ''),
          summary: String(a.summary ?? ''),
          authorUid: String(a.authorUid ?? ''),
          authorName: String(a.authorName ?? ''),
          authorRole: (a.authorRole as OrganizationRole) ?? 'Organization Member',
          publishedAt: tsToIso(a.createdAt),
          pinned: Boolean(a.pinned),
          audience: String(a.audience ?? 'All Members'),
        };
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.publishedAt.localeCompare(a.publishedAt);
      });

    const organization: Organization = {
      id: orgId,
      name: String(orgData.name ?? 'Organization'),
      shortName: String(orgData.shortName ?? 'ORG'),
      type: String(orgData.type ?? 'Student Organization'),
      period: String(orgData.period ?? ''),
      description: String(orgData.description ?? ''),
      ownerUid: String(orgData.ownerUid ?? ''),
      inviteCode: String(orgData.inviteCode ?? ''),
      contactEmail: typeof orgData.contactEmail === 'string' ? orgData.contactEmail : '',
      currentUserRole: resolvedRole,
      memberCount: members.length,
      divisionCount: divisions.length,
      accentTone:
        orgData.accentTone === 'pink' || orgData.accentTone === 'mint'
          ? orgData.accentTone
          : 'violet',
    };

    const roleHistory = await loadRoleHistory(orgId, currentUid, resolvedRole).catch(() => []);

    return {
      organization,
      divisions,
      programs,
      events,
      tasks,
      documents,
      announcements,
      members,
      roleHistory,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, orgPath);
  }
}

/* ---------- Task CRUD ---------- */
export async function createTask(
  orgId: string,
  user: User,
  input: {
    title: string;
    description: string;
    picUid: string;
    picName: string;
    picInitials: string;
    priority: TaskPriority;
    status: TaskStatus;
    startDate?: string;
    dueDate: string;
    contextType: TaskContextType;
    contextName: string;
    divisionName: string;
    divisionId?: string;
    programId?: string;
    eventId?: string;
    milestoneId?: string;
    attachments?: TaskAttachment[];
    mentionedNames?: string[];
  },
): Promise<TaskItem> {
  const id = makeId('tsk');
  const path = `organizations/${orgId}/tasks/${id}`;
  const cleanDivisionId = input.divisionId && SAFE_ID_RE.test(input.divisionId) ? input.divisionId : undefined;
  const cleanProgramId = input.programId && SAFE_ID_RE.test(input.programId) ? input.programId : undefined;
  const cleanEventId = input.eventId && SAFE_ID_RE.test(input.eventId) ? input.eventId : undefined;
  const cleanMilestoneId = input.milestoneId && SAFE_ID_RE.test(input.milestoneId) ? input.milestoneId : undefined;
  const cleanStartDate = input.startDate ? clamp(input.startDate, 20) : undefined;
  const cleanAttachments = Array.isArray(input.attachments)
    ? input.attachments
        .filter((a) => a && typeof a.url === 'string' && a.url.trim())
        .map((a) => ({ label: clamp(a.label || a.url, 80), url: clamp(a.url.trim(), 500) }))
        .slice(0, 10)
    : undefined;
  const payload = {
    id,
    organizationId: orgId,
    title: clamp(input.title, 160),
    description: clamp(input.description || 'Task deliverable.', 1200),
    picUid: input.picUid,
    assigneeUid: input.picUid,
    picName: clamp(input.picName, 120),
    picInitials: clamp(input.picInitials, 4),
    priority: input.priority,
    status: input.status,
    ...(cleanStartDate ? { startDate: cleanStartDate } : {}),
    dueDate: clamp(input.dueDate, 20),
    contextType: input.contextType,
    contextName: clamp(input.contextName, 140),
    divisionName: clamp(input.divisionName, 80),
    ...(cleanDivisionId ? { divisionId: cleanDivisionId } : {}),
    ...(cleanProgramId ? { programId: cleanProgramId } : {}),
    ...(cleanEventId ? { eventId: cleanEventId } : {}),
    ...(cleanMilestoneId ? { milestoneId: cleanMilestoneId } : {}),
    ...(cleanAttachments && cleanAttachments.length > 0 ? { attachments: cleanAttachments } : {}),
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'organizations', orgId, 'tasks', id), payload);
    const mentionSuffix =
      input.mentionedNames && input.mentionedNames.length > 0
        ? ` · ${input.mentionedNames.map((n) => `@${n.split(/\s+/)[0]}`).join(' ')}`
        : '';
    emitOrgNotification(orgId, {
      category: 'task',
      action: 'created',
      title: payload.title,
      detail: `${payload.contextName} · ${payload.divisionName}${mentionSuffix}`,
      targetRoute: 'my-tasks',
      targetId: id,
      audienceScope: cleanDivisionId
        ? 'division'
        : cleanEventId
        ? 'event'
        : input.picUid
        ? 'direct'
        : 'org',
      targetDivisionId: cleanDivisionId,
      targetEventId: cleanEventId,
      targetUids: !cleanDivisionId && !cleanEventId && input.picUid ? [input.picUid] : undefined,
    });
    return {
      ...payload,
      startDate: cleanStartDate,
      divisionId: cleanDivisionId,
      programId: cleanProgramId,
      eventId: cleanEventId,
      milestoneId: cleanMilestoneId,
      attachments: cleanAttachments ?? [],
      isAssignedToCurrentUser: input.picUid === user.uid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTaskStatus(
  orgId: string,
  taskId: string,
  status: TaskStatus,
  entityTitle?: string,
): Promise<void> {
  const path = `organizations/${orgId}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'tasks', taskId), {
      status,
      updatedAt: serverTimestamp(),
    });
    emitOrgNotification(orgId, {
      category: 'task',
      action: 'status_changed',
      title: clamp(entityTitle ?? '', 160) || 'Tugas',
      detail: status,
      targetRoute: 'my-tasks',
      targetId: taskId,
      audienceScope: 'org',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTaskDetails(
  orgId: string,
  taskId: string,
  updates: {
    status?: TaskStatus;
    priority?: TaskPriority;
    description?: string;
    startDate?: string;
    dueDate?: string;
    milestoneId?: string;
    attachments?: TaskAttachment[];
    submissionEvidence?: string;
    markSubmitted?: boolean;
    picUid?: string;
    picName?: string;
    picInitials?: string;
    reviewerUid?: string;
    reviewerName?: string;
    reviewFeedback?: string;
    markReviewed?: boolean;
  },
  entityTitle?: string,
  mentionedNames?: string[],
): Promise<void> {
  const path = `organizations/${orgId}/tasks/${taskId}`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.status !== undefined) clean.status = updates.status;
  if (updates.priority !== undefined) clean.priority = updates.priority;
  if (updates.description !== undefined) clean.description = clamp(updates.description, 1200);
  if (updates.startDate !== undefined) clean.startDate = clamp(updates.startDate, 20);
  if (updates.dueDate !== undefined) clean.dueDate = clamp(updates.dueDate, 20);
  if (updates.milestoneId !== undefined) {
    clean.milestoneId = updates.milestoneId && SAFE_ID_RE.test(updates.milestoneId) ? updates.milestoneId : '';
  }
  if (updates.attachments !== undefined) {
    clean.attachments = updates.attachments
      .filter((a) => a && typeof a.url === 'string' && a.url.trim())
      .map((a) => ({ label: clamp(a.label || a.url, 80), url: clamp(a.url.trim(), 500) }))
      .slice(0, 10);
  }
  if (updates.submissionEvidence !== undefined) {
    clean.submissionEvidence = clamp(updates.submissionEvidence, 1000);
  }
  if (updates.markSubmitted || updates.status === 'in_review') {
    clean.submittedAt = serverTimestamp();
  }
  if (updates.picUid !== undefined && SAFE_ID_RE.test(updates.picUid)) {
    clean.picUid = updates.picUid;
    clean.assigneeUid = updates.picUid;
  }
  if (updates.picName !== undefined) clean.picName = clamp(updates.picName, 120);
  if (updates.picInitials !== undefined) clean.picInitials = clamp(updates.picInitials, 4);
  if (updates.reviewerUid !== undefined && SAFE_ID_RE.test(updates.reviewerUid)) {
    clean.reviewerUid = updates.reviewerUid;
  }
  if (updates.reviewerName !== undefined) clean.reviewerName = clamp(updates.reviewerName, 120);
  if (updates.reviewFeedback !== undefined) clean.reviewFeedback = clamp(updates.reviewFeedback, 1000);
  if (updates.markReviewed) {
    clean.reviewedAt = serverTimestamp();
  }
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'tasks', taskId), clean);
    if (entityTitle) {
      const mentionSuffix =
        mentionedNames && mentionedNames.length > 0
          ? ` · ${mentionedNames.map((n) => `@${n.split(/\s+/)[0]}`).join(' ')}`
          : '';
      emitOrgNotification(orgId, {
        category: 'task',
        action: updates.status !== undefined ? 'status_changed' : 'updated',
        title: clamp(entityTitle, 160),
        detail: updates.status !== undefined ? updates.status : mentionSuffix ? mentionSuffix.slice(3) : undefined,
        targetRoute: 'my-tasks',
        targetId: taskId,
        audienceScope: 'org',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTask(
  orgId: string,
  taskId: string,
  entityTitle?: string,
): Promise<void> {
  const path = `organizations/${orgId}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'tasks', taskId));
    if (entityTitle) {
      emitOrgNotification(orgId, {
        category: 'task',
        action: 'deleted',
        title: clamp(entityTitle, 160),
        targetRoute: 'my-tasks',
        audienceScope: 'org',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Program CRUD ---------- */
export interface ProgramSaveInput {
  name: string;
  description: string;
  background?: string;
  period: string;
  startDate?: string;
  endDate?: string;
  picUid?: string;
  picName: string;
  divisionId?: string;
  objectives?: string;
  targetBeneficiaries?: string;
  expectedOutput?: string;
  expectedOutcome?: string;
  successIndicators?: string;
  baselineSummary?: string;
  targetSummary?: string;
  measurementMethods?: string;
  estimatedBudget?: number;
  realizedBudget?: number;
  risksAndMitigation?: string;
  kpiTarget?: number;
  kpiCurrent?: number;
  status: ProgramStatus;
}

function cleanProgramFields(input: ProgramSaveInput): Record<string, unknown> {
  const cleanPicUid = input.picUid && SAFE_ID_RE.test(input.picUid) ? input.picUid : undefined;
  const cleanDivisionId = input.divisionId && SAFE_ID_RE.test(input.divisionId) ? input.divisionId : undefined;
  const cleanNum = (v: number | undefined) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : undefined;
  const out: Record<string, unknown> = {
    name: clamp(input.name, 120),
    description: clamp(input.description, 1200),
    period: clamp(input.period, 60),
    picName: clamp(input.picName, 120),
    status: input.status,
  };
  if (cleanPicUid) out.picUid = cleanPicUid;
  if (cleanDivisionId) out.divisionId = cleanDivisionId;
  if (input.background !== undefined) out.background = clamp(input.background, 1600);
  if (input.startDate !== undefined) out.startDate = clamp(input.startDate, 20);
  if (input.endDate !== undefined) out.endDate = clamp(input.endDate, 20);
  if (input.objectives !== undefined) out.objectives = clamp(input.objectives, 1200);
  if (input.targetBeneficiaries !== undefined) out.targetBeneficiaries = clamp(input.targetBeneficiaries, 600);
  if (input.expectedOutput !== undefined) out.expectedOutput = clamp(input.expectedOutput, 800);
  if (input.expectedOutcome !== undefined) out.expectedOutcome = clamp(input.expectedOutcome, 800);
  if (input.successIndicators !== undefined) out.successIndicators = clamp(input.successIndicators, 800);
  if (input.baselineSummary !== undefined) out.baselineSummary = clamp(input.baselineSummary, 600);
  if (input.targetSummary !== undefined) out.targetSummary = clamp(input.targetSummary, 600);
  if (input.measurementMethods !== undefined) out.measurementMethods = clamp(input.measurementMethods, 800);
  if (input.risksAndMitigation !== undefined) out.risksAndMitigation = clamp(input.risksAndMitigation, 1200);
  const est = cleanNum(input.estimatedBudget);
  const real = cleanNum(input.realizedBudget);
  const kpiT = cleanNum(input.kpiTarget);
  const kpiC = cleanNum(input.kpiCurrent);
  if (est !== undefined) out.estimatedBudget = est;
  if (real !== undefined) out.realizedBudget = real;
  if (kpiT !== undefined) out.kpiTarget = kpiT;
  if (kpiC !== undefined) out.kpiCurrent = kpiC;
  return out;
}

export async function createProgram(
  orgId: string,
  user: User,
  input: ProgramSaveInput,
): Promise<Program> {
  const id = makeId('prg');
  const path = `organizations/${orgId}/programs/${id}`;
  const fields = cleanProgramFields(input);
  try {
    await setDoc(doc(db, 'organizations', orgId, 'programs', id), {
      id,
      organizationId: orgId,
      ...fields,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    // Record initial status entry in statusHistory subcollection (best-effort)
    const histId = makeId('ph');
    setDoc(doc(db, 'organizations', orgId, 'programs', id, 'statusHistory', histId), {
      id: histId,
      programId: id,
      organizationId: orgId,
      fromStatus: 'new',
      toStatus: input.status,
      reason: 'Program created',
      actorUid: user.uid,
      actorName: clamp(user.displayName || input.picName || 'Member', 120),
      createdAt: serverTimestamp(),
    }).catch(() => undefined);

    emitOrgNotification(orgId, {
      category: 'program',
      action: 'created',
      title: clamp(input.name, 120),
      detail: input.period ? clamp(input.period, 60) : undefined,
      targetRoute: 'programs',
      targetId: id,
      audienceScope: 'org',
    });
    return {
      id,
      organizationId: orgId,
      name: clamp(input.name, 120),
      description: clamp(input.description, 1200),
      background: input.background ? clamp(input.background, 1600) : undefined,
      period: clamp(input.period, 60),
      startDate: input.startDate || undefined,
      endDate: input.endDate || undefined,
      picUid: typeof fields.picUid === 'string' ? fields.picUid : undefined,
      picName: clamp(input.picName, 120),
      divisionId: typeof fields.divisionId === 'string' ? fields.divisionId : undefined,
      objectives: input.objectives || undefined,
      targetBeneficiaries: input.targetBeneficiaries || undefined,
      expectedOutput: input.expectedOutput || undefined,
      expectedOutcome: input.expectedOutcome || undefined,
      successIndicators: input.successIndicators || undefined,
      baselineSummary: input.baselineSummary || undefined,
      targetSummary: input.targetSummary || undefined,
      measurementMethods: input.measurementMethods || undefined,
      estimatedBudget: typeof fields.estimatedBudget === 'number' ? fields.estimatedBudget : undefined,
      realizedBudget: typeof fields.realizedBudget === 'number' ? fields.realizedBudget : undefined,
      risksAndMitigation: input.risksAndMitigation || undefined,
      kpiTarget: typeof fields.kpiTarget === 'number' ? fields.kpiTarget : undefined,
      kpiCurrent: typeof fields.kpiCurrent === 'number' ? fields.kpiCurrent : undefined,
      status: input.status,
      createdBy: user.uid,
      linkedEventCount: 0,
      completedTasks: 0,
      totalTasks: 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProgramStatus(
  orgId: string,
  programId: string,
  status: ProgramStatus,
  entityTitle?: string,
): Promise<void> {
  const path = `organizations/${orgId}/programs/${programId}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'programs', programId), {
      status,
      updatedAt: serverTimestamp(),
    });
    emitOrgNotification(orgId, {
      category: 'program',
      action: 'status_changed',
      title: clamp(entityTitle ?? '', 160) || 'Program',
      detail: status,
      targetRoute: 'programs',
      targetId: programId,
      audienceScope: 'org',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function transitionProgramStatus(
  orgId: string,
  program: Pick<Program, 'id' | 'name' | 'status'>,
  toStatus: ProgramStatus,
  actor: { uid: string; fullName: string },
  reason?: string,
): Promise<ProgramStatusHistoryEntry> {
  const path = `organizations/${orgId}/programs/${program.id}`;
  const histId = makeId('ph');
  const trimmedReason = reason ? clamp(reason.trim(), 800) : '';
  const patch: Record<string, unknown> = {
    status: toStatus,
    updatedAt: serverTimestamp(),
  };
  if (toStatus === 'submitted') patch.submittedAt = serverTimestamp();
  if (toStatus === 'approved') {
    patch.approvedByUid = actor.uid;
    patch.approvedAt = serverTimestamp();
    patch.rejectionReason = '';
  }
  if (toStatus === 'rejected') {
    patch.rejectionReason = trimmedReason || 'Revision requested by reviewer.';
  }
  if (toStatus === 'archived') {
    patch.archivedAt = serverTimestamp();
  } else if (program.status === 'archived') {
    patch.archivedAt = null;
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'organizations', orgId, 'programs', program.id), patch);
    batch.set(doc(db, 'organizations', orgId, 'programs', program.id, 'statusHistory', histId), {
      id: histId,
      programId: program.id,
      organizationId: orgId,
      fromStatus: String(program.status),
      toStatus: String(toStatus),
      ...(trimmedReason ? { reason: trimmedReason } : {}),
      actorUid: actor.uid,
      actorName: clamp(actor.fullName || 'Member', 120),
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    emitOrgNotification(orgId, {
      category: 'program',
      action: 'status_changed',
      title: clamp(program.name, 160),
      detail: trimmedReason ? `${toStatus} · ${trimmedReason}` : String(toStatus),
      targetRoute: 'programs',
      targetId: program.id,
      audienceScope: toStatus === 'submitted' ? 'core' : 'org',
    });

    return {
      id: histId,
      programId: program.id,
      organizationId: orgId,
      fromStatus: String(program.status),
      toStatus: String(toStatus),
      reason: trimmedReason || undefined,
      actorUid: actor.uid,
      actorName: actor.fullName || 'Member',
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProgram(
  orgId: string,
  programId: string,
  input: ProgramSaveInput,
): Promise<void> {
  const path = `organizations/${orgId}/programs/${programId}`;
  const fields = cleanProgramFields(input);
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'programs', programId), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
    emitOrgNotification(orgId, {
      category: 'program',
      action: 'updated',
      title: clamp(input.name, 120),
      detail: input.status,
      targetRoute: 'programs',
      targetId: programId,
      audienceScope: 'org',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function archiveProgram(
  orgId: string,
  programId: string,
  archived: boolean,
  entityTitle?: string,
): Promise<void> {
  const path = `organizations/${orgId}/programs/${programId}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'programs', programId), {
      archivedAt: archived ? serverTimestamp() : null,
      status: archived ? 'archived' : 'planned',
      updatedAt: serverTimestamp(),
    });
    emitOrgNotification(orgId, {
      category: 'program',
      action: 'updated',
      title: clamp(entityTitle ?? '', 160) || 'Program',
      detail: archived ? 'Archived' : 'Restored',
      targetRoute: 'programs',
      targetId: programId,
      audienceScope: 'org',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProgram(
  orgId: string,
  programId: string,
  entityTitle?: string,
  dependencies?: EntityDependencies,
): Promise<void> {
  if (dependencies && dependencies.total > 0) {
    throw new Error(
      `Cannot permanently delete "${entityTitle || 'this program'}" because it still has ${dependencies.total} linked record(s). Archive it instead to preserve history.`,
    );
  }
  const path = `organizations/${orgId}/programs/${programId}`;
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'programs', programId));
    emitOrgNotification(orgId, {
      category: 'program',
      action: 'deleted',
      title: clamp(entityTitle ?? '', 160) || 'Program',
      targetRoute: 'programs',
      audienceScope: 'org',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Phase 3: Program Workspace Subcollections ---------- */

export async function loadProgramWorkspace(
  orgId: string,
  programId: string,
): Promise<ProgramWorkspaceBundle> {
  const basePath = `organizations/${orgId}/programs/${programId}`;
  try {
    const [teamSnap, milestonesSnap, kpisSnap, historySnap, budgetSnap, evalSnap] =
      await Promise.all([
        getDocs(query(collection(db, basePath, 'team'), limit(100))),
        getDocs(query(collection(db, basePath, 'milestones'), limit(100))),
        getDocs(query(collection(db, basePath, 'kpis'), limit(100))),
        getDocs(query(collection(db, basePath, 'statusHistory'), orderBy('createdAt', 'desc'), limit(60))).catch(
          () => getDocs(query(collection(db, basePath, 'statusHistory'), limit(60))),
        ),
        getDocs(query(collection(db, basePath, 'budgetItems'), limit(100))),
        getDoc(doc(db, basePath, 'evaluation', 'current')),
      ]);

    const team: ProgramTeamMember[] = teamSnap.docs.map((d) => {
      const r = d.data();
      return {
        uid: String(r.uid ?? d.id),
        programId,
        organizationId: orgId,
        fullName: String(r.fullName ?? ''),
        initials: String(r.initials ?? 'M'),
        role: String(r.role ?? 'Team Member'),
        responsibility: String(r.responsibility ?? ''),
        assignedByUid: String(r.assignedByUid ?? ''),
        joinedAt: tsToIso(r.joinedAt),
        updatedAt: tsToIso(r.updatedAt),
      };
    });

    const milestones: ProgramMilestone[] = milestonesSnap.docs
      .map((d) => {
        const r = d.data();
        return {
          id: d.id,
          programId,
          organizationId: orgId,
          title: String(r.title ?? ''),
          description: String(r.description ?? ''),
          targetDate: String(r.targetDate ?? ''),
          ownerUid: typeof r.ownerUid === 'string' && r.ownerUid ? r.ownerUid : undefined,
          ownerName: String(r.ownerName ?? ''),
          criteria: String(r.criteria ?? ''),
          taskIds: Array.isArray(r.taskIds) ? r.taskIds.map(String).slice(0, 50) : [],
          weight: typeof r.weight === 'number' && r.weight > 0 ? r.weight : 1,
          status: (r.status as MilestoneStatus) ?? 'not_started',
          completedAt: r.completedAt ? tsToIso(r.completedAt) : undefined,
          createdBy: String(r.createdBy ?? ''),
          createdAt: tsToIso(r.createdAt),
          updatedAt: tsToIso(r.updatedAt),
        };
      })
      .sort((a, b) => (a.targetDate || '9999').localeCompare(b.targetDate || '9999'));

    const kpis: ProgramKpi[] = kpisSnap.docs.map((d) => {
      const r = d.data();
      return {
        id: d.id,
        programId,
        organizationId: orgId,
        name: String(r.name ?? ''),
        category: (r.category as KpiCategory) ?? 'output',
        kpiType: (r.kpiType as KpiType) ?? 'quantitative',
        baseline: typeof r.baseline === 'number' ? r.baseline : undefined,
        target: typeof r.target === 'number' ? r.target : undefined,
        actual: typeof r.actual === 'number' ? r.actual : undefined,
        unit: typeof r.unit === 'string' ? r.unit : undefined,
        qualitativeTarget: typeof r.qualitativeTarget === 'string' ? r.qualitativeTarget : undefined,
        qualitativeActual: typeof r.qualitativeActual === 'string' ? r.qualitativeActual : undefined,
        measurementMethod: String(r.measurementMethod ?? ''),
        evidence: String(r.evidence ?? ''),
        ownerUid: typeof r.ownerUid === 'string' && r.ownerUid ? r.ownerUid : undefined,
        ownerName: String(r.ownerName ?? ''),
        reportingDate: String(r.reportingDate ?? ''),
        updatedByUid: String(r.updatedByUid ?? ''),
        createdAt: tsToIso(r.createdAt),
        updatedAt: tsToIso(r.updatedAt),
      };
    });

    const statusHistory: ProgramStatusHistoryEntry[] = historySnap.docs
      .map((d) => {
        const r = d.data();
        return {
          id: d.id,
          programId,
          organizationId: orgId,
          fromStatus: String(r.fromStatus ?? ''),
          toStatus: String(r.toStatus ?? ''),
          reason: typeof r.reason === 'string' && r.reason ? r.reason : undefined,
          actorUid: String(r.actorUid ?? ''),
          actorName: String(r.actorName ?? ''),
          createdAt: tsToIso(r.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const budgetItems: ProgramBudgetItem[] = budgetSnap.docs.map((d) => {
      const r = d.data();
      return {
        id: d.id,
        programId,
        organizationId: orgId,
        title: String(r.title ?? ''),
        category: String(r.category ?? 'Operations'),
        plannedAmount: typeof r.plannedAmount === 'number' ? r.plannedAmount : 0,
        realizedAmount: typeof r.realizedAmount === 'number' ? r.realizedAmount : 0,
        status: (r.status as BudgetItemStatus) ?? 'planned',
        note: String(r.note ?? ''),
        updatedByUid: String(r.updatedByUid ?? ''),
        createdAt: tsToIso(r.createdAt),
        updatedAt: tsToIso(r.updatedAt),
      };
    });

    let evaluation: ProgramEvaluation | null = null;
    if (evalSnap.exists()) {
      const r = evalSnap.data();
      evaluation = {
        programId,
        organizationId: orgId,
        objectiveAchievement: String(r.objectiveAchievement ?? ''),
        outputAchievement: String(r.outputAchievement ?? ''),
        outcomeAssessment: String(r.outcomeAssessment ?? ''),
        budgetPlanned: typeof r.budgetPlanned === 'number' ? r.budgetPlanned : 0,
        budgetRealized: typeof r.budgetRealized === 'number' ? r.budgetRealized : 0,
        timelinePerformance: String(r.timelinePerformance ?? ''),
        obstacles: String(r.obstacles ?? ''),
        lessonsLearned: String(r.lessonsLearned ?? ''),
        recommendations: String(r.recommendations ?? ''),
        status: (r.status as EvaluationStatus) ?? 'draft',
        reviewNote: typeof r.reviewNote === 'string' && r.reviewNote ? r.reviewNote : undefined,
        submittedByUid: typeof r.submittedByUid === 'string' && r.submittedByUid ? r.submittedByUid : undefined,
        submittedByName: typeof r.submittedByName === 'string' && r.submittedByName ? r.submittedByName : undefined,
        submittedAt: r.submittedAt ? tsToIso(r.submittedAt) : undefined,
        reviewedByUid: typeof r.reviewedByUid === 'string' && r.reviewedByUid ? r.reviewedByUid : undefined,
        reviewedByName: typeof r.reviewedByName === 'string' && r.reviewedByName ? r.reviewedByName : undefined,
        reviewedAt: r.reviewedAt ? tsToIso(r.reviewedAt) : undefined,
        updatedAt: tsToIso(r.updatedAt),
      };
    }

    return { team, milestones, kpis, statusHistory, budgetItems, evaluation };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, basePath);
  }
}

export async function loadOrgProgramMilestones(
  orgId: string,
  programs: Pick<Program, 'id' | 'archivedAt'>[],
): Promise<ProgramMilestone[]> {
  const active = programs.filter((p) => !p.archivedAt).slice(0, 20);
  if (active.length === 0) return [];
  const results = await Promise.all(
    active.map((p) =>
      getDocs(query(collection(db, 'organizations', orgId, 'programs', p.id, 'milestones'), limit(30)))
        .then((snap) =>
          snap.docs.map((d) => {
            const r = d.data();
            return {
              id: d.id,
              programId: p.id,
              organizationId: orgId,
              title: String(r.title ?? ''),
              description: String(r.description ?? ''),
              targetDate: String(r.targetDate ?? ''),
              ownerUid: typeof r.ownerUid === 'string' && r.ownerUid ? r.ownerUid : undefined,
              ownerName: String(r.ownerName ?? ''),
              criteria: String(r.criteria ?? ''),
              taskIds: Array.isArray(r.taskIds) ? r.taskIds.map(String).slice(0, 50) : [],
              weight: typeof r.weight === 'number' && r.weight > 0 ? r.weight : 1,
              status: (r.status as MilestoneStatus) ?? 'not_started',
              completedAt: r.completedAt ? tsToIso(r.completedAt) : undefined,
              createdBy: String(r.createdBy ?? ''),
              createdAt: tsToIso(r.createdAt),
              updatedAt: tsToIso(r.updatedAt),
            } as ProgramMilestone;
          }),
        )
        .catch(() => [] as ProgramMilestone[]),
    ),
  );
  return results.flat().sort((a, b) => (a.targetDate || '9999').localeCompare(b.targetDate || '9999'));
}

export async function upsertProgramTeamMember(
  orgId: string,
  programId: string,
  actorUid: string,
  input: {
    uid: string;
    fullName: string;
    initials: string;
    role: string;
    responsibility: string;
    isUpdate?: boolean;
  },
): Promise<ProgramTeamMember> {
  const path = `organizations/${orgId}/programs/${programId}/team/${input.uid}`;
  const ref = doc(db, 'organizations', orgId, 'programs', programId, 'team', input.uid);
  try {
    if (input.isUpdate) {
      await updateDoc(ref, {
        fullName: clamp(input.fullName, 120),
        initials: clamp(input.initials, 4),
        role: clamp(input.role || 'Team Member', 80),
        responsibility: clamp(input.responsibility, 400),
        assignedByUid: actorUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: input.uid,
        programId,
        organizationId: orgId,
        fullName: clamp(input.fullName, 120),
        initials: clamp(input.initials, 4),
        role: clamp(input.role || 'Team Member', 80),
        responsibility: clamp(input.responsibility, 400),
        assignedByUid: actorUid,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const now = new Date().toISOString();
    return {
      uid: input.uid,
      programId,
      organizationId: orgId,
      fullName: clamp(input.fullName, 120),
      initials: clamp(input.initials, 4),
      role: clamp(input.role || 'Team Member', 80),
      responsibility: clamp(input.responsibility, 400),
      assignedByUid: actorUid,
      joinedAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, input.isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeProgramTeamMember(
  orgId: string,
  programId: string,
  memberUid: string,
): Promise<void> {
  const path = `organizations/${orgId}/programs/${programId}/team/${memberUid}`;
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'programs', programId, 'team', memberUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createProgramMilestone(
  orgId: string,
  programId: string,
  actorUid: string,
  input: {
    title: string;
    description: string;
    targetDate: string;
    ownerUid?: string;
    ownerName: string;
    criteria: string;
    taskIds: string[];
    weight: number;
    status: MilestoneStatus;
  },
): Promise<ProgramMilestone> {
  const id = makeId('mls');
  const path = `organizations/${orgId}/programs/${programId}/milestones/${id}`;
  const cleanOwnerUid = input.ownerUid && SAFE_ID_RE.test(input.ownerUid) ? input.ownerUid : undefined;
  const cleanWeight = Number.isFinite(input.weight) && input.weight > 0 ? Math.min(1000, input.weight) : 1;
  const cleanTaskIds = input.taskIds.filter((tid) => SAFE_ID_RE.test(tid)).slice(0, 50);
  try {
    await setDoc(doc(db, 'organizations', orgId, 'programs', programId, 'milestones', id), {
      id,
      programId,
      organizationId: orgId,
      title: clamp(input.title, 160),
      description: clamp(input.description, 800),
      targetDate: clamp(input.targetDate, 20),
      ...(cleanOwnerUid ? { ownerUid: cleanOwnerUid } : {}),
      ownerName: clamp(input.ownerName, 120),
      criteria: clamp(input.criteria, 600),
      taskIds: cleanTaskIds,
      weight: cleanWeight,
      status: input.status,
      completedAt: input.status === 'completed' ? serverTimestamp() : null,
      createdBy: actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      programId,
      organizationId: orgId,
      title: clamp(input.title, 160),
      description: clamp(input.description, 800),
      targetDate: clamp(input.targetDate, 20),
      ownerUid: cleanOwnerUid,
      ownerName: clamp(input.ownerName, 120),
      criteria: clamp(input.criteria, 600),
      taskIds: cleanTaskIds,
      weight: cleanWeight,
      status: input.status,
      completedAt: input.status === 'completed' ? now : undefined,
      createdBy: actorUid,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProgramMilestone(
  orgId: string,
  programId: string,
  milestoneId: string,
  updates: Partial<{
    title: string;
    description: string;
    targetDate: string;
    ownerUid: string;
    ownerName: string;
    criteria: string;
    taskIds: string[];
    weight: number;
    status: MilestoneStatus;
  }>,
): Promise<void> {
  const path = `organizations/${orgId}/programs/${programId}/milestones/${milestoneId}`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.title !== undefined) clean.title = clamp(updates.title, 160);
  if (updates.description !== undefined) clean.description = clamp(updates.description, 800);
  if (updates.targetDate !== undefined) clean.targetDate = clamp(updates.targetDate, 20);
  if (updates.ownerUid !== undefined) {
    clean.ownerUid = updates.ownerUid && SAFE_ID_RE.test(updates.ownerUid) ? updates.ownerUid : '';
  }
  if (updates.ownerName !== undefined) clean.ownerName = clamp(updates.ownerName, 120);
  if (updates.criteria !== undefined) clean.criteria = clamp(updates.criteria, 600);
  if (updates.taskIds !== undefined) {
    clean.taskIds = updates.taskIds.filter((tid) => SAFE_ID_RE.test(tid)).slice(0, 50);
  }
  if (updates.weight !== undefined && Number.isFinite(updates.weight) && updates.weight > 0) {
    clean.weight = Math.min(1000, updates.weight);
  }
  if (updates.status !== undefined) {
    clean.status = updates.status;
    clean.completedAt = updates.status === 'completed' ? serverTimestamp() : null;
  }
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'programs', programId, 'milestones', milestoneId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProgramMilestone(
  orgId: string,
  programId: string,
  milestoneId: string,
): Promise<void> {
  const path = `organizations/${orgId}/programs/${programId}/milestones/${milestoneId}`;
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'programs', programId, 'milestones', milestoneId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createProgramKpi(
  orgId: string,
  programId: string,
  actorUid: string,
  input: {
    name: string;
    category: KpiCategory;
    kpiType: KpiType;
    baseline?: number;
    target?: number;
    actual?: number;
    unit?: string;
    qualitativeTarget?: string;
    qualitativeActual?: string;
    measurementMethod: string;
    evidence: string;
    ownerUid?: string;
    ownerName: string;
    reportingDate: string;
  },
): Promise<ProgramKpi> {
  const id = makeId('kpi');
  const path = `organizations/${orgId}/programs/${programId}/kpis/${id}`;
  const cleanOwnerUid = input.ownerUid && SAFE_ID_RE.test(input.ownerUid) ? input.ownerUid : undefined;
  const payload: Record<string, unknown> = {
    id,
    programId,
    organizationId: orgId,
    name: clamp(input.name, 160),
    category: input.category,
    kpiType: input.kpiType,
    measurementMethod: clamp(input.measurementMethod, 600),
    evidence: clamp(input.evidence, 800),
    ownerName: clamp(input.ownerName, 120),
    reportingDate: clamp(input.reportingDate, 20),
    updatedByUid: actorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (cleanOwnerUid) payload.ownerUid = cleanOwnerUid;
  if (input.kpiType === 'quantitative') {
    if (typeof input.baseline === 'number' && Number.isFinite(input.baseline)) payload.baseline = input.baseline;
    if (typeof input.target === 'number' && Number.isFinite(input.target)) payload.target = input.target;
    if (typeof input.actual === 'number' && Number.isFinite(input.actual)) payload.actual = input.actual;
    if (input.unit) payload.unit = clamp(input.unit, 40);
  } else {
    if (input.qualitativeTarget) payload.qualitativeTarget = clamp(input.qualitativeTarget, 600);
    if (input.qualitativeActual) payload.qualitativeActual = clamp(input.qualitativeActual, 600);
  }
  try {
    await setDoc(doc(db, 'organizations', orgId, 'programs', programId, 'kpis', id), payload);
    const now = new Date().toISOString();
    return {
      id,
      programId,
      organizationId: orgId,
      name: clamp(input.name, 160),
      category: input.category,
      kpiType: input.kpiType,
      baseline: typeof payload.baseline === 'number' ? payload.baseline : undefined,
      target: typeof payload.target === 'number' ? payload.target : undefined,
      actual: typeof payload.actual === 'number' ? payload.actual : undefined,
      unit: typeof payload.unit === 'string' ? payload.unit : undefined,
      qualitativeTarget: typeof payload.qualitativeTarget === 'string' ? payload.qualitativeTarget : undefined,
      qualitativeActual: typeof payload.qualitativeActual === 'string' ? payload.qualitativeActual : undefined,
      measurementMethod: clamp(input.measurementMethod, 600),
      evidence: clamp(input.evidence, 800),
      ownerUid: cleanOwnerUid,
      ownerName: clamp(input.ownerName, 120),
      reportingDate: clamp(input.reportingDate, 20),
      updatedByUid: actorUid,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProgramKpi(
  orgId: string,
  programId: string,
  kpiId: string,
  actorUid: string,
  updates: Partial<{
    name: string;
    category: KpiCategory;
    kpiType: KpiType;
    baseline: number;
    target: number;
    actual: number;
    unit: string;
    qualitativeTarget: string;
    qualitativeActual: string;
    measurementMethod: string;
    evidence: string;
    ownerName: string;
    reportingDate: string;
  }>,
): Promise<void> {
  const path = `organizations/${orgId}/programs/${programId}/kpis/${kpiId}`;
  const clean: Record<string, unknown> = {
    updatedByUid: actorUid,
    updatedAt: serverTimestamp(),
  };
  if (updates.name !== undefined) clean.name = clamp(updates.name, 160);
  if (updates.category !== undefined) clean.category = updates.category;
  if (updates.kpiType !== undefined) clean.kpiType = updates.kpiType;
  if (typeof updates.baseline === 'number' && Number.isFinite(updates.baseline)) clean.baseline = updates.baseline;
  if (typeof updates.target === 'number' && Number.isFinite(updates.target)) clean.target = updates.target;
  if (typeof updates.actual === 'number' && Number.isFinite(updates.actual)) clean.actual = updates.actual;
  if (updates.unit !== undefined) clean.unit = clamp(updates.unit, 40);
  if (updates.qualitativeTarget !== undefined) clean.qualitativeTarget = clamp(updates.qualitativeTarget, 600);
  if (updates.qualitativeActual !== undefined) clean.qualitativeActual = clamp(updates.qualitativeActual, 600);
  if (updates.measurementMethod !== undefined) clean.measurementMethod = clamp(updates.measurementMethod, 600);
  if (updates.evidence !== undefined) clean.evidence = clamp(updates.evidence, 800);
  if (updates.ownerName !== undefined) clean.ownerName = clamp(updates.ownerName, 120);
  if (updates.reportingDate !== undefined) clean.reportingDate = clamp(updates.reportingDate, 20);
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'programs', programId, 'kpis', kpiId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProgramKpi(
  orgId: string,
  programId: string,
  kpiId: string,
): Promise<void> {
  const path = `organizations/${orgId}/programs/${programId}/kpis/${kpiId}`;
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'programs', programId, 'kpis', kpiId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createProgramBudgetItem(
  orgId: string,
  programId: string,
  actorUid: string,
  input: {
    title: string;
    category: string;
    plannedAmount: number;
    realizedAmount: number;
    status: BudgetItemStatus;
    note: string;
  },
): Promise<ProgramBudgetItem> {
  const id = makeId('bgt');
  const path = `organizations/${orgId}/programs/${programId}/budgetItems/${id}`;
  const plannedAmount = Math.max(0, Number.isFinite(input.plannedAmount) ? input.plannedAmount : 0);
  const realizedAmount = Math.max(0, Number.isFinite(input.realizedAmount) ? input.realizedAmount : 0);
  try {
    await setDoc(doc(db, 'organizations', orgId, 'programs', programId, 'budgetItems', id), {
      id,
      programId,
      organizationId: orgId,
      title: clamp(input.title, 160),
      category: clamp(input.category || 'Operations', 80),
      plannedAmount,
      realizedAmount,
      status: input.status,
      note: clamp(input.note, 600),
      updatedByUid: actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      programId,
      organizationId: orgId,
      title: clamp(input.title, 160),
      category: clamp(input.category || 'Operations', 80),
      plannedAmount,
      realizedAmount,
      status: input.status,
      note: clamp(input.note, 600),
      updatedByUid: actorUid,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProgramBudgetItem(
  orgId: string,
  programId: string,
  itemId: string,
  actorUid: string,
  updates: Partial<{
    title: string;
    category: string;
    plannedAmount: number;
    realizedAmount: number;
    status: BudgetItemStatus;
    note: string;
  }>,
): Promise<void> {
  const path = `organizations/${orgId}/programs/${programId}/budgetItems/${itemId}`;
  const clean: Record<string, unknown> = {
    updatedByUid: actorUid,
    updatedAt: serverTimestamp(),
  };
  if (updates.title !== undefined) clean.title = clamp(updates.title, 160);
  if (updates.category !== undefined) clean.category = clamp(updates.category, 80);
  if (typeof updates.plannedAmount === 'number' && Number.isFinite(updates.plannedAmount)) {
    clean.plannedAmount = Math.max(0, updates.plannedAmount);
  }
  if (typeof updates.realizedAmount === 'number' && Number.isFinite(updates.realizedAmount)) {
    clean.realizedAmount = Math.max(0, updates.realizedAmount);
  }
  if (updates.status !== undefined) clean.status = updates.status;
  if (updates.note !== undefined) clean.note = clamp(updates.note, 600);
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'programs', programId, 'budgetItems', itemId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProgramBudgetItem(
  orgId: string,
  programId: string,
  itemId: string,
): Promise<void> {
  const path = `organizations/${orgId}/programs/${programId}/budgetItems/${itemId}`;
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'programs', programId, 'budgetItems', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveProgramEvaluation(
  orgId: string,
  programId: string,
  actor: { uid: string; fullName: string },
  input: {
    objectiveAchievement: string;
    outputAchievement: string;
    outcomeAssessment: string;
    budgetPlanned: number;
    budgetRealized: number;
    timelinePerformance: string;
    obstacles: string;
    lessonsLearned: string;
    recommendations: string;
    status: EvaluationStatus;
    reviewNote?: string;
    exists: boolean;
  },
): Promise<ProgramEvaluation> {
  const path = `organizations/${orgId}/programs/${programId}/evaluation/current`;
  const ref = doc(db, 'organizations', orgId, 'programs', programId, 'evaluation', 'current');
  const budgetPlanned = Math.max(0, Number.isFinite(input.budgetPlanned) ? input.budgetPlanned : 0);
  const budgetRealized = Math.max(0, Number.isFinite(input.budgetRealized) ? input.budgetRealized : 0);
  const payload: Record<string, unknown> = {
    programId,
    organizationId: orgId,
    objectiveAchievement: clamp(input.objectiveAchievement, 1200),
    outputAchievement: clamp(input.outputAchievement, 1200),
    outcomeAssessment: clamp(input.outcomeAssessment, 1200),
    budgetPlanned,
    budgetRealized,
    timelinePerformance: clamp(input.timelinePerformance, 1000),
    obstacles: clamp(input.obstacles, 1200),
    lessonsLearned: clamp(input.lessonsLearned, 1200),
    recommendations: clamp(input.recommendations, 1200),
    status: input.status,
    updatedAt: serverTimestamp(),
  };
  if (input.reviewNote !== undefined) payload.reviewNote = clamp(input.reviewNote, 1000);
  if (input.status === 'submitted') {
    payload.submittedByUid = actor.uid;
    payload.submittedByName = clamp(actor.fullName || 'Member', 120);
    payload.submittedAt = serverTimestamp();
  }
  if (input.status === 'finalized') {
    payload.reviewedByUid = actor.uid;
    payload.reviewedByName = clamp(actor.fullName || 'Owner', 120);
    payload.reviewedAt = serverTimestamp();
  }
  try {
    if (input.exists) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
    const now = new Date().toISOString();
    return {
      programId,
      organizationId: orgId,
      objectiveAchievement: clamp(input.objectiveAchievement, 1200),
      outputAchievement: clamp(input.outputAchievement, 1200),
      outcomeAssessment: clamp(input.outcomeAssessment, 1200),
      budgetPlanned,
      budgetRealized,
      timelinePerformance: clamp(input.timelinePerformance, 1000),
      obstacles: clamp(input.obstacles, 1200),
      lessonsLearned: clamp(input.lessonsLearned, 1200),
      recommendations: clamp(input.recommendations, 1200),
      status: input.status,
      reviewNote: input.reviewNote ? clamp(input.reviewNote, 1000) : undefined,
      submittedByUid: input.status === 'submitted' ? actor.uid : undefined,
      submittedByName: input.status === 'submitted' ? actor.fullName : undefined,
      submittedAt: input.status === 'submitted' ? now : undefined,
      reviewedByUid: input.status === 'finalized' ? actor.uid : undefined,
      reviewedByName: input.status === 'finalized' ? actor.fullName : undefined,
      reviewedAt: input.status === 'finalized' ? now : undefined,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, input.exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

/* ---------- Event CRUD ---------- */
export async function createEvent(
  orgId: string,
  user: User,
  input: {
    name: string;
    description: string;
    date: string;
    endDate?: string;
    location: string;
    status: EventStatus;
    programId: string | null;
    programName: string | null;
    eventLeaderName: string;
    eventLeaderUid: string;
    committeeCount: number;
  },
): Promise<CampusEvent> {
  const id = makeId('evt');
  const path = `organizations/${orgId}/events/${id}`;
  const docPayload: Record<string, unknown> = {
    id,
    organizationId: orgId,
    name: clamp(input.name, 140),
    description: clamp(input.description, 600),
    date: clamp(input.date, 20),
    location: clamp(input.location, 160),
    status: input.status,
    eventLeaderName: clamp(input.eventLeaderName, 120),
    eventLeaderUid: input.eventLeaderUid,
    committeeCount: Math.max(0, Math.min(5000, Math.round(input.committeeCount || 1))),
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.programId) docPayload.programId = clamp(input.programId, 128);
  if (input.programName) docPayload.programName = clamp(input.programName, 120);
  if (input.endDate) docPayload.endDate = clamp(input.endDate, 20);

  try {
    const leaderUid = input.eventLeaderUid && SAFE_ID_RE.test(input.eventLeaderUid) ? input.eventLeaderUid : user.uid;
    const leaderName = clamp(input.eventLeaderName, 120) || 'Event Leader';
    const leaderInitials = clamp(getInitials(leaderName), 4) || 'EL';
    docPayload.eventLeaderUid = leaderUid;
    docPayload.eventLeaderName = leaderName;
    docPayload.committeeCount = 1;

    await setDoc(doc(db, 'organizations', orgId, 'events', id), docPayload);
    // Persist the real Event Leader committee record right after the event doc exists
    await setDoc(doc(db, 'organizations', orgId, 'events', id, 'committee', leaderUid), {
      uid: leaderUid,
      organizationId: orgId,
      eventId: id,
      divisionId: 'general',
      divisionName: 'Steering Committee',
      fullName: leaderName,
      initials: leaderInitials,
      eventRole: 'Event Leader',
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);

    emitOrgNotification(orgId, {
      category: 'event',
      action: 'created',
      title: clamp(input.name, 140),
      detail: `${clamp(input.date, 20)} · ${clamp(input.location, 80)}`,
      targetRoute: 'events',
      targetId: id,
      audienceScope: 'org',
    });
    return {
      id,
      organizationId: orgId,
      programId: input.programId,
      programName: input.programName,
      name: clamp(input.name, 140),
      description: clamp(input.description, 600),
      date: clamp(input.date, 20),
      endDate: input.endDate,
      location: clamp(input.location, 160),
      status: input.status,
      eventLeaderName: leaderName,
      eventLeaderUid: leaderUid,
      currentUserEventRole: leaderUid === user.uid ? 'Event Leader' : null,
      committeeCount: 1,
      completedTasks: 0,
      totalTasks: 0,
      createdBy: user.uid,
      eventDivisions: [],
      committeeMembers: [
        {
          id: leaderUid,
          fullName: leaderName,
          initials: leaderInitials,
          eventRole: 'Event Leader',
          orgRole: 'Organization Member',
          eventDivision: 'Steering Committee',
        },
      ],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEventStatus(
  orgId: string,
  eventId: string,
  status: EventStatus,
  entityTitle?: string,
): Promise<void> {
  const path = `organizations/${orgId}/events/${eventId}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'events', eventId), {
      status,
      updatedAt: serverTimestamp(),
    });
    emitOrgNotification(orgId, {
      category: 'event',
      action: 'status_changed',
      title: clamp(entityTitle ?? '', 160) || 'Event',
      detail: status,
      targetRoute: 'events',
      targetId: eventId,
      audienceScope: 'org',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateEvent(
  orgId: string,
  eventId: string,
  input: {
    name: string;
    description: string;
    date: string;
    endDate?: string;
    location: string;
    status: EventStatus;
    programId?: string | null;
    programName?: string | null;
    includeProgram?: boolean;
  },
): Promise<void> {
  const path = `organizations/${orgId}/events/${eventId}`;
  const payload: Record<string, unknown> = {
    name: clamp(input.name, 140),
    description: clamp(input.description, 600),
    date: clamp(input.date, 20),
    endDate: input.endDate ? clamp(input.endDate, 20) : '',
    location: clamp(input.location, 160),
    status: input.status,
    updatedAt: serverTimestamp(),
  };
  if (input.includeProgram) {
    payload.programId = input.programId ? clamp(input.programId, 128) : '';
    payload.programName = input.programName ? clamp(input.programName, 120) : '';
  }
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'events', eventId), payload);
    emitOrgNotification(orgId, {
      category: 'event',
      action: 'updated',
      title: clamp(input.name, 140),
      detail: `${clamp(input.date, 20)} · ${clamp(input.location, 80)}`,
      targetRoute: 'events',
      targetId: eventId,
      audienceScope: 'org',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateEventDivisions(
  orgId: string,
  eventId: string,
  eventDivisions: EventDivision[],
): Promise<EventDivision[]> {
  const path = `organizations/${orgId}/events/${eventId}`;
  const cleaned: EventDivision[] = eventDivisions.slice(0, 40).map((d) => ({
    id: d.id && SAFE_ID_RE.test(d.id) ? d.id : makeId('edv'),
    name: clamp(d.name, 80) || 'Division',
    coordinatorName: clamp(d.coordinatorName, 120) || 'TBD',
    memberCount: Math.max(0, Math.min(5000, Math.round(Number(d.memberCount) || 0))),
    completedTasks: Math.max(0, Math.round(Number(d.completedTasks) || 0)),
    totalTasks: Math.max(0, Math.round(Number(d.totalTasks) || 0)),
  }));
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'events', eventId), {
      eventDivisions: cleaned,
      updatedAt: serverTimestamp(),
    });
    return cleaned;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadEventCommittee(
  orgId: string,
  eventId: string,
): Promise<EventCommitteeMember[]> {
  const path = `organizations/${orgId}/events/${eventId}/committee`;
  try {
    const snap = await getDocs(
      query(collection(db, 'organizations', orgId, 'events', eventId, 'committee'), limit(100)),
    );
    return snap.docs.map((d) => {
      const c = d.data();
      const role: EventRole =
        c.eventRole === 'Event Leader'
          ? 'Event Leader'
          : c.eventRole === 'Event Division Coordinator'
          ? 'Event Division Coordinator'
          : 'Committee Member';
      return {
        uid: d.id,
        organizationId: orgId,
        eventId,
        divisionId: String(c.divisionId ?? ''),
        divisionName: clamp(String(c.divisionName ?? 'Division'), 80),
        fullName: clamp(String(c.fullName ?? 'Member'), 120),
        initials: clamp(String(c.initials ?? 'M'), 4),
        eventRole: role,
        joinedAt: tsToIso(c.joinedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function joinEventDivision(
  orgId: string,
  eventId: string,
  division: Pick<EventDivision, 'id' | 'name'>,
  user: User,
  profile: UserProfile,
): Promise<EventCommitteeMember> {
  const divId = division.id && SAFE_ID_RE.test(division.id) ? division.id : makeId('edv');
  const divName = clamp(division.name, 80) || 'Division';
  const fullName =
    clamp(profile.fullName || user.displayName || user.email?.split('@')[0] || 'Member', 120) || 'Member';
  const initials = clamp(profile.initials || getInitials(fullName), 4) || 'M';
  const path = `organizations/${orgId}/events/${eventId}/committee/${user.uid}`;
  const eventRef = doc(db, 'organizations', orgId, 'events', eventId);
  const memberRef = doc(db, 'organizations', orgId, 'events', eventId, 'committee', user.uid);

  try {
    const result = await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(memberRef);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data();
        const preservedRole: EventRole =
          existingData.eventRole === 'Event Leader'
            ? 'Event Leader'
            : existingData.eventRole === 'Event Division Coordinator'
            ? 'Event Division Coordinator'
            : 'Committee Member';
        tx.update(memberRef, {
          divisionId: divId,
          divisionName: divName,
          fullName,
          initials,
          updatedAt: serverTimestamp(),
        });
        return {
          isNew: false,
          member: {
            uid: user.uid,
            organizationId: orgId,
            eventId,
            divisionId: divId,
            divisionName: divName,
            fullName,
            initials,
            eventRole: preservedRole,
            joinedAt: tsToIso(existingData.joinedAt),
          } as EventCommitteeMember,
        };
      }

      const eventSnap = await tx.get(eventRef);
      const currentCount = eventSnap.exists() ? Math.max(0, Number(eventSnap.data().committeeCount ?? 0)) : 0;

      tx.set(memberRef, {
        uid: user.uid,
        organizationId: orgId,
        eventId,
        divisionId: divId,
        divisionName: divName,
        fullName,
        initials,
        eventRole: 'Committee Member',
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (eventSnap.exists()) {
        tx.update(eventRef, {
          committeeCount: currentCount + 1,
          updatedAt: serverTimestamp(),
        });
      }
      return {
        isNew: true,
        member: {
          uid: user.uid,
          organizationId: orgId,
          eventId,
          divisionId: divId,
          divisionName: divName,
          fullName,
          initials,
          eventRole: 'Committee Member',
          joinedAt: new Date().toISOString(),
        } as EventCommitteeMember,
      };
    });

    if (result.isNew) {
      emitOrgNotification(orgId, {
        category: 'event',
        action: 'joined',
        title: divName,
        detail: fullName,
        targetRoute: 'events',
        targetId: eventId,
        audienceScope: 'event',
        targetEventId: eventId,
      });
    }
    return result.member;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function leaveEventDivision(
  orgId: string,
  eventId: string,
  uid: string,
  entityTitle?: string,
): Promise<void> {
  const path = `organizations/${orgId}/events/${eventId}/committee/${uid}`;
  const eventRef = doc(db, 'organizations', orgId, 'events', eventId);
  const memberRef = doc(db, 'organizations', orgId, 'events', eventId, 'committee', uid);
  try {
    const removed = await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(memberRef);
      if (!existingSnap.exists()) return false;
      const eventSnap = await tx.get(eventRef);
      const currentCount = eventSnap.exists() ? Math.max(0, Number(eventSnap.data().committeeCount ?? 0)) : 0;
      tx.delete(memberRef);
      if (eventSnap.exists() && currentCount > 0) {
        tx.update(eventRef, {
          committeeCount: currentCount - 1,
          updatedAt: serverTimestamp(),
        });
      }
      return true;
    });
    if (removed) {
      emitOrgNotification(orgId, {
        category: 'event',
        action: 'left',
        title: clamp(entityTitle ?? '', 160) || 'Event',
        targetRoute: 'events',
        targetId: eventId,
        audienceScope: 'event',
        targetEventId: eventId,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function archiveEvent(
  orgId: string,
  eventId: string,
  archived: boolean,
  entityTitle?: string,
): Promise<void> {
  const path = `organizations/${orgId}/events/${eventId}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'events', eventId), {
      archivedAt: archived ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
    emitOrgNotification(orgId, {
      category: 'event',
      action: 'updated',
      title: clamp(entityTitle ?? '', 160) || 'Event',
      detail: archived ? 'Archived' : 'Restored',
      targetRoute: 'events',
      targetId: eventId,
      audienceScope: 'org',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteEvent(
  orgId: string,
  eventId: string,
  entityTitle?: string,
  dependencies?: EntityDependencies,
): Promise<void> {
  if (dependencies && dependencies.total > 0) {
    throw new Error(
      `Cannot permanently delete "${entityTitle || 'this event'}" because it still has ${dependencies.total} linked record(s). Archive it instead to preserve history.`,
    );
  }
  const path = `organizations/${orgId}/events/${eventId}`;
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'events', eventId));
    emitOrgNotification(orgId, {
      category: 'event',
      action: 'deleted',
      title: clamp(entityTitle ?? '', 160) || 'Event',
      targetRoute: 'events',
      audienceScope: 'org',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Announcement CRUD ---------- */
export async function createAnnouncement(
  orgId: string,
  user: User,
  profile: UserProfile,
  authorRole: OrganizationRole,
  input: { title: string; summary: string; audience: string; pinned: boolean },
): Promise<AnnouncementItem> {
  const id = makeId('ann');
  const path = `organizations/${orgId}/announcements/${id}`;
  try {
    await setDoc(doc(db, 'organizations', orgId, 'announcements', id), {
      id,
      organizationId: orgId,
      title: clamp(input.title, 160),
      summary: clamp(input.summary, 1200),
      authorUid: user.uid,
      authorName: clamp(profile.fullName, 120),
      authorRole: clamp(authorRole, 60),
      audience: clamp(input.audience || 'All Members', 80),
      pinned: Boolean(input.pinned),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    emitOrgNotification(orgId, {
      category: 'announcement',
      action: 'created',
      title: clamp(input.title, 160),
      detail: clamp(input.audience || 'All Members', 80),
      targetRoute: 'announcements',
      targetId: id,
      audienceScope: 'org',
    });
    return {
      id,
      organizationId: orgId,
      title: clamp(input.title, 160),
      summary: clamp(input.summary, 1200),
      authorUid: user.uid,
      authorName: clamp(profile.fullName, 120),
      authorRole,
      publishedAt: new Date().toISOString(),
      pinned: Boolean(input.pinned),
      audience: clamp(input.audience || 'All Members', 80),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAnnouncement(
  orgId: string,
  annId: string,
  input: { title: string; summary: string; audience: string; pinned: boolean },
): Promise<void> {
  const path = `organizations/${orgId}/announcements/${annId}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'announcements', annId), {
      title: clamp(input.title, 160),
      summary: clamp(input.summary, 1200),
      audience: clamp(input.audience || 'All Members', 80),
      pinned: Boolean(input.pinned),
      updatedAt: serverTimestamp(),
    });
    emitOrgNotification(orgId, {
      category: 'announcement',
      action: 'updated',
      title: clamp(input.title, 160),
      targetRoute: 'announcements',
      targetId: annId,
      audienceScope: 'org',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAnnouncement(orgId: string, annId: string): Promise<void> {
  const path = `organizations/${orgId}/announcements/${annId}`;
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'announcements', annId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Documents (Google Drive Replacement) ---------- */
interface UploadApiResponse {
  fileId: string;
  originalName: string;
  mimeType: string;
  fileType: string;
  sizeBytes: number;
  fileSize: string;
}

async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read the selected file from disk.'));
    reader.readAsDataURL(file);
  });
}

async function readApiError(response: Response, fallback: string): Promise<string> {
  const ct = response.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    if (body.error) return body.error;
  }
  return `${fallback} (HTTP ${response.status})`;
}

export async function uploadDocumentFile(
  orgId: string,
  user: User,
  profile: UserProfile,
  idToken: string,
  input: {
    file: File;
    title: string;
    description: string;
    folder: string;
    category: DocumentCategory;
    contextType: TaskContextType;
    contextName: string;
    divisionId?: string;
    programId?: string;
    eventId?: string;
    visibility: DocumentVisibility;
  },
): Promise<DocumentItem> {
  const docId = makeId('doc');
  const cleanDivisionId = input.divisionId && SAFE_ID_RE.test(input.divisionId) ? input.divisionId : undefined;
  const cleanProgramId = input.programId && SAFE_ID_RE.test(input.programId) ? input.programId : undefined;
  const cleanEventId = input.eventId && SAFE_ID_RE.test(input.eventId) ? input.eventId : undefined;

  const formData = new FormData();
  formData.append('orgId', orgId);
  formData.append('docId', docId);
  formData.append('file', input.file);

  let response: Response | null = null;
  let networkError: unknown = null;

  try {
    response = await fetch('/api/files/upload', {
      method: 'POST',
      credentials: 'include',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
      body: formData,
    });
  } catch (err) {
    networkError = err;
  }

  // Fallback for environments/proxies where multipart/form-data resets the stream
  if (!response && input.file.size <= 15 * 1024 * 1024) {
    try {
      const freshToken = await user.getIdToken(true);
      const contentBase64 = await fileToBase64(input.file);
      response = await fetch('/api/files/upload-json', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${freshToken}`,
        },
        body: JSON.stringify({
          orgId,
          docId,
          fileName: input.file.name,
          mimeType: input.file.type || 'application/octet-stream',
          contentBase64,
        }),
      });
    } catch (fallbackErr) {
      networkError = fallbackErr;
    }
  }

  if (!response) {
    const backendReachable = await fetch('/api/health', { credentials: 'include' })
      .then((r) => r.ok)
      .catch(() => false);
    if (!backendReachable) {
      throw new Error(
        'Upload backend is currently unreachable. Please refresh the page and ensure the app server is running.',
      );
    }
    throw new Error(
      networkError instanceof Error && networkError.message && networkError.message !== 'Failed to fetch'
        ? networkError.message
        : 'Upload connection was interrupted. Try a smaller file (under 15 MB) or reload and sign in again.',
    );
  }

  if (!response.ok) {
    throw new Error(await readApiError(response, 'Upload failed'));
  }

  const uploaded = (await response.json()) as UploadApiResponse;
  const path = `organizations/${orgId}/documents/${docId}`;
  const title = clamp(input.title || uploaded.originalName, 160);
  const folder = clamp(input.folder || 'General', 80);
  const description = clamp(input.description || '', 600);
  const contextName = clamp(input.contextName || 'Organization', 140);

  try {
    await setDoc(doc(db, 'organizations', orgId, 'documents', docId), {
      id: docId,
      organizationId: orgId,
      title,
      ...(description ? { description } : {}),
      folder,
      category: input.category,
      contextType: input.contextType,
      contextName,
      ...(cleanDivisionId ? { divisionId: cleanDivisionId } : {}),
      ...(cleanProgramId ? { programId: cleanProgramId } : {}),
      ...(cleanEventId ? { eventId: cleanEventId } : {}),
      visibility: input.visibility,
      fileId: uploaded.fileId,
      originalName: clamp(uploaded.originalName, 240),
      mimeType: clamp(uploaded.mimeType, 120),
      fileType: clamp(uploaded.fileType, 16),
      sizeBytes: uploaded.sizeBytes,
      fileSize: clamp(uploaded.fileSize, 32),
      uploadedByUid: user.uid,
      uploadedBy: clamp(profile.fullName, 120),
      updatedByUid: user.uid,
      version: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Bind server-side file metadata to the authoritative Firestore document ID.
    await fetch(`/api/files/${encodeURIComponent(uploaded.fileId)}/bind`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ orgId, docId }),
    }).catch(() => undefined);

    emitOrgNotification(orgId, {
      category: 'organization',
      action: 'created',
      title,
      detail: `${input.category} · ${folder}`,
      targetRoute: 'documents',
      targetId: docId,
      audienceScope:
        input.visibility === 'Private'
          ? 'direct'
          : input.visibility === 'Division' && cleanDivisionId
          ? 'division'
          : input.visibility === 'Committee Only' && cleanEventId
          ? 'event'
          : input.visibility === 'Coordinators & Core' && cleanDivisionId
          ? 'division'
          : input.visibility === 'Coordinators & Core'
          ? 'core'
          : 'org',
      targetDivisionId:
        input.visibility === 'Division' || input.visibility === 'Coordinators & Core'
          ? cleanDivisionId
          : undefined,
      targetEventId: input.visibility === 'Committee Only' ? cleanEventId : undefined,
      targetUids: input.visibility === 'Private' ? [user.uid] : undefined,
    });

    return {
      id: docId,
      organizationId: orgId,
      title,
      description,
      folder,
      category: input.category,
      contextType: input.contextType,
      contextName,
      divisionId: cleanDivisionId,
      programId: cleanProgramId,
      eventId: cleanEventId,
      visibility: input.visibility,
      fileId: uploaded.fileId,
      originalName: uploaded.originalName,
      mimeType: uploaded.mimeType,
      fileType: uploaded.fileType,
      sizeBytes: uploaded.sizeBytes,
      fileSize: uploaded.fileSize,
      uploadedByUid: user.uid,
      uploadedBy: clamp(profile.fullName, 120),
      updatedByUid: user.uid,
      version: 1,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    // Roll back orphaned file on server if Firestore write fails
    await fetch(
      `/api/files/${encodeURIComponent(uploaded.fileId)}?orgId=${encodeURIComponent(orgId)}`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: { Authorization: `Bearer ${idToken}` },
      },
    ).catch(() => undefined);
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchDocumentBlob(
  fileId: string,
  idToken: string,
  mode: 'download' | 'preview',
  orgId?: string,
  docId?: string,
): Promise<Blob> {
  const qs = new URLSearchParams({ mode });
  if (orgId) qs.set('orgId', orgId);
  if (docId) qs.set('docId', docId);
  const response = await fetch(
    `/api/files/${encodeURIComponent(fileId)}?${qs.toString()}`,
    {
      credentials: 'include',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    },
  );
  if (!response.ok) {
    throw new Error(await readApiError(response, 'Unable to fetch file'));
  }
  return response.blob();
}

export async function archiveDocument(
  orgId: string,
  docItem: DocumentItem,
  archived: boolean,
  actorUid: string,
): Promise<void> {
  const path = `organizations/${orgId}/documents/${docItem.id}`;
  const nextVersion = Math.max(1, (docItem.version ?? 1) + 1);
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'documents', docItem.id), {
      archivedAt: archived ? serverTimestamp() : null,
      version: nextVersion,
      updatedByUid: actorUid,
      updatedAt: serverTimestamp(),
    });
    emitOrgNotification(orgId, {
      category: 'organization',
      action: 'updated',
      title: clamp(docItem.title, 160),
      detail: archived ? 'Archived' : 'Restored',
      targetRoute: 'documents',
      targetId: docItem.id,
      audienceScope:
        docItem.visibility === 'Private'
          ? 'direct'
          : docItem.visibility === 'Division' && docItem.divisionId
          ? 'division'
          : docItem.visibility === 'Committee Only' && docItem.eventId
          ? 'event'
          : docItem.visibility === 'Coordinators & Core' && docItem.divisionId
          ? 'division'
          : docItem.visibility === 'Coordinators & Core'
          ? 'core'
          : 'org',
      targetDivisionId:
        docItem.visibility === 'Division' || docItem.visibility === 'Coordinators & Core'
          ? docItem.divisionId
          : undefined,
      targetEventId: docItem.visibility === 'Committee Only' ? docItem.eventId : undefined,
      targetUids: docItem.visibility === 'Private' ? [docItem.uploadedByUid] : undefined,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateDocumentMetadata(
  orgId: string,
  docItem: DocumentItem,
  updates: {
    title: string;
    description: string;
    folder: string;
    category: DocumentCategory;
    visibility?: DocumentVisibility;
    divisionId?: string;
    programId?: string;
    eventId?: string;
    canChangeScope?: boolean;
  },
  actorUid: string,
): Promise<DocumentItem> {
  const path = `organizations/${orgId}/documents/${docItem.id}`;
  const cleanTitle = clamp(updates.title || docItem.title, 160);
  const cleanDescription = clamp(updates.description || '', 600);
  const cleanFolder = clamp(updates.folder || 'General', 80);
  const nextVersion = Math.max(1, (docItem.version ?? 1) + 1);
  const canChangeScope = updates.canChangeScope !== false;

  const nextVisibility = canChangeScope && updates.visibility ? updates.visibility : docItem.visibility;
  const cleanDivisionId =
    updates.divisionId && SAFE_ID_RE.test(updates.divisionId) ? updates.divisionId : undefined;
  const cleanProgramId =
    updates.programId && SAFE_ID_RE.test(updates.programId) ? updates.programId : undefined;
  const cleanEventId =
    updates.eventId && SAFE_ID_RE.test(updates.eventId) ? updates.eventId : undefined;

  const payload: Record<string, unknown> = {
    title: cleanTitle,
    description: cleanDescription,
    folder: cleanFolder,
    category: updates.category,
    version: nextVersion,
    updatedByUid: actorUid,
    updatedAt: serverTimestamp(),
  };

  if (canChangeScope) {
    payload.visibility = nextVisibility;
    payload.divisionId = cleanDivisionId ? cleanDivisionId : deleteField();
    payload.programId = cleanProgramId ? cleanProgramId : deleteField();
    payload.eventId = cleanEventId ? cleanEventId : deleteField();
  }

  try {
    await updateDoc(doc(db, 'organizations', orgId, 'documents', docItem.id), payload);

    const effDivisionId = canChangeScope ? cleanDivisionId : docItem.divisionId;
    const effEventId = canChangeScope ? cleanEventId : docItem.eventId;

    emitOrgNotification(orgId, {
      category: 'organization',
      action: 'updated',
      title: cleanTitle,
      detail: `v${nextVersion} · ${updates.category}`,
      targetRoute: 'documents',
      targetId: docItem.id,
      audienceScope:
        nextVisibility === 'Private'
          ? 'direct'
          : nextVisibility === 'Division' && effDivisionId
          ? 'division'
          : nextVisibility === 'Committee Only' && effEventId
          ? 'event'
          : nextVisibility === 'Coordinators & Core' && effDivisionId
          ? 'division'
          : nextVisibility === 'Coordinators & Core'
          ? 'core'
          : 'org',
      targetDivisionId:
        nextVisibility === 'Division' || nextVisibility === 'Coordinators & Core'
          ? effDivisionId
          : undefined,
      targetEventId: nextVisibility === 'Committee Only' ? effEventId : undefined,
      targetUids: nextVisibility === 'Private' ? [docItem.uploadedByUid] : undefined,
    });

    return {
      ...docItem,
      title: cleanTitle,
      description: cleanDescription,
      folder: cleanFolder,
      category: updates.category,
      visibility: nextVisibility,
      divisionId: canChangeScope ? cleanDivisionId : docItem.divisionId,
      programId: canChangeScope ? cleanProgramId : docItem.programId,
      eventId: canChangeScope ? cleanEventId : docItem.eventId,
      version: nextVersion,
      updatedByUid: actorUid,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDocument(
  orgId: string,
  docItem: DocumentItem,
  idToken: string,
): Promise<void> {
  const path = `organizations/${orgId}/documents/${docItem.id}`;
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'documents', docItem.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  if (docItem.fileId) {
    await fetch(
      `/api/files/${encodeURIComponent(docItem.fileId)}?orgId=${encodeURIComponent(orgId)}`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      },
    ).catch(() => undefined);
  }
  emitOrgNotification(orgId, {
    category: 'organization',
    action: 'deleted',
    title: clamp(docItem.title, 160),
    targetRoute: 'documents',
    audienceScope: 'org',
  });
}

/* ---------- Role History Audit Log (Append-Only) ---------- */
export async function appendRoleHistoryEntry(
  orgId: string,
  entry: {
    targetUid: string;
    targetName: string;
    scope: RoleHistoryScope;
    scopeId?: string;
    scopeName?: string;
    previousRole: string;
    newRole: string;
    note?: string;
    actorUid: string;
    actorName: string;
  },
): Promise<RoleHistoryEntry | null> {
  if (!SAFE_ID_RE.test(orgId) || !SAFE_ID_RE.test(entry.targetUid) || !SAFE_ID_RE.test(entry.actorUid)) {
    return null;
  }
  const entryId = makeId('rh');
  const cleanScopeId = entry.scopeId && SAFE_ID_RE.test(entry.scopeId) ? entry.scopeId : undefined;
  const cleanScopeName = entry.scopeName ? clamp(entry.scopeName, 120) : undefined;
  const cleanNote = entry.note ? clamp(entry.note, 240) : undefined;
  const payload = {
    id: entryId,
    organizationId: orgId,
    targetUid: entry.targetUid,
    targetName: clamp(entry.targetName || 'Member', 120) || 'Member',
    scope: entry.scope,
    ...(cleanScopeId ? { scopeId: cleanScopeId } : {}),
    ...(cleanScopeName ? { scopeName: cleanScopeName } : {}),
    previousRole: clamp(entry.previousRole || 'None', 80) || 'None',
    newRole: clamp(entry.newRole || 'None', 80) || 'None',
    ...(cleanNote ? { note: cleanNote } : {}),
    actorUid: entry.actorUid,
    actorName: clamp(entry.actorName || 'Admin', 120) || 'Admin',
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'organizations', orgId, 'roleHistory', entryId), payload);
    return {
      id: entryId,
      organizationId: orgId,
      targetUid: entry.targetUid,
      targetName: payload.targetName,
      scope: entry.scope,
      scopeId: cleanScopeId,
      scopeName: cleanScopeName,
      previousRole: payload.previousRole,
      newRole: payload.newRole,
      note: cleanNote,
      actorUid: entry.actorUid,
      actorName: payload.actorName,
      createdAt: new Date().toISOString(),
    };
  } catch {
    // Non-fatal: e.g., caller is non-core Division Coordinator or offline
    return null;
  }
}

export async function loadRoleHistory(
  orgId: string,
  currentUid: string,
  currentRole: OrganizationRole,
): Promise<RoleHistoryEntry[]> {
  try {
    const colRef = collection(db, 'organizations', orgId, 'roleHistory');
    const q = isCoreOfficerRole(currentRole)
      ? query(colRef, orderBy('createdAt', 'desc'), limit(50))
      : query(colRef, where('targetUid', '==', currentUid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const r = d.data();
        return {
          id: d.id,
          organizationId: orgId,
          targetUid: String(r.targetUid ?? ''),
          targetName: String(r.targetName ?? 'Member'),
          scope: (r.scope as RoleHistoryScope) ?? 'organization',
          scopeId: typeof r.scopeId === 'string' && r.scopeId ? r.scopeId : undefined,
          scopeName: typeof r.scopeName === 'string' && r.scopeName ? r.scopeName : undefined,
          previousRole: String(r.previousRole ?? ''),
          newRole: String(r.newRole ?? ''),
          note: typeof r.note === 'string' && r.note ? r.note : undefined,
          actorUid: String(r.actorUid ?? ''),
          actorName: String(r.actorName ?? 'Admin'),
          createdAt: tsToIso(r.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

/* ---------- Member & Org Settings ---------- */
export async function updateMemberRole(
  orgId: string,
  memberUid: string,
  nextRole: OrganizationRole,
  memberName?: string,
  audit?: { previousRole?: string; actorUid: string; actorName: string },
): Promise<RoleHistoryEntry | null> {
  const path = `organizations/${orgId}/members/${memberUid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'organizations', orgId, 'members', memberUid), {
      organizationRole: nextRole,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', memberUid, 'memberships', orgId), {
      role: nextRole,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    const historyEntry = audit
      ? await appendRoleHistoryEntry(orgId, {
          targetUid: memberUid,
          targetName: memberName || 'Member',
          scope: 'organization',
          previousRole: audit.previousRole || 'Unknown',
          newRole: nextRole,
          actorUid: audit.actorUid,
          actorName: audit.actorName,
        })
      : null;

    emitOrgNotification(orgId, {
      category: 'member',
      action: 'updated',
      title: clamp(memberName ?? '', 120) || 'Member Role',
      detail: nextRole,
      targetRoute: 'members',
      audienceScope: 'direct',
      targetUids: [memberUid],
    });
    return historyEntry;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMemberStatus(
  orgId: string,
  memberUid: string,
  nextStatus: 'Active' | 'Inactive',
  memberName: string,
  previousStatus: string,
  actorInfo?: { uid: string; name: string },
): Promise<RoleHistoryEntry | null> {
  const path = `organizations/${orgId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'members', memberUid), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    const historyEntry = actorInfo
      ? await appendRoleHistoryEntry(orgId, {
          targetUid: memberUid,
          targetName: memberName,
          scope: 'membership_status',
          previousRole: previousStatus,
          newRole: nextStatus,
          actorUid: actorInfo.uid,
          actorName: actorInfo.name,
        })
      : null;
    emitOrgNotification(orgId, {
      category: 'member',
      action: 'status_changed',
      title: clamp(memberName, 120) || 'Member',
      detail: nextStatus,
      targetRoute: 'members',
      audienceScope: 'direct',
      targetUids: [memberUid],
    });
    return historyEntry;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reassignMemberDivision(
  orgId: string,
  memberUid: string,
  fromDivisionId: string | null,
  toDivisionId: string,
  toDivisionName: string,
  memberInfo: { fullName: string; initials: string },
  audit?: { fromDivisionName?: string; actorUid: string; actorName: string },
): Promise<RoleHistoryEntry | null> {
  const path = `organizations/${orgId}/members/${memberUid}`;
  try {
    await runTransaction(db, async (tx) => {
      const orgMemberRef = doc(db, 'organizations', orgId, 'members', memberUid);
      const fromDivRef =
        fromDivisionId && fromDivisionId !== toDivisionId && SAFE_ID_RE.test(fromDivisionId)
          ? doc(db, 'organizations', orgId, 'divisions', fromDivisionId)
          : null;
      const fromMemberRef =
        fromDivisionId && fromDivisionId !== toDivisionId && SAFE_ID_RE.test(fromDivisionId)
          ? doc(db, 'organizations', orgId, 'divisions', fromDivisionId, 'members', memberUid)
          : null;
      const toDivRef = doc(db, 'organizations', orgId, 'divisions', toDivisionId);
      const toMemberRef = doc(db, 'organizations', orgId, 'divisions', toDivisionId, 'members', memberUid);

      const [fromDivSnap, fromMemberSnap, toDivSnap, toMemberSnap] = await Promise.all([
        fromDivRef ? tx.get(fromDivRef) : Promise.resolve(null),
        fromMemberRef ? tx.get(fromMemberRef) : Promise.resolve(null),
        tx.get(toDivRef),
        tx.get(toMemberRef),
      ]);

      tx.update(orgMemberRef, {
        divisionName: clamp(toDivisionName, 80),
        updatedAt: serverTimestamp(),
      });

      if (fromMemberRef && fromMemberSnap?.exists()) {
        tx.delete(fromMemberRef);
        if (fromDivRef && fromDivSnap?.exists()) {
          const prevCount = Math.max(0, Number(fromDivSnap.data().memberCount ?? 0));
          tx.update(fromDivRef, {
            memberCount: Math.max(0, prevCount - 1),
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (!toMemberSnap.exists()) {
        tx.set(toMemberRef, {
          uid: memberUid,
          organizationId: orgId,
          divisionId: toDivisionId,
          fullName: clamp(memberInfo.fullName, 120) || 'Member',
          initials: clamp(memberInfo.initials, 4) || 'M',
          divisionRole: 'Division Member',
          joinedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (toDivSnap.exists()) {
          const nextCount = Math.max(0, Number(toDivSnap.data().memberCount ?? 0));
          tx.update(toDivRef, {
            memberCount: nextCount + 1,
            updatedAt: serverTimestamp(),
          });
        }
      }
    });

    const historyEntry = audit
      ? await appendRoleHistoryEntry(orgId, {
          targetUid: memberUid,
          targetName: memberInfo.fullName,
          scope: 'division',
          scopeId: toDivisionId,
          scopeName: toDivisionName,
          previousRole: audit.fromDivisionName || 'Unassigned',
          newRole: `Member · ${toDivisionName}`,
          actorUid: audit.actorUid,
          actorName: audit.actorName,
        })
      : null;

    emitOrgNotification(orgId, {
      category: 'member',
      action: 'updated',
      title: clamp(memberInfo.fullName, 120) || 'Member',
      detail: clamp(toDivisionName, 80),
      targetRoute: 'divisions',
      targetId: toDivisionId,
      audienceScope: 'direct',
      targetUids: [memberUid],
    });
    return historyEntry;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeOrgMember(
  orgId: string,
  memberUid: string,
  memberName: string,
  divisionIds: string[] = [],
  eventIds: string[] = [],
  actorInfo?: { uid: string; name: string; previousRole?: string },
): Promise<void> {
  const path = `organizations/${orgId}/members/${memberUid}`;
  try {
    const uniqueDivIds = Array.from(new Set(divisionIds.filter((id) => SAFE_ID_RE.test(id))));
    for (const divId of uniqueDivIds) {
      await removeDivisionMember(orgId, divId, memberUid).catch(() => undefined);
    }
    const uniqueEvtIds = Array.from(new Set(eventIds.filter((id) => SAFE_ID_RE.test(id))));
    for (const evtId of uniqueEvtIds) {
      await runTransaction(db, async (tx) => {
        const cmRef = doc(db, 'organizations', orgId, 'events', evtId, 'committee', memberUid);
        const evtRef = doc(db, 'organizations', orgId, 'events', evtId);
        const [cmSnap, evtSnap] = await Promise.all([tx.get(cmRef), tx.get(evtRef)]);
        if (!cmSnap.exists()) return;
        tx.delete(cmRef);
        if (evtSnap.exists()) {
          const prevCount = Math.max(0, Number(evtSnap.data().committeeCount ?? 0));
          tx.update(evtRef, {
            committeeCount: Math.max(0, prevCount - 1),
            updatedAt: serverTimestamp(),
          });
        }
      }).catch(() => undefined);
    }
    // IMPORTANT: Only removes org membership pointer & org member record; NEVER deletes Firebase Auth or /users/{uid}.
    const batch = writeBatch(db);
    batch.delete(doc(db, 'organizations', orgId, 'members', memberUid));
    batch.delete(doc(db, 'users', memberUid, 'memberships', orgId));
    await batch.commit();

    if (actorInfo) {
      await appendRoleHistoryEntry(orgId, {
        targetUid: memberUid,
        targetName: memberName,
        scope: 'membership_status',
        previousRole: actorInfo.previousRole || 'Active Member',
        newRole: 'Removed from organization',
        actorUid: actorInfo.uid,
        actorName: actorInfo.name,
      });
    }

    emitOrgNotification(orgId, {
      category: 'member',
      action: 'deleted',
      title: clamp(memberName, 120) || 'Member',
      detail: 'Removed from organization',
      targetRoute: 'members',
      audienceScope: 'core',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateOrganizationSettings(
  orgId: string,
  updates: {
    name: string;
    shortName?: string;
    type?: string;
    period: string;
    description: string;
    contactEmail: string;
    accentTone?: 'violet' | 'pink' | 'mint';
  },
  syncOptions?: { ownerUid?: string; inviteCode?: string },
): Promise<void> {
  const path = `organizations/${orgId}`;
  const cleanName = clamp(updates.name, 120);
  const cleanPeriod = clamp(updates.period, 40);
  const cleanShortName = updates.shortName ? clamp(updates.shortName, 20) : undefined;
  const cleanType = updates.type ? clamp(updates.type, 60) : undefined;
  const cleanTone =
    updates.accentTone === 'pink' || updates.accentTone === 'mint' || updates.accentTone === 'violet'
      ? updates.accentTone
      : undefined;
  try {
    const batch = writeBatch(db);
    const orgPayload: Record<string, unknown> = {
      name: cleanName,
      period: cleanPeriod,
      description: clamp(updates.description, 600),
      contactEmail: clamp(updates.contactEmail, 200),
      updatedAt: serverTimestamp(),
    };
    if (cleanShortName) orgPayload.shortName = cleanShortName;
    if (cleanType) orgPayload.type = cleanType;
    if (cleanTone) orgPayload.accentTone = cleanTone;
    batch.update(doc(db, 'organizations', orgId), orgPayload);

    if (syncOptions?.ownerUid && SAFE_ID_RE.test(syncOptions.ownerUid)) {
      const memPayload: Record<string, unknown> = {
        orgName: cleanName,
        period: cleanPeriod,
        updatedAt: serverTimestamp(),
      };
      if (cleanShortName) memPayload.shortName = cleanShortName;
      if (cleanTone) memPayload.accentTone = cleanTone;
      batch.update(doc(db, 'users', syncOptions.ownerUid, 'memberships', orgId), memPayload);
    }
    if (syncOptions?.inviteCode && SAFE_ID_RE.test(syncOptions.inviteCode)) {
      batch.update(doc(db, 'orgInvites', syncOptions.inviteCode), {
        orgName: cleanName,
        period: cleanPeriod,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    emitOrgNotification(orgId, {
      category: 'organization',
      action: 'updated',
      title: cleanName,
      detail: cleanPeriod,
      targetRoute: 'settings',
      audienceScope: 'org',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function transferOrganizationOwnership(
  orgId: string,
  currentOwner: { uid: string; fullName: string },
  targetMember: OrganizationMember,
): Promise<void> {
  const path = `organizations/${orgId}`;
  if (targetMember.id === currentOwner.uid) {
    throw new Error('Cannot transfer ownership to yourself.');
  }
  if (targetMember.status !== 'Active') {
    throw new Error('Ownership can only be transferred to an active member.');
  }
  try {
    const batch = writeBatch(db);
    // Outgoing owner is still isOrgOwner(orgId) during pre-commit rule evaluation
    batch.update(doc(db, 'organizations', orgId), {
      ownerUid: targetMember.id,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'organizations', orgId, 'members', targetMember.id), {
      organizationRole: 'Organization Owner',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', targetMember.id, 'memberships', orgId), {
      role: 'Organization Owner',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'organizations', orgId, 'members', currentOwner.uid), {
      organizationRole: 'Vice Chair',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', currentOwner.uid, 'memberships', orgId), {
      role: 'Vice Chair',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    // Best-effort audit & notification (note: outgoing owner is now Vice Chair, which is still Core Officer)
    await appendRoleHistoryEntry(orgId, {
      targetUid: targetMember.id,
      targetName: targetMember.fullName,
      scope: 'ownership',
      previousRole: targetMember.organizationRole,
      newRole: 'Organization Owner',
      note: `Transferred from ${currentOwner.fullName}`,
      actorUid: currentOwner.uid,
      actorName: currentOwner.fullName,
    });
    emitOrgNotification(orgId, {
      category: 'organization',
      action: 'updated',
      title: 'Ownership Transferred',
      detail: `${targetMember.fullName} is now Organization Owner`,
      targetRoute: 'settings',
      audienceScope: 'org',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOrganizationWorkspace(
  orgId: string,
  options: { inviteCode?: string; ownerUid?: string } = {},
): Promise<void> {
  const path = `organizations/${orgId}`;
  try {
    if (options.inviteCode && SAFE_ID_RE.test(options.inviteCode)) {
      await deleteDoc(doc(db, 'orgInvites', options.inviteCode)).catch(() => undefined);
    }
    if (options.ownerUid && SAFE_ID_RE.test(options.ownerUid)) {
      await deleteDoc(doc(db, 'users', options.ownerUid, 'memberships', orgId)).catch(() => undefined);
    }
    await deleteDoc(doc(db, 'organizations', orgId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Customizable Code-Gated Divisions ---------- */
function normalizeDivisionCode(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

export async function createDivision(
  orgId: string,
  user: User,
  profile: UserProfile,
  input: {
    name: string;
    description: string;
    coordinatorName: string;
    accentTone: AccentTone;
    joinCode?: string;
  },
): Promise<{ division: Division; joinCode: string }> {
  const divId = makeId('div');
  const name = clamp(input.name, 80);
  if (!name) throw new Error('Division name is required.');
  const description = clamp(input.description || '', 400);
  const coordinatorName = clamp(input.coordinatorName || profile.fullName || 'Coordinator', 120) || 'Coordinator';
  const rawCode = input.joinCode ? normalizeDivisionCode(input.joinCode) : makeInviteCode().slice(0, 8);
  if (!DIVISION_CODE_RE.test(rawCode)) {
    throw new Error('Verification code must be 4-32 characters (letters, numbers, hyphen, or underscore).');
  }

  // Ensure code is not already claimed by another division in this org
  try {
    const existingInvite = await getDoc(doc(db, 'organizations', orgId, 'divisionInvites', rawCode));
    if (existingInvite.exists()) {
      throw new Error('That verification code is already used by another division. Choose a different code.');
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('already used')) throw error;
    handleFirestoreError(error, OperationType.GET, `organizations/${orgId}/divisionInvites/${rawCode}`);
  }

  const memberFullName = clamp(profile.fullName || user.displayName || 'Coordinator', 120) || 'Coordinator';
  const memberInitials = clamp(profile.initials || getInitials(memberFullName), 4) || 'CO';

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'organizations', orgId, 'divisions', divId), {
      id: divId,
      organizationId: orgId,
      name,
      description,
      coordinatorName,
      accentTone: input.accentTone,
      memberCount: 1,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'organizations', orgId, 'divisions', divId, 'private', 'config'), {
      divisionId: divId,
      organizationId: orgId,
      joinCode: rawCode,
      active: true,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'organizations', orgId, 'divisionInvites', rawCode), {
      code: rawCode,
      organizationId: orgId,
      divisionId: divId,
      divisionName: name,
      active: true,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'organizations', orgId, 'divisions', divId, 'members', user.uid), {
      uid: user.uid,
      organizationId: orgId,
      divisionId: divId,
      fullName: memberFullName,
      initials: memberInitials,
      divisionRole: 'Division Coordinator',
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    emitOrgNotification(orgId, {
      category: 'division',
      action: 'created',
      title: name,
      detail: coordinatorName,
      targetRoute: 'divisions',
      targetId: divId,
      audienceScope: 'org',
    });

    return {
      division: {
        id: divId,
        organizationId: orgId,
        name,
        description,
        coordinatorName,
        accentTone: input.accentTone,
        memberCount: 1,
        completedTasks: 0,
        totalTasks: 0,
        createdBy: user.uid,
        isCurrentUserMember: true,
        currentUserDivisionRole: 'Division Coordinator',
      },
      joinCode: rawCode,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organizations/${orgId}/divisions/${divId}`);
  }
}

export async function updateDivision(
  orgId: string,
  divisionId: string,
  updates: {
    name: string;
    description: string;
    coordinatorUid?: string;
    coordinatorName: string;
    accentTone: AccentTone;
  },
  currentJoinCode?: string,
): Promise<void> {
  const path = `organizations/${orgId}/divisions/${divisionId}`;
  const cleanName = clamp(updates.name, 80);
  const cleanCoordUid = updates.coordinatorUid && SAFE_ID_RE.test(updates.coordinatorUid) ? updates.coordinatorUid : undefined;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'organizations', orgId, 'divisions', divisionId), {
      name: cleanName,
      description: clamp(updates.description || '', 400),
      ...(cleanCoordUid ? { coordinatorUid: cleanCoordUid } : {}),
      coordinatorName: clamp(updates.coordinatorName || 'Coordinator', 120),
      accentTone: updates.accentTone,
      updatedAt: serverTimestamp(),
    });
    if (currentJoinCode && DIVISION_CODE_RE.test(currentJoinCode)) {
      batch.update(doc(db, 'organizations', orgId, 'divisionInvites', currentJoinCode), {
        divisionName: cleanName,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    emitOrgNotification(orgId, {
      category: 'division',
      action: 'updated',
      title: cleanName,
      targetRoute: 'divisions',
      targetId: divisionId,
      audienceScope: 'org',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function archiveDivision(
  orgId: string,
  divisionId: string,
  archived: boolean,
  entityTitle?: string,
): Promise<void> {
  const path = `organizations/${orgId}/divisions/${divisionId}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'divisions', divisionId), {
      archivedAt: archived ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
    emitOrgNotification(orgId, {
      category: 'division',
      action: 'updated',
      title: clamp(entityTitle ?? '', 160) || 'Division',
      detail: archived ? 'Archived' : 'Restored',
      targetRoute: 'divisions',
      targetId: divisionId,
      audienceScope: 'org',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDivision(
  orgId: string,
  divisionId: string,
  currentJoinCode?: string,
  entityTitle?: string,
  dependencies?: EntityDependencies,
): Promise<void> {
  if (dependencies && dependencies.total > 0) {
    throw new Error(
      `Cannot permanently delete "${entityTitle || 'this division'}" because it still has ${dependencies.total} linked record(s). Archive it instead to preserve history.`,
    );
  }
  const path = `organizations/${orgId}/divisions/${divisionId}`;
  try {
    const batch = writeBatch(db);
    if (currentJoinCode && DIVISION_CODE_RE.test(currentJoinCode)) {
      batch.delete(doc(db, 'organizations', orgId, 'divisionInvites', currentJoinCode));
    }
    batch.delete(doc(db, 'organizations', orgId, 'divisions', divisionId, 'private', 'config'));
    batch.delete(doc(db, 'organizations', orgId, 'divisions', divisionId));
    await batch.commit();
    emitOrgNotification(orgId, {
      category: 'division',
      action: 'deleted',
      title: clamp(entityTitle ?? '', 160) || 'Division',
      targetRoute: 'divisions',
      audienceScope: 'org',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getDivisionConfig(
  orgId: string,
  divisionId: string,
): Promise<DivisionPrivateConfig | null> {
  const path = `organizations/${orgId}/divisions/${divisionId}/private/config`;
  try {
    const snap = await getDoc(doc(db, 'organizations', orgId, 'divisions', divisionId, 'private', 'config'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      divisionId: String(data.divisionId ?? divisionId),
      organizationId: String(data.organizationId ?? orgId),
      joinCode: String(data.joinCode ?? ''),
      active: Boolean(data.active),
      updatedBy: String(data.updatedBy ?? ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function setOrRotateDivisionCode(
  orgId: string,
  division: Division,
  user: User,
  options: { customCode?: string; previousCode?: string },
): Promise<string> {
  const nextCode = options.customCode
    ? normalizeDivisionCode(options.customCode)
    : makeInviteCode().slice(0, 8);
  if (!DIVISION_CODE_RE.test(nextCode)) {
    throw new Error('Verification code must be 4-32 characters (letters, numbers, hyphen, or underscore).');
  }

  // Ensure the new code isn't already bound to a different division
  try {
    const existingInvite = await getDoc(doc(db, 'organizations', orgId, 'divisionInvites', nextCode));
    if (existingInvite.exists() && existingInvite.data().divisionId !== division.id) {
      throw new Error('That verification code is already used by another division.');
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('already used')) throw error;
    handleFirestoreError(error, OperationType.GET, `organizations/${orgId}/divisionInvites/${nextCode}`);
  }

  const configPath = `organizations/${orgId}/divisions/${division.id}/private/config`;
  try {
    const batch = writeBatch(db);
    if (
      options.previousCode &&
      options.previousCode !== nextCode &&
      DIVISION_CODE_RE.test(options.previousCode)
    ) {
      batch.delete(doc(db, 'organizations', orgId, 'divisionInvites', options.previousCode));
    }
    batch.set(doc(db, 'organizations', orgId, 'divisionInvites', nextCode), {
      code: nextCode,
      organizationId: orgId,
      divisionId: division.id,
      divisionName: clamp(division.name, 80),
      active: true,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'organizations', orgId, 'divisions', division.id, 'private', 'config'), {
      divisionId: division.id,
      organizationId: orgId,
      joinCode: nextCode,
      active: true,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return nextCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, configPath);
  }
}

export async function joinDivisionByCode(
  orgId: string,
  divisionId: string,
  user: User,
  profile: UserProfile,
  rawCode: string,
): Promise<DivisionMember> {
  const code = normalizeDivisionCode(rawCode);
  if (!DIVISION_CODE_RE.test(code)) {
    throw new Error('Enter a valid verification code (4-32 letters, numbers, hyphen, or underscore).');
  }

  let inviteSnap;
  try {
    inviteSnap = await getDoc(doc(db, 'organizations', orgId, 'divisionInvites', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `organizations/${orgId}/divisionInvites/${code}`);
  }

  if (!inviteSnap.exists()) {
    throw new Error('Verification code not found for this organization.');
  }
  const inviteData = inviteSnap.data();
  if (!inviteData.active) {
    throw new Error('This verification code is inactive. Ask your division coordinator for the latest code.');
  }
  if (String(inviteData.divisionId) !== divisionId) {
    throw new Error('That code belongs to a different division. Double-check the code for this division.');
  }

  const memberFullName =
    clamp(profile.fullName || user.displayName || user.email?.split('@')[0] || 'Member', 120) || 'Member';
  const memberInitials = clamp(profile.initials || getInitials(memberFullName), 4) || 'M';
  const path = `organizations/${orgId}/divisions/${divisionId}/members/${user.uid}`;

  const divRef = doc(db, 'organizations', orgId, 'divisions', divisionId);
  const memberRef = doc(db, 'organizations', orgId, 'divisions', divisionId, 'members', user.uid);

  try {
    const result = await runTransaction(db, async (tx) => {
      const existingMemberSnap = await tx.get(memberRef);
      if (existingMemberSnap.exists()) {
        const m = existingMemberSnap.data();
        return {
          isNew: false,
          member: {
            uid: user.uid,
            organizationId: orgId,
            divisionId,
            fullName: String(m.fullName ?? memberFullName),
            initials: String(m.initials ?? memberInitials),
            divisionRole:
              m.divisionRole === 'Division Coordinator' ? 'Division Coordinator' : 'Division Member',
            joinedAt: tsToIso(m.joinedAt),
          } as DivisionMember,
        };
      }

      const divSnap = await tx.get(divRef);
      const currentCount = divSnap.exists() ? Math.max(0, Number(divSnap.data().memberCount ?? 0)) : 0;

      tx.set(memberRef, {
        uid: user.uid,
        organizationId: orgId,
        divisionId,
        fullName: memberFullName,
        initials: memberInitials,
        divisionRole: 'Division Member',
        joinCode: code,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (divSnap.exists()) {
        tx.update(divRef, {
          memberCount: currentCount + 1,
          updatedAt: serverTimestamp(),
        });
      }
      return {
        isNew: true,
        member: {
          uid: user.uid,
          organizationId: orgId,
          divisionId,
          fullName: memberFullName,
          initials: memberInitials,
          divisionRole: 'Division Member',
          joinedAt: new Date().toISOString(),
        } as DivisionMember,
      };
    });

    if (result.isNew) {
      emitOrgNotification(orgId, {
        category: 'division',
        action: 'joined',
        title: String(inviteData.divisionName ?? 'Division'),
        detail: memberFullName,
        targetRoute: 'divisions',
        targetId: divisionId,
        audienceScope: 'division',
        targetDivisionId: divisionId,
      });
    }
    return result.member;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function leaveDivision(
  orgId: string,
  divisionId: string,
  userUid: string,
): Promise<void> {
  const path = `organizations/${orgId}/divisions/${divisionId}/members/${userUid}`;
  const divRef = doc(db, 'organizations', orgId, 'divisions', divisionId);
  const memberRef = doc(db, 'organizations', orgId, 'divisions', divisionId, 'members', userUid);
  try {
    await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(memberRef);
      if (!existingSnap.exists()) return;
      const divSnap = await tx.get(divRef);
      const currentCount = divSnap.exists() ? Math.max(0, Number(divSnap.data().memberCount ?? 0)) : 0;
      tx.delete(memberRef);
      if (divSnap.exists() && currentCount > 0) {
        tx.update(divRef, {
          memberCount: currentCount - 1,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function removeDivisionMember(
  orgId: string,
  divisionId: string,
  memberUid: string,
): Promise<void> {
  const path = `organizations/${orgId}/divisions/${divisionId}/members/${memberUid}`;
  const divRef = doc(db, 'organizations', orgId, 'divisions', divisionId);
  const memberRef = doc(db, 'organizations', orgId, 'divisions', divisionId, 'members', memberUid);
  try {
    const removedName = await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(memberRef);
      if (!existingSnap.exists()) return null;
      const name = String(existingSnap.data().fullName ?? 'Member');
      const divSnap = await tx.get(divRef);
      const currentCount = divSnap.exists() ? Math.max(0, Number(divSnap.data().memberCount ?? 0)) : 0;
      tx.delete(memberRef);
      if (divSnap.exists() && currentCount > 0) {
        tx.update(divRef, {
          memberCount: currentCount - 1,
          updatedAt: serverTimestamp(),
        });
      }
      return name;
    });
    if (removedName) {
      emitOrgNotification(orgId, {
        category: 'division',
        action: 'left',
        title: removedName,
        targetRoute: 'divisions',
        targetId: divisionId,
        audienceScope: 'division',
        targetDivisionId: divisionId,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addMemberToDivision(
  orgId: string,
  divisionId: string,
  member: Pick<OrganizationMember, 'id' | 'fullName' | 'initials'>,
  divisionRole: DivisionRole = 'Division Member',
  actorInfo?: { uid: string; name: string },
  divisionName?: string,
): Promise<{ added: boolean; memberCount: number }> {
  const path = `organizations/${orgId}/divisions/${divisionId}/members/${member.id}`;
  const divRef = doc(db, 'organizations', orgId, 'divisions', divisionId);
  const memberRef = doc(db, 'organizations', orgId, 'divisions', divisionId, 'members', member.id);
  try {
    const result = await runTransaction(db, async (tx) => {
      const [divSnap, existingSnap] = await Promise.all([tx.get(divRef), tx.get(memberRef)]);
      const currentCount = divSnap.exists() ? Math.max(0, Number(divSnap.data().memberCount ?? 0)) : 0;
      if (existingSnap.exists()) {
        return { added: false, memberCount: currentCount };
      }
      tx.set(memberRef, {
        uid: member.id,
        organizationId: orgId,
        divisionId,
        fullName: clamp(member.fullName, 120) || 'Member',
        initials: clamp(member.initials, 4) || 'M',
        divisionRole,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const nextCount = currentCount + 1;
      if (divSnap.exists()) {
        tx.update(divRef, {
          memberCount: nextCount,
          updatedAt: serverTimestamp(),
        });
      }
      return { added: true, memberCount: nextCount };
    });

    if (result.added) {
      if (actorInfo) {
        await appendRoleHistoryEntry(orgId, {
          targetUid: member.id,
          targetName: member.fullName,
          scope: 'division',
          scopeId: divisionId,
          scopeName: divisionName,
          previousRole: 'Not a member',
          newRole: divisionRole,
          actorUid: actorInfo.uid,
          actorName: actorInfo.name,
        });
      }
      emitOrgNotification(orgId, {
        category: 'division',
        action: 'joined',
        title: clamp(member.fullName, 120) || 'Member',
        detail: divisionName,
        targetRoute: 'divisions',
        targetId: divisionId,
        audienceScope: 'division',
        targetDivisionId: divisionId,
      });
    }
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function assignDivisionHead(
  orgId: string,
  division: Pick<Division, 'id' | 'name' | 'coordinatorUid' | 'coordinatorName'>,
  newHeadMember: Pick<OrganizationMember, 'id' | 'fullName' | 'initials'>,
  existingMembers: DivisionMember[],
  actorInfo?: { uid: string; name: string },
): Promise<{ demotedUids: string[]; addedNewMember: boolean; memberCountDelta: number }> {
  const path = `organizations/${orgId}/divisions/${division.id}`;
  const divRef = doc(db, 'organizations', orgId, 'divisions', division.id);
  const targetMemberRef = doc(db, 'organizations', orgId, 'divisions', division.id, 'members', newHeadMember.id);
  const previousHeadUids = existingMembers
    .filter((m) => m.divisionRole === 'Division Coordinator' && m.uid !== newHeadMember.id)
    .map((m) => m.uid);
  const alreadyInDivision = existingMembers.some((m) => m.uid === newHeadMember.id);

  try {
    const outcome = await runTransaction(db, async (tx) => {
      const [divSnap, targetSnap] = await Promise.all([tx.get(divRef), tx.get(targetMemberRef)]);
      const prevMemberSnaps = await Promise.all(
        previousHeadUids.map((uid) =>
          tx.get(doc(db, 'organizations', orgId, 'divisions', division.id, 'members', uid)),
        ),
      );

      const currentCount = divSnap.exists() ? Math.max(0, Number(divSnap.data().memberCount ?? 0)) : 0;
      const addedNewMember = !targetSnap.exists();
      const demotedUids: string[] = [];

      // Strictly ONE primary division head: demote all previous coordinators
      prevMemberSnaps.forEach((snap, idx) => {
        if (snap.exists()) {
          const prevUid = previousHeadUids[idx];
          demotedUids.push(prevUid);
          tx.update(snap.ref, {
            divisionRole: 'Division Member',
            updatedAt: serverTimestamp(),
          });
        }
      });

      if (targetSnap.exists()) {
        tx.update(targetMemberRef, {
          divisionRole: 'Division Coordinator',
          fullName: clamp(newHeadMember.fullName, 120) || 'Coordinator',
          initials: clamp(newHeadMember.initials, 4) || 'CO',
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(targetMemberRef, {
          uid: newHeadMember.id,
          organizationId: orgId,
          divisionId: division.id,
          fullName: clamp(newHeadMember.fullName, 120) || 'Coordinator',
          initials: clamp(newHeadMember.initials, 4) || 'CO',
          divisionRole: 'Division Coordinator',
          joinedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (divSnap.exists()) {
        tx.update(divRef, {
          coordinatorUid: newHeadMember.id,
          coordinatorName: clamp(newHeadMember.fullName, 120) || 'Coordinator',
          ...(addedNewMember ? { memberCount: currentCount + 1 } : {}),
          updatedAt: serverTimestamp(),
        });
      }

      return {
        demotedUids,
        addedNewMember,
        memberCountDelta: addedNewMember ? 1 : 0,
      };
    });

    if (actorInfo) {
      await appendRoleHistoryEntry(orgId, {
        targetUid: newHeadMember.id,
        targetName: newHeadMember.fullName,
        scope: 'division',
        scopeId: division.id,
        scopeName: division.name,
        previousRole: alreadyInDivision ? 'Division Member' : 'Not a member',
        newRole: 'Division Coordinator',
        note: division.coordinatorName ? `Replaced ${division.coordinatorName}` : 'Assigned as primary head',
        actorUid: actorInfo.uid,
        actorName: actorInfo.name,
      });
    }

    emitOrgNotification(orgId, {
      category: 'division',
      action: 'updated',
      title: clamp(division.name, 120) || 'Division',
      detail: `${newHeadMember.fullName} · Division Coordinator`,
      targetRoute: 'divisions',
      targetId: division.id,
      audienceScope: 'division',
      targetDivisionId: division.id,
    });

    return outcome;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateDivisionMemberRole(
  orgId: string,
  divisionId: string,
  memberUid: string,
  divisionRole: DivisionRole,
): Promise<void> {
  const path = `organizations/${orgId}/divisions/${divisionId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'divisions', divisionId, 'members', memberUid), {
      divisionRole,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadDivisionWorkspace(
  orgId: string,
  divisionId: string,
): Promise<{ members: DivisionMember[]; notes: DivisionNote[] }> {
  const path = `organizations/${orgId}/divisions/${divisionId}`;
  try {
    const [membersSnap, notesSnap] = await Promise.all([
      getDocs(query(collection(db, 'organizations', orgId, 'divisions', divisionId, 'members'), limit(100))),
      getDocs(query(collection(db, 'organizations', orgId, 'divisions', divisionId, 'notes'), limit(100))),
    ]);

    const members: DivisionMember[] = membersSnap.docs
      .map((d) => {
        const m = d.data();
        return {
          uid: String(m.uid ?? d.id),
          organizationId: orgId,
          divisionId,
          fullName: String(m.fullName ?? 'Member'),
          initials: String(m.initials ?? 'M'),
          divisionRole:
            m.divisionRole === 'Division Coordinator'
              ? ('Division Coordinator' as DivisionRole)
              : ('Division Member' as DivisionRole),
          joinedAt: tsToIso(m.joinedAt),
        };
      })
      .sort((a, b) => {
        if (a.divisionRole !== b.divisionRole) {
          return a.divisionRole === 'Division Coordinator' ? -1 : 1;
        }
        return a.fullName.localeCompare(b.fullName);
      });

    const notes: DivisionNote[] = notesSnap.docs
      .map((d) => {
        const n = d.data();
        return {
          id: d.id,
          organizationId: orgId,
          divisionId,
          title: String(n.title ?? ''),
          content: String(n.content ?? ''),
          resourceUrl: typeof n.resourceUrl === 'string' && n.resourceUrl ? n.resourceUrl : undefined,
          pinned: Boolean(n.pinned),
          authorUid: String(n.authorUid ?? ''),
          authorName: String(n.authorName ?? 'Member'),
          authorInitials: String(n.authorInitials ?? 'M'),
          authorRole: String(n.authorRole ?? 'Division Member'),
          createdAt: tsToIso(n.createdAt),
          updatedAt: tsToIso(n.updatedAt),
        };
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.createdAt.localeCompare(a.createdAt);
      });

    return { members, notes };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createDivisionNote(
  orgId: string,
  divisionId: string,
  user: User,
  profile: UserProfile,
  authorRole: string,
  input: {
    title: string;
    content: string;
    resourceUrl?: string;
    pinned: boolean;
  },
  meta?: {
    divisionName?: string;
    mentionedNames?: string[];
  },
): Promise<DivisionNote> {
  const noteId = makeId('dnt');
  const path = `organizations/${orgId}/divisions/${divisionId}/notes/${noteId}`;
  const cleanUrl = input.resourceUrl?.trim() ? clamp(input.resourceUrl.trim(), 500) : '';
  if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
    throw new Error('Resource link must start with https:// or http://');
  }
  const title = clamp(input.title, 140);
  const content = clamp(input.content, 2000);
  const authorName = clamp(profile.fullName || user.displayName || 'Member', 120) || 'Member';
  const authorInitials = clamp(profile.initials || getInitials(authorName), 4) || 'M';
  const safeRole = clamp(authorRole || 'Division Member', 60) || 'Division Member';

  try {
    await setDoc(doc(db, 'organizations', orgId, 'divisions', divisionId, 'notes', noteId), {
      id: noteId,
      organizationId: orgId,
      divisionId,
      title,
      content,
      ...(cleanUrl ? { resourceUrl: cleanUrl } : {}),
      pinned: Boolean(input.pinned),
      authorUid: user.uid,
      authorName,
      authorInitials,
      authorRole: safeRole,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const detailParts: string[] = [];
    if (meta?.divisionName) detailParts.push(clamp(meta.divisionName, 80));
    if (meta?.mentionedNames && meta.mentionedNames.length > 0) {
      detailParts.push(meta.mentionedNames.map((n) => `@${n.split(/\s+/)[0]}`).join(' '));
    }
    emitOrgNotification(orgId, {
      category: 'division',
      action: 'created',
      title,
      detail: detailParts.length > 0 ? detailParts.join(' · ') : undefined,
      targetRoute: 'divisions',
      targetId: divisionId,
      audienceScope: 'division',
      targetDivisionId: divisionId,
    });
    const nowIso = new Date().toISOString();
    return {
      id: noteId,
      organizationId: orgId,
      divisionId,
      title,
      content,
      resourceUrl: cleanUrl || undefined,
      pinned: Boolean(input.pinned),
      authorUid: user.uid,
      authorName,
      authorInitials,
      authorRole: safeRole,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleDivisionNotePin(
  orgId: string,
  divisionId: string,
  noteId: string,
  pinned: boolean,
  noteTitle?: string,
): Promise<void> {
  const path = `organizations/${orgId}/divisions/${divisionId}/notes/${noteId}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'divisions', divisionId, 'notes', noteId), {
      pinned,
      updatedAt: serverTimestamp(),
    });
    emitOrgNotification(orgId, {
      category: 'division',
      action: 'updated',
      title: clamp(noteTitle ?? '', 140) || 'Division Note',
      detail: pinned ? 'Pinned' : 'Unpinned',
      targetRoute: 'divisions',
      targetId: divisionId,
      audienceScope: 'division',
      targetDivisionId: divisionId,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDivisionNote(
  orgId: string,
  divisionId: string,
  noteId: string,
  noteTitle?: string,
): Promise<void> {
  const path = `organizations/${orgId}/divisions/${divisionId}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'divisions', divisionId, 'notes', noteId));
    emitOrgNotification(orgId, {
      category: 'division',
      action: 'deleted',
      title: clamp(noteTitle ?? '', 140) || 'Division Note',
      targetRoute: 'divisions',
      targetId: divisionId,
      audienceScope: 'division',
      targetDivisionId: divisionId,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Progressive, backward-compatible task relation backfill.
 * Writes missing stable foreign keys (`assigneeUid`, `divisionId`, `programId`, `eventId`)
 * ONLY when resolved unambiguously without touching legacy name fields.
 */
export async function backfillTaskRelations(
  orgId: string,
  tasks: TaskItem[],
  divisions: Division[],
  programs: Program[],
  events: CampusEvent[],
): Promise<number> {
  if (!SAFE_ID_RE.test(orgId)) return 0;
  let updatedCount = 0;
  const patches = tasks
    .map((t) => ({ id: t.id, patch: buildTaskBackfillPatch(t, divisions, programs, events) }))
    .filter((entry): entry is { id: string; patch: NonNullable<typeof entry.patch> } => Boolean(entry.patch));

  for (let i = 0; i < patches.length; i += 20) {
    const chunk = patches.slice(i, i + 20);
    const batch = writeBatch(db);
    for (const item of chunk) {
      batch.update(doc(db, 'organizations', orgId, 'tasks', item.id), {
        ...item.patch,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      updatedCount += chunk.length;
    } catch {
      // Best-effort progressive backfill; skip unauthorized or conflicted chunks
    }
  }
  return updatedCount;
}

