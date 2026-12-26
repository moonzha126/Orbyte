import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  canAccessDocument,
  canManageDocument,
  computeMemberResponsibilities,
  enforceSingleDivisionHead,
  getDivisionResponsibilities,
  validateTransferOwnership,
} from './src/lib/adminHelpers.ts';
import type {
  CampusEvent,
  Division,
  DivisionMember,
  DocumentItem,
  OrganizationMember,
  Program,
  TaskItem,
} from './src/types/campus.ts';

const baseDivisions: Division[] = [
  {
    id: 'div-media',
    organizationId: 'org-1',
    name: 'Media & Publication',
    description: 'Creative comms',
    coordinatorUid: 'u-coord',
    coordinatorName: 'Rina Coordinator',
    accentTone: 'pink',
    memberCount: 2,
    completedTasks: 1,
    totalTasks: 2,
    createdBy: 'u-owner',
    isCurrentUserMember: true,
    currentUserDivisionRole: 'Division Coordinator',
  },
  {
    id: 'div-tech',
    organizationId: 'org-1',
    name: 'Technology',
    description: 'Engineering',
    coordinatorUid: 'u-tech-lead',
    coordinatorName: 'Budi Tech',
    accentTone: 'violet',
    memberCount: 1,
    completedTasks: 0,
    totalTasks: 0,
    createdBy: 'u-owner',
    isCurrentUserMember: false,
    currentUserDivisionRole: null,
  },
];

const basePrograms: Program[] = [
  {
    id: 'prg-1',
    organizationId: 'org-1',
    name: 'Campus Hackathon',
    description: 'Annual build sprint',
    period: '2026/2027',
    picUid: 'u-coord',
    picName: 'Rina Coordinator',
    divisionId: 'div-media',
    status: 'active',
    createdBy: 'u-owner',
    linkedEventCount: 1,
    completedTasks: 0,
    totalTasks: 1,
  },
];

const baseEvents: CampusEvent[] = [
  {
    id: 'evt-1',
    organizationId: 'org-1',
    programId: 'prg-1',
    programName: 'Campus Hackathon',
    name: 'Hackathon Opening',
    description: 'Kickoff',
    date: '2027-01-20',
    location: 'Hall A',
    status: 'upcoming',
    eventLeaderName: 'Rina Coordinator',
    eventLeaderUid: 'u-coord',
    currentUserEventRole: null,
    committeeCount: 1,
    completedTasks: 0,
    totalTasks: 0,
    createdBy: 'u-owner',
    eventDivisions: [],
    committeeMembers: [
      {
        id: 'u-coord',
        fullName: 'Rina Coordinator',
        initials: 'RC',
        eventRole: 'Event Leader',
        orgRole: 'Division Coordinator',
        eventDivision: 'Stage',
      },
    ],
  },
];

const baseTasks: TaskItem[] = [
  {
    id: 'tsk-1',
    organizationId: 'org-1',
    title: 'Design posters',
    description: '',
    picUid: 'u-coord',
    assigneeUid: 'u-coord',
    picName: 'Rina Coordinator',
    picInitials: 'RC',
    priority: 'high',
    status: 'in_progress',
    dueDate: '2027-01-10',
    contextType: 'program',
    contextName: 'Campus Hackathon',
    divisionName: 'Media & Publication',
    divisionId: 'div-media',
    programId: 'prg-1',
    createdBy: 'u-owner',
    isAssignedToCurrentUser: false,
  },
];

