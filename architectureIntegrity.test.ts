import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  addLocalDaysIso,
  appendReadNotificationId,
  buildEventCommitteeMembers,
  buildTaskBackfillPatch,
  computeDivisionDependencies,
  computeEventDependencies,
  computeProgramDependencies,
  countUnreadNotifications,
  getLocalDateIso,
  getTaskAssigneeUid,
  isNotificationUnread,
  isTaskOverdue,
  matchesTaskDivision,
  matchesTaskEvent,
  matchesTaskProgram,
  MAX_READ_NOTIFICATION_IDS,
  resolveUniqueNameMatchId,
  syncEventDivisionCounts,
} from './src/lib/dateAndRelations';
import type {
  CampusEvent,
  Division,
  DocumentItem,
  EventCommitteeMember,
  OrganizationMember,
  Program,
  TaskItem,
} from './src/types/campus';

const baseOrgMembers: OrganizationMember[] = [
  {
    id: 'uid-alice',
    organizationId: 'org-1',
    fullName: 'Alice Pratama',
    initials: 'AP',
    email: '',
    organizationRole: 'Organization Owner',
    divisionName: 'Executive Board',
    joinedAt: '2026-01-01T00:00:00.000Z',
    status: 'Active',
  },
  {
    id: 'uid-budi',
    organizationId: 'org-1',
    fullName: 'Budi Santoso',
    initials: 'BS',
    email: '',
    organizationRole: 'Organization Member',
    divisionName: 'Events & Community',
    joinedAt: '2026-01-02T00:00:00.000Z',
    status: 'Active',
  },
  {
    id: 'uid-citra',
    organizationId: 'org-1',
    fullName: 'Citra Dewi',
    initials: 'CD',
    email: '',
    organizationRole: 'Organization Member',
    divisionName: 'Media & Publication',
    joinedAt: '2026-01-03T00:00:00.000Z',
    status: 'Active',
  },
];

const baseTask: TaskItem = {
  id: 'tsk-1',
  organizationId: 'org-1',
  title: 'Prepare stage banner',
  description: 'Finalize SVG print file',
  picUid: 'uid-budi',
  assigneeUid: 'uid-budi',
  picName: 'Budi Santoso',
  picInitials: 'BS',
  priority: 'high',
  status: 'todo',
  dueDate: '2027-01-10',
  contextType: 'event',
  contextName: 'Web Bootcamp',
  divisionName: 'Events & Community',
  divisionId: 'div-events',
  eventId: 'evt-1',
  createdBy: 'uid-alice',
  isAssignedToCurrentUser: false,
};

test('Scenario 1: renaming a division preserves task links via stable divisionId', () => {
  const renamedDivision: Pick<Division, 'id' | 'name'> = {
    id: 'div-events',
    name: 'Community & Experiences',
  };
  assert.equal(matchesTaskDivision(baseTask, renamedDivision, [renamedDivision]), true);
  assert.equal(
    matchesTaskDivision(baseTask, { id: 'div-media', name: 'Events & Community' }, [
      renamedDivision,
      { id: 'div-media', name: 'Events & Community' },
    ]),
    false,
  );
});

test('Scenario 2: dual-read member/profile identity prefers updated orgMember display name in event rosters', () => {
  const committee: EventCommitteeMember[] = [
    {
      uid: 'uid-budi',
      organizationId: 'org-1',
      eventId: 'evt-1',
      divisionId: 'edv-log',
      divisionName: 'Logistics',
      fullName: 'Budi Old Name',
      initials: 'BO',
      eventRole: 'Committee Member',
      joinedAt: '2026-01-04T00:00:00.000Z',
    },
  ];
  const roster = buildEventCommitteeMembers(committee, baseOrgMembers, 'uid-alice');
  assert.equal(roster.length, 1);
  assert.equal(roster[0].fullName, 'Budi Santoso');
  assert.equal(roster[0].initials, 'BS');
});

test('Scenario 3: ambiguous duplicate names never match automatically during dual-read or backfill', () => {
  const duplicateDivisions = [
    { id: 'div-a', name: 'Operations' },
    { id: 'div-b', name: 'Operations' },
  ];
  assert.equal(resolveUniqueNameMatchId('Operations', duplicateDivisions), null);

  const legacyTask: TaskItem = {
    ...baseTask,
    id: 'tsk-legacy',
    assigneeUid: undefined,
    divisionId: undefined,
    divisionName: 'Operations',
    eventId: undefined,
    contextType: 'event',
    contextName: 'Web Bootcamp',
  };
  assert.equal(matchesTaskDivision(legacyTask, duplicateDivisions[0], duplicateDivisions), false);
  assert.equal(matchesTaskDivision(legacyTask, duplicateDivisions[1], duplicateDivisions), false);

  const patch = buildTaskBackfillPatch(
    legacyTask,
    duplicateDivisions,
    [],
    [{ id: 'evt-1', name: 'Web Bootcamp' }],
  );
  assert.deepEqual(patch, { assigneeUid: 'uid-budi', eventId: 'evt-1' });
});

