/**
 * Pure, unit-testable Phase 3 Program & Task Management logic.
 * Zero Firebase imports so it runs cleanly under node:test.
 */

import type {
  OrganizationRole,
  Program,
  ProgramEvaluation,
  ProgramKpi,
  ProgramMilestone,
  ProgramStatus,
  TaskItem,
  TaskStatus,
} from '../types/campus';
import { isCoreOfficerRole, isOrgOwnerRole } from '../types/campus';

/* ==================== Program Lifecycle ==================== */

export const CANONICAL_PROGRAM_STATUSES = [
  'draft',
  'submitted',
  'approved',
  'rejected',
  'planned',
  'in_progress',
  'at_risk',
  'on_hold',
  'completed',
  'evaluated',
  'archived',
] as const;

export type CanonicalProgramStatus = (typeof CANONICAL_PROGRAM_STATUSES)[number];

/**
 * Dual-read normalization: maps legacy ('planning' | 'active' | 'completed')
 * and Phase 3 statuses onto the canonical 11-state lifecycle.
 */
export function normalizeProgramStatus(status: string | undefined | null): CanonicalProgramStatus {
  switch (status) {
    case 'planning':
    case 'planned':
      return 'planned';
    case 'active':
    case 'in_progress':
      return 'in_progress';
    case 'draft':
    case 'submitted':
    case 'approved':
    case 'rejected':
    case 'at_risk':
    case 'on_hold':
    case 'completed':
    case 'evaluated':
    case 'archived':
      return status;
    default:
      return 'draft';
  }
}

export function isActiveProgramStatus(status: string | undefined | null): boolean {
  const norm = normalizeProgramStatus(status);
  return norm === 'in_progress' || norm === 'at_risk' || norm === 'approved' || norm === 'planned';
}

export const PROGRAM_TRANSITIONS: Record<CanonicalProgramStatus, CanonicalProgramStatus[]> = {
  draft: ['submitted', 'archived'],
  submitted: ['approved', 'rejected', 'draft'],
  approved: ['planned', 'in_progress', 'on_hold', 'archived'],
  rejected: ['draft', 'submitted', 'archived'],
  planned: ['in_progress', 'on_hold', 'at_risk', 'archived'],
  in_progress: ['at_risk', 'on_hold', 'completed'],
  at_risk: ['in_progress', 'on_hold', 'completed'],
  on_hold: ['planned', 'in_progress', 'at_risk', 'archived'],
  completed: ['evaluated', 'archived', 'in_progress'],
  evaluated: ['archived'],
  archived: ['draft', 'planned'],
};

export interface ProgramActorContext {
  uid: string;
  organizationRole?: OrganizationRole | null;
  programPicUid?: string | null;
  programCreatedBy?: string | null;
  isDivisionCoordinatorOfProgram?: boolean;
  isPlatformAdmin?: boolean;
}

export function isProgramChairActor(actor: ProgramActorContext): boolean {
  if (!actor.uid) return false;
  if (actor.programPicUid) return actor.programPicUid === actor.uid;
  return Boolean(actor.programCreatedBy && actor.programCreatedBy === actor.uid);
}

export function canEditProgramDetails(actor: ProgramActorContext): boolean {
  return Boolean(
    actor.isPlatformAdmin ||
      isOrgOwnerRole(actor.organizationRole) ||
      isCoreOfficerRole(actor.organizationRole) ||
      isProgramChairActor(actor),
  );
}

export function canAssignProgramChair(actor: ProgramActorContext): boolean {
  return Boolean(
    actor.isPlatformAdmin ||
      isOrgOwnerRole(actor.organizationRole) ||
      isCoreOfficerRole(actor.organizationRole),
  );
}

export function canManageProgramTeam(actor: ProgramActorContext): boolean {
  return Boolean(
    actor.isPlatformAdmin ||
      isOrgOwnerRole(actor.organizationRole) ||
      isCoreOfficerRole(actor.organizationRole) ||
      isProgramChairActor(actor),
  );
}