test('computeMemberResponsibilities supports simultaneous multi-role assignments without granting org-wide admin access to Division Coordinators', () => {
  const member: Pick<OrganizationMember, 'id' | 'fullName' | 'organizationRole' | 'divisionName'> = {
    id: 'u-coord',
    fullName: 'Rina Coordinator',
    organizationRole: 'Division Coordinator',
    divisionName: 'Media & Publication',
  };

  const resp = computeMemberResponsibilities(member, baseDivisions, basePrograms, baseEvents, baseTasks);
  assert.equal(resp.hasOrgWideAdminAccess, false);
  assert.equal(resp.isOwner, false);
  assert.equal(resp.isCoreOfficer, false);
  assert.ok(resp.roleBadges.includes('Division Coordinator'));
  assert.ok(resp.roleBadges.includes('Program Chair'));
  assert.ok(resp.roleBadges.includes('Event Coordinator'));
  assert.equal(resp.coordinatedDivisions.length, 1);
  assert.equal(resp.chairedPrograms.length, 1);
  assert.equal(resp.ledEvents.length, 1);
  assert.equal(resp.assignedTasks.length, 1);
});

test('enforceSingleDivisionHead guarantees strictly one primary division head and demotes previous heads', () => {
  const roster: DivisionMember[] = [
    {
      uid: 'u-old-head',
      organizationId: 'org-1',
      divisionId: 'div-media',
      fullName: 'Old Head',
      initials: 'OH',
      divisionRole: 'Division Coordinator',
      joinedAt: '2026-01-01',
    },
    {
      uid: 'u-other-head',
      organizationId: 'org-1',
      divisionId: 'div-media',
      fullName: 'Duplicate Head',
      initials: 'DH',
      divisionRole: 'Division Coordinator',
      joinedAt: '2026-01-02',
    },
    {
      uid: 'u-member',
      organizationId: 'org-1',
      divisionId: 'div-media',
      fullName: 'New Head',
      initials: 'NH',
      divisionRole: 'Division Member',
      joinedAt: '2026-01-03',
    },
  ];

  const result = enforceSingleDivisionHead(roster, 'u-member');
  const coordinators = result.updatedMembers.filter((m) => m.divisionRole === 'Division Coordinator');
  assert.equal(coordinators.length, 1);
  assert.equal(coordinators[0].uid, 'u-member');
  assert.deepEqual(result.demotedUids.sort(), ['u-old-head', 'u-other-head']);
  assert.equal(result.addedNewMember, false);

  const appended = enforceSingleDivisionHead(roster, 'u-outsider', {
    uid: 'u-outsider',
    organizationId: 'org-1',
    divisionId: 'div-media',
    fullName: 'Outsider',
    initials: 'OU',
  });
  const appendedCoords = appended.updatedMembers.filter((m) => m.divisionRole === 'Division Coordinator');
  assert.equal(appendedCoords.length, 1);
  assert.equal(appendedCoords[0].uid, 'u-outsider');
  assert.equal(appended.addedNewMember, true);
});

test('canAccessDocument & canManageDocument strictly isolate Private docs (even from non-owner Core Officers) and scope Division docs', () => {
  const privateDoc: Pick<DocumentItem, 'visibility' | 'uploadedByUid' | 'divisionId' | 'eventId'> = {
    visibility: 'Private',
    uploadedByUid: 'u-alice',
  };
  assert.equal(canAccessDocument(privateDoc, 'u-alice', 'Organization Member'), true);
  assert.equal(canAccessDocument(privateDoc, 'u-owner', 'Organization Owner'), true);
  assert.equal(canAccessDocument(privateDoc, 'u-vp', 'Vice Chair'), false);
  assert.equal(canAccessDocument(privateDoc, 'u-bob', 'Organization Member'), false);

  assert.equal(canManageDocument(privateDoc, 'u-vp', 'Vice Chair'), false);
  assert.equal(canManageDocument(privateDoc, 'u-owner', 'Organization Owner'), true);
  assert.equal(canManageDocument(privateDoc, 'u-alice', 'Organization Member'), true);

  const divDoc: Pick<DocumentItem, 'visibility' | 'uploadedByUid' | 'divisionId' | 'eventId'> = {
    visibility: 'Division',
    uploadedByUid: 'u-coord',
    divisionId: 'div-media',
  };
  assert.equal(canAccessDocument(divDoc, 'u-member', 'Organization Member', ['div-media']), true);
  assert.equal(canAccessDocument(divDoc, 'u-outsider', 'Organization Member', ['div-tech']), false);
  assert.equal(canAccessDocument(divDoc, 'u-vp', 'Vice Chair', []), true);
  assert.equal(canManageDocument(divDoc, 'u-coord', 'Organization Member', ['div-media']), true);
  assert.equal(canManageDocument(divDoc, 'u-tech-lead', 'Organization Member', ['div-tech']), false);
});