test('Scenario 4 & 5: event committee lists contain strictly real records and match division counts', () => {
  const committee: EventCommitteeMember[] = [
    {
      uid: 'uid-alice',
      organizationId: 'org-1',
      eventId: 'evt-1',
      divisionId: 'edv-lead',
      divisionName: 'Steering Committee',
      fullName: 'Alice Pratama',
      initials: 'AP',
      eventRole: 'Event Leader',
      joinedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      uid: 'uid-budi',
      organizationId: 'org-1',
      eventId: 'evt-1',
      divisionId: 'edv-log',
      divisionName: 'Logistics',
      fullName: 'Budi Santoso',
      initials: 'BS',
      eventRole: 'Committee Member',
      joinedAt: '2026-01-02T00:00:00.000Z',
    },
  ];
  // Must NOT include Citra (she is an org member, not on the event committee)
  const roster = buildEventCommitteeMembers(committee, baseOrgMembers, 'uid-alice');
  assert.deepEqual(roster.map((m) => m.id), ['uid-alice', 'uid-budi']);
  assert.equal(roster.length, committee.length);

  // Empty committee must stay empty (never fabricate from org members)
  assert.deepEqual(buildEventCommitteeMembers([], baseOrgMembers, 'uid-alice'), []);

  const synced = syncEventDivisionCounts(
    [
      { id: 'edv-lead', name: 'Steering Committee', coordinatorName: 'Alice', memberCount: 99, completedTasks: 0, totalTasks: 0 },
      { id: 'edv-log', name: 'Logistics', coordinatorName: 'Budi', memberCount: 5, completedTasks: 0, totalTasks: 0 },
      { id: 'edv-pub', name: 'Publication', coordinatorName: 'TBD', memberCount: 3, completedTasks: 0, totalTasks: 0 },
    ],
    committee,
  );
  assert.deepEqual(synced.map((d) => d.memberCount), [1, 1, 0]);
});

test('Scenario 6: renaming a program or event preserves task relationships and detects safe-delete dependencies', () => {
  const program: Program = {
    id: 'prg-1',
    organizationId: 'org-1',
    name: 'Tech Week Renamed',
    description: '',
    period: '2027',
    picName: 'Alice Pratama',
    divisionId: 'div-events',
    status: 'active',
    createdBy: 'uid-alice',
    linkedEventCount: 1,
    completedTasks: 0,
    totalTasks: 1,
  };
  const event: CampusEvent = {
    id: 'evt-1',
    organizationId: 'org-1',
    programId: 'prg-1',
    programName: 'Old Program Name',
    name: 'Bootcamp 2027 Renamed',
    description: '',
    date: '2027-01-16',
    location: 'Hall A',
    status: 'preparation',
    eventLeaderName: 'Alice Pratama',
    eventLeaderUid: 'uid-alice',
    currentUserEventRole: 'Event Leader',
    committeeCount: 1,
    completedTasks: 0,
    totalTasks: 1,
    createdBy: 'uid-alice',
    eventDivisions: [],
    committeeMembers: [],
  };
  const programTask: TaskItem = {
    ...baseTask,
    id: 'tsk-prg',
    contextType: 'program',
    contextName: 'Old Program Name',
    programId: 'prg-1',
    eventId: undefined,
  };
  const docItem: DocumentItem = {
    id: 'doc-1',
    organizationId: 'org-1',
    title: 'Proposal',
    folder: 'Proposals',
    category: 'Proposal',
    contextType: 'program',
    contextName: 'Old Program Name',
    divisionId: 'div-events',
    programId: 'prg-1',
    eventId: 'evt-1',
    fileId: 'file-1',
    originalName: 'proposal.pdf',
    mimeType: 'application/pdf',
    fileType: 'PDF',
    sizeBytes: 1024,
    fileSize: '1 KB',
    uploadedByUid: 'uid-alice',
    uploadedBy: 'Alice Pratama',
    updatedAt: '2026-12-26T00:00:00.000Z',
    visibility: 'All Members',
  };

  assert.equal(matchesTaskProgram(programTask, program, [program]), true);
  assert.equal(matchesTaskEvent(baseTask, event, [event]), true);

  assert.equal(computeDivisionDependencies({ id: 'div-events', name: 'Renamed' }, [baseTask], [program], [docItem]).total, 3);
  assert.equal(computeProgramDependencies(program, [event], [programTask], [docItem], [program]).total, 3);
  assert.equal(computeEventDependencies(event, [baseTask], [docItem], [event]).total, 2);

  // Archived documents & events do not block deletion
  const archivedDoc = { ...docItem, archivedAt: '2026-12-26T00:00:00.000Z' };
  const archivedEvt = { ...event, archivedAt: '2026-12-26T00:00:00.000Z' };
  assert.equal(computeProgramDependencies(program, [archivedEvt], [], [archivedDoc], [program]).total, 0);
});

