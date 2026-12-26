import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildProgramCalendarItems,
  CANONICAL_PROGRAM_STATUSES,
  canApproveOrRejectProgram,
  canAssignProgramChair,
  canAssignTask,
  canEditProgramDetails,
  canFinalizeProgramEvaluation,
  canManageProgramTeam,
  canReviewTask,
  canSubmitProgramEvaluation,
  canTransitionProgramStatus,
  canTransitionTaskStatus,
  computeBudgetVariance,
  computeKpiAchievement,
  computeMemberWorkload,
  computeOperationalProgress,
  computeProgramPerformanceSummary,
  getAllowedNextProgramStatuses,
  isActiveProgramStatus,
  migrateLegacyProgramFields,
  migrateLegacyTaskFields,
  normalizeProgramStatus,
} from './src/lib/programLogic.ts';

test('Phase 3 (1): Program creation/editing permissions & stable foreign keys', () => {
  const owner = { uid: 'u-owner', organizationRole: 'Organization Owner' as const, programPicUid: 'u-chair' };
  const core = { uid: 'u-core', organizationRole: 'Vice Chair' as const, programPicUid: 'u-chair' };
  const chair = { uid: 'u-chair', organizationRole: 'Organization Member' as const, programPicUid: 'u-chair' };
  const member = { uid: 'u-mem', organizationRole: 'Organization Member' as const, programPicUid: 'u-chair' };

  assert.equal(canEditProgramDetails(owner), true);
  assert.equal(canEditProgramDetails(core), true);
  assert.equal(canEditProgramDetails(chair), true);
  assert.equal(canEditProgramDetails(member), false);

  const blueprint = JSON.parse(fs.readFileSync('./firebase-blueprint.json', 'utf8'));
  const prgProps = blueprint.entities.Program.properties;
  for (const field of ['divisionId', 'picUid', 'background', 'objectives', 'targetBeneficiaries', 'expectedOutput', 'expectedOutcome', 'estimatedBudget', 'risksAndMitigation', 'startDate', 'endDate']) {
    assert.ok(field in prgProps, `Blueprint Program missing ${field}`);
  }
});

test('Phase 3 (2): Program submission flow (draft -> submitted, rejected -> submitted)', () => {
  const chair = { uid: 'u-chair', organizationRole: 'Organization Member' as const, programPicUid: 'u-chair' };
  const member = { uid: 'u-mem', organizationRole: 'Organization Member' as const, programPicUid: 'u-chair' };

  assert.equal(canTransitionProgramStatus('draft', 'submitted', chair).allowed, true);
  assert.equal(canTransitionProgramStatus('rejected', 'submitted', chair).allowed, true);
  assert.equal(canTransitionProgramStatus('draft', 'submitted', member).allowed, false);
});

test('Phase 3 (3): Owner-only approval/rejection & strict lifecycle transition matrix', () => {
  const owner = { uid: 'u-owner', organizationRole: 'Organization Owner' as const, programPicUid: 'u-chair' };
  const core = { uid: 'u-core', organizationRole: 'Vice Chair' as const, programPicUid: 'u-chair' };
  const chair = { uid: 'u-chair', organizationRole: 'Organization Member' as const, programPicUid: 'u-chair' };

  assert.equal(canApproveOrRejectProgram(owner), true);
  assert.equal(canApproveOrRejectProgram(core), false);
  assert.equal(canApproveOrRejectProgram(chair), false);

  assert.equal(canTransitionProgramStatus('submitted', 'approved', owner).allowed, true);
  assert.equal(canTransitionProgramStatus('submitted', 'rejected', owner).allowed, true);
  assert.equal(canTransitionProgramStatus('submitted', 'approved', core).allowed, false);
  assert.equal(canTransitionProgramStatus('submitted', 'rejected', chair).allowed, false);

  // Invalid transition jumps are blocked even for Owner
  assert.equal(canTransitionProgramStatus('draft', 'completed', owner).allowed, false);
  assert.equal(canTransitionProgramStatus('draft', 'evaluated', owner).allowed, false);
  assert.equal(canTransitionProgramStatus('submitted', 'evaluated', owner).allowed, false);

  // Only Owner can transition completed -> evaluated
  assert.equal(canTransitionProgramStatus('completed', 'evaluated', owner).allowed, true);
  assert.equal(canTransitionProgramStatus('completed', 'evaluated', chair).allowed, false);

  // Chair cannot archive or reopen archived programs
  assert.equal(canTransitionProgramStatus('draft', 'archived', chair).allowed, false);
  assert.equal(canTransitionProgramStatus('archived', 'planned', chair).allowed, false);
  assert.equal(canTransitionProgramStatus('draft', 'archived', core).allowed, true);

  assert.equal(CANONICAL_PROGRAM_STATUSES.length, 11);
  assert.ok(!getAllowedNextProgramStatuses('submitted', chair).includes('approved'));
});

