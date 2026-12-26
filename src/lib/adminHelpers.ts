import type {
  CampusEvent,
  Division,
  DivisionMember,
  DocumentItem,
  OrganizationMember,
  OrganizationRole,
  Program,
  TaskItem,
} from '../types/campus';
import {
  getTaskAssigneeUid,
  matchesTaskDivision,
} from './dateAndRelations';

export type ContextualRoleBadge =
  | 'Organization Owner'
  | 'Core Officer'
  | 'Division Coordinator'
  | 'Program Chair'
  | 'Event Coordinator'
  | 'Member';

export interface MemberResponsibilities {
  roleBadges: ContextualRoleBadge[];
  hasOrgWideAdminAccess: boolean;
  isOwner: boolean;
  isCoreOfficer: boolean;
  coordinatedDivisions: Division[];
  memberDivisions: Division[];
  chairedPrograms: Program[];
  ledEvents: CampusEvent[];
  committeeEvents: CampusEvent[];
  assignedTasks: TaskItem[];
}

export function isOwnerOrgRole(role?: OrganizationRole | string | null): boolean {
  return role === 'Organization Owner';
}

export function isCoreOrgRole(role?: OrganizationRole | string | null): boolean {
  return (
    role === 'Organization Owner' ||
    role === 'Vice Chair' ||
    role === 'Secretary' ||
    role === 'Treasurer'
  );
}

function norm(value: string | null | undefined): string {
  return String(value ?? '').trim().toLowerCase();
}

/**
 * Computes contextual multi-role responsibilities for a single organization member.
 * Explicitly ensures that being a Division Coordinator, Program Chair, or Event Coordinator
 * does NOT grant organization-wide administrative access.
 */
export function computeMemberResponsibilities(
  member: Pick<OrganizationMember, 'id' | 'fullName' | 'organizationRole' | 'divisionName'>,
  divisions: Division[],
  programs: Program[],
  events: CampusEvent[],
  tasks: TaskItem[],
  divisionMemberUidsByDivId?: Map<string, Set<string>>,
): MemberResponsibilities {
  const isOwner = isOwnerOrgRole(member.organizationRole);
  const isCoreOfficer = isCoreOrgRole(member.organizationRole);
  const hasOrgWideAdminAccess = isCoreOfficer;
  const memberNameNorm = norm(member.fullName);

  const coordinatedDivisions = divisions.filter((div) => {
    if (div.coordinatorUid) return div.coordinatorUid === member.id;
    return memberNameNorm !== '' && norm(div.coordinatorName) === memberNameNorm;
  });

  const memberDivisions = divisions.filter((div) => {
    if (coordinatedDivisions.some((c) => c.id === div.id)) return true;
    const roster = divisionMemberUidsByDivId?.get(div.id);
    if (roster?.has(member.id)) return true;
    if (member.divisionName && norm(div.name) === norm(member.divisionName)) return true;
    return false;
  });

  const chairedPrograms = programs.filter((p) => {
    if (p.picUid) return p.picUid === member.id;
    return memberNameNorm !== '' && norm(p.picName) === memberNameNorm;
  });

  const ledEvents = events.filter((ev) => {
    if (ev.eventLeaderUid && ev.eventLeaderUid === member.id) return true;
    if (memberNameNorm !== '' && norm(ev.eventLeaderName) === memberNameNorm) return true;
    return ev.committeeMembers.some((c) => c.id === member.id && c.eventRole === 'Event Leader');
  });

  const committeeEvents = events.filter((ev) => {
    if (ev.eventLeaderUid === member.id) return true;
    if (ev.createdBy === member.id) return true;
    return ev.committeeMembers.some((c) => c.id === member.id);
  });

  const assignedTasks = tasks.filter((t) => {
    const assigneeUid = getTaskAssigneeUid(t);
    if (assigneeUid) return assigneeUid === member.id;
    return memberNameNorm !== '' && norm(t.picName) === memberNameNorm;
  });

  const badges = new Set<ContextualRoleBadge>();
  if (isOwner) {
    badges.add('Organization Owner');
  } else if (isCoreOfficer) {
    badges.add('Core Officer');
  }
  if (coordinatedDivisions.length > 0 || member.organizationRole === 'Division Coordinator') {
    badges.add('Division Coordinator');
  }
  if (chairedPrograms.length > 0) {
    badges.add('Program Chair');
  }
  if (ledEvents.length > 0) {
    badges.add('Event Coordinator');
  }
  if (badges.size === 0 || member.organizationRole === 'Organization Member') {
    badges.add('Member');
  }

  return {
    roleBadges: Array.from(badges),
    hasOrgWideAdminAccess,
    isOwner,
    isCoreOfficer,
    coordinatedDivisions,
    memberDivisions,
    chairedPrograms,
    ledEvents,
    committeeEvents,
    assignedTasks,
  };
}

/**
 * Enforces strictly ONE primary division head ('Division Coordinator') inside a division's roster.
 * All previous coordinators are demoted to 'Division Member'.
 * If the target UID is not yet in the list, it is appended when candidateInfo is provided.
 */
