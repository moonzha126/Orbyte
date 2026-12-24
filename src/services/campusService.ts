import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  OperationType,
  db,
  handleFirestoreError,
} from '../lib/firebase';
import { isValidAvatarUrl } from '../components/ui/UserAvatar';
import {
  isManagerRole,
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
  type Organization,
  type OrganizationBundle,
  type OrganizationMember,
  type OrganizationRole,
  type Program,
  type ProgramStatus,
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
      roleSummary:
        email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL
          ? 'Google Account · Workspace Admin'
          : 'Verified Google Account',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: { fullName: string; studentId: string; faculty: string; photoURL?: string },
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
    return { fullName, initials, studentId, faculty };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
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
        picName: clamp(profile.fullName, 120),
        picInitials: clamp(profile.initials, 4),
        priority: t.priority,
        status: t.status,
        dueDate: t.dueDate,
        contextType: t.contextType,
        contextName: clamp(t.contextName, 140),
        divisionName: clamp(t.divisionName, 80),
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
  const isManager =
    isManagerRole(currentRole) ||
    currentRole === 'Organization Owner';

  try {
    const orgSnap = await getDoc(doc(db, 'organizations', orgId));
    if (!orgSnap.exists()) {
      throw new Error('Organization not found or you do not have access.');
    }
    const orgData = orgSnap.data();

    const docsQuery = isManager
      ? query(collection(db, 'organizations', orgId, 'documents'), limit(100))
      : query(
          collection(db, 'organizations', orgId, 'documents'),
          where('visibility', 'in', ['All Members', 'Committee Only']),
          limit(100),
        );

    const [
      membersSnap,
      divisionsSnap,
      programsSnap,
      eventsSnap,
      tasksSnap,
      documentsSnap,
      announcementsSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'organizations', orgId, 'members'), limit(100))),
      getDocs(query(collection(db, 'organizations', orgId, 'divisions'), limit(50))),
      getDocs(query(collection(db, 'organizations', orgId, 'programs'), limit(50))),
      getDocs(query(collection(db, 'organizations', orgId, 'events'), limit(50))),
      getDocs(query(collection(db, 'organizations', orgId, 'tasks'), limit(100))),
      getDocs(docsQuery),
      getDocs(query(collection(db, 'organizations', orgId, 'announcements'), limit(50))),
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
        status: m.status === 'Invited' ? 'Invited' : 'Active',
      };
    });

    const myMember = members.find((m) => m.id === currentUid);
    const resolvedRole = myMember?.organizationRole ?? currentRole;

    const tasks: TaskItem[] = tasksSnap.docs
      .map((d) => {
        const t = d.data();
        return {
          id: d.id,
          organizationId: orgId,
          title: String(t.title ?? ''),
          description: String(t.description ?? ''),
          picUid: String(t.picUid ?? ''),
          picName: String(t.picName ?? 'Unassigned'),
          picInitials: String(t.picInitials ?? 'U'),
          priority: (t.priority as TaskPriority) ?? 'medium',
          status: (t.status as TaskStatus) ?? 'todo',
          dueDate: String(t.dueDate ?? new Date().toISOString().slice(0, 10)),
          contextType: (t.contextType as TaskContextType) ?? 'organization',
          contextName: String(t.contextName ?? ''),
          divisionName: String(t.divisionName ?? 'General'),
          createdBy: String(t.createdBy ?? ''),
          isAssignedToCurrentUser: String(t.picUid ?? '') === currentUid,
        };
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

    const divisions: Division[] = divisionsSnap.docs.map((d) => {
      const div = d.data();
      const name = String(div.name ?? '');
      const divTasks = tasks.filter((t) => t.divisionName === name);
      const memInfo = divMembershipMap.get(d.id);
      const tone = div.accentTone;
      const accentTone: AccentTone =
        tone === 'pink' || tone === 'mint' || tone === 'yellow' ? tone : 'violet';
      return {
        id: d.id,
        organizationId: orgId,
        name,
        description: typeof div.description === 'string' ? div.description : '',
        coordinatorName: String(div.coordinatorName ?? 'TBD'),
        accentTone,
        memberCount: Number(div.memberCount ?? 0),
        completedTasks: divTasks.filter((t) => t.status === 'done').length,
        totalTasks: divTasks.length,
        createdBy: String(div.createdBy ?? ''),
        isCurrentUserMember: Boolean(memInfo?.isMember),
        currentUserDivisionRole: memInfo?.role ?? null,
      };
    });

    const eventCommitteeResults = await Promise.all(
      eventsSnap.docs.map(async (d) => {
        try {
          const selfSnap = await getDoc(
            doc(db, 'organizations', orgId, 'events', d.id, 'committee', currentUid),
          );
          if (!selfSnap.exists()) {
            return {
              id: d.id,
              divisionId: null as string | null,
              divisionName: null as string | null,
              eventRole: null as EventRole | null,
            };
          }
          const c = selfSnap.data();
          const role: EventRole =
            c.eventRole === 'Event Leader'
              ? 'Event Leader'
              : c.eventRole === 'Event Division Coordinator'
              ? 'Event Division Coordinator'
              : 'Committee Member';
          return {
            id: d.id,
            divisionId: typeof c.divisionId === 'string' ? c.divisionId : null,
            divisionName: typeof c.divisionName === 'string' ? c.divisionName : null,
            eventRole: role,
          };
        } catch {
          return {
            id: d.id,
            divisionId: null as string | null,
            divisionName: null as string | null,
            eventRole: null as EventRole | null,
          };
        }
      }),
    );
    const eventCommitteeMap = new Map(eventCommitteeResults.map((r) => [r.id, r]));

    const rawEvents = eventsSnap.docs.map((d) => {
      const e = d.data();
      const name = String(e.name ?? '');
      const evtTasks = tasks.filter((t) => t.contextType === 'event' && t.contextName === name);
      const leaderUid = String(e.eventLeaderUid ?? '');
      const committeeInfo = eventCommitteeMap.get(d.id);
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
        committeeCount: Number(e.committeeCount ?? 1),
        completedTasks: evtTasks.filter((t) => t.status === 'done').length,
        totalTasks: evtTasks.length,
        createdBy: String(e.createdBy ?? ''),
        eventDivisions: Array.isArray(e.eventDivisions)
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
          : [],
        committeeMembers: members.slice(0, 6).map((m) => ({
          id: m.id,
          fullName: m.fullName,
          initials: m.initials,
          eventRole: m.id === leaderUid ? ('Event Leader' as const) : ('Committee Member' as const),
          orgRole: m.organizationRole,
          eventDivision: m.divisionName,
        })),
      };
    });
    const events: CampusEvent[] = rawEvents.sort((a, b) => a.date.localeCompare(b.date));

    const programs: Program[] = programsSnap.docs.map((d) => {
      const p = d.data();
      const name = String(p.name ?? '');
      const prgTasks = tasks.filter((t) => t.contextType === 'program' && t.contextName === name);
      const linkedEventCount = events.filter((e) => e.programId === d.id).length;
      return {
        id: d.id,
        organizationId: orgId,
        name,
        description: String(p.description ?? ''),
        period: String(p.period ?? ''),
        picName: String(p.picName ?? ''),
        status: (p.status as ProgramStatus) ?? 'planning',
        createdBy: String(p.createdBy ?? ''),
        linkedEventCount,
        completedTasks: prgTasks.filter((t) => t.status === 'done').length,
        totalTasks: prgTasks.length,
      };
    });

    const documents: DocumentItem[] = documentsSnap.docs
      .map((d) => {
        const docData = d.data();
        return {
          id: d.id,
          organizationId: orgId,
          title: String(docData.title ?? docData.originalName ?? 'Untitled Document'),
          description: typeof docData.description === 'string' ? docData.description : '',
          folder: String(docData.folder ?? 'General'),
          category: (docData.category as DocumentCategory) ?? 'Archive',
          contextType: (docData.contextType as TaskContextType) ?? 'organization',
          contextName: String(docData.contextName ?? orgData.name ?? ''),
          fileId: String(docData.fileId ?? ''),
          originalName: String(docData.originalName ?? ''),
          mimeType: String(docData.mimeType ?? 'application/octet-stream'),
          fileType: String(docData.fileType ?? 'FILE'),
          sizeBytes: Number(docData.sizeBytes ?? 0),
          fileSize: String(docData.fileSize ?? '0 B'),
          uploadedByUid: String(docData.uploadedByUid ?? ''),
          uploadedBy: String(docData.uploadedBy ?? 'Member'),
          updatedAt: tsToIso(docData.updatedAt),
          visibility: (docData.visibility as DocumentVisibility) ?? 'All Members',
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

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

    return {
      organization,
      divisions,
      programs,
      events,
      tasks,
      documents,
      announcements,
      members,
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
    dueDate: string;
    contextType: TaskContextType;
    contextName: string;
    divisionName: string;
  },
): Promise<TaskItem> {
  const id = makeId('tsk');
  const path = `organizations/${orgId}/tasks/${id}`;
  const payload = {
    id,
    organizationId: orgId,
    title: clamp(input.title, 160),
    description: clamp(input.description || 'Task deliverable.', 1200),
    picUid: input.picUid,
    picName: clamp(input.picName, 120),
    picInitials: clamp(input.picInitials, 4),
    priority: input.priority,
    status: input.status,
    dueDate: clamp(input.dueDate, 20),
    contextType: input.contextType,
    contextName: clamp(input.contextName, 140),
    divisionName: clamp(input.divisionName, 80),
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'organizations', orgId, 'tasks', id), payload);
    return {
      ...payload,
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
): Promise<void> {
  const path = `organizations/${orgId}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'tasks', taskId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTaskDetails(
  orgId: string,
  taskId: string,
  updates: { status?: TaskStatus; priority?: TaskPriority; description?: string; dueDate?: string },
): Promise<void> {
  const path = `organizations/${orgId}/tasks/${taskId}`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.status !== undefined) clean.status = updates.status;
  if (updates.priority !== undefined) clean.priority = updates.priority;
  if (updates.description !== undefined) clean.description = clamp(updates.description, 1200);
  if (updates.dueDate !== undefined) clean.dueDate = clamp(updates.dueDate, 20);
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'tasks', taskId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTask(orgId: string, taskId: string): Promise<void> {
  const path = `organizations/${orgId}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Program CRUD ---------- */
export async function createProgram(
  orgId: string,
  user: User,
  input: {
    name: string;
    description: string;
    period: string;
    picName: string;
    status: ProgramStatus;
  },
): Promise<Program> {
  const id = makeId('prg');
  const path = `organizations/${orgId}/programs/${id}`;
  try {
    await setDoc(doc(db, 'organizations', orgId, 'programs', id), {
      id,
      organizationId: orgId,
      name: clamp(input.name, 120),
      description: clamp(input.description, 600),
      period: clamp(input.period, 60),
      picName: clamp(input.picName, 120),
      status: input.status,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      organizationId: orgId,
      name: clamp(input.name, 120),
      description: clamp(input.description, 600),
      period: clamp(input.period, 60),
      picName: clamp(input.picName, 120),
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
): Promise<void> {
  const path = `organizations/${orgId}/programs/${programId}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'programs', programId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProgram(
  orgId: string,
  programId: string,
  input: {
    name: string;
    description: string;
    period: string;
    picName: string;
    status: ProgramStatus;
  },
): Promise<void> {
  const path = `organizations/${orgId}/programs/${programId}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'programs', programId), {
      name: clamp(input.name, 120),
      description: clamp(input.description, 600),
      period: clamp(input.period, 40),
      picName: clamp(input.picName, 120),
      status: input.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProgram(orgId: string, programId: string): Promise<void> {
  const path = `organizations/${orgId}/programs/${programId}`;
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'programs', programId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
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
    await setDoc(doc(db, 'organizations', orgId, 'events', id), docPayload);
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
      eventLeaderName: clamp(input.eventLeaderName, 120),
      eventLeaderUid: input.eventLeaderUid,
      currentUserEventRole: input.eventLeaderUid === user.uid ? 'Event Leader' : null,
      committeeCount: Math.max(0, Math.min(5000, Math.round(input.committeeCount || 1))),
      completedTasks: 0,
      totalTasks: 0,
      createdBy: user.uid,
      eventDivisions: [],
      committeeMembers: [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEventStatus(
  orgId: string,
  eventId: string,
  status: EventStatus,
): Promise<void> {
  const path = `organizations/${orgId}/events/${eventId}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'events', eventId), {
      status,
      updatedAt: serverTimestamp(),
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
  const ref = doc(db, 'organizations', orgId, 'events', eventId, 'committee', user.uid);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      const preservedRole: EventRole =
        existingData.eventRole === 'Event Leader'
          ? 'Event Leader'
          : existingData.eventRole === 'Event Division Coordinator'
          ? 'Event Division Coordinator'
          : 'Committee Member';
      await updateDoc(ref, {
        divisionId: divId,
        divisionName: divName,
        fullName,
        initials,
        updatedAt: serverTimestamp(),
      });
      return {
        uid: user.uid,
        organizationId: orgId,
        eventId,
        divisionId: divId,
        divisionName: divName,
        fullName,
        initials,
        eventRole: preservedRole,
        joinedAt: tsToIso(existingData.joinedAt),
      };
    }

    await setDoc(ref, {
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
    return {
      uid: user.uid,
      organizationId: orgId,
      eventId,
      divisionId: divId,
      divisionName: divName,
      fullName,
      initials,
      eventRole: 'Committee Member',
      joinedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function leaveEventDivision(
  orgId: string,
  eventId: string,
  uid: string,
): Promise<void> {
  const path = `organizations/${orgId}/events/${eventId}/committee/${uid}`;
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'events', eventId, 'committee', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteEvent(orgId: string, eventId: string): Promise<void> {
  const path = `organizations/${orgId}/events/${eventId}`;
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'events', eventId));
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
    visibility: DocumentVisibility;
  },
): Promise<DocumentItem> {
  const formData = new FormData();
  formData.append('orgId', orgId);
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
  const docId = makeId('doc');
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
      visibility: input.visibility,
      fileId: uploaded.fileId,
      originalName: clamp(uploaded.originalName, 240),
      mimeType: clamp(uploaded.mimeType, 120),
      fileType: clamp(uploaded.fileType, 16),
      sizeBytes: uploaded.sizeBytes,
      fileSize: clamp(uploaded.fileSize, 32),
      uploadedByUid: user.uid,
      uploadedBy: clamp(profile.fullName, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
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
      visibility: input.visibility,
      fileId: uploaded.fileId,
      originalName: uploaded.originalName,
      mimeType: uploaded.mimeType,
      fileType: uploaded.fileType,
      sizeBytes: uploaded.sizeBytes,
      fileSize: uploaded.fileSize,
      uploadedByUid: user.uid,
      uploadedBy: clamp(profile.fullName, 120),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    // Roll back orphaned file on server if Firestore write fails
    await fetch(`/api/files/${encodeURIComponent(uploaded.fileId)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { Authorization: `Bearer ${idToken}` },
    }).catch(() => undefined);
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchDocumentBlob(
  fileId: string,
  idToken: string,
  mode: 'download' | 'preview',
): Promise<Blob> {
  const response = await fetch(
    `/api/files/${encodeURIComponent(fileId)}?mode=${mode}`,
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
    await fetch(`/api/files/${encodeURIComponent(docItem.fileId)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    }).catch(() => undefined);
  }
}

/* ---------- Member & Org Settings ---------- */
export async function updateMemberRole(
  orgId: string,
  memberUid: string,
  nextRole: OrganizationRole,
): Promise<void> {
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
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOrganizationSettings(
  orgId: string,
  updates: {
    name: string;
    period: string;
    description: string;
    contactEmail: string;
  },
): Promise<void> {
  const path = `organizations/${orgId}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId), {
      name: clamp(updates.name, 120),
      period: clamp(updates.period, 40),
      description: clamp(updates.description, 600),
      contactEmail: clamp(updates.contactEmail, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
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
    coordinatorName: string;
    accentTone: AccentTone;
  },
): Promise<void> {
  const path = `organizations/${orgId}/divisions/${divisionId}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'divisions', divisionId), {
      name: clamp(updates.name, 80),
      description: clamp(updates.description || '', 400),
      coordinatorName: clamp(updates.coordinatorName || 'Coordinator', 120),
      accentTone: updates.accentTone,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDivision(
  orgId: string,
  divisionId: string,
  currentJoinCode?: string,
): Promise<void> {
  const path = `organizations/${orgId}/divisions/${divisionId}`;
  try {
    const batch = writeBatch(db);
    if (currentJoinCode && DIVISION_CODE_RE.test(currentJoinCode)) {
      batch.delete(doc(db, 'organizations', orgId, 'divisionInvites', currentJoinCode));
    }
    batch.delete(doc(db, 'organizations', orgId, 'divisions', divisionId, 'private', 'config'));
    batch.delete(doc(db, 'organizations', orgId, 'divisions', divisionId));
    await batch.commit();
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

  try {
    const existingMemberSnap = await getDoc(doc(db, 'organizations', orgId, 'divisions', divisionId, 'members', user.uid));
    if (existingMemberSnap.exists()) {
      const m = existingMemberSnap.data();
      return {
        uid: user.uid,
        organizationId: orgId,
        divisionId,
        fullName: String(m.fullName ?? memberFullName),
        initials: String(m.initials ?? memberInitials),
        divisionRole:
          m.divisionRole === 'Division Coordinator' ? 'Division Coordinator' : 'Division Member',
        joinedAt: tsToIso(m.joinedAt),
      };
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'organizations', orgId, 'divisions', divisionId, 'members', user.uid), {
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
    batch.update(doc(db, 'organizations', orgId, 'divisions', divisionId), {
      memberCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      uid: user.uid,
      organizationId: orgId,
      divisionId,
      fullName: memberFullName,
      initials: memberInitials,
      divisionRole: 'Division Member',
      joinedAt: new Date().toISOString(),
    };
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
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'organizations', orgId, 'divisions', divisionId, 'members', userUid));
    batch.update(doc(db, 'organizations', orgId, 'divisions', divisionId), {
      memberCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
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
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'divisions', divisionId, 'members', memberUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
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
): Promise<void> {
  const path = `organizations/${orgId}/divisions/${divisionId}/notes/${noteId}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'divisions', divisionId, 'notes', noteId), {
      pinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDivisionNote(
  orgId: string,
  divisionId: string,
  noteId: string,
): Promise<void> {
  const path = `organizations/${orgId}/divisions/${divisionId}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'divisions', divisionId, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