test('Phase 3 (4): Program chairperson assignment permission', () => {
  assert.equal(canAssignProgramChair({ uid: 'u-owner', organizationRole: 'Organization Owner' }), true);
  assert.equal(canAssignProgramChair({ uid: 'u-core', organizationRole: 'Vice Chair' }), true);
  assert.equal(canAssignProgramChair({ uid: 'u-chair', organizationRole: 'Organization Member', programPicUid: 'u-chair' }), false);
  assert.equal(canAssignProgramChair({ uid: 'u-mem', organizationRole: 'Organization Member' }), false);
});

test('Phase 3 (5): Program team management never mutates primary org division', () => {
  const chair = { uid: 'u-chair', organizationRole: 'Organization Member' as const, programPicUid: 'u-chair' };
  const member = { uid: 'u-mem', organizationRole: 'Organization Member' as const, programPicUid: 'u-chair' };
  assert.equal(canManageProgramTeam(chair), true);
  assert.equal(canManageProgramTeam(member), false);

  const svc = fs.readFileSync('./src/services/campusService.ts', 'utf8');
  const teamStart = svc.indexOf('export async function upsertProgramTeamMember');
  assert.ok(teamStart > 0, 'upsertProgramTeamMember missing');
  const teamBlock = svc.slice(teamStart, svc.indexOf('export async function removeProgramTeamMember', teamStart));
  assert.ok(!teamBlock.includes('divisionName'), 'Program team membership must not overwrite primary divisionName');
});

test('Phase 3 (6): Task assignment permissions', () => {
  assert.equal(canAssignTask({ uid: 'u-owner', organizationRole: 'Organization Owner' }), true);
  assert.equal(canAssignTask({ uid: 'u-core', organizationRole: 'Vice Chair' }), true);
  assert.equal(canAssignTask({ uid: 'u-div', organizationRole: 'Organization Member', isDivisionCoordinatorOfTask: true }), true);
  assert.equal(canAssignTask({ uid: 'u-chair', organizationRole: 'Organization Member', isProgramChairOfTask: true }), true);
  assert.equal(canAssignTask({ uid: 'u-evt', organizationRole: 'Organization Member', isEventLeaderOfTask: true }), true);
  assert.equal(canAssignTask({ uid: 'u-mem', organizationRole: 'Organization Member', isTaskAssignee: true }), false);
});

test('Phase 3 (7): Task submission (in_review) and review (done / revision_required) permissions', () => {
  const assignee = { uid: 'u-mem', organizationRole: 'Organization Member' as const, isTaskAssignee: true };
  const bystander = { uid: 'u-other', organizationRole: 'Organization Member' as const, isTaskAssignee: false };
  const chair = { uid: 'u-chair', organizationRole: 'Organization Member' as const, isProgramChairOfTask: true };

  assert.equal(canReviewTask(assignee), false);
  assert.equal(canReviewTask(chair), true);

  // Assignee can move todo -> in_progress -> in_review
  assert.equal(canTransitionTaskStatus('todo', 'in_progress', assignee).allowed, true);
  assert.equal(canTransitionTaskStatus('in_progress', 'in_review', assignee).allowed, true);

  // Assignee CANNOT self-approve to done or request revision or reopen completed task
  assert.equal(canTransitionTaskStatus('in_review', 'done', assignee).allowed, false);
  assert.equal(canTransitionTaskStatus('in_progress', 'revision_required', assignee).allowed, false);
  assert.equal(canTransitionTaskStatus('done', 'in_progress', assignee).allowed, false);

  // Bystander cannot update at all
  assert.equal(canTransitionTaskStatus('todo', 'in_progress', bystander).allowed, false);

  // Reviewers can approve or request revision
  assert.equal(canTransitionTaskStatus('in_review', 'done', chair).allowed, true);
  assert.equal(canTransitionTaskStatus('in_review', 'revision_required', chair).allowed, true);
});

