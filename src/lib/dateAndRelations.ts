import type {
  CampusEvent,
  Division,
  DocumentItem,
  EventCommitteeMember,
  EventDivision,
  EventMember,
  NotificationReadState,
  OrganizationMember,
  OrgNotification,
  Program,
  TaskItem,
} from '../types/campus';

/** Maximum number of explicit notification IDs persisted per user/org read state. */
export const MAX_READ_NOTIFICATION_IDS = 100;

// ==================== Local Timezone Date Helpers ====================

/**
 * Formats a Date as YYYY-MM-DD in the user's LOCAL timezone (never UTC).
 * Eliminates mismatches around midnight between Dashboard, My Tasks, and Meetings.
 */
export function getLocalDateIso(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Adds whole calendar days in local time and returns YYYY-MM-DD. */
export function addLocalDaysIso(days: number, baseDate: Date = new Date()): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  d.setDate(d.getDate() + days);
  return getLocalDateIso(d);
}

/** Normalizes a YYYY-MM-DD string check without shifting timezones. */
export function isTaskOverdue(
  task: Pick<TaskItem, 'status' | 'dueDate'>,
  todayIso: string = getLocalDateIso(),
): boolean {
  if (!task.dueDate || task.status === 'done') return false;
  return task.dueDate.slice(0, 10) < todayIso;
}

// ==================== Dual-Read Relationship Helpers ====================

function normName(value: string | null | undefined): string {
  return String(value ?? '').trim().toLowerCase();
}

/**
 * Resolves an entity ID by exact normalized name ONLY when the name match is strictly UNIQUE.
 * Returns null if zero or multiple entities share that name (never assume identical names match).
 */
export function resolveUniqueNameMatchId<T extends { id: string; name: string }>(
  name: string | null | undefined,
  items: T[],
): string | null {
  const target = normName(name);
  if (!target) return null;
  const matches = items.filter((item) => normName(item.name) === target);
  return matches.length === 1 ? matches[0].id : null;
}

/** Dual-read assignee UID: prefers stable `assigneeUid`, falls back to legacy `picUid`. */
export function getTaskAssigneeUid(task: Pick<TaskItem, 'assigneeUid' | 'picUid'>): string {
  const stable = String(task.assigneeUid ?? '').trim();
  if (stable) return stable;
  return String(task.picUid ?? '').trim();
}

/**
 * Matches a TaskItem to a Division using dual-read rules:
 * 1. When `task.divisionId` is set, compare IDs strictly (immune to division renames).
 * 2. When `task.divisionId` is absent (legacy record), fall back to `divisionName`
 *    ONLY if the name matches uniquely across `allDivisions` (when provided).
 */
export function matchesTaskDivision(
  task: Pick<TaskItem, 'divisionId' | 'divisionName'>,
  division: Pick<Division, 'id' | 'name'>,
  allDivisions?: Array<Pick<Division, 'id' | 'name'>>,
): boolean {
  const stableId = String(task.divisionId ?? '').trim();
  if (stableId) {
    return stableId === division.id;
  }
  const legacyName = normName(task.divisionName);
  if (!legacyName) return false;
  if (allDivisions && allDivisions.length > 0) {
    return resolveUniqueNameMatchId(task.divisionName, allDivisions) === division.id;
  }
  return legacyName === normName(division.name);
}

/**
 * Matches a TaskItem to a Program using dual-read rules:
 * 1. Prefer `task.programId` strictly.
 * 2. For legacy records (`contextType === 'program'` and no `programId`), fall back to
 *    unique `contextName` match.
 */
export function matchesTaskProgram(
  task: Pick<TaskItem, 'programId' | 'contextType' | 'contextName'>,
  program: Pick<Program, 'id' | 'name'>,
  allPrograms?: Array<Pick<Program, 'id' | 'name'>>,
): boolean {
  const stableId = String(task.programId ?? '').trim();
  if (stableId) {
    return stableId === program.id;
  }
  if (task.contextType !== 'program') return false;
  const legacyName = normName(task.contextName);
  if (!legacyName) return false;
  if (allPrograms && allPrograms.length > 0) {
    return resolveUniqueNameMatchId(task.contextName, allPrograms) === program.id;
  }
  return legacyName === normName(program.name);
}

/**
 * Matches a TaskItem to a CampusEvent using dual-read rules:
 * 1. Prefer `task.eventId` strictly.
 * 2. For legacy records (`contextType === 'event'` and no `eventId`), fall back to
 *    unique `contextName` match.
 */