export function enforceSingleDivisionHead(
  members: DivisionMember[],
  newHeadUid: string,
  candidateInfo?: Omit<DivisionMember, 'divisionRole' | 'joinedAt'> & { joinedAt?: string },
): {
  updatedMembers: DivisionMember[];
  demotedUids: string[];
  addedNewMember: boolean;
} {
  const demotedUids: string[] = [];
  let foundTarget = false;

  const updatedMembers = members.map((m) => {
    if (m.uid === newHeadUid) {
      foundTarget = true;
      if (m.divisionRole === 'Division Coordinator') return m;
      return { ...m, divisionRole: 'Division Coordinator' as const };
    }
    if (m.divisionRole === 'Division Coordinator') {
      demotedUids.push(m.uid);
      return { ...m, divisionRole: 'Division Member' as const };
    }
    return m;
  });

  let addedNewMember = false;
  if (!foundTarget && candidateInfo) {
    addedNewMember = true;
    updatedMembers.push({
      ...candidateInfo,
      uid: newHeadUid,
      divisionRole: 'Division Coordinator',
      joinedAt: candidateInfo.joinedAt ?? new Date().toISOString(),
    });
  }

  return { updatedMembers, demotedUids, addedNewMember };
}

/**
 * Mirrors firestore.rules document read access semantics.
 */
export function canAccessDocument(
  doc: Pick<DocumentItem, 'visibility' | 'uploadedByUid' | 'divisionId' | 'eventId'>,
  uid: string,
  orgRole: OrganizationRole | string | null | undefined,
  memberDivisionIds: string[] = [],
  coordinatorDivisionIds: string[] = [],
  memberEventIds: string[] = [],
): boolean {
  if (!uid) return false;
  if (isOwnerOrgRole(orgRole)) return true;
  if (doc.uploadedByUid === uid) return true;

  switch (doc.visibility) {
    case 'All Members':
      return true;
    case 'Private':
      // Strictly uploader + Organization Owner only (NOT non-owner Core Officers)
      return false;
    case 'Division':
      if (isCoreOrgRole(orgRole)) return true;
      return Boolean(doc.divisionId && memberDivisionIds.includes(doc.divisionId));
    case 'Coordinators & Core':
      if (isCoreOrgRole(orgRole)) return true;
      return Boolean(doc.divisionId && coordinatorDivisionIds.includes(doc.divisionId));
    case 'Committee Only':
      if (isCoreOrgRole(orgRole)) return true;
      return Boolean(doc.eventId && memberEventIds.includes(doc.eventId));
    default:
      return isCoreOrgRole(orgRole);
  }
}

/**
 * Mirrors firestore.rules document edit/archive/delete permission semantics.
 */
export function canManageDocument(
  doc: Pick<DocumentItem, 'visibility' | 'uploadedByUid' | 'divisionId' | 'eventId'>,
  uid: string,
  orgRole: OrganizationRole | string | null | undefined,
  coordinatorDivisionIds: string[] = [],
  leaderEventIds: string[] = [],
): boolean {
  if (!uid) return false;
  if (isOwnerOrgRole(orgRole)) return true;
  if (doc.uploadedByUid === uid) return true;

  // Non-owner Core Officers CANNOT edit/delete Private docs uploaded by someone else
  if (doc.visibility === 'Private') return false;

  if (isCoreOrgRole(orgRole)) return true;

  if (
    (doc.visibility === 'Division' || doc.visibility === 'Coordinators & Core') &&
    doc.divisionId &&
    coordinatorDivisionIds.includes(doc.divisionId)
  ) {
    return true;
  }

  if (doc.visibility === 'Committee Only' && doc.eventId && leaderEventIds.includes(doc.eventId)) {
    return true;
  }

  return false;
}

export interface OwnershipTransferValidation {
  valid: boolean;
  reason?: string;
}

/**
 * Validates that an ownership transfer target is an active, distinct organization member.
 */
export function validateTransferOwnership(
  currentOwnerUid: string,
  targetMember: Pick<OrganizationMember, 'id' | 'status' | 'fullName'> | null | undefined,
  confirmationText?: string,
): OwnershipTransferValidation {
  if (!currentOwnerUid) {
    return { valid: false, reason: 'Missing current owner identity.' };
  }
  if (!targetMember) {
    return { valid: false, reason: 'Select an active member to receive ownership.' };
  }
  if (targetMember.id === currentOwnerUid) {
    return { valid: false, reason: 'Selected member is already the organization owner.' };
  }
  if (targetMember.status !== 'Active') {
    return { valid: false, reason: 'Ownership can only be transferred to an active member.' };
  }
  if (confirmationText !== undefined && confirmationText.trim().toUpperCase() !== 'TRANSFER') {
    return { valid: false, reason: 'Type TRANSFER to confirm ownership handoff.' };
  }
  return { valid: true };
}

/**
 * Gathers division-linked programs, tasks, and documents cleanly with stable ID dual-read.
 */
export function getDivisionResponsibilities(
  division: Pick<Division, 'id' | 'name' | 'memberCount'>,
  programs: Program[],
  tasks: TaskItem[],
  documents: DocumentItem[],
  allDivisions?: Array<Pick<Division, 'id' | 'name'>>,
): {
  programs: Program[];
  tasks: TaskItem[];
  documents: DocumentItem[];
  memberCount: number;
} {
  const linkedPrograms = programs.filter((p) => {
    if (p.divisionId) return p.divisionId === division.id;
    return false;
  });
  const linkedTasks = tasks.filter((t) => matchesTaskDivision(t, division, allDivisions));
  const linkedDocuments = documents.filter((d) => {
    if (d.divisionId) return d.divisionId === division.id;
    return norm(d.folder) === norm(division.name);
  });

  return {
    programs: linkedPrograms,
    tasks: linkedTasks,
    documents: linkedDocuments,
    memberCount: Math.max(0, division.memberCount),
  };
}
