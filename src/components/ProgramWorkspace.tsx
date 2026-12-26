import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileBarChart2,
  FileText,
  Flag,
  FolderKanban,
  History,
  LayoutDashboard,
  ListTodo,
  Loader2,
  Plus,
  Printer,
  Send,
  ShieldCheck,
  Target,
  Trash2,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import { Badge, PriorityBadge, ProgramStatusBadge, TaskStatusBadge } from './ui/Badge';
import { Input, Select, Textarea } from './ui/Input';
import { EmptyState } from './ui/EmptyState';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { TaskDetailModal, type TaskUpdatePayload } from './TaskDetailModal';
import { useLanguage } from '../context/LanguageContext';
import { useFirebase } from '../context/FirebaseContext';
import { useToast } from '../context/ToastContext';
import { getLocalDateIso, matchesTaskProgram } from '../lib/dateAndRelations';
import {
  canAssignProgramChair,
  canEditProgramDetails,
  canFinalizeProgramEvaluation,
  canManageProgramTeam,
  canSubmitProgramEvaluation,
  canTransitionProgramStatus,
  computeBudgetVariance,
  computeKpiAchievement,
  computeMemberWorkload,
  computeProgramPerformanceSummary,
  getAllowedNextProgramStatuses,
  isMilestoneCompleted,
  normalizeProgramStatus,
  type CanonicalProgramStatus,
  type ProgramActorContext,
} from '../lib/programLogic';
import {
  createProgramBudgetItem,
  createProgramKpi,
  createProgramMilestone,
  createTask,
  deleteProgramBudgetItem,
  deleteProgramKpi,
  deleteProgramMilestone,
  deleteTask,
  loadProgramWorkspace,
  removeProgramTeamMember,
  saveProgramEvaluation,
  transitionProgramStatus,
  updateProgram,
  updateProgramBudgetItem,
  updateProgramKpi,
  updateProgramMilestone,
  updateTaskDetails,
  upsertProgramTeamMember,
} from '../services/campusService';
import type {
  BudgetItemStatus,
  CampusEvent,
  Division,
  DocumentItem,
  EvaluationStatus,
  KpiCategory,
  KpiType,
  MilestoneStatus,
  Organization,
  OrganizationMember,
  Program,
  ProgramBudgetItem,
  ProgramEvaluation,
  ProgramKpi,
  ProgramMilestone,
  ProgramStatus,
  ProgramWorkspaceBundle,
  TaskItem,
  TaskPriority,
  TaskStatus,
} from '../types/campus';

type WorkspaceTab =
  | 'overview'
  | 'planning'
  | 'team'
  | 'timeline'
  | 'milestones'
  | 'tasks'
  | 'budget'
  | 'documents'
  | 'reports'
  | 'kpi'
  | 'evaluation';

export interface ProgramWorkspaceProps {
  program: Program;
  allPrograms: Program[];
  organization: Organization;
  divisions: Division[];
  members: OrganizationMember[];
  events: CampusEvent[];
  tasks: TaskItem[];
  documents: DocumentItem[];
  onBack: () => void;
  onProgramUpdated: (next: Program) => void;
  onTasksChange: (next: TaskItem[]) => void;
  onOpenEvent: (eventId: string) => void;
  onOpenDocuments: () => void;
}