test('Phase 3 (8): Weighted milestone & operational progress computation', () => {
  const tasks = [
    { id: 't1', status: 'done' as const },
    { id: 't2', status: 'done' as const },
    { id: 't3', status: 'in_progress' as const },
    { id: 't4', status: 'todo' as const },
  ];
  const milestones = [
    { status: 'completed' as const, weight: 3, taskIds: [] },
    { status: 'in_progress' as const, weight: 1, taskIds: ['t1', 't2'] }, // auto-completed via linked tasks
    { status: 'not_started' as const, weight: 6, taskIds: ['t3'] },
  ];

  const op = computeOperationalProgress(tasks, milestones);
  assert.equal(op.basis, 'milestones_and_tasks');
  assert.equal(op.taskCompletionPercent, 50); // 2/4
  assert.equal(op.completedMilestones, 2);
  assert.equal(op.weightedMilestonePercent, 40); // (3+1)/(3+1+6) = 40%
  assert.equal(op.percent, 44); // 40*0.6 + 50*0.4 = 24 + 20 = 44%

  const tasksOnly = computeOperationalProgress(tasks, []);
  assert.equal(tasksOnly.basis, 'tasks_only');
  assert.equal(tasksOnly.percent, 50);

  const empty = computeOperationalProgress([], []);
  assert.equal(empty.basis, 'none');
  assert.equal(empty.percent, 0);
});

test('Phase 3 (9): KPI calculation & strict separation from operational progress', () => {
  // 25 / 30 = 83.33%
  const std = computeKpiAchievement({ kpiType: 'quantitative', baseline: 0, target: 30, actual: 25 });
  assert.equal(std.percent, 83.33);
  assert.equal(std.status, 'on_track');

  // Baseline-shifted: (30 - 10) / (50 - 10) = 50%
  const shifted = computeKpiAchievement({ kpiType: 'quantitative', baseline: 10, target: 50, actual: 30 });
  assert.equal(shifted.percent, 50);
  assert.equal(shifted.status, 'behind');

  // Reduction target (lower is better): (100 - 80) / (100 - 60) = 50%
  const reduction = computeKpiAchievement({ kpiType: 'quantitative', baseline: 100, target: 60, actual: 80 });
  assert.equal(reduction.percent, 50);

  // Zero baseline and zero target edge cases
  assert.equal(computeKpiAchievement({ kpiType: 'quantitative', baseline: 0, target: 0, actual: 0 }).percent, 100);
  assert.equal(computeKpiAchievement({ kpiType: 'quantitative', baseline: 0, target: 0, actual: 5 }).percent, 0);

  // Qualitative KPI returns null percent
  const qual = computeKpiAchievement({ kpiType: 'qualitative', baseline: 0, target: 10, actual: 10 });
  assert.equal(qual.percent, null);
  assert.equal(qual.status, 'qualitative');

  // STRICT SEPARATION: 100% tasks & milestones done, but NO KPIs measured -> pending_kpi_data (NOT achieved!)
  const summaryPending = computeProgramPerformanceSummary(
    [{ id: 't1', status: 'done' }],
    [{ status: 'completed', weight: 1, taskIds: ['t1'] }],
    [],
  );
  assert.equal(summaryPending.operational.percent, 100);
  assert.equal(summaryPending.kpiAveragePercent, null);
  assert.equal(summaryPending.performanceAssessment, 'pending_kpi_data');

  // 100% tasks done, but KPI at 40% -> below_target (NOT achieved!)
  const summaryBelow = computeProgramPerformanceSummary(
    [{ id: 't1', status: 'done' }],
    [{ status: 'completed', weight: 1, taskIds: ['t1'] }],
    [{ kpiType: 'quantitative', baseline: 0, target: 100, actual: 40 }],
  );
  assert.equal(summaryBelow.operational.percent, 100);
  assert.equal(summaryBelow.kpiAveragePercent, 40);
  assert.equal(summaryBelow.performanceAssessment, 'below_target');
});

test('Phase 3 (10): Evaluation permissions & budget variance calculation', () => {
  const owner = { uid: 'u-owner', organizationRole: 'Organization Owner' as const, programPicUid: 'u-chair' };
  const chair = { uid: 'u-chair', organizationRole: 'Organization Member' as const, programPicUid: 'u-chair' };
  const member = { uid: 'u-mem', organizationRole: 'Organization Member' as const, programPicUid: 'u-chair' };

  assert.equal(canSubmitProgramEvaluation(chair), true);
  assert.equal(canSubmitProgramEvaluation(owner), true);
  assert.equal(canSubmitProgramEvaluation(member), false);

  assert.equal(canFinalizeProgramEvaluation(owner), true);
  assert.equal(canFinalizeProgramEvaluation(chair), false);

  const variance = computeBudgetVariance({ budgetPlanned: 10000000, budgetRealized: 8500000 });
  assert.equal(variance.variance, 1500000);
  assert.equal(variance.utilizationPercent, 85);
});