export function canApproveOrRejectProgram(actor: ProgramActorContext): boolean {
  return Boolean(actor.isPlatformAdmin || isOrgOwnerRole(actor.organizationRole));
}

export function canTransitionProgramStatus(
  fromStatus: ProgramStatus | string,
  toStatus: CanonicalProgramStatus,
  actor: ProgramActorContext,
): { allowed: boolean; reason?: string } {
  const from = normalizeProgramStatus(fromStatus);
  if (from === toStatus) {
    return { allowed: false, reason: 'Program is already in this status.' };
  }
  const validTargets = PROGRAM_TRANSITIONS[from] ?? [];
  if (!validTargets.includes(toStatus)) {
    return { allowed: false, reason: `Cannot transition from "${from}" to "${toStatus}".` };
  }

  const isOwner = Boolean(actor.isPlatformAdmin || isOrgOwnerRole(actor.organizationRole));
  const isCore = isCoreOfficerRole(actor.organizationRole);
  const isChair = isProgramChairActor(actor);

  // Only authorized Owners can approve or reject submitted proposals.
  if (toStatus === 'approved' || toStatus === 'rejected') {
    if (!isOwner) {
      return { allowed: false, reason: 'Only Organization Owners can approve or reject program proposals.' };
    }
    return { allowed: true };
  }

  // Only Owners can finalize evaluation state directly to evaluated, or reopen completed/evaluated/archived programs.
  if (toStatus === 'evaluated') {
    if (!isOwner) {
      return { allowed: false, reason: 'Only Organization Owners can mark a program as Evaluated.' };
    }
    return { allowed: true };
  }

  if (from === 'archived' || (from === 'completed' && toStatus === 'in_progress')) {
    if (!isOwner && !isCore) {
      return { allowed: false, reason: 'Only Owners or Core Officers can reopen completed or archived programs.' };
    }
    return { allowed: true };
  }

  if (toStatus === 'archived') {
    if (!isOwner && !isCore) {
      return { allowed: false, reason: 'Only Owners or Core Officers can archive programs.' };
    }
    return { allowed: true };
  }

  // Submitting, planning, executing, flagging at risk, holding, completing: Owner, Core, or Program Chair.
  if (isOwner || isCore || isChair) {
    return { allowed: true };
  }

  return { allowed: false, reason: 'You do not have permission to change this program status.' };
}

export function getAllowedNextProgramStatuses(
  fromStatus: ProgramStatus | string,
  actor: ProgramActorContext,
): CanonicalProgramStatus[] {
  const from = normalizeProgramStatus(fromStatus);
  return (PROGRAM_TRANSITIONS[from] ?? []).filter(
    (target) => canTransitionProgramStatus(from, target, actor).allowed,
  );
}

/* ==================== Task Lifecycle & Review ==================== */

export const TASK_STATUS_FLOW: readonly TaskStatus[] = [
  'todo',
  'in_progress',
  'in_review',
  'revision_required',
  'done',
] as const;

export interface TaskActorContext {
  uid: string;
  organizationRole?: OrganizationRole | null;
  isDivisionCoordinatorOfTask?: boolean;
  isProgramChairOfTask?: boolean;
  isEventLeaderOfTask?: boolean;
  isTaskAssignee?: boolean;
  isPlatformAdmin?: boolean;
}

export function canReviewTask(actor: TaskActorContext): boolean {
  return Boolean(
    actor.isPlatformAdmin ||
      isOrgOwnerRole(actor.organizationRole) ||
      isCoreOfficerRole(actor.organizationRole) ||
      actor.isDivisionCoordinatorOfTask ||
      actor.isProgramChairOfTask ||
      actor.isEventLeaderOfTask,
  );
}

export function canAssignTask(actor: TaskActorContext): boolean {
  return canReviewTask(actor);
}