const formatMoney = (amount: number, isId: boolean) => {
  try {
    return new Intl.NumberFormat(isId ? 'id-ID' : 'en-US', {
      style: 'currency',
      currency: isId ? 'IDR' : 'USD',
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return String(Math.round(amount));
  }
};

export function ProgramWorkspace({
  program,
  allPrograms,
  organization,
  divisions,
  members,
  events,
  tasks,
  documents,
  onBack,
  onProgramUpdated,
  onTasksChange,
  onOpenEvent,
  onOpenDocuments,
}: ProgramWorkspaceProps) {
  const { user, profile } = useFirebase();
  const { language, translateStatus, formatShortDate } = useLanguage();
  const { toast } = useToast();
  const isId = language === 'id';
  const todayIso = getLocalDateIso();

  const [tab, setTab] = useState<WorkspaceTab>('overview');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bundle, setBundle] = useState<ProgramWorkspaceBundle>({
    team: [],
    milestones: [],
    kpis: [],
    statusHistory: [],
    budgetItems: [],
    evaluation: null,
  });

  // Transition modal state
  const [transitionTarget, setTransitionTarget] = useState<CanonicalProgramStatus | null>(null);
  const [transitionReason, setTransitionReason] = useState('');
  const [transitionBusy, setTransitionBusy] = useState(false);

  // Planning form state
  const [planForm, setPlanForm] = useState({
    name: program.name,
    description: program.description,
    background: program.background ?? '',
    period: program.period,
    startDate: program.startDate ?? '',
    endDate: program.endDate ?? '',
    divisionId: program.divisionId ?? '',
    picUid: program.picUid ?? '',
    picName: program.picName,
    objectives: program.objectives ?? '',
    targetBeneficiaries: program.targetBeneficiaries ?? '',
    expectedOutput: program.expectedOutput ?? '',
    expectedOutcome: program.expectedOutcome ?? '',
    successIndicators: program.successIndicators ?? '',
    baselineSummary: program.baselineSummary ?? '',
    targetSummary: program.targetSummary ?? '',
    measurementMethods: program.measurementMethods ?? '',
    estimatedBudget: String(program.estimatedBudget ?? ''),
    risksAndMitigation: program.risksAndMitigation ?? '',
  });
  const [planBusy, setPlanBusy] = useState(false);

  // Team state
  const [teamUid, setTeamUid] = useState('');
  const [teamRole, setTeamRole] = useState('Supporting Member');
  const [teamResp, setTeamResp] = useState('');
  const [teamBusy, setTeamBusy] = useState(false);

  // Milestone form
  const [mlsForm, setMlsForm] = useState({
    title: '',
    description: '',
    targetDate: program.endDate ?? todayIso,
    ownerUid: program.picUid ?? user?.uid ?? '',
    criteria: '',
    weight: '1',
    status: 'not_started' as MilestoneStatus,
    taskIds: [] as string[],
  });
  const [mlsBusy, setMlsBusy] = useState(false);

  // Task form
  const [tskForm, setTskForm] = useState({
    title: '',
    description: '',
    picUid: program.picUid ?? user?.uid ?? '',
    priority: 'medium' as TaskPriority,
    startDate: todayIso,
    dueDate: program.endDate ?? todayIso,
    milestoneId: '',
  });
  const [tskBusy, setTskBusy] = useState(false);
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);

  // Budget form
  const [bgtForm, setBgtForm] = useState({
    title: '',
    category: 'Operations',
    plannedAmount: '',
    realizedAmount: '0',
    status: 'planned' as BudgetItemStatus,
    note: '',
  });
  const [bgtBusy, setBgtBusy] = useState(false);

  // KPI form
  const [kpiForm, setKpiForm] = useState({
    name: '',
    category: 'output' as KpiCategory,
    kpiType: 'quantitative' as KpiType,
    baseline: '0',
    target: '',
    actual: '0',
    unit: '',
    qualitativeTarget: '',
    qualitativeActual: '',
    measurementMethod: '',
    evidence: '',
    ownerUid: program.picUid ?? user?.uid ?? '',
    reportingDate: todayIso,
  });
  const [kpiBusy, setKpiBusy] = useState(false);
  const [editingKpi, setEditingKpi] = useState<ProgramKpi | null>(null);

  // Evaluation form
  const [evalForm, setEvalForm] = useState({
    objectiveAchievement: '',
    outputAchievement: '',
    outcomeAssessment: '',
    budgetPlanned: String(program.estimatedBudget ?? 0),
    budgetRealized: String(program.realizedBudget ?? 0),
    timelinePerformance: '',
    obstacles: '',
    lessonsLearned: '',
    recommendations: '',
    reviewNote: '',
  });
  const [evalBusy, setEvalBusy] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    kind: 'team' | 'milestone' | 'kpi' | 'budget';
    id: string;
    label: string;
  } | null>(null);

  const actor: ProgramActorContext = useMemo(
    () => ({
      uid: user?.uid ?? '',
      organizationRole: organization.currentUserRole,
      programPicUid: program.picUid ?? null,
      programCreatedBy: program.createdBy,
    }),
    [user?.uid, organization.currentUserRole, program.picUid, program.createdBy],
  );

  const canEdit = canEditProgramDetails(actor);
  const canAssignChair = canAssignProgramChair(actor);
  const canManageTeam = canManageProgramTeam(actor);
  const canSubmitEval = canSubmitProgramEvaluation(actor);
  const canFinalizeEval = canFinalizeProgramEvaluation(actor);
  const normStatus = normalizeProgramStatus(program.status);
  const nextStatuses = useMemo(
    () => getAllowedNextProgramStatuses(program.status, actor),
    [program.status, actor],
  );

  const programTasks = useMemo(
    () => tasks.filter((t) => matchesTaskProgram(t, program, allPrograms)),
    [tasks, program, allPrograms],
  );
  const programEvents = useMemo(
    () => events.filter((e) => !e.archivedAt && e.programId === program.id),
    [events, program.id],
  );
  const programDocs = useMemo(
    () =>
      documents.filter(
        (d) =>
          !d.archivedAt &&
          (d.programId === program.id ||
            (d.contextType === 'program' && d.contextName === program.name)),
      ),
    [documents, program.id, program.name],
  );
  const linkedDivision = useMemo(
    () => divisions.find((d) => d.id === program.divisionId) ?? null,
    [divisions, program.divisionId],
  );

  const perfSummary = useMemo(
    () => computeProgramPerformanceSummary(programTasks, bundle.milestones, bundle.kpis),
    [programTasks, bundle.milestones, bundle.kpis],
  );

  const totalBudgetPlanned = useMemo(() => {
    const sum = bundle.budgetItems.reduce((acc, b) => acc + b.plannedAmount, 0);
    return sum > 0 ? sum : program.estimatedBudget ?? 0;
  }, [bundle.budgetItems, program.estimatedBudget]);
  const totalBudgetRealized = useMemo(() => {
    const sum = bundle.budgetItems.reduce((acc, b) => acc + b.realizedAmount, 0);
    return sum > 0 ? sum : program.realizedBudget ?? 0;
  }, [bundle.budgetItems, program.realizedBudget]);
  const budgetStats = computeBudgetVariance({
    budgetPlanned: totalBudgetPlanned,
    budgetRealized: totalBudgetRealized,
  });

  const teamRosterForWorkload = useMemo(() => {
    const map = new Map<string, { uid: string; fullName: string; initials: string }>();
    if (program.picUid) {
      const m = members.find((x) => x.id === program.picUid);
      map.set(program.picUid, {
        uid: program.picUid,
        fullName: m?.fullName ?? program.picName,
        initials: m?.initials ?? program.picName.slice(0, 2).toUpperCase(),
      });
    }
    bundle.team.forEach((tm) => {
      map.set(tm.uid, { uid: tm.uid, fullName: tm.fullName, initials: tm.initials });
    });
    programTasks.forEach((t) => {
      const uid = t.assigneeUid || t.picUid;
      if (uid && !map.has(uid)) {
        map.set(uid, { uid, fullName: t.picName, initials: t.picInitials });
      }
    });
    return Array.from(map.values());
  }, [bundle.team, program.picUid, program.picName, members, programTasks]);

  const workloadRows = useMemo(
    () => computeMemberWorkload(teamRosterForWorkload, programTasks, todayIso),
    [teamRosterForWorkload, programTasks, todayIso],
  );

  const refreshWorkspace = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await loadProgramWorkspace(organization.id, program.id);
      setBundle(data);
      if (data.evaluation) {
        setEvalForm({
          objectiveAchievement: data.evaluation.objectiveAchievement,
          outputAchievement: data.evaluation.outputAchievement,
          outcomeAssessment: data.evaluation.outcomeAssessment,
          budgetPlanned: String(data.evaluation.budgetPlanned),
          budgetRealized: String(data.evaluation.budgetRealized),
          timelinePerformance: data.evaluation.timelinePerformance,
          obstacles: data.evaluation.obstacles,
          lessonsLearned: data.evaluation.lessonsLearned,
          recommendations: data.evaluation.recommendations,
          reviewNote: data.evaluation.reviewNote ?? '',
        });
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : isId ? 'Gagal memuat ruang kerja program.' : 'Unable to load program workspace.');
    } finally {
      setLoading(false);
    }
  }, [organization.id, program.id, isId]);

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace]);

  const handleLifecycleTransition = async () => {
    if (!transitionTarget || !user) return;
    if (transitionTarget === 'rejected' && !transitionReason.trim()) {
      toast.error(isId ? 'Alasan penolakan wajib diisi.' : 'Rejection reason is required.');
      return;
    }
    const check = canTransitionProgramStatus(program.status, transitionTarget, actor);
    if (!check.allowed) {
      toast.error(check.reason ?? 'Unauthorized');
      return;
    }
    setTransitionBusy(true);
    try {
      const hist = await transitionProgramStatus(
        organization.id,
        program,
        transitionTarget,
        { uid: user.uid, fullName: profile?.fullName ?? user.displayName ?? 'Member' },
        transitionReason.trim(),
      );
      onProgramUpdated({
        ...program,
        status: transitionTarget,
        rejectionReason: transitionTarget === 'rejected' ? transitionReason.trim() : transitionTarget === 'approved' ? '' : program.rejectionReason,
        approvedByUid: transitionTarget === 'approved' ? user.uid : program.approvedByUid,
        approvedAt: transitionTarget === 'approved' ? new Date().toISOString() : program.approvedAt,
        submittedAt: transitionTarget === 'submitted' ? new Date().toISOString() : program.submittedAt,
        archivedAt: transitionTarget === 'archived' ? new Date().toISOString() : program.status === 'archived' ? undefined : program.archivedAt,
      });
      setBundle((prev) => ({ ...prev, statusHistory: [hist, ...prev.statusHistory] }));
      toast.success(
        isId ? 'Status program diperbarui' : 'Program status updated',
        translateStatus(transitionTarget),
      );
      setTransitionTarget(null);
      setTransitionReason('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to transition status.');
    } finally {
      setTransitionBusy(false);
    }
  };

  const handleSavePlanning = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setPlanBusy(true);
    try {
      const chosenChair = members.find((m) => m.id === planForm.picUid);
      const estBudget = planForm.estimatedBudget.trim() ? Number(planForm.estimatedBudget) : undefined;
      const payload = {
        name: planForm.name.trim() || program.name,
        description: planForm.description.trim(),
        background: planForm.background.trim(),
        period: planForm.period.trim() || organization.period,
        startDate: planForm.startDate,
        endDate: planForm.endDate,
        divisionId: planForm.divisionId || undefined,
        picUid: canAssignChair ? (planForm.picUid || program.picUid) : program.picUid,
        picName: canAssignChair ? (chosenChair?.fullName ?? planForm.picName) : program.picName,
        objectives: planForm.objectives.trim(),
        targetBeneficiaries: planForm.targetBeneficiaries.trim(),
        expectedOutput: planForm.expectedOutput.trim(),
        expectedOutcome: planForm.expectedOutcome.trim(),
        successIndicators: planForm.successIndicators.trim(),
        baselineSummary: planForm.baselineSummary.trim(),
        targetSummary: planForm.targetSummary.trim(),
        measurementMethods: planForm.measurementMethods.trim(),
        estimatedBudget: Number.isFinite(estBudget) ? estBudget : undefined,
        risksAndMitigation: planForm.risksAndMitigation.trim(),
        status: program.status,
      };
      await updateProgram(organization.id, program.id, payload);
      onProgramUpdated({ ...program, ...payload });
      toast.success(isId ? 'Perencanaan program disimpan' : 'Program planning saved', payload.name);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save planning.');
    } finally {
      setPlanBusy(false);
    }
  };

  const handleAddTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !teamUid) return;
    const picked = members.find((m) => m.id === teamUid);
    if (!picked) return;
    const alreadyExists = bundle.team.some((t) => t.uid === picked.id);
    setTeamBusy(true);
    try {
      const saved = await upsertProgramTeamMember(organization.id, program.id, user.uid, {
        uid: picked.id,
        fullName: picked.fullName,
        initials: picked.initials,
        role: teamRole.trim() || 'Supporting Member',
        responsibility: teamResp.trim(),
        isUpdate: alreadyExists,
      });
      setBundle((prev) => ({
        ...prev,
        team: alreadyExists
          ? prev.team.map((t) => (t.uid === saved.uid ? saved : t))
          : [...prev.team, saved],
      }));
      setTeamUid('');
      setTeamResp('');
      toast.success(
        isId ? 'Tim program diperbarui' : 'Program team updated',
        picked.fullName,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update program team.');
    } finally {
      setTeamBusy(false);
    }
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || mlsForm.title.trim().length < 2) return;
    setMlsBusy(true);
    try {
      const owner = members.find((m) => m.id === mlsForm.ownerUid);
      const created = await createProgramMilestone(organization.id, program.id, user.uid, {
        title: mlsForm.title.trim(),
        description: mlsForm.description.trim(),
        targetDate: mlsForm.targetDate,
        ownerUid: owner?.id,
        ownerName: owner?.fullName ?? profile?.fullName ?? program.picName,
        criteria: mlsForm.criteria.trim(),
        taskIds: mlsForm.taskIds,
        weight: Math.max(0.5, Number(mlsForm.weight) || 1),
        status: mlsForm.status,
      });
      setBundle((prev) => ({
        ...prev,
        milestones: [...prev.milestones, created].sort((a, b) =>
          (a.targetDate || '9999').localeCompare(b.targetDate || '9999'),
        ),
      }));
      setMlsForm({
        title: '',
        description: '',
        targetDate: program.endDate ?? todayIso,
        ownerUid: program.picUid ?? user.uid,
        criteria: '',
        weight: '1',
        status: 'not_started',
        taskIds: [],
      });
      toast.success(isId ? 'Milestone ditambahkan' : 'Milestone created', created.title);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create milestone.');
    } finally {
      setMlsBusy(false);
    }
  };

  const handleToggleMilestoneStatus = async (m: ProgramMilestone, status: MilestoneStatus) => {
    try {
      await updateProgramMilestone(organization.id, program.id, m.id, { status });
      setBundle((prev) => ({
        ...prev,
        milestones: prev.milestones.map((x) =>
          x.id === m.id ? { ...x, status, completedAt: status === 'completed' ? new Date().toISOString() : undefined } : x,
        ),
      }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update milestone.');
    }
  };

  const handleCreateProgramTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || tskForm.title.trim().length < 2) return;
    setTskBusy(true);
    try {
      const pic = members.find((m) => m.id === (tskForm.picUid || user.uid));
      const created = await createTask(organization.id, user, {
        title: tskForm.title.trim(),
        description: tskForm.description.trim() || `Deliverable for ${program.name}`,
        picUid: pic?.id ?? user.uid,
        picName: pic?.fullName ?? profile?.fullName ?? 'Member',
        picInitials: pic?.initials ?? profile?.initials ?? 'M',
        priority: tskForm.priority,
        status: 'todo',
        startDate: tskForm.startDate,
        dueDate: tskForm.dueDate,
        contextType: 'program',
        contextName: program.name,
        divisionName: linkedDivision?.name ?? 'General',
        divisionId: linkedDivision?.id,
        programId: program.id,
        milestoneId: tskForm.milestoneId || undefined,
      });
      onTasksChange([...tasks, created].sort((a, b) => a.dueDate.localeCompare(b.dueDate)));
      // Also attach task ID to selected milestone if linked
      if (tskForm.milestoneId) {
        const targetMls = bundle.milestones.find((m) => m.id === tskForm.milestoneId);
        if (targetMls && !targetMls.taskIds.includes(created.id)) {
          const nextIds = [...targetMls.taskIds, created.id];
          await updateProgramMilestone(organization.id, program.id, targetMls.id, { taskIds: nextIds });
          setBundle((prev) => ({
            ...prev,
            milestones: prev.milestones.map((m) => (m.id === targetMls.id ? { ...m, taskIds: nextIds } : m)),
          }));
        }
      }
      setTskForm((prev) => ({ ...prev, title: '', description: '' }));
      toast.success(isId ? 'Tugas program dibuat' : 'Program task created', created.title);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create task.');
    } finally {
      setTskBusy(false);
    }
  };

  const handleUpdateTaskInWorkspace = async (taskId: string, updates: TaskUpdatePayload) => {
    const target = tasks.find((t) => t.id === taskId);
    if (!target) return;
    await updateTaskDetails(organization.id, taskId, updates, target.title);
    onTasksChange(
      tasks.map((t) => {
        if (t.id !== taskId) return t;
        return {
          ...t,
          ...updates,
          assigneeUid: updates.picUid ?? t.assigneeUid,
          isAssignedToCurrentUser: (updates.picUid ?? t.assigneeUid ?? t.picUid) === user?.uid,
        };
      }),
    );
  };

  const handleDeleteTaskInWorkspace = async (taskId: string) => {
    const target = tasks.find((t) => t.id === taskId);
    await deleteTask(organization.id, taskId, target?.title);
    onTasksChange(tasks.filter((t) => t.id !== taskId));
  };

  const handleAddBudgetItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || bgtForm.title.trim().length < 2) return;
    setBgtBusy(true);
    try {
      const created = await createProgramBudgetItem(organization.id, program.id, user.uid, {
        title: bgtForm.title.trim(),
        category: bgtForm.category.trim() || 'Operations',
        plannedAmount: Math.max(0, Number(bgtForm.plannedAmount) || 0),
        realizedAmount: Math.max(0, Number(bgtForm.realizedAmount) || 0),
        status: bgtForm.status,
        note: bgtForm.note.trim(),
      });
      setBundle((prev) => ({ ...prev, budgetItems: [...prev.budgetItems, created] }));
      setBgtForm({ title: '', category: 'Operations', plannedAmount: '', realizedAmount: '0', status: 'planned', note: '' });
      toast.success(isId ? 'Pos anggaran ditambahkan' : 'Budget item added', created.title);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add budget item.');
    } finally {
      setBgtBusy(false);
    }
  };

  const handleSaveKpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || kpiForm.name.trim().length < 2) return;
    setKpiBusy(true);
    try {
      const owner = members.find((m) => m.id === kpiForm.ownerUid);
      const isQuant = kpiForm.kpiType === 'quantitative';
      if (editingKpi) {
        const updates = {
          name: kpiForm.name.trim(),
          category: kpiForm.category,
          kpiType: kpiForm.kpiType,
          baseline: isQuant ? Number(kpiForm.baseline) || 0 : undefined,
          target: isQuant ? Number(kpiForm.target) || 0 : undefined,
          actual: isQuant ? Number(kpiForm.actual) || 0 : undefined,
          unit: isQuant ? kpiForm.unit.trim() : undefined,
          qualitativeTarget: !isQuant ? kpiForm.qualitativeTarget.trim() : undefined,
          qualitativeActual: !isQuant ? kpiForm.qualitativeActual.trim() : undefined,
          measurementMethod: kpiForm.measurementMethod.trim(),
          evidence: kpiForm.evidence.trim(),
          ownerName: owner?.fullName ?? editingKpi.ownerName,
          reportingDate: kpiForm.reportingDate,
        };
        await updateProgramKpi(organization.id, program.id, editingKpi.id, user.uid, updates);
        setBundle((prev) => ({
          ...prev,
          kpis: prev.kpis.map((k) => (k.id === editingKpi.id ? { ...k, ...updates } : k)),
        }));
        setEditingKpi(null);
        toast.success(isId ? 'KPI diperbarui' : 'KPI updated', updates.name);
      } else {
        const created = await createProgramKpi(organization.id, program.id, user.uid, {
          name: kpiForm.name.trim(),
          category: kpiForm.category,
          kpiType: kpiForm.kpiType,
          baseline: isQuant ? Number(kpiForm.baseline) || 0 : undefined,
          target: isQuant ? Number(kpiForm.target) || 0 : undefined,
          actual: isQuant ? Number(kpiForm.actual) || 0 : undefined,
          unit: isQuant ? kpiForm.unit.trim() : undefined,
          qualitativeTarget: !isQuant ? kpiForm.qualitativeTarget.trim() : undefined,
          qualitativeActual: !isQuant ? kpiForm.qualitativeActual.trim() : undefined,
          measurementMethod: kpiForm.measurementMethod.trim(),
          evidence: kpiForm.evidence.trim(),
          ownerUid: owner?.id,
          ownerName: owner?.fullName ?? profile?.fullName ?? program.picName,
          reportingDate: kpiForm.reportingDate,
        });
        setBundle((prev) => ({ ...prev, kpis: [...prev.kpis, created] }));
        toast.success(isId ? 'KPI ditambahkan' : 'KPI added', created.name);
      }
      setKpiForm({
        name: '',
        category: 'output',
        kpiType: 'quantitative',
        baseline: '0',
        target: '',
        actual: '0',
        unit: '',
        qualitativeTarget: '',
        qualitativeActual: '',
        measurementMethod: '',
        evidence: '',
        ownerUid: program.picUid ?? user.uid,
        reportingDate: todayIso,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save KPI.');
    } finally {
      setKpiBusy(false);
    }
  };

  const handleSaveEvaluation = async (nextStatus: EvaluationStatus) => {
    if (!user) return;
    setEvalBusy(true);
    try {
      const saved = await saveProgramEvaluation(
        organization.id,
        program.id,
        { uid: user.uid, fullName: profile?.fullName ?? user.displayName ?? 'Member' },
        {
          objectiveAchievement: evalForm.objectiveAchievement.trim(),
          outputAchievement: evalForm.outputAchievement.trim(),
          outcomeAssessment: evalForm.outcomeAssessment.trim(),
          budgetPlanned: Math.max(0, Number(evalForm.budgetPlanned) || totalBudgetPlanned),
          budgetRealized: Math.max(0, Number(evalForm.budgetRealized) || totalBudgetRealized),
          timelinePerformance: evalForm.timelinePerformance.trim(),
          obstacles: evalForm.obstacles.trim(),
          lessonsLearned: evalForm.lessonsLearned.trim(),
          recommendations: evalForm.recommendations.trim(),
          reviewNote: evalForm.reviewNote.trim(),
          status: nextStatus,
          exists: Boolean(bundle.evaluation),
        },
      );
      setBundle((prev) => ({ ...prev, evaluation: saved }));
      if (nextStatus === 'finalized' && canFinalizeEval && normalizeProgramStatus(program.status) === 'completed') {
        await transitionProgramStatus(
          organization.id,
          program,
          'evaluated',
          { uid: user.uid, fullName: profile?.fullName ?? user.displayName ?? 'Owner' },
          evalForm.reviewNote.trim() || 'Evaluation finalized by owner',
        );
        onProgramUpdated({ ...program, status: 'evaluated' });
      }
      toast.success(
        nextStatus === 'finalized'
          ? isId ? 'Evaluasi difinalisasi' : 'Evaluation finalized'
          : nextStatus === 'submitted'
          ? isId ? 'Evaluasi diajukan' : 'Evaluation submitted'
          : isId ? 'Draf evaluasi disimpan' : 'Evaluation draft saved',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save evaluation.');
    } finally {
      setEvalBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm) return;
    try {
      if (deleteConfirm.kind === 'team') {
        await removeProgramTeamMember(organization.id, program.id, deleteConfirm.id);
        setBundle((prev) => ({ ...prev, team: prev.team.filter((t) => t.uid !== deleteConfirm.id) }));
      } else if (deleteConfirm.kind === 'milestone') {
        await deleteProgramMilestone(organization.id, program.id, deleteConfirm.id);
        setBundle((prev) => ({ ...prev, milestones: prev.milestones.filter((m) => m.id !== deleteConfirm.id) }));
      } else if (deleteConfirm.kind === 'kpi') {
        await deleteProgramKpi(organization.id, program.id, deleteConfirm.id);
        setBundle((prev) => ({ ...prev, kpis: prev.kpis.filter((k) => k.id !== deleteConfirm.id) }));
      } else if (deleteConfirm.kind === 'budget') {
        await deleteProgramBudgetItem(organization.id, program.id, deleteConfirm.id);
        setBundle((prev) => ({ ...prev, budgetItems: prev.budgetItems.filter((b) => b.id !== deleteConfirm.id) }));
      }
      toast.success(isId ? 'Berhasil dihapus' : 'Removed', deleteConfirm.label);
      setDeleteConfirm(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete item.');
    }
  };

  const tabs: { id: WorkspaceTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: isId ? 'Ringkasan' : 'Overview', icon: <LayoutDashboard className="h-3.5 w-3.5" /> },
    { id: 'planning', label: isId ? 'Perencanaan' : 'Planning', icon: <FolderKanban className="h-3.5 w-3.5" /> },
    { id: 'team', label: isId ? 'Tim' : 'Team', icon: <Users className="h-3.5 w-3.5" /> },
    { id: 'timeline', label: isId ? 'Linimasa' : 'Timeline', icon: <Calendar className="h-3.5 w-3.5" /> },
    { id: 'milestones', label: 'Milestones', icon: <Flag className="h-3.5 w-3.5" /> },
    { id: 'tasks', label: isId ? `Tugas (${programTasks.length})` : `Tasks (${programTasks.length})`, icon: <ListTodo className="h-3.5 w-3.5" /> },
    { id: 'budget', label: isId ? 'Anggaran' : 'Budget', icon: <Wallet className="h-3.5 w-3.5" /> },
    { id: 'documents', label: isId ? `Dokumen (${programDocs.length})` : `Documents (${programDocs.length})`, icon: <FileText className="h-3.5 w-3.5" /> },
    { id: 'reports', label: isId ? 'Laporan' : 'Reports', icon: <FileBarChart2 className="h-3.5 w-3.5" /> },
    { id: 'kpi', label: isId ? `Output & KPI (${bundle.kpis.length})` : `Output & KPI (${bundle.kpis.length})`, icon: <Target className="h-3.5 w-3.5" /> },
    { id: 'evaluation', label: isId ? 'Evaluasi' : 'Evaluation', icon: <ClipboardCheck className="h-3.5 w-3.5" /> },
  ];

  const timelineItems = useMemo(() => {
    const items: { id: string; date: string; kind: 'program' | 'milestone' | 'task' | 'event'; title: string; status: string; meta: string }[] = [];
    if (program.startDate) {
      items.push({ id: 'p-start', date: program.startDate, kind: 'program', title: isId ? 'Mulai Program' : 'Program Start', status: normStatus, meta: program.picName });
    }
    bundle.milestones.forEach((m) => {
      if (m.targetDate) {
        items.push({ id: `m-${m.id}`, date: m.targetDate, kind: 'milestone', title: m.title, status: m.status, meta: `${m.ownerName} · ${isId ? 'Bobot' : 'Weight'} ${m.weight}` });
      }
    });
    programTasks.forEach((t) => {
      items.push({ id: `t-${t.id}`, date: t.dueDate, kind: 'task', title: t.title, status: t.status, meta: t.picName });
    });
    programEvents.forEach((ev) => {
      items.push({ id: `e-${ev.id}`, date: ev.date, kind: 'event', title: ev.name, status: ev.status, meta: ev.location });
    });
    if (program.endDate) {
      items.push({ id: 'p-end', date: program.endDate, kind: 'program', title: isId ? 'Target Selesai Program' : 'Program Target End', status: normStatus, meta: program.picName });
    }
    return items.sort((a, b) => a.date.localeCompare(b.date));
  }, [program, bundle.milestones, programTasks, programEvents, normStatus, isId]);

  const assessmentBadge = () => {
    switch (perfSummary.performanceAssessment) {
      case 'achieved':
        return <Badge tone="mint" icon={<ShieldCheck className="h-3 w-3" />}>{isId ? 'Target KPI Tercapai' : 'KPIs Achieved'}</Badge>;
      case 'partial':
        return <Badge tone="amber" icon={<Clock className="h-3 w-3" />}>{isId ? 'Capaian Sebagian' : 'Partially Achieved'}</Badge>;
      case 'below_target':
        return <Badge tone="pink" icon={<AlertTriangle className="h-3 w-3" />}>{isId ? 'Di Bawah Target' : 'Below Target'}</Badge>;
      default:
        return <Badge tone="neutral">{isId ? 'Menunggu Data KPI' : 'Awaiting KPI Data'}</Badge>;
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col gap-3.5 sm:gap-4 rounded-[18px] sm:rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--shadow-card)] lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onBack}>
              <ArrowLeft className="h-3.5 w-3.5" />
              {isId ? 'Semua Program' : 'All Programs'}
            </Button>
            <ProgramStatusBadge status={program.status} />
            {linkedDivision ? <Badge tone="violet">{linkedDivision.name}</Badge> : null}
          </div>
          <h2 className="font-display text-xl sm:text-3xl font-bold tracking-[-0.025em] text-[var(--text-primary)] leading-tight">
            {program.name}
          </h2>
          <p className="max-w-3xl text-[13px] sm:text-sm text-[var(--text-secondary)]">
            {program.description || (isId ? 'Belum ada ringkasan deskripsi.' : 'No program summary yet.')}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-[var(--text-muted)]">
            <span>{isId ? 'Ketua Program' : 'Program Chair'}: <strong className="text-[var(--text-primary)]">{program.picName}</strong></span>
            <span>{isId ? 'Periode' : 'Period'}: <strong className="text-[var(--text-primary)]">{program.period}</strong></span>
            {program.startDate || program.endDate ? (
              <span>{program.startDate ? formatShortDate(program.startDate) : '—'} → {program.endDate ? formatShortDate(program.endDate) : '—'}</span>
            ) : null}
          </div>
          {normStatus === 'rejected' && program.rejectionReason ? (
            <div className="rounded-[10px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3.5 py-2 text-xs text-[var(--status-high-text)]">
              <strong>{isId ? 'Alasan Penolakan:' : 'Rejection Reason:'}</strong> {program.rejectionReason}
            </div>
          ) : null}
        </div>

        {/* Lifecycle Action Controls */}
        {nextStatuses.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {nextStatuses.map((st) => {
              const isApprove = st === 'approved';
              const isReject = st === 'rejected';
              const isSubmit = st === 'submitted';
              return (
                <Button
                  key={st}
                  variant={isApprove || isSubmit ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => {
                    setTransitionTarget(st);
                    setTransitionReason('');
                  }}
                >
                  {isApprove ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
                  {isReject ? <XCircle className="h-3.5 w-3.5" /> : null}
                  {isSubmit ? <Send className="h-3.5 w-3.5" /> : null}
                  {translateStatus(st)}
                </Button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Dual Separate Metrics Strip: Operational Progress vs KPI Performance Achievement */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-4">
        <Card padding="sm" className="space-y-1.5 sm:space-y-2">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-mono text-[var(--text-muted)]">
            <span className="truncate">{isId ? 'Operasional' : 'Operational'}</span>
            <span className="font-bold text-[var(--text-primary)] tabular-nums shrink-0">{perfSummary.operational.percent}%</span>
          </div>
          <div className="h-2 sm:h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#5e81f4] to-[#23d5ab] transition-all"
              style={{ width: `${Math.min(100, perfSummary.operational.percent)}%` }}
            />
          </div>
          <p className="text-[10.5px] sm:text-[11px] text-[var(--text-secondary)]">
            {perfSummary.operational.completedTasks}/{perfSummary.operational.totalTasks} {isId ? 'tugas' : 'tasks'} · {perfSummary.operational.completedMilestones}/{perfSummary.operational.totalMilestones} milestone
          </p>
        </Card>

        <Card padding="sm" className="space-y-1.5 sm:space-y-2">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-mono text-[var(--text-muted)]">
            <span className="truncate">{isId ? 'Capaian KPI' : 'KPI Score'}</span>
            <span className="font-bold text-[var(--text-primary)] tabular-nums shrink-0">
              {perfSummary.kpiAveragePercent !== null ? `${perfSummary.kpiAveragePercent}%` : '—'}
            </span>
          </div>
          <div className="h-2 sm:h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#9381ff] to-[#ffd84d] transition-all"
              style={{ width: `${Math.min(100, perfSummary.kpiAveragePercent ?? 0)}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            {assessmentBadge()}
          </div>
        </Card>

        <Card padding="sm" className="space-y-1 sm:space-y-1.5">
          <div className="text-[11px] sm:text-xs font-mono text-[var(--text-muted)] truncate">{isId ? 'Realisasi Anggaran' : 'Budget Utilization'}</div>
          <div className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)] tabular-nums break-words">
            {formatMoney(budgetStats.realized, isId)}
          </div>
          <p className="text-[10.5px] sm:text-[11px] text-[var(--text-secondary)] tabular-nums">
            {isId ? 'dari' : 'of'} {formatMoney(budgetStats.planned, isId)}
            {budgetStats.utilizationPercent !== null ? ` (${budgetStats.utilizationPercent}%)` : ''}
          </p>
        </Card>

        <Card padding="sm" className="space-y-1 sm:space-y-1.5">
          <div className="text-[11px] sm:text-xs font-mono text-[var(--text-muted)] truncate">{isId ? 'Tim & Acara' : 'Team & Events'}</div>
          <div className="font-display text-base sm:text-lg font-bold text-[var(--text-primary)] tabular-nums leading-snug">
            {bundle.team.length} {isId ? 'tim' : 'team'} · {programEvents.length} {isId ? 'acara' : 'events'}
          </div>
          <p className="text-[10.5px] sm:text-[11px] text-[var(--text-secondary)]">
            {programDocs.length} {isId ? 'dokumen terkait' : 'linked documents'}
          </p>
        </Card>
      </div>

      {/* Scrollable Workspace Tabs */}
      <div className="-mx-3.5 px-3.5 sm:mx-0 sm:px-0 flex gap-1.5 overflow-x-auto pb-1 snap-x">
        {tabs.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-2 font-mono text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white dark:border-[#ffd84d] dark:bg-[#ffd84d] dark:text-[#111524]'
                  : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <Card padding="lg" className="flex items-center justify-center gap-2 text-sm text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin" />
          {isId ? 'Memuat data ruang kerja program...' : 'Loading program workspace data...'}
        </Card>
      ) : loadError ? (
        <Card padding="md" className="border-[var(--status-high-border)] bg-[var(--status-high-bg)] text-sm text-[var(--status-high-text)]">
          {loadError}
        </Card>
      ) : (
        <>
          {/* 1. OVERVIEW */}
          {tab === 'overview' ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <Card padding="md" className="space-y-4 lg:col-span-2">
                <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  {isId ? 'Ringkasan Eksekusi & Kinerja' : 'Execution & Performance Summary'}
                </h3>
                <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 p-3.5 text-xs text-[var(--text-secondary)]">
                  {isId
                    ? 'Progres operasional (penyelesaian tugas & bobot milestone) dipisahkan secara tegas dari capaian KPI (output, outcome, dan dampak). Program tidak otomatis dianggap berhasil hanya karena tugas selesai 100%.'
                    : 'Operational progress (tasks & weighted milestones) is strictly separated from KPI performance (output, outcome, and impact). A program is never auto-classified as successful solely because execution tasks reach 100%.'}
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <div className="font-mono text-[11px] uppercase text-[var(--text-muted)]">{isId ? 'Latar Belakang' : 'Background'}</div>
                    <p className="mt-1 text-sm text-[var(--text-primary)] whitespace-pre-wrap">{program.background || '—'}</p>
                  </div>
                  <div>
                    <div className="font-mono text-[11px] uppercase text-[var(--text-muted)]">{isId ? 'Tujuan Utama' : 'Objectives'}</div>
                    <p className="mt-1 text-sm text-[var(--text-primary)] whitespace-pre-wrap">{program.objectives || '—'}</p>
                  </div>
                  <div>
                    <div className="font-mono text-[11px] uppercase text-[var(--text-muted)]">{isId ? 'Target Penerima Manfaat' : 'Target Beneficiaries'}</div>
                    <p className="mt-1 text-sm text-[var(--text-primary)]">{program.targetBeneficiaries || '—'}</p>
                  </div>
                  <div>
                    <div className="font-mono text-[11px] uppercase text-[var(--text-muted)]">{isId ? 'Output & Outcome Diharapkan' : 'Expected Output & Outcome'}</div>
                    <p className="mt-1 text-sm text-[var(--text-primary)]">
                      {program.expectedOutput || '—'}
                      {program.expectedOutcome ? ` → ${program.expectedOutcome}` : ''}
                    </p>
                  </div>
                </div>
                {programEvents.length > 0 ? (
                  <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                    <div className="font-mono text-[11px] uppercase text-[var(--text-muted)]">
                      {isId ? 'Acara Terkait' : 'Linked Events'}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {programEvents.map((ev) => (
                        <Button key={ev.id} variant="outline" size="sm" onClick={() => onOpenEvent(ev.id)}>
                          {ev.name} · {formatShortDate(ev.date)}
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </Card>

              <Card padding="md" className="space-y-3">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-[var(--brand-primary)] dark:text-[#ffd84d]" />
                  <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                    {isId ? 'Riwayat Status' : 'Status History'}
                  </h3>
                </div>
                {bundle.statusHistory.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">{isId ? 'Belum ada riwayat transisi status.' : 'No status transitions logged yet.'}</p>
                ) : (
                  <ul className="space-y-2.5">
                    {bundle.statusHistory.slice(0, 10).map((entry) => (
                      <li key={entry.id} className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 p-2.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2 font-mono">
                          <span className="font-bold text-[var(--text-primary)]">
                            {entry.fromStatus === 'new' ? (isId ? 'Baru' : 'New') : translateStatus(entry.fromStatus)} → {translateStatus(entry.toStatus)}
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)]">{entry.createdAt ? formatShortDate(entry.createdAt.slice(0, 10)) : ''}</span>
                        </div>
                        <div className="text-[var(--text-secondary)]">{entry.actorName}</div>
                        {entry.reason ? <div className="italic text-[var(--text-muted)]">“{entry.reason}”</div> : null}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          ) : null}

          {/* 2. PLANNING */}
          {tab === 'planning' ? (
            <Card padding="md">
              <form onSubmit={(e) => void handleSavePlanning(e)} className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                    {isId ? 'Informasi Dasar & Perencanaan' : 'Basic Information & Planning'}
                  </h3>
                  {!canEdit ? (
                    <Badge tone="neutral">{isId ? 'Hanya Baca' : 'Read Only'}</Badge>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Input label={isId ? 'Nama Program' : 'Program Name'} value={planForm.name} disabled={!canEdit} onChange={(e) => setPlanForm((p) => ({ ...p, name: e.target.value }))} />
                  <Input label={isId ? 'Periode Organisasi' : 'Organizational Period'} value={planForm.period} disabled={!canEdit} onChange={(e) => setPlanForm((p) => ({ ...p, period: e.target.value }))} />
                  <Select
                    label={isId ? 'Divisi Penanggung Jawab' : 'Responsible Division'}
                    value={planForm.divisionId}
                    disabled={!canEdit}
                    onChange={(e) => setPlanForm((p) => ({ ...p, divisionId: e.target.value }))}
                    options={[
                      { value: '', label: isId ? 'Lintas Divisi / Organisasi' : 'Cross-division / Organization' },
                      ...divisions.map((d) => ({ value: d.id, label: d.name })),
                    ]}
                  />
                  <Select
                    label={isId ? 'Ketua Program (picUid)' : 'Program Chair (picUid)'}
                    value={planForm.picUid}
                    disabled={!canAssignChair}
                    onChange={(e) => setPlanForm((p) => ({ ...p, picUid: e.target.value }))}
                    options={[
                      ...(planForm.picUid ? [] : [{ value: '', label: planForm.picName || '—' }]),
                      ...members.map((m) => ({ value: m.id, label: `${m.fullName} · ${m.divisionName}` })),
                    ]}
                  />
                  <Input label={isId ? 'Tanggal Mulai' : 'Start Date'} type="date" value={planForm.startDate} disabled={!canEdit} onChange={(e) => setPlanForm((p) => ({ ...p, startDate: e.target.value }))} />
                  <Input label={isId ? 'Tanggal Selesai' : 'End Date'} type="date" value={planForm.endDate} disabled={!canEdit} onChange={(e) => setPlanForm((p) => ({ ...p, endDate: e.target.value }))} />
                  <Input label={isId ? 'Estimasi Anggaran' : 'Estimated Budget'} type="number" min="0" value={planForm.estimatedBudget} disabled={!canEdit} onChange={(e) => setPlanForm((p) => ({ ...p, estimatedBudget: e.target.value }))} />
                  <Input label={isId ? 'Target Penerima Manfaat' : 'Target Beneficiaries'} value={planForm.targetBeneficiaries} disabled={!canEdit} onChange={(e) => setPlanForm((p) => ({ ...p, targetBeneficiaries: e.target.value }))} />
                </div>
                <Textarea label={isId ? 'Deskripsi' : 'Description'} value={planForm.description} disabled={!canEdit} onChange={(e) => setPlanForm((p) => ({ ...p, description: e.target.value }))} />
                <Textarea label={isId ? 'Latar Belakang' : 'Background'} value={planForm.background} disabled={!canEdit} onChange={(e) => setPlanForm((p) => ({ ...p, background: e.target.value }))} />
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Textarea label={isId ? 'Tujuan' : 'Objectives'} value={planForm.objectives} disabled={!canEdit} onChange={(e) => setPlanForm((p) => ({ ...p, objectives: e.target.value }))} />
                  <Textarea label={isId ? 'Indikator Keberhasilan' : 'Success Indicators'} value={planForm.successIndicators} disabled={!canEdit} onChange={(e) => setPlanForm((p) => ({ ...p, successIndicators: e.target.value }))} />
                  <Textarea label={isId ? 'Output yang Diharapkan' : 'Expected Output'} value={planForm.expectedOutput} disabled={!canEdit} onChange={(e) => setPlanForm((p) => ({ ...p, expectedOutput: e.target.value }))} />
                  <Textarea label={isId ? 'Outcome yang Diharapkan' : 'Expected Outcome'} value={planForm.expectedOutcome} disabled={!canEdit} onChange={(e) => setPlanForm((p) => ({ ...p, expectedOutcome: e.target.value }))} />
                  <Textarea label={isId ? 'Ringkasan Baseline' : 'Baseline Summary'} value={planForm.baselineSummary} disabled={!canEdit} onChange={(e) => setPlanForm((p) => ({ ...p, baselineSummary: e.target.value }))} />
                  <Textarea label={isId ? 'Ringkasan Nilai Target' : 'Target Values Summary'} value={planForm.targetSummary} disabled={!canEdit} onChange={(e) => setPlanForm((p) => ({ ...p, targetSummary: e.target.value }))} />
                  <Textarea label={isId ? 'Metode Pengukuran' : 'Measurement Methods'} value={planForm.measurementMethods} disabled={!canEdit} onChange={(e) => setPlanForm((p) => ({ ...p, measurementMethods: e.target.value }))} />
                  <Textarea label={isId ? 'Risiko & Strategi Mitigasi' : 'Risks & Mitigation Strategies'} value={planForm.risksAndMitigation} disabled={!canEdit} onChange={(e) => setPlanForm((p) => ({ ...p, risksAndMitigation: e.target.value }))} />
                </div>
                {canEdit ? (
                  <div className="flex justify-end">
                    <Button type="submit" variant="primary" disabled={planBusy}>
                      {planBusy ? (isId ? 'Menyimpan...' : 'Saving...') : (isId ? 'Simpan Perencanaan' : 'Save Planning')}
                    </Button>
                  </div>
                ) : null}
              </form>
            </Card>
          ) : null}

          {/* 3. TEAM */}
          {tab === 'team' ? (
            <div className="space-y-4">
              <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-4 py-3 text-xs text-[var(--text-secondary)]">
                {isId
                  ? 'Keanggotaan tim program bersifat kontekstual dan tidak mengubah divisi utama anggota di organisasi.'
                  : 'Program team membership is contextual and never modifies a member’s primary organizational division.'}
              </div>

              {canManageTeam ? (
                <Card padding="md">
                  <form onSubmit={(e) => void handleAddTeamMember(e)} className="grid grid-cols-1 gap-3 md:grid-cols-[1.2fr_1fr_1.4fr_auto] md:items-end">
                    <Select
                      label={isId ? 'Pilih Anggota Organisasi' : 'Select Organization Member'}
                      value={teamUid}
                      onChange={(e) => setTeamUid(e.target.value)}
                      options={[
                        { value: '', label: isId ? 'Pilih anggota...' : 'Choose member...' },
                        ...members.map((m) => ({ value: m.id, label: `${m.fullName} · ${m.divisionName}` })),
                      ]}
                    />
                    <Input label={isId ? 'Peran di Program' : 'Program Role'} value={teamRole} onChange={(e) => setTeamRole(e.target.value)} placeholder="e.g. Logistics Lead" />
                    <Input label={isId ? 'Tanggung Jawab' : 'Responsibility'} value={teamResp} onChange={(e) => setTeamResp(e.target.value)} placeholder={isId ? 'Ruang lingkup tugas...' : 'Scope of responsibility...'} />
                    <Button type="submit" variant="primary" disabled={teamBusy || !teamUid}>
                      <Plus className="h-3.5 w-3.5" />
                      {isId ? 'Simpan Tim' : 'Assign'}
                    </Button>
                  </form>
                </Card>
              ) : null}

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Card padding="md" className="space-y-3">
                  <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                    {isId ? 'Anggota Tim Program' : 'Program Team Roster'}
                  </h3>
                  {bundle.team.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">{isId ? 'Belum ada anggota pendukung yang ditambahkan.' : 'No supporting team members assigned yet.'}</p>
                  ) : (
                    <div className="space-y-2.5">
                      {bundle.team.map((tm) => {
                        const orgMember = members.find((m) => m.id === tm.uid);
                        return (
                          <div key={tm.uid} className="flex items-start justify-between gap-3 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[#25232b] bg-[#ffd447] font-mono text-xs font-bold text-[#25232b]">
                                {tm.initials}
                              </span>
                              <div className="min-w-0">
                                <div className="font-semibold text-sm text-[var(--text-primary)]">{tm.fullName}</div>
                                <div className="text-xs font-mono text-[var(--brand-primary)] dark:text-[#ffd84d]">{tm.role}</div>
                                {tm.responsibility ? <div className="text-xs text-[var(--text-secondary)] mt-0.5">{tm.responsibility}</div> : null}
                                {orgMember ? (
                                  <div className="text-[10px] font-mono text-[var(--text-muted)] mt-0.5">
                                    {isId ? 'Divisi Utama' : 'Primary Division'}: {orgMember.divisionName}
                                  </div>
                                ) : null}
                              </div>
                            </div>
                            {canManageTeam ? (
                              <Button variant="ghost" size="sm" onClick={() => setDeleteConfirm({ kind: 'team', id: tm.uid, label: tm.fullName })}>
                                <Trash2 className="h-3.5 w-3.5 text-[var(--status-high-text)]" />
                              </Button>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>

                <Card padding="md" className="space-y-3">
                  <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                    {isId ? 'Beban Kerja Tim' : 'Team Workload'}
                  </h3>
                  {workloadRows.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">{isId ? 'Belum ada tugas yang terdistribusi.' : 'No tasks distributed yet.'}</p>
                  ) : (
                    <div className="space-y-2">
                      {workloadRows.map((row) => (
                        <div key={row.uid} className="rounded-[10px] border border-[var(--border-subtle)] p-2.5 space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[var(--text-primary)]">{row.fullName}</span>
                            <span className="font-mono text-[var(--text-secondary)] tabular-nums">
                              {row.doneTasks}/{row.totalTasks} {isId ? 'selesai' : 'done'}
                              {row.overdueTasks > 0 ? <span className="text-[var(--status-high-text)]"> · {row.overdueTasks} {isId ? 'telat' : 'overdue'}</span> : null}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                            <div
                              className="h-full rounded-full bg-[#23d5ab]"
                              style={{ width: `${row.totalTasks > 0 ? Math.round((row.doneTasks / row.totalTasks) * 100) : 0}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            </div>
          ) : null}

          {/* 4. TIMELINE */}
          {tab === 'timeline' ? (
            <Card padding="md" className="space-y-4">
              <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                {isId ? 'Linimasa Terpadu Program' : 'Integrated Program Timeline'}
              </h3>
              {timelineItems.length === 0 ? (
                <EmptyState
                  icon={<Calendar className="h-5 w-5" />}
                  title={isId ? 'Belum ada tanggal terjadwal' : 'No dated items yet'}
                  description={isId ? 'Tambahkan tanggal mulai/selesai program, milestone, atau tenggat tugas.' : 'Add program start/end dates, milestones, or task due dates.'}
                />
              ) : (
                <ol className="relative space-y-3 border-l-2 border-[var(--border-default)] pl-5">
                  {timelineItems.map((item) => (
                    <li key={item.id} className="relative rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3">
                      <span className="absolute -left-[27px] top-4 h-3 w-3 rounded-full border-2 border-[var(--bg-surface)] bg-[var(--brand-primary)] dark:bg-[#ffd84d]" />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge tone={item.kind === 'milestone' ? 'violet' : item.kind === 'event' ? 'pink' : item.kind === 'program' ? 'amber' : 'blue'}>
                            {item.kind}
                          </Badge>
                          <span className="font-semibold text-sm text-[var(--text-primary)]">{item.title}</span>
                        </div>
                        <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">{formatShortDate(item.date)}</span>
                      </div>
                      <div className="mt-1 text-xs text-[var(--text-secondary)]">
                        {item.meta} · {translateStatus(item.status)}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          ) : null}

          {/* 5. MILESTONES */}
          {tab === 'milestones' ? (
            <div className="space-y-4">
              {canEdit ? (
                <Card padding="md">
                  <form onSubmit={(e) => void handleAddMilestone(e)} className="space-y-3">
                    <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                      {isId ? 'Tambah Milestone Berbobot' : 'Add Weighted Milestone'}
                    </h3>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                      <Input label={isId ? 'Judul Milestone' : 'Milestone Title'} value={mlsForm.title} onChange={(e) => setMlsForm((p) => ({ ...p, title: e.target.value }))} placeholder={isId ? 'mis. Proposal & Anggaran Disetujui' : 'e.g. Venue & Speakers Confirmed'} />
                      <Input label={isId ? 'Target Tanggal' : 'Target Date'} type="date" value={mlsForm.targetDate} onChange={(e) => setMlsForm((p) => ({ ...p, targetDate: e.target.value }))} />
                      <Input label={isId ? 'Bobot (Weight)' : 'Weight'} type="number" min="0.5" step="0.5" value={mlsForm.weight} onChange={(e) => setMlsForm((p) => ({ ...p, weight: e.target.value }))} />
                      <Select
                        label={isId ? 'Penanggung Jawab' : 'Owner'}
                        value={mlsForm.ownerUid}
                        onChange={(e) => setMlsForm((p) => ({ ...p, ownerUid: e.target.value }))}
                        options={members.map((m) => ({ value: m.id, label: m.fullName }))}
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <Input label={isId ? 'Deskripsi' : 'Description'} value={mlsForm.description} onChange={(e) => setMlsForm((p) => ({ ...p, description: e.target.value }))} />
                      <Input label={isId ? 'Kriteria Penyelesaian' : 'Completion Criteria'} value={mlsForm.criteria} onChange={(e) => setMlsForm((p) => ({ ...p, criteria: e.target.value }))} />
                    </div>
                    <div className="flex justify-end">
                      <Button type="submit" variant="primary" disabled={mlsBusy || mlsForm.title.trim().length < 2}>
                        <Plus className="h-3.5 w-3.5" />
                        {isId ? 'Tambah Milestone' : 'Add Milestone'}
                      </Button>
                    </div>
                  </form>
                </Card>
              ) : null}

              {bundle.milestones.length === 0 ? (
                <EmptyState
                  icon={<Flag className="h-5 w-5" />}
                  title={isId ? 'Belum ada milestone' : 'No milestones yet'}
                  description={isId ? 'Tambahkan milestone berbobot untuk menghitung progres operasional program.' : 'Add weighted milestones to calculate operational execution progress.'}
                />
              ) : (
                <div className="space-y-3">
                  {bundle.milestones.map((m) => {
                    const tasksById = new Map(programTasks.map((t) => [t.id, t]));
                    const done = isMilestoneCompleted(m, tasksById);
                    const linkedTasks = m.taskIds.map((id) => tasksById.get(id)).filter(Boolean) as TaskItem[];
                    return (
                      <Card key={m.id} padding="md" className="space-y-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge tone={done ? 'mint' : m.status === 'at_risk' ? 'pink' : m.status === 'in_progress' ? 'violet' : 'neutral'}>
                                {done ? (isId ? 'Selesai' : 'Completed') : translateStatus(m.status)}
                              </Badge>
                              <Badge tone="amber">{isId ? 'Bobot' : 'Weight'}: {m.weight}</Badge>
                              <span className="font-mono text-xs text-[var(--text-muted)]">{m.targetDate ? formatShortDate(m.targetDate) : '—'}</span>
                            </div>
                            <div className="font-display text-base font-bold text-[var(--text-primary)]">{m.title}</div>
                            {m.description ? <p className="text-xs text-[var(--text-secondary)]">{m.description}</p> : null}
                            {m.criteria ? <p className="text-xs text-[var(--text-muted)]"><strong>{isId ? 'Kriteria:' : 'Criteria:'}</strong> {m.criteria}</p> : null}
                            <div className="text-[11px] font-mono text-[var(--text-muted)]">
                              {isId ? 'PIC' : 'Owner'}: {m.ownerName} · {linkedTasks.length} {isId ? 'tugas terkait' : 'linked tasks'}
                            </div>
                          </div>
                          {canEdit ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Select
                                value={m.status}
                                onChange={(e) => void handleToggleMilestoneStatus(m, e.target.value as MilestoneStatus)}
                                options={[
                                  { value: 'not_started', label: translateStatus('not_started') },
                                  { value: 'in_progress', label: translateStatus('in_progress') },
                                  { value: 'at_risk', label: translateStatus('at_risk') },
                                  { value: 'completed', label: translateStatus('completed') },
                                ]}
                              />
                              <Button variant="ghost" size="sm" onClick={() => setDeleteConfirm({ kind: 'milestone', id: m.id, label: m.title })}>
                                <Trash2 className="h-3.5 w-3.5 text-[var(--status-high-text)]" />
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          {/* 6. TASKS */}
          {tab === 'tasks' ? (
            <div className="space-y-4">
              {canEdit ? (
                <Card padding="md">
                  <form onSubmit={(e) => void handleCreateProgramTask(e)} className="space-y-3">
                    <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                      {isId ? 'Tambah Tugas Program' : 'Add Program Task'}
                    </h3>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      <Input label={isId ? 'Judul Tugas' : 'Task Title'} value={tskForm.title} onChange={(e) => setTskForm((p) => ({ ...p, title: e.target.value }))} />
                      <Select
                        label={isId ? 'Penanggung Jawab' : 'Assignee'}
                        value={tskForm.picUid}
                        onChange={(e) => setTskForm((p) => ({ ...p, picUid: e.target.value }))}
                        options={members.map((m) => ({ value: m.id, label: `${m.fullName} · ${m.divisionName}` }))}
                      />
                      <Select
                        label={isId ? 'Milestone (Opsional)' : 'Milestone (Optional)'}
                        value={tskForm.milestoneId}
                        onChange={(e) => setTskForm((p) => ({ ...p, milestoneId: e.target.value }))}
                        options={[
                          { value: '', label: isId ? 'Tanpa milestone' : 'No milestone' },
                          ...bundle.milestones.map((m) => ({ value: m.id, label: m.title })),
                        ]}
                      />
                      <Input label={isId ? 'Mulai' : 'Start Date'} type="date" value={tskForm.startDate} onChange={(e) => setTskForm((p) => ({ ...p, startDate: e.target.value }))} />
                      <Input label={isId ? 'Tenggat' : 'Due Date'} type="date" value={tskForm.dueDate} onChange={(e) => setTskForm((p) => ({ ...p, dueDate: e.target.value }))} />
                      <Select
                        label={isId ? 'Prioritas' : 'Priority'}
                        value={tskForm.priority}
                        onChange={(e) => setTskForm((p) => ({ ...p, priority: e.target.value as TaskPriority }))}
                        options={[
                          { value: 'low', label: isId ? 'Rendah' : 'Low' },
                          { value: 'medium', label: isId ? 'Sedang' : 'Medium' },
                          { value: 'high', label: isId ? 'Tinggi' : 'High' },
                        ]}
                      />
                    </div>
                    <div className="flex justify-end">
                      <Button type="submit" variant="primary" disabled={tskBusy || tskForm.title.trim().length < 2}>
                        <Plus className="h-3.5 w-3.5" />
                        {isId ? 'Tambah Tugas' : 'Add Task'}
                      </Button>
                    </div>
                  </form>
                </Card>
              ) : null}

              {programTasks.length === 0 ? (
                <EmptyState
                  icon={<ListTodo className="h-5 w-5" />}
                  title={isId ? 'Belum ada tugas di program ini' : 'No tasks in this program yet'}
                  description={isId ? 'Tambahkan tugas dan hubungkan ke milestone agar progres terlacak akurat.' : 'Add tasks and link them to milestones for accurate execution tracking.'}
                />
              ) : (
                <div className="space-y-2.5">
                  {programTasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTask(t)}
                      className="flex w-full flex-col gap-2 rounded-[14px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 text-left transition-colors hover:border-[var(--brand-primary)] dark:hover:border-[#ffd84d]/70 sm:flex-row sm:items-center sm:justify-between cursor-pointer"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <TaskStatusBadge status={t.status} />
                          <PriorityBadge priority={t.priority} />
                          {t.submissionEvidence ? <Badge tone="blue">{isId ? 'Ada Bukti' : 'Evidence'}</Badge> : null}
                        </div>
                        <div className="font-semibold text-sm text-[var(--text-primary)]">{t.title}</div>
                        <div className="text-xs font-mono text-[var(--text-muted)]">
                          {t.picName} · {formatShortDate(t.dueDate)}
                        </div>
                      </div>
                      <span className="text-xs font-mono text-[var(--brand-primary)] dark:text-[#ffd84d]">
                        {isId ? 'Buka / Tinjau →' : 'Open / Review →'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {/* 7. BUDGET */}
          {tab === 'budget' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Card padding="md">
                  <div className="font-mono text-[11px] text-[var(--text-muted)]">{isId ? 'Rencana Anggaran' : 'Planned Budget'}</div>
                  <div className="mt-1 font-display text-xl font-bold text-[var(--text-primary)] tabular-nums">{formatMoney(budgetStats.planned, isId)}</div>
                </Card>
                <Card padding="md">
                  <div className="font-mono text-[11px] text-[var(--text-muted)]">{isId ? 'Realisasi' : 'Realized Spend'}</div>
                  <div className="mt-1 font-display text-xl font-bold text-[var(--text-primary)] tabular-nums">{formatMoney(budgetStats.realized, isId)}</div>
                </Card>
                <Card padding="md">
                  <div className="font-mono text-[11px] text-[var(--text-muted)]">{isId ? 'Selisih / Sisa' : 'Variance / Remaining'}</div>
                  <div className={`mt-1 font-display text-xl font-bold tabular-nums ${budgetStats.variance < 0 ? 'text-[var(--status-high-text)]' : 'text-[var(--status-done-text)]'}`}>
                    {formatMoney(budgetStats.variance, isId)}
                  </div>
                </Card>
              </div>

              {canEdit ? (
                <Card padding="md">
                  <form onSubmit={(e) => void handleAddBudgetItem(e)} className="grid grid-cols-1 gap-3 md:grid-cols-[1.4fr_1fr_0.9fr_0.9fr_0.8fr_auto] md:items-end">
                    <Input label={isId ? 'Pos Anggaran' : 'Budget Item'} value={bgtForm.title} onChange={(e) => setBgtForm((p) => ({ ...p, title: e.target.value }))} />
                    <Input label={isId ? 'Kategori' : 'Category'} value={bgtForm.category} onChange={(e) => setBgtForm((p) => ({ ...p, category: e.target.value }))} />
                    <Input label={isId ? 'Rencana' : 'Planned'} type="number" min="0" value={bgtForm.plannedAmount} onChange={(e) => setBgtForm((p) => ({ ...p, plannedAmount: e.target.value }))} />
                    <Input label={isId ? 'Realisasi' : 'Realized'} type="number" min="0" value={bgtForm.realizedAmount} onChange={(e) => setBgtForm((p) => ({ ...p, realizedAmount: e.target.value }))} />
                    <Select
                      label="Status"
                      value={bgtForm.status}
                      onChange={(e) => setBgtForm((p) => ({ ...p, status: e.target.value as BudgetItemStatus }))}
                      options={[
                        { value: 'planned', label: translateStatus('planned') },
                        { value: 'approved', label: translateStatus('approved') },
                        { value: 'spent', label: translateStatus('spent') },
                      ]}
                    />
                    <Button type="submit" variant="primary" disabled={bgtBusy || bgtForm.title.trim().length < 2}>
                      <Plus className="h-3.5 w-3.5" />
                      {isId ? 'Tambah' : 'Add'}
                    </Button>
                  </form>
                </Card>
              ) : null}

              <Card padding="md">
                {bundle.budgetItems.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">{isId ? 'Belum ada rincian pos anggaran.' : 'No budget line items recorded yet.'}</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border-subtle)] font-mono text-[var(--text-muted)]">
                          <th className="py-2 pr-3">{isId ? 'Pos' : 'Item'}</th>
                          <th className="py-2 pr-3">{isId ? 'Kategori' : 'Category'}</th>
                          <th className="py-2 pr-3 text-right">{isId ? 'Rencana' : 'Planned'}</th>
                          <th className="py-2 pr-3 text-right">{isId ? 'Realisasi' : 'Realized'}</th>
                          <th className="py-2 pr-3">Status</th>
                          {canEdit ? <th className="py-2 text-right">{isId ? 'Aksi' : 'Actions'}</th> : null}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {bundle.budgetItems.map((b) => (
                          <tr key={b.id}>
                            <td className="py-2.5 pr-3 font-semibold text-[var(--text-primary)]">{b.title}</td>
                            <td className="py-2.5 pr-3 text-[var(--text-secondary)]">{b.category}</td>
                            <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatMoney(b.plannedAmount, isId)}</td>
                            <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatMoney(b.realizedAmount, isId)}</td>
                            <td className="py-2.5 pr-3">
                              <Badge tone={b.status === 'spent' ? 'mint' : b.status === 'approved' ? 'blue' : 'amber'}>{translateStatus(b.status)}</Badge>
                            </td>
                            {canEdit ? (
                              <td className="py-2.5 text-right">
                                <div className="inline-flex items-center gap-1">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      const nextReal = b.realizedAmount > 0 ? 0 : b.plannedAmount;
                                      const nextStatus: BudgetItemStatus = nextReal > 0 ? 'spent' : 'planned';
                                      void updateProgramBudgetItem(organization.id, program.id, b.id, user?.uid ?? '', {
                                        realizedAmount: nextReal,
                                        status: nextStatus,
                                      }).then(() => {
                                        setBundle((prev) => ({
                                          ...prev,
                                          budgetItems: prev.budgetItems.map((x) =>
                                            x.id === b.id ? { ...x, realizedAmount: nextReal, status: nextStatus } : x,
                                          ),
                                        }));
                                      });
                                    }}
                                  >
                                    {b.realizedAmount > 0 ? (isId ? 'Reset' : 'Reset') : (isId ? 'Realisasikan' : 'Mark Spent')}
                                  </Button>
                                  <Button variant="ghost" size="sm" onClick={() => setDeleteConfirm({ kind: 'budget', id: b.id, label: b.title })}>
                                    <Trash2 className="h-3.5 w-3.5 text-[var(--status-high-text)]" />
                                  </Button>
                                </div>
                              </td>
                            ) : null}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          ) : null}

          {/* 8. DOCUMENTS */}
          {tab === 'documents' ? (
            <Card padding="md" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  {isId ? 'Dokumen Program Terkait' : 'Linked Program Documents'}
                </h3>
                <Button variant="secondary" size="sm" onClick={onOpenDocuments}>
                  {isId ? 'Buka Drive Dokumen' : 'Open Documents Drive'}
                </Button>
              </div>
              {programDocs.length === 0 ? (
                <EmptyState
                  icon={<FileText className="h-5 w-5" />}
                  title={isId ? 'Belum ada dokumen terkait' : 'No linked documents yet'}
                  description={isId ? 'Unggah dokumen di menu Dokumen dan pilih konteks program ini.' : 'Upload documents in the Documents module and link them to this program.'}
                />
              ) : (
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {programDocs.map((d) => (
                    <div key={d.id} className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3 space-y-1">
                      <div className="font-semibold text-sm text-[var(--text-primary)] truncate">{d.title}</div>
                      <div className="font-mono text-[11px] text-[var(--text-muted)]">
                        {d.category} · {d.fileSize} · v{d.version ?? 1} · {d.visibility}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ) : null}

          {/* 9. REPORTS */}
          {tab === 'reports' ? (
            <Card padding="md" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  {isId ? 'Laporan Ringkasan Program' : 'Program Summary Report'}
                </h3>
                <Button variant="secondary" size="sm" onClick={() => window.print()}>
                  <Printer className="h-3.5 w-3.5" />
                  {isId ? 'Cetak / PDF' : 'Print / PDF'}
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-4 rounded-[14px] border border-[var(--border-default)] bg-[var(--bg-muted)]/40 p-4 md:grid-cols-2">
                <div>
                  <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">{isId ? 'Eksekusi Operasional' : 'Operational Execution'}</div>
                  <div className="mt-1 font-display text-2xl font-bold text-[var(--text-primary)] tabular-nums">{perfSummary.operational.percent}%</div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {perfSummary.operational.completedTasks}/{perfSummary.operational.totalTasks} {isId ? 'tugas selesai' : 'tasks completed'} · {perfSummary.operational.completedMilestones}/{perfSummary.operational.totalMilestones} {isId ? 'milestone selesai' : 'milestones completed'}
                  </p>
                </div>
                <div>
                  <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">{isId ? 'Capaian Kinerja KPI' : 'KPI Performance Achievement'}</div>
                  <div className="mt-1 font-display text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                    {perfSummary.kpiAveragePercent !== null ? `${perfSummary.kpiAveragePercent}%` : '—'}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {perfSummary.achievedKpiCount}/{perfSummary.measuredQuantitativeKpiCount} {isId ? 'KPI kuantitatif tercapai' : 'quantitative KPIs achieved'}
                  </p>
                </div>
              </div>
              <div className="space-y-2 text-sm text-[var(--text-secondary)]">
                <div><strong className="text-[var(--text-primary)]">{isId ? 'Status Program:' : 'Program Status:'}</strong> {translateStatus(program.status)}</div>
                <div><strong className="text-[var(--text-primary)]">{isId ? 'Anggaran:' : 'Budget:'}</strong> {formatMoney(budgetStats.realized, isId)} / {formatMoney(budgetStats.planned, isId)}</div>
                <div><strong className="text-[var(--text-primary)]">{isId ? 'Status Evaluasi:' : 'Evaluation Status:'}</strong> {bundle.evaluation ? translateStatus(bundle.evaluation.status) : (isId ? 'Belum dibuat' : 'Not started')}</div>
              </div>
            </Card>
          ) : null}

          {/* 10. OUTPUT & KPI */}
          {tab === 'kpi' ? (
            <div className="space-y-4">
              <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-4 py-3 text-xs text-[var(--text-secondary)] flex items-center gap-2">
                <BarChart3 className="h-4 w-4 shrink-0 text-[var(--brand-primary)] dark:text-[#ffd84d]" />
                <span>
                  {isId
                    ? 'Capaian KPI dihitung otomatis dari realisasi ÷ target (contoh: 25 / 30 = 83.33%) dan terpisah sepenuhnya dari progres operasional tugas.'
                    : 'KPI achievement is auto-calculated from actual ÷ target (e.g. 25 / 30 = 83.33%) and kept strictly separate from operational task progress.'}
                </span>
              </div>

              {canEdit ? (
                <Card padding="md">
                  <form onSubmit={(e) => void handleSaveKpi(e)} className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                        {editingKpi ? (isId ? 'Perbarui KPI' : 'Edit KPI') : (isId ? 'Tambah Indikator Output / Outcome / Impact' : 'Add Output / Outcome / Impact KPI')}
                      </h3>
                      {editingKpi ? (
                        <Button type="button" variant="ghost" size="sm" onClick={() => setEditingKpi(null)}>{isId ? 'Batal Ubah' : 'Cancel Edit'}</Button>
                      ) : null}
                    </div>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                      <Input label={isId ? 'Nama Indikator' : 'KPI Name'} value={kpiForm.name} onChange={(e) => setKpiForm((p) => ({ ...p, name: e.target.value }))} placeholder={isId ? 'mis. Jumlah Peserta Aktif' : 'e.g. Active Participants'} />
                      <Select
                        label={isId ? 'Kategori' : 'Category'}
                        value={kpiForm.category}
                        onChange={(e) => setKpiForm((p) => ({ ...p, category: e.target.value as KpiCategory }))}
                        options={[
                          { value: 'output', label: 'Output' },
                          { value: 'outcome', label: 'Outcome' },
                          { value: 'impact', label: 'Impact' },
                        ]}
                      />
                      <Select
                        label={isId ? 'Tipe' : 'Type'}
                        value={kpiForm.kpiType}
                        onChange={(e) => setKpiForm((p) => ({ ...p, kpiType: e.target.value as KpiType }))}
                        options={[
                          { value: 'quantitative', label: isId ? 'Kuantitatif' : 'Quantitative' },
                          { value: 'qualitative', label: isId ? 'Kualitatif' : 'Qualitative' },
                        ]}
                      />
                      <Input label={isId ? 'Tanggal Lapor' : 'Reporting Date'} type="date" value={kpiForm.reportingDate} onChange={(e) => setKpiForm((p) => ({ ...p, reportingDate: e.target.value }))} />
                    </div>
                    {kpiForm.kpiType === 'quantitative' ? (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                        <Input label="Baseline" type="number" value={kpiForm.baseline} onChange={(e) => setKpiForm((p) => ({ ...p, baseline: e.target.value }))} />
                        <Input label="Target" type="number" value={kpiForm.target} onChange={(e) => setKpiForm((p) => ({ ...p, target: e.target.value }))} />
                        <Input label={isId ? 'Realisasi (Aktual)' : 'Actual'} type="number" value={kpiForm.actual} onChange={(e) => setKpiForm((p) => ({ ...p, actual: e.target.value }))} />
                        <Input label={isId ? 'Satuan' : 'Unit'} value={kpiForm.unit} onChange={(e) => setKpiForm((p) => ({ ...p, unit: e.target.value }))} placeholder={isId ? 'orang / % / buku' : 'people / % / docs'} />
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <Input label={isId ? 'Target Kualitatif' : 'Qualitative Target'} value={kpiForm.qualitativeTarget} onChange={(e) => setKpiForm((p) => ({ ...p, qualitativeTarget: e.target.value }))} />
                        <Input label={isId ? 'Realisasi Kualitatif' : 'Qualitative Achievement'} value={kpiForm.qualitativeActual} onChange={(e) => setKpiForm((p) => ({ ...p, qualitativeActual: e.target.value }))} />
                      </div>
                    )}
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      <Input label={isId ? 'Metode Pengukuran' : 'Measurement Method'} value={kpiForm.measurementMethod} onChange={(e) => setKpiForm((p) => ({ ...p, measurementMethod: e.target.value }))} />
                      <Input label={isId ? 'Bukti / Evidence' : 'Evidence'} value={kpiForm.evidence} onChange={(e) => setKpiForm((p) => ({ ...p, evidence: e.target.value }))} />
                      <Select
                        label={isId ? 'Penanggung Jawab' : 'Responsible Person'}
                        value={kpiForm.ownerUid}
                        onChange={(e) => setKpiForm((p) => ({ ...p, ownerUid: e.target.value }))}
                        options={members.map((m) => ({ value: m.id, label: m.fullName }))}
                      />
                    </div>
                    <div className="flex justify-end">
                      <Button type="submit" variant="primary" disabled={kpiBusy || kpiForm.name.trim().length < 2}>
                        <Plus className="h-3.5 w-3.5" />
                        {editingKpi ? (isId ? 'Simpan Perubahan' : 'Save KPI') : (isId ? 'Tambah KPI' : 'Add KPI')}
                      </Button>
                    </div>
                  </form>
                </Card>
              ) : null}

              {bundle.kpis.length === 0 ? (
                <EmptyState
                  icon={<Target className="h-5 w-5" />}
                  title={isId ? 'Belum ada KPI program' : 'No KPIs defined yet'}
                  description={isId ? 'Tambahkan indikator Output, Outcome, atau Impact untuk mengukur keberhasilan nyata.' : 'Add Output, Outcome, or Impact indicators to measure true program performance.'}
                />
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {bundle.kpis.map((k) => {
                    const res = computeKpiAchievement(k);
                    return (
                      <Card key={k.id} padding="md" className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone="violet">{k.category.toUpperCase()}</Badge>
                              <Badge tone={res.status === 'achieved' ? 'mint' : res.status === 'on_track' ? 'amber' : res.status === 'behind' ? 'pink' : 'neutral'}>
                                {res.percent !== null ? `${res.percent}%` : (isId ? 'Kualitatif' : 'Qualitative')}
                              </Badge>
                            </div>
                            <div className="font-display text-base font-bold text-[var(--text-primary)]">{k.name}</div>
                          </div>
                          {canEdit ? (
                            <div className="flex gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setEditingKpi(k);
                                  setKpiForm({
                                    name: k.name,
                                    category: k.category,
                                    kpiType: k.kpiType,
                                    baseline: String(k.baseline ?? 0),
                                    target: String(k.target ?? ''),
                                    actual: String(k.actual ?? 0),
                                    unit: k.unit ?? '',
                                    qualitativeTarget: k.qualitativeTarget ?? '',
                                    qualitativeActual: k.qualitativeActual ?? '',
                                    measurementMethod: k.measurementMethod,
                                    evidence: k.evidence,
                                    ownerUid: k.ownerUid ?? program.picUid ?? '',
                                    reportingDate: k.reportingDate || todayIso,
                                  });
                                }}
                              >
                                {isId ? 'Ubah' : 'Edit'}
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => setDeleteConfirm({ kind: 'kpi', id: k.id, label: k.name })}>
                                <Trash2 className="h-3.5 w-3.5 text-[var(--status-high-text)]" />
                              </Button>
                            </div>
                          ) : null}
                        </div>

                        {k.kpiType === 'quantitative' ? (
                          <>
                            <div className="flex items-center justify-between font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                              <span>Baseline: {k.baseline ?? 0}</span>
                              <span>{isId ? 'Aktual' : 'Actual'}: <strong className="text-[var(--text-primary)]">{k.actual ?? 0}</strong> / {k.target ?? 0} {k.unit ?? ''}</span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                              <div
                                className={`h-full rounded-full ${res.status === 'achieved' ? 'bg-[#23d5ab]' : res.status === 'behind' ? 'bg-[#ed719b]' : 'bg-[#ffd84d]'}`}
                                style={{ width: `${Math.min(100, res.percent ?? 0)}%` }}
                              />
                            </div>
                          </>
                        ) : (
                          <div className="text-xs text-[var(--text-secondary)] space-y-1">
                            <div><strong>Target:</strong> {k.qualitativeTarget || '—'}</div>
                            <div><strong>{isId ? 'Capaian:' : 'Actual:'}</strong> {k.qualitativeActual || '—'}</div>
                          </div>
                        )}
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {k.measurementMethod ? `${k.measurementMethod} · ` : ''}
                          {k.ownerName}
                          {k.evidence ? ` · ${isId ? 'Bukti:' : 'Evidence:'} ${k.evidence}` : ''}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          {/* 11. EVALUATION */}
          {tab === 'evaluation' ? (
            <Card padding="md" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  {isId ? 'Evaluasi Program' : 'Program Evaluation'}
                </h3>
                <Badge tone={bundle.evaluation?.status === 'finalized' ? 'mint' : bundle.evaluation?.status === 'submitted' ? 'blue' : 'neutral'}>
                  {bundle.evaluation ? translateStatus(bundle.evaluation.status) : translateStatus('draft')}
                </Badge>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Textarea label={isId ? 'Capaian Tujuan' : 'Objective Achievement'} value={evalForm.objectiveAchievement} disabled={!canSubmitEval || (bundle.evaluation?.status === 'finalized' && !canFinalizeEval)} onChange={(e) => setEvalForm((p) => ({ ...p, objectiveAchievement: e.target.value }))} />
                <Textarea label={isId ? 'Capaian Output' : 'Output Achievement'} value={evalForm.outputAchievement} disabled={!canSubmitEval || (bundle.evaluation?.status === 'finalized' && !canFinalizeEval)} onChange={(e) => setEvalForm((p) => ({ ...p, outputAchievement: e.target.value }))} />
                <Textarea label={isId ? 'Penilaian Outcome / Dampak' : 'Outcome Assessment'} value={evalForm.outcomeAssessment} disabled={!canSubmitEval || (bundle.evaluation?.status === 'finalized' && !canFinalizeEval)} onChange={(e) => setEvalForm((p) => ({ ...p, outcomeAssessment: e.target.value }))} />
                <Textarea label={isId ? 'Kinerja Linimasa' : 'Timeline Performance'} value={evalForm.timelinePerformance} disabled={!canSubmitEval || (bundle.evaluation?.status === 'finalized' && !canFinalizeEval)} onChange={(e) => setEvalForm((p) => ({ ...p, timelinePerformance: e.target.value }))} />
                <Input label={isId ? 'Anggaran Direncanakan' : 'Budget Planned'} type="number" min="0" value={evalForm.budgetPlanned} disabled={!canSubmitEval || (bundle.evaluation?.status === 'finalized' && !canFinalizeEval)} onChange={(e) => setEvalForm((p) => ({ ...p, budgetPlanned: e.target.value }))} />
                <Input label={isId ? 'Anggaran Terealisasi' : 'Budget Realized'} type="number" min="0" value={evalForm.budgetRealized} disabled={!canSubmitEval || (bundle.evaluation?.status === 'finalized' && !canFinalizeEval)} onChange={(e) => setEvalForm((p) => ({ ...p, budgetRealized: e.target.value }))} />
                <Textarea label={isId ? 'Hambatan & Kendala' : 'Obstacles'} value={evalForm.obstacles} disabled={!canSubmitEval || (bundle.evaluation?.status === 'finalized' && !canFinalizeEval)} onChange={(e) => setEvalForm((p) => ({ ...p, obstacles: e.target.value }))} />
                <Textarea label={isId ? 'Pembelajaran (Lessons Learned)' : 'Lessons Learned'} value={evalForm.lessonsLearned} disabled={!canSubmitEval || (bundle.evaluation?.status === 'finalized' && !canFinalizeEval)} onChange={(e) => setEvalForm((p) => ({ ...p, lessonsLearned: e.target.value }))} />
                <div className="md:col-span-2">
                  <Textarea label={isId ? 'Rekomendasi' : 'Recommendations'} value={evalForm.recommendations} disabled={!canSubmitEval || (bundle.evaluation?.status === 'finalized' && !canFinalizeEval)} onChange={(e) => setEvalForm((p) => ({ ...p, recommendations: e.target.value }))} />
                </div>
                {(canFinalizeEval || bundle.evaluation?.reviewNote) ? (
                  <div className="md:col-span-2">
                    <Textarea label={isId ? 'Catatan Tinjauan Pemilik' : 'Owner Review Note'} value={evalForm.reviewNote} disabled={!canFinalizeEval} onChange={(e) => setEvalForm((p) => ({ ...p, reviewNote: e.target.value }))} />
                  </div>
                ) : null}
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                {canSubmitEval && bundle.evaluation?.status !== 'finalized' ? (
                  <>
                    <Button variant="outline" size="sm" disabled={evalBusy} onClick={() => void handleSaveEvaluation('draft')}>
                      {isId ? 'Simpan Draf' : 'Save Draft'}
                    </Button>
                    <Button variant="secondary" size="sm" disabled={evalBusy} onClick={() => void handleSaveEvaluation('submitted')}>
                      <Send className="h-3.5 w-3.5" />
                      {isId ? 'Ajukan Evaluasi' : 'Submit Evaluation'}
                    </Button>
                  </>
                ) : null}
                {canFinalizeEval ? (
                  <Button variant="primary" size="sm" disabled={evalBusy} onClick={() => void handleSaveEvaluation('finalized')}>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {isId ? 'Finalisasi Evaluasi' : 'Finalize Evaluation'}
                  </Button>
                ) : null}
              </div>
            </Card>
          ) : null}
        </>
      )}

      {/* Transition Reason Dialog */}
      {transitionTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-[#191720]/65 backdrop-blur-xs" onClick={() => !transitionBusy && setTransitionTarget(null)} />
          <div className="relative z-10 w-full max-w-md rounded-[18px] border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 space-y-4 shadow-[var(--shadow-card)]">
            <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
              {isId ? 'Ubah Status Program' : 'Change Program Status'}: {translateStatus(transitionTarget)}
            </h3>
            <Textarea
              label={transitionTarget === 'rejected' ? (isId ? 'Alasan Penolakan (Wajib)' : 'Rejection Reason (Required)') : (isId ? 'Catatan Transisi (Opsional)' : 'Transition Note (Optional)')}
              value={transitionReason}
              onChange={(e) => setTransitionReason(e.target.value)}
              placeholder={isId ? 'Tambahkan alasan atau konteks keputusan...' : 'Add context or decision notes...'}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" disabled={transitionBusy} onClick={() => setTransitionTarget(null)}>
                {isId ? 'Batal' : 'Cancel'}
              </Button>
              <Button variant="primary" size="sm" disabled={transitionBusy} onClick={() => void handleLifecycleTransition()}>
                {transitionBusy ? (isId ? 'Menyimpan...' : 'Updating...') : (isId ? 'Konfirmasi' : 'Confirm')}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <TaskDetailModal
        task={selectedTask}
        canManage={canAssignChair}
        canEditScoped={canEdit}
        currentUid={user?.uid}
        currentUserName={profile?.fullName}
        members={members}
        milestones={bundle.milestones}
        onUpdateTask={handleUpdateTaskInWorkspace}
        onDeleteTask={handleDeleteTaskInWorkspace}
        onClose={() => setSelectedTask(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteConfirm)}
        title={isId ? 'Hapus Item?' : 'Remove Item?'}
        description={deleteConfirm ? (isId ? `Hapus "${deleteConfirm.label}"?` : `Remove "${deleteConfirm.label}"?`) : ''}
        tone="danger"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteConfirm(null)}
      />
    </div>
  );
}