test('Phase 3 (11): Workload calculation across task statuses & overdue', () => {
  const rows = computeMemberWorkload(
    [
      { uid: 'u1', fullName: 'Ayu', initials: 'AY' },
      { uid: 'u2', fullName: 'Budi', initials: 'BU' },
    ],
    [
      { picUid: 'u1', assigneeUid: 'u1', status: 'done', dueDate: '2026-01-01' },
      { picUid: 'u1', assigneeUid: 'u1', status: 'revision_required', dueDate: '2026-01-05' },
      { picUid: 'u2', assigneeUid: 'u2', status: 'in_review', dueDate: '2026-12-30' },
    ],
    '2026-06-01',
  );
  const ayu = rows.find((r) => r.uid === 'u1')!;
  const budi = rows.find((r) => r.uid === 'u2')!;
  assert.equal(ayu.totalTasks, 2);
  assert.equal(ayu.doneTasks, 1);
  assert.equal(ayu.revisionTasks, 1);
  assert.equal(ayu.overdueTasks, 1);
  assert.equal(budi.inReviewTasks, 1);
  assert.equal(budi.overdueTasks, 0);
});

test('Phase 3 (12): Calendar integration excludes archived programs & includes milestones', () => {
  const items = buildProgramCalendarItems(
    [
      { id: 'p1', name: 'Summit', endDate: '2026-09-10', status: 'in_progress', picName: 'Ayu' },
      { id: 'p2', name: 'Old Gala', endDate: '2026-08-01', status: 'archived', picName: 'Budi', archivedAt: '2026-08-02' },
    ],
    [
      { id: 'm1', programId: 'p1', title: 'Venue Locked', targetDate: '2026-07-15', status: 'completed', ownerName: 'Ayu' },
      { id: 'm2', programId: 'p2', title: 'Ignored', targetDate: '2026-07-20', status: 'not_started', ownerName: 'Budi' },
    ],
  );
  assert.equal(items.length, 2);
  assert.equal(items[0].kind, 'milestone');
  assert.equal(items[0].id, 'mls-m1');
  assert.equal(items[0].isDone, true);
  assert.equal(items[1].kind, 'program');
  assert.equal(items[1].id, 'prg-deadline-p1');
});

test('Phase 3 (13): Legacy dual-read migration & static security invariants', () => {
  assert.equal(normalizeProgramStatus('planning'), 'planned');
  assert.equal(normalizeProgramStatus('active'), 'in_progress');
  assert.equal(normalizeProgramStatus('completed'), 'completed');
  assert.equal(isActiveProgramStatus('active'), true);
  assert.equal(isActiveProgramStatus('in_progress'), true);
  assert.equal(isActiveProgramStatus('at_risk'), true);
  assert.equal(isActiveProgramStatus('archived'), false);

  const migratedPrg = migrateLegacyProgramFields({ id: 'p-old', name: 'Legacy', kpiTarget: 100, kpiCurrent: 40 });
  assert.equal(migratedPrg.kpiTarget, 100);
  assert.equal(migratedPrg.kpiCurrent, 40);

  const migratedTask = migrateLegacyTaskFields({ id: 't-old', picUid: 'u-old' });
  assert.equal(migratedTask.assigneeUid, 'u-old');

  const rules = fs.readFileSync('./firestore.rules', 'utf8');
  for (const sub of ['match /team/{memberUid}', 'match /milestones/{milestoneId}', 'match /kpis/{kpiId}', 'match /statusHistory/{entryId}', 'match /budgetItems/{itemId}', 'match /evaluation/{evalId}']) {
    assert.ok(rules.includes(sub), `firestore.rules missing ${sub}`);
  }
  assert.ok(rules.includes('revision_required'), 'firestore.rules missing revision_required');
  assert.ok(rules.includes('allow update, delete: if false'), 'statusHistory must be append-only');

  const workspaceSrc = fs.readFileSync('./src/components/ProgramWorkspace.tsx', 'utf8');
  for (const tab of ['overview', 'planning', 'team', 'timeline', 'milestones', 'tasks', 'budget', 'documents', 'reports', 'kpi', 'evaluation']) {
    assert.ok(workspaceSrc.includes(`'${tab}'`), `ProgramWorkspace missing tab ${tab}`);
  }

  const moduleViews = fs.readFileSync('./src/pages/ModuleViews.tsx', 'utf8');
  assert.ok(!moduleViews.includes('!bg-none'), 'ModuleViews must not contain !bg-none (preserves light-mode contrast)');
});