export function matchesTaskEvent(
  task: Pick<TaskItem, 'eventId' | 'contextType' | 'contextName'>,
  event: Pick<CampusEvent, 'id' | 'name'>,
  allEvents?: Array<Pick<CampusEvent, 'id' | 'name'>>,
): boolean {
  const stableId = String(task.eventId ?? '').trim();
  if (stableId) {
    return stableId === event.id;
  }
  if (task.contextType !== 'event') return false;
  const legacyName = normName(task.contextName);
  if (!legacyName) return false;
  if (allEvents && allEvents.length > 0) {
    return resolveUniqueNameMatchId(task.contextName, allEvents) === event.id;
  }
  return legacyName === normName(event.name);
}

/** Computes a safe progressive backfill patch for a legacy TaskItem. Returns null if nothing unambiguous can be added. */
export function buildTaskBackfillPatch(
  task: TaskItem,
  divisions: Array<Pick<Division, 'id' | 'name'>>,
  programs: Array<Pick<Program, 'id' | 'name'>>,
  events: Array<Pick<CampusEvent, 'id' | 'name'>>,
): Partial<Pick<TaskItem, 'assigneeUid' | 'divisionId' | 'programId' | 'eventId'>> | null {
  const patch: Partial<Pick<TaskItem, 'assigneeUid' | 'divisionId' | 'programId' | 'eventId'>> = {};
  if (!task.assigneeUid && task.picUid) {
    patch.assigneeUid = task.picUid;
  }
  if (!task.divisionId && task.divisionName) {
    const divId = resolveUniqueNameMatchId(task.divisionName, divisions);
    if (divId) patch.divisionId = divId;
  }
  if (!task.programId && task.contextType === 'program' && task.contextName) {
    const progId = resolveUniqueNameMatchId(task.contextName, programs);
    if (progId) patch.programId = progId;
  }
  if (!task.eventId && task.contextType === 'event' && task.contextName) {
    const evtId = resolveUniqueNameMatchId(task.contextName, events);
    if (evtId) patch.eventId = evtId;
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

// ==================== Event Committee Integrity Helpers ====================

/**
 * Builds the EventMember roster STRICTLY from real `events/{eventId}/committee` records.
 * Never fabricates fake committee members from the organization member list.
 */
export function buildEventCommitteeMembers(
  committeeDocs: EventCommitteeMember[],
  orgMembers: OrganizationMember[],
  eventLeaderUid?: string,
): EventMember[] {
  const orgByUid = new Map<string, OrganizationMember>(orgMembers.map((m) => [m.id, m]));
  const seen = new Set<string>();
  const result: EventMember[] = [];

  for (const cm of committeeDocs) {
    if (!cm.uid || seen.has(cm.uid)) continue;
    seen.add(cm.uid);
    const orgMember = orgByUid.get(cm.uid);
    const effectiveRole =
      eventLeaderUid && cm.uid === eventLeaderUid ? 'Event Leader' : cm.eventRole;
    result.push({
      id: cm.uid,
      fullName: orgMember?.fullName || cm.fullName || 'Member',
      initials: orgMember?.initials || cm.initials || 'M',
      eventRole: effectiveRole,
      orgRole: orgMember?.organizationRole ?? 'Organization Member',
      eventDivision: cm.divisionName || 'General Committee',
    });
  }

  return result.sort((a, b) => {
    const rank = (role: EventMember['eventRole']) =>
      role === 'Event Leader' ? 0 : role === 'Event Division Coordinator' ? 1 : 2;
    const diff = rank(a.eventRole) - rank(b.eventRole);
    return diff !== 0 ? diff : a.fullName.localeCompare(b.fullName);
  });
}

/**
 * Recomputes each EventDivision's `memberCount` from real committee subcollection records.
 * Matches by `divisionId` when available and falls back to exact unique division name.
 */
export function syncEventDivisionCounts(
  eventDivisions: EventDivision[],
  committeeDocs: EventCommitteeMember[],
): EventDivision[] {
  const countsById = new Map<string, number>();
  for (const cm of committeeDocs) {
    let targetId = cm.divisionId && eventDivisions.some((d) => d.id === cm.divisionId)
      ? cm.divisionId
      : '';
    if (!targetId && cm.divisionName) {
      targetId = resolveUniqueNameMatchId(cm.divisionName, eventDivisions) ?? '';
    }
    if (targetId) {
      countsById.set(targetId, (countsById.get(targetId) ?? 0) + 1);
    }
  }
  return eventDivisions.map((ed) => ({
    ...ed,
    memberCount: countsById.get(ed.id) ?? 0,
  }));
}

// ==================== Safe Delete & Dependency Helpers ====================

export interface EntityDependencies {
  taskCount: number;
  programCount: number;
  eventCount: number;
  documentCount: number;
  total: number;
}

export function computeDivisionDependencies(
  division: Pick<Division, 'id' | 'name'>,
  tasks: TaskItem[],
  programs: Program[],
  documents: DocumentItem[],
  allDivisions?: Array<Pick<Division, 'id' | 'name'>>,
): EntityDependencies {
  const taskCount = tasks.filter((t) => matchesTaskDivision(t, division, allDivisions)).length;
  const programCount = programs.filter((p) => !p.archivedAt && p.divisionId === division.id).length;
  const documentCount = documents.filter((d) => !d.archivedAt && d.divisionId === division.id).length;
  return {
    taskCount,
    programCount,
    eventCount: 0,
    documentCount,
    total: taskCount + programCount + documentCount,
  };
}

export function computeProgramDependencies(
  program: Pick<Program, 'id' | 'name'>,
  events: CampusEvent[],
  tasks: TaskItem[],
  documents: DocumentItem[],
  allPrograms?: Array<Pick<Program, 'id' | 'name'>>,
): EntityDependencies {
  const eventCount = events.filter((e) => !e.archivedAt && e.programId === program.id).length;
  const taskCount = tasks.filter((t) => matchesTaskProgram(t, program, allPrograms)).length;
  const documentCount = documents.filter(
    (d) =>
      !d.archivedAt &&
      (d.programId === program.id ||
        (!d.programId &&
          d.contextType === 'program' &&
          allPrograms &&
          resolveUniqueNameMatchId(d.contextName, allPrograms) === program.id)),
  ).length;
  return {
    taskCount,
    programCount: 0,
    eventCount,
    documentCount,
    total: eventCount + taskCount + documentCount,
  };
}

export function computeEventDependencies(
  event: Pick<CampusEvent, 'id' | 'name'>,
  tasks: TaskItem[],
  documents: DocumentItem[],
  allEvents?: Array<Pick<CampusEvent, 'id' | 'name'>>,
): EntityDependencies {
  const taskCount = tasks.filter((t) => matchesTaskEvent(t, event, allEvents)).length;
  const documentCount = documents.filter(
    (d) =>
      !d.archivedAt &&
      (d.eventId === event.id ||
        (!d.eventId &&
          d.contextType === 'event' &&
          allEvents &&
          resolveUniqueNameMatchId(d.contextName, allEvents) === event.id)),
  ).length;
  return {
    taskCount,
    programCount: 0,
    eventCount: 0,
    documentCount,
    total: taskCount + documentCount,
  };
}

// ==================== Cross-Device Notification Read State Helpers ====================

export function isNotificationUnread(
  notif: Pick<OrgNotification, 'id' | 'actorUid' | 'createdAt'>,
  currentUid: string,
  readState: Pick<NotificationReadState, 'lastReadAt' | 'readIds'> | null | undefined,
): boolean {
  if (!notif.id) return false;
  if (notif.actorUid && notif.actorUid === currentUid) return false;
  if (!readState) return true;
  if (Array.isArray(readState.readIds) && readState.readIds.includes(notif.id)) return false;
  if (readState.lastReadAt) {
    const lastMs = Date.parse(readState.lastReadAt);
    const createdMs = Date.parse(notif.createdAt);
    if (!Number.isNaN(lastMs) && !Number.isNaN(createdMs)) {
      return createdMs > lastMs;
    }
  }
  return true;
}

export function countUnreadNotifications(
  items: Array<Pick<OrgNotification, 'id' | 'actorUid' | 'createdAt'>>,
  currentUid: string,
  readState: Pick<NotificationReadState, 'lastReadAt' | 'readIds'> | null | undefined,
): number {
  let count = 0;
  for (const item of items) {
    if (isNotificationUnread(item, currentUid, readState)) count += 1;
  }
  return count;
}

export function appendReadNotificationId(existingIds: string[], notifId: string): string[] {
  const cleanId = notifId.trim();
  if (!cleanId) return existingIds.slice(-MAX_READ_NOTIFICATION_IDS);
  const filtered = existingIds.filter((id) => id !== cleanId);
  filtered.push(cleanId);
  return filtered.slice(-MAX_READ_NOTIFICATION_IDS);
}