export function canTransitionTaskStatus(
  fromStatus: TaskStatus,
  toStatus: TaskStatus,
  actor: TaskActorContext,
): { allowed: boolean; reason?: string } {
  if (fromStatus === toStatus) return { allowed: true };
  const reviewer = canReviewTask(actor);
  if (reviewer) return { allowed: true };

  if (!actor.isTaskAssignee) {
    return { allowed: false, reason: 'Only the assigned owner or authorized leads can update this task.' };
  }

  // Completed tasks cannot be modified by regular members.
  if (fromStatus === 'done') {
    return { allowed: false, reason: 'Completed tasks can only be reopened by authorized leads.' };
  }

  // Regular assignees cannot self-approve to Completed or set Revision Required directly.
  if (toStatus === 'revision_required') {
    return { allowed: false, reason: 'Only reviewers can request revisions.' };
  }
  if (toStatus === 'done') {
    return {
      allowed: false,
      reason: 'Submit your task for review ("Under Review") so a lead can approve it as Completed.',
    };
  }

  return { allowed: true };
}

/* ==================== Operational Progress (Strictly Separate from KPI) ==================== */

export interface OperationalProgressResult {
  /** Combined operational execution % (0..100). */
  percent: number;
  completedTasks: number;
  totalTasks: number;
  taskCompletionPercent: number;
  completedMilestones: number;
  totalMilestones: number;
  weightedMilestonePercent: number;
  totalMilestoneWeight: number;
  completedMilestoneWeight: number;
  /** Clearly indicates what drove the operational metric. */
  basis: 'milestones_and_tasks' | 'milestones_only' | 'tasks_only' | 'none';
}

export function isMilestoneCompleted(
  milestone: Pick<ProgramMilestone, 'status' | 'taskIds'>,
  tasksById?: Map<string, Pick<TaskItem, 'status'>>,
): boolean {
  if (milestone.status === 'completed') return true;
  if (tasksById && milestone.taskIds && milestone.taskIds.length > 0) {
    const linked = milestone.taskIds.map((id) => tasksById.get(id)).filter(Boolean) as Pick<
      TaskItem,
      'status'
    >[];
    if (linked.length > 0 && linked.every((t) => t.status === 'done')) {
      return true;
    }
  }
  return false;
}

/**
 * Computes real operational progress from tasks and weighted milestones.
 * Never returns hardcoded values.
 *
 * When both milestones and tasks exist, milestones carry weighted execution progress
 * (auto-counting milestones completed directly or when all linked tasks are completed).
 * When only tasks exist, uses completedTasks / totalTasks.
 */
export function computeOperationalProgress(
  tasks: Pick<TaskItem, 'id' | 'status'>[],
  milestones: Pick<ProgramMilestone, 'status' | 'weight' | 'taskIds'>[],
): OperationalProgressResult {
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === 'done').length;
  const taskCompletionPercent =
    totalTasks > 0 ? round2((completedTasks / totalTasks) * 100) : 0;

  const tasksById = new Map<string, Pick<TaskItem, 'status'>>();
  tasks.forEach((t) => tasksById.set(t.id, t));

  const totalMilestones = milestones.length;
  let totalMilestoneWeight = 0;
  let completedMilestoneWeight = 0;
  let completedMilestones = 0;

  milestones.forEach((m) => {
    const weight = typeof m.weight === 'number' && Number.isFinite(m.weight) && m.weight > 0 ? m.weight : 1;
    totalMilestoneWeight += weight;
    if (isMilestoneCompleted(m, tasksById)) {
      completedMilestones += 1;
      completedMilestoneWeight += weight;
    }
  });

  const weightedMilestonePercent =
    totalMilestoneWeight > 0 ? round2((completedMilestoneWeight / totalMilestoneWeight) * 100) : 0;

  if (totalMilestones > 0 && totalTasks > 0) {
    // 60% weighted milestones + 40% task completion keeps both meaningful when both are tracked.
    const combined = round2(weightedMilestonePercent * 0.6 + taskCompletionPercent * 0.4);
    return {
      percent: combined,
      completedTasks,
      totalTasks,
      taskCompletionPercent,
      completedMilestones,
      totalMilestones,
      weightedMilestonePercent,
      totalMilestoneWeight,
      completedMilestoneWeight,
      basis: 'milestones_and_tasks',
    };
  }

  if (totalMilestones > 0) {
    return {
      percent: weightedMilestonePercent,
      completedTasks: 0,
      totalTasks: 0,
      taskCompletionPercent: 0,
      completedMilestones,
      totalMilestones,
      weightedMilestonePercent,
      totalMilestoneWeight,
      completedMilestoneWeight,
      basis: 'milestones_only',
    };
  }

  if (totalTasks > 0) {
    return {
      percent: taskCompletionPercent,
      completedTasks,
      totalTasks,
      taskCompletionPercent,
      completedMilestones: 0,
      totalMilestones: 0,
      weightedMilestonePercent: 0,
      totalMilestoneWeight: 0,
      completedMilestoneWeight: 0,
      basis: 'tasks_only',
    };
  }

  return {
    percent: 0,
    completedTasks: 0,
    totalTasks: 0,
    taskCompletionPercent: 0,
    completedMilestones: 0,
    totalMilestones: 0,
    weightedMilestonePercent: 0,
    totalMilestoneWeight: 0,
    completedMilestoneWeight: 0,
    basis: 'none',
  };
}