test('Scenario 7: cross-device notification read state matches readIds, lastReadAt, and actor exclusion', () => {
  const notifications = [
    { id: 'n1', actorUid: 'uid-budi', createdAt: '2026-12-26T08:00:00.000Z' },
    { id: 'n2', actorUid: 'uid-alice', createdAt: '2026-12-26T09:00:00.000Z' },
    { id: 'n3', actorUid: 'uid-citra', createdAt: '2026-12-26T10:00:00.000Z' },
  ];
  // Own notification n2 is never unread
  assert.equal(isNotificationUnread(notifications[1], 'uid-alice', null), false);
  assert.equal(countUnreadNotifications(notifications, 'uid-alice', null), 2);

  // Marking n1 read individually leaves n3 unread
  assert.equal(
    countUnreadNotifications(notifications, 'uid-alice', {
      lastReadAt: null,
      readIds: ['n1'],
    }),
    1,
  );

  // Marking all read at 09:30 marks n1 read and leaves n3 unread
  assert.equal(
    countUnreadNotifications(notifications, 'uid-alice', {
      lastReadAt: '2026-12-26T09:30:00.000Z',
      readIds: [],
    }),
    1,
  );

  // Capped at MAX_READ_NOTIFICATION_IDS (100)
  let ids: string[] = [];
  for (let i = 0; i < MAX_READ_NOTIFICATION_IDS + 25; i += 1) {
    ids = appendReadNotificationId(ids, `n-${i}`);
  }
  assert.equal(ids.length, MAX_READ_NOTIFICATION_IDS);
  assert.equal(ids[ids.length - 1], `n-${MAX_READ_NOTIFICATION_IDS + 24}`);
});

test('Scenario 8: legacy records remain readable and local-date utilities avoid UTC shifts', () => {
  const legacyTask: TaskItem = {
    ...baseTask,
    assigneeUid: undefined,
    divisionId: undefined,
    programId: undefined,
    eventId: undefined,
    contextType: 'event',
    contextName: 'Web Bootcamp',
    divisionName: 'Events & Community',
  };
  assert.equal(getTaskAssigneeUid(legacyTask), 'uid-budi');
  assert.equal(matchesTaskDivision(legacyTask, { id: 'div-events', name: 'Events & Community' }), true);
  assert.equal(matchesTaskEvent(legacyTask, { id: 'evt-1', name: 'Web Bootcamp' }), true);

  const sample = new Date(2026, 11, 26, 0, 15, 0);
  assert.equal(getLocalDateIso(sample), '2026-12-26');
  assert.equal(addLocalDaysIso(7, sample), '2027-01-02');
  assert.equal(isTaskOverdue({ status: 'todo', dueDate: '2026-12-25' }, '2026-12-26'), true);
  assert.equal(isTaskOverdue({ status: 'done', dueDate: '2026-12-25' }, '2026-12-26'), false);
  assert.equal(isTaskOverdue({ status: 'todo', dueDate: '2026-12-26' }, '2026-12-26'), false);
});

test('Static invariants: additive schema, no fake committee fabrication, rules & blueprint aligned', () => {
  const campusService = fs.readFileSync('src/services/campusService.ts', 'utf8');
  assert.equal(campusService.includes('members.slice(0, 6)'), false);
  assert.equal(campusService.includes("title: 'Role'"), false);
  assert.equal(campusService.includes('runTransaction'), true);
  assert.equal(campusService.includes('loadMemberPrivateContact'), true);

  const rules = fs.readFileSync('firestore.rules', 'utf8');
  assert.equal(rules.includes('match /notificationState/{orgId}'), true);
  assert.equal(rules.includes('isValidNotificationReadState'), true);
  assert.equal(rules.includes("'assigneeUid'"), true);
  assert.equal(rules.includes("'archivedAt'"), true);
  assert.equal(rules.includes("'coordinatorUid'"), true);

  const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8')) as {
    firestore?: Record<string, unknown>;
  };
  assert.ok(blueprint.firestore && '/users/{userId}/notificationState/{orgId}' in blueprint.firestore);
});