test('validateTransferOwnership rejects self, inactive members, and missing confirmation', () => {
  assert.equal(validateTransferOwnership('u-owner', { id: 'u-owner', status: 'Active', fullName: 'Owner' }, 'TRANSFER').valid, false);
  assert.equal(validateTransferOwnership('u-owner', { id: 'u-old', status: 'Inactive', fullName: 'Old Member' }, 'TRANSFER').valid, false);
  assert.equal(validateTransferOwnership('u-owner', { id: 'u-vp', status: 'Active', fullName: 'VP' }, 'NOPE').valid, false);
  assert.equal(validateTransferOwnership('u-owner', { id: 'u-vp', status: 'Active', fullName: 'VP' }, 'transfer').valid, true);
});

test('getDivisionResponsibilities links programs, tasks, and documents by stable ID', () => {
  const docs: DocumentItem[] = [
    {
      id: 'doc-1',
      organizationId: 'org-1',
      title: 'Media Kit',
      folder: 'General',
      category: 'Event Asset',
      contextType: 'organization',
      contextName: 'Org',
      divisionId: 'div-media',
      fileId: 'f-1',
      originalName: 'kit.zip',
      mimeType: 'application/zip',
      fileType: 'ZIP',
      sizeBytes: 100,
      fileSize: '100 B',
      uploadedByUid: 'u-coord',
      uploadedBy: 'Rina',
      updatedAt: '2026-12-01',
      visibility: 'Division',
    },
  ];
  const resp = getDivisionResponsibilities(baseDivisions[0], basePrograms, baseTasks, docs, baseDivisions);
  assert.equal(resp.programs.length, 1);
  assert.equal(resp.tasks.length, 1);
  assert.equal(resp.documents.length, 1);
  assert.equal(resp.memberCount, 2);
});

test('Phase 2 static invariants: rules, blueprint, and Program Kerja contrast fix', () => {
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  assert.ok(rules.includes('match /roleHistory/{entryId}'), 'firestore.rules must define roleHistory subcollection');
  assert.ok(rules.includes("'Inactive'"), 'firestore.rules must allow Inactive member status');
  assert.ok(rules.includes("'Division'"), 'firestore.rules must allow Division document visibility');
  assert.ok(rules.includes("'Private'"), 'firestore.rules must allow Private document visibility');
  assert.ok(rules.includes('Flow C:'), 'firestore.rules must allow Division Coordinator direct add (Flow C)');
  assert.ok(rules.includes("incoming().diff(existing()).affectedKeys().hasOnly(['ownerUid', 'updatedAt'])"), 'firestore.rules must support atomic owner transfer');

  const blueprint = fs.readFileSync('firebase-blueprint.json', 'utf8');
  assert.ok(blueprint.includes('roleHistory'), 'firebase-blueprint.json must include roleHistory');
  assert.ok(blueprint.includes('"Inactive"'), 'firebase-blueprint.json must include Inactive status');
  assert.ok(blueprint.includes('"Private"'), 'firebase-blueprint.json must include Private visibility');

  const moduleViews = fs.readFileSync('src/pages/ModuleViews.tsx', 'utf8');
  assert.equal(moduleViews.includes('!bg-none'), false, 'ModuleViews.tsx must not contain !bg-none (broke Program Kerja light-mode contrast)');

  const campusService = fs.readFileSync('src/services/campusService.ts', 'utf8');
  assert.ok(
    campusService.includes("where('visibility', 'in', ['All Members', 'Coordinators & Core', 'Division', 'Committee Only'])"),
    'Non-owner Core Officers must filter out Private docs in list query to match firestore.rules',
  );
});