/* ==================== Output, Outcome & Impact KPIs ==================== */

export interface KpiAchievementResult {
  /** Achievement % rounded to 2 decimals (e.g. 25 / 30 -> 83.33). Null for qualitative KPIs or missing target. */
  percent: number | null;
  status: 'achieved' | 'on_track' | 'behind' | 'not_measured' | 'qualitative';
  isExceeding: boolean;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Auto-calculates KPI achievement percentage for quantitative KPIs.
 * - Standard positive target (e.g. baseline 0, target 30, actual 25 -> 83.33%).
 * - Baseline-shifted target (e.g. baseline 10, target 50, actual 30 -> 50%).
 * - Reduction target (target < baseline, e.g. baseline 100, target 60, actual 80 -> 50%).
 * - Does NOT infer success from operational task completion.
 */
export function computeKpiAchievement(
  kpi: Pick<ProgramKpi, 'kpiType' | 'baseline' | 'target' | 'actual'>,
): KpiAchievementResult {
  if (kpi.kpiType === 'qualitative') {
    return { percent: null, status: 'qualitative', isExceeding: false };
  }

  const target = kpi.target;
  const actual = kpi.actual;
  const baseline = typeof kpi.baseline === 'number' && Number.isFinite(kpi.baseline) ? kpi.baseline : 0;

  if (
    typeof target !== 'number' ||
    !Number.isFinite(target) ||
    typeof actual !== 'number' ||
    !Number.isFinite(actual)
  ) {
    return { percent: null, status: 'not_measured', isExceeding: false };
  }

  let percent: number;
  if (baseline === 0) {
    if (target === 0) {
      percent = actual === 0 ? 100 : 0;
    } else {
      percent = (actual / target) * 100;
    }
  } else if (target === baseline) {
    percent = actual >= target ? 100 : 0;
  } else if (target > baseline) {
    percent = ((actual - baseline) / (target - baseline)) * 100;
  } else {
    // Lower-is-better metric (e.g. reducing drop-off rate or error rate)
    percent = ((baseline - actual) / (baseline - target)) * 100;
  }

  const clamped = Math.max(0, round2(percent));
  const isExceeding = clamped > 100;

  return {
    percent: clamped,
    status: clamped >= 100 ? 'achieved' : clamped >= 70 ? 'on_track' : 'behind',
    isExceeding,
  };
}

export interface ProgramPerformanceSummary {
  operational: OperationalProgressResult;
  /** Strictly separate performance achievement across quantitative KPIs only. */
  kpiAveragePercent: number | null;
  measuredQuantitativeKpiCount: number;
  totalKpiCount: number;
  achievedKpiCount: number;
  behindKpiCount: number;
  qualitativeKpiCount: number;
  /**
   * Assessment guard: never auto-marks a program as successful merely because
   * operational tasks/milestones hit 100%.
   */
  performanceAssessment: 'achieved' | 'partial' | 'below_target' | 'pending_kpi_data';
}

export function computeProgramPerformanceSummary(
  tasks: Pick<TaskItem, 'id' | 'status'>[],
  milestones: Pick<ProgramMilestone, 'status' | 'weight' | 'taskIds'>[],
  kpis: Pick<ProgramKpi, 'kpiType' | 'baseline' | 'target' | 'actual'>[],
): ProgramPerformanceSummary {
  const operational = computeOperationalProgress(tasks, milestones);

  let quantSum = 0;
  let quantCount = 0;
  let achievedKpiCount = 0;
  let behindKpiCount = 0;
  let qualitativeKpiCount = 0;

  kpis.forEach((kpi) => {
    const res = computeKpiAchievement(kpi);
    if (res.status === 'qualitative') {
      qualitativeKpiCount += 1;
      return;
    }
    if (res.percent === null) return;
    quantCount += 1;
    // Cap each KPI contribution at 100% for portfolio average so one outlier cannot mask failures
    quantSum += Math.min(100, res.percent);
    if (res.status === 'achieved') achievedKpiCount += 1;
    if (res.status === 'behind') behindKpiCount += 1;
  });

  const kpiAveragePercent = quantCount > 0 ? round2(quantSum / quantCount) : null;

  let performanceAssessment: ProgramPerformanceSummary['performanceAssessment'] = 'pending_kpi_data';
  if (kpiAveragePercent !== null) {
    if (kpiAveragePercent >= 100 && behindKpiCount === 0) {
      performanceAssessment = 'achieved';
    } else if (kpiAveragePercent >= 70) {
      performanceAssessment = 'partial';
    } else {
      performanceAssessment = 'below_target';
    }
  }

  return {
    operational,
    kpiAveragePercent,
    measuredQuantitativeKpiCount: quantCount,
    totalKpiCount: kpis.length,
    achievedKpiCount,
    behindKpiCount,
    qualitativeKpiCount,
    performanceAssessment,
  };
}

/* ==================== Evaluation Permissions ==================== */

export function canSubmitProgramEvaluation(actor: ProgramActorContext): boolean {
  return Boolean(
    actor.isPlatformAdmin ||
      isOrgOwnerRole(actor.organizationRole) ||
      isCoreOfficerRole(actor.organizationRole) ||
      isProgramChairActor(actor),
  );
}

export function canFinalizeProgramEvaluation(actor: ProgramActorContext): boolean {
  return Boolean(actor.isPlatformAdmin || isOrgOwnerRole(actor.organizationRole));
}

export function computeBudgetVariance(
  evaluationOrProgram: Pick<ProgramEvaluation, 'budgetPlanned' | 'budgetRealized'> | { budgetPlanned?: number; budgetRealized?: number },
): { planned: number; realized: number; variance: number; utilizationPercent: number | null } {
  const planned = Math.max(0, Number(evaluationOrProgram.budgetPlanned ?? 0) || 0);
  const realized = Math.max(0, Number(evaluationOrProgram.budgetRealized ?? 0) || 0);
  const variance = planned - realized;
  const utilizationPercent = planned > 0 ? round2((realized / planned) * 100) : null;
  return { planned, realized, variance, utilizationPercent };
}

/* ==================== Workload & Calendar Integration ==================== */

export interface MemberWorkloadRow {
  uid: string;
  fullName: string;
  initials: string;
  totalTasks: number;
  todoTasks: number;
  inProgressTasks: number;
  inReviewTasks: number;
  revisionTasks: number;
  doneTasks: number;
  overdueTasks: number;
}

export function computeMemberWorkload(
  memberList: { uid: string; fullName: string; initials: string }[],
  tasks: Pick<TaskItem, 'picUid' | 'assigneeUid' | 'status' | 'dueDate'>[],
  todayIso: string,
): MemberWorkloadRow[] {
  const map = new Map<string, MemberWorkloadRow>();
  memberList.forEach((m) => {
    map.set(m.uid, {
      uid: m.uid,
      fullName: m.fullName,
      initials: m.initials,
      totalTasks: 0,
      todoTasks: 0,
      inProgressTasks: 0,
      inReviewTasks: 0,
      revisionTasks: 0,
      doneTasks: 0,
      overdueTasks: 0,
    });
  });

  tasks.forEach((t) => {
    const uid = t.assigneeUid || t.picUid;
    const row = map.get(uid);
    if (!row) return;
    row.totalTasks += 1;
    if (t.status === 'todo') row.todoTasks += 1;
    else if (t.status === 'in_progress') row.inProgressTasks += 1;
    else if (t.status === 'in_review') row.inReviewTasks += 1;
    else if (t.status === 'revision_required') row.revisionTasks += 1;
    else if (t.status === 'done') row.doneTasks += 1;

    if (t.status !== 'done' && t.dueDate && t.dueDate < todayIso) {
      row.overdueTasks += 1;
    }
  });

  return Array.from(map.values()).sort((a, b) => b.totalTasks - a.totalTasks || a.fullName.localeCompare(b.fullName));
}

export interface ProgramCalendarItem {
  id: string;
  kind: 'program' | 'milestone';
  date: string;
  title: string;
  programId: string;
  programName: string;
  status: string;
  ownerName: string;
  isDone: boolean;
}

export function buildProgramCalendarItems(
  programs: Pick<Program, 'id' | 'name' | 'endDate' | 'status' | 'picName' | 'archivedAt'>[],
  milestones: Pick<ProgramMilestone, 'id' | 'programId' | 'title' | 'targetDate' | 'status' | 'ownerName'>[],
): ProgramCalendarItem[] {
  const items: ProgramCalendarItem[] = [];
  const programById = new Map<string, Pick<Program, 'id' | 'name' | 'archivedAt'>>();

  programs.forEach((p) => {
    programById.set(p.id, p);
    if (p.archivedAt) return;
    if (p.endDate && /^\d{4}-\d{2}-\d{2}$/.test(p.endDate)) {
      const norm = normalizeProgramStatus(p.status);
      items.push({
        id: `prg-deadline-${p.id}`,
        kind: 'program',
        date: p.endDate,
        title: p.name,
        programId: p.id,
        programName: p.name,
        status: norm,
        ownerName: p.picName,
        isDone: norm === 'completed' || norm === 'evaluated' || norm === 'archived',
      });
    }
  });

  milestones.forEach((m) => {
    const parent = programById.get(m.programId);
    if (parent?.archivedAt) return;
    if (m.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(m.targetDate)) {
      items.push({
        id: `mls-${m.id}`,
        kind: 'milestone',
        date: m.targetDate,
        title: m.title,
        programId: m.programId,
        programName: parent?.name ?? '',
        status: m.status,
        ownerName: m.ownerName,
        isDone: m.status === 'completed',
      });
    }
  });

  return items.sort((a, b) => a.date.localeCompare(b.date));
}

/* ==================== Legacy Dual-Read Preservation ==================== */

export function migrateLegacyProgramFields(raw: Partial<Program> & { id: string; name: string }): Partial<Program> {
  return {
    ...raw,
    status: (raw.status ?? 'draft') as ProgramStatus,
    picName: raw.picName || 'TBD',
    period: raw.period || '',
    description: raw.description || '',
    // Keep legacy kpiTarget/kpiCurrent untouched when present
    kpiTarget: typeof raw.kpiTarget === 'number' ? raw.kpiTarget : undefined,
    kpiCurrent: typeof raw.kpiCurrent === 'number' ? raw.kpiCurrent : undefined,
  };
}

export function migrateLegacyTaskFields(raw: Partial<TaskItem> & { id: string; picUid: string }): Partial<TaskItem> {
  return {
    ...raw,
    // Dual-read assigneeUid falling back to legacy picUid without removing picUid
    assigneeUid: raw.assigneeUid || raw.picUid,
    attachments: Array.isArray(raw.attachments) ? raw.attachments : [],
  };
}
