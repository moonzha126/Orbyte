import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Calendar as CalendarIcon,
  Check,
  CheckSquare,
  Copy,
  Eye,
  FolderKanban,
  History,
  KeyRound,
  Layers,
  LogOut,
  Mail,
  MapPin,
  Megaphone,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import {
  Badge,
  EventStatusBadge,
  PriorityBadge,
  ProgramStatusBadge,
  TaskStatusBadge,
} from '../components/ui/Badge';
import { Input, SearchInput, Select, Textarea } from '../components/ui/Input';
import { ProgressBar } from '../components/ui/ProgressBar';
import { EmptyState } from '../components/ui/EmptyState';
import { LanguageSwitcher } from '../components/ui/LanguageSwitcher';
import { ThemeSwitcher } from '../components/ui/ThemeSwitcher';
import { UserAvatar } from '../components/ui/UserAvatar';
import {
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '../components/ui/Table';
import { TaskDetailModal, type TaskUpdatePayload } from '../components/TaskDetailModal';
import { ProgramWorkspace } from '../components/ProgramWorkspace';
import { DocumentsModule } from '../components/DocumentsModule';
import { CalendarModule } from '../components/CalendarModule';
import { LOGIN_ROLE_LABELS, useFirebase } from '../context/FirebaseContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import {
  createAnnouncement,
  createEvent,
  createProgram,
  createTask,
  deleteAnnouncement,
  deleteEvent,
  deleteOrganizationWorkspace,
  deleteProgram,
  getInitials,
  joinEventDivision,
  leaveEventDivision,
  loadEventCommittee,
  loadMemberPrivateContact,
  reassignMemberDivision,
  removeOrgMember,
  rotateInviteCode,
  transferOrganizationOwnership,
  transitionProgramStatus,
  updateAnnouncement,
  updateEvent,
  updateEventDivisions,
  updateEventStatus,
  updateMemberRole,
  updateMemberStatus,
  updateOrganizationSettings,
  updateProgram,
  updateUserProfile,
} from '../services/campusService';
import { extractMentionedNames } from '../services/notificationService';
import {
  computeMemberResponsibilities,
  isCoreOrgRole,
  isOwnerOrgRole,
  validateTransferOwnership,
} from '../lib/adminHelpers';
import {
  addLocalDaysIso,
  computeEventDependencies,
  computeProgramDependencies,
  getLocalDateIso,
  matchesTaskEvent,
  matchesTaskProgram,
} from '../lib/dateAndRelations';
import {
  CANONICAL_PROGRAM_STATUSES,
  isActiveProgramStatus,
  isProgramChairActor,
  normalizeProgramStatus,
  type CanonicalProgramStatus,
} from '../lib/programLogic';
import {
  isManagerRole,
  isOrgOwnerRole,
  type AnnouncementItem,
  type CampusEvent,
  type Division,
  type DocumentItem,
  type EventCommitteeMember,
  type EventDivision,
  type EventStatus,
  type Organization,
  type OrganizationMember,
  type OrganizationRole,
  type Program,
  type ProgramMilestone,
  type ProgramStatus,
  type RoleHistoryEntry,
  type TaskContextType,
  type TaskItem,
  type TaskPriority,
  type TaskStatus,
  type UserProfile,
} from '../types/campus';

/* Small modal helper */
function SimpleModal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { dict } = useLanguage();
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4" role="dialog" aria-modal="true">
      <button
        type="button"
        aria-label={dict.common.close}
        onClick={onClose}
        className="absolute inset-0 bg-[#191720]/65 dark:bg-[#0b1020]/78 backdrop-blur-xs cursor-pointer"
      />
      <div className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[18px] sm:rounded-[22px] border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] dark:bg-[#131b30]/96 text-[var(--text-primary)] shadow-[var(--shadow-card)]">
        <div className="retro-checker-bar h-2 w-full" aria-hidden="true" />
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3.5 sm:px-6 sm:py-4">
          <h2 className="font-display text-base sm:text-lg font-bold leading-snug">{title}</h2>
          <button
            type="button"
            aria-label={dict.common.close}
            onClick={onClose}
            className="p-1.5 shrink-0 rounded-[8px] border border-[var(--border-default)] hover:border-[var(--border-strong)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

/* 1. MY TASKS */
export function MyTasksView({
  tasks,
  members,
  divisions,
  programs,
  events,
  organization,
  onTasksChange,
  onUpdateTask,
  onDeleteTask,
}: {
  tasks: TaskItem[];
  members: OrganizationMember[];
  divisions: Division[];
  programs: Program[];
  events: CampusEvent[];
  organization: Organization;
  onTasksChange: (next: TaskItem[]) => void;
  onUpdateTask: (taskId: string, updates: TaskUpdatePayload) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
}) {
  const { user, profile } = useFirebase();
  const { dict, language, formatShortDate } = useLanguage();
  const { toast } = useToast();
  const isId = language === 'id';
  const [scope, setScope] = useState<'all' | 'mine'>('all');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');
  const [search, setSearch] = useState('');
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPicUid, setNewPicUid] = useState(user?.uid ?? '');
  const [newPriority, setNewPriority] = useState<TaskPriority>('medium');
  const [newStatus, setNewStatus] = useState<TaskStatus>('todo');
  const [newStartDate, setNewStartDate] = useState(getLocalDateIso());
  const [newDue, setNewDue] = useState(addLocalDaysIso(7));
  const [newContextType, setNewContextType] = useState<TaskContextType>('organization');
  const [newContextName, setNewContextName] = useState(organization.name);
  const [newDivision, setNewDivision] = useState(divisions[0]?.name ?? 'General');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const todayIso = getLocalDateIso();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (scope === 'mine' && !t.isAssignedToCurrentUser) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !t.contextName.toLowerCase().includes(q) &&
        !t.picName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [tasks, scope, statusFilter, priorityFilter, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    if (newTitle.trim().length < 2) {
      setError(
        isId ? 'Judul tugas minimal 2 karakter.' : 'Task title must be at least 2 characters.',
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const picMember = members.find((m) => m.id === (newPicUid || user.uid));
      const picUid = picMember?.id ?? user.uid;
      const picName = picMember?.fullName ?? profile.fullName;
      const picInitials = picMember?.initials ?? profile.initials;
      const mentionedNames = extractMentionedNames(
        newDesc,
        members.map((m) => m.fullName),
      );
      const matchedDiv = divisions.find((d) => d.name === (newDivision || 'General'));
      const matchedPrg =
        newContextType === 'program'
          ? programs.find((p) => p.name === newContextName)
          : undefined;
      const matchedEvt =
        newContextType === 'event'
          ? events.find((ev) => ev.name === newContextName)
          : undefined;
      const created = await createTask(organization.id, user, {
        title: newTitle,
        description: newDesc,
        picUid,
        picName,
        picInitials,
        priority: newPriority,
        status: newStatus,
        startDate: newStartDate || undefined,
        dueDate: newDue,
        contextType: newContextType,
        contextName: newContextName || organization.name,
        divisionName: newDivision || 'General',
        divisionId: matchedDiv?.id,
        programId: matchedPrg?.id,
        eventId: matchedEvt?.id,
        mentionedNames,
      });
      onTasksChange([...tasks, created].sort((a, b) => a.dueDate.localeCompare(b.dueDate)));
      toast.success(isId ? 'Tugas baru ditambahkan' : 'Task created', created.title);
      setCreateOpen(false);
      setNewTitle('');
      setNewDesc('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isId ? 'Gagal membuat tugas.' : 'Unable to create task.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageContainer
      meta={`${organization.name} · ${isId ? 'Pelacakan Kerja' : 'Work Tracking'}`}
      title={dict.tasks.title}
      description={dict.tasks.subtitle}
      action={
        <Button
          variant="accent"
          size="md"
          onClick={() => {
            setNewPicUid(user?.uid ?? '');
            setNewContextName(organization.name);
            setNewDivision(divisions[0]?.name ?? 'General');
            setError(null);
            setCreateOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          {dict.tasks.newTask}
        </Button>
      }
    >
      <Card variant="default" padding="none">
        <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] p-5 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label={isId ? 'Cakupan tugas' : 'Task scope'}
              className="inline-flex items-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={scope === 'all'}
                onClick={() => setScope('all')}
                className={`rounded-[6px] px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  scope === 'all'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                    : 'border border-transparent text-[var(--text-muted)]'
                }`}
              >
                {dict.tasks.allTasks}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={scope === 'mine'}
                onClick={() => setScope('mine')}
                className={`rounded-[6px] px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  scope === 'mine'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                    : 'border border-transparent text-[var(--text-muted)]'
                }`}
              >
                {dict.tasks.assignedToMe}
              </button>
            </div>

            <Select
              aria-label={dict.tasks.filterStatus}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as TaskStatus | 'all')}
              options={[
                { value: 'all', label: isId ? 'Semua status' : 'All statuses' },
                { value: 'todo', label: dict.status.todo },
                { value: 'in_progress', label: dict.status.in_progress },
                { value: 'in_review', label: dict.status.in_review },
                { value: 'revision_required', label: dict.status.revision_required },
                { value: 'done', label: dict.status.done },
              ]}
              className="h-9 text-xs"
            />

            <Select
              aria-label={dict.tasks.filterPriority}
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | 'all')}
              options={[
                { value: 'all', label: isId ? 'Semua prioritas' : 'All priorities' },
                { value: 'high', label: isId ? 'Prioritas tinggi' : 'High priority' },
                { value: 'medium', label: isId ? 'Prioritas sedang' : 'Medium priority' },
                { value: 'low', label: isId ? 'Prioritas rendah' : 'Low priority' },
              ]}
              className="h-9 text-xs"
            />
          </div>

          <SearchInput
            containerClassName="w-full md:w-56"
            placeholder={dict.tasks.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 text-xs"
          />
        </div>

        {filtered.length > 0 ? (
          <>
            {/* Mobile compact cards */}
            <div className="divide-y divide-[var(--border-subtle)] sm:hidden">
              {filtered.map((task) => {
                const overdue = task.status !== 'done' && Boolean(task.dueDate) && task.dueDate < todayIso;
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => setSelectedTask(task)}
                    className="flex w-full flex-col gap-2.5 px-4 py-3.5 text-left transition-colors hover:bg-[var(--bg-surface-muted)]/65 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium text-sm text-[var(--text-primary)] leading-snug">
                        {task.title}
                      </span>
                      <span
                        className={`shrink-0 font-mono text-[11px] tabular-nums ${
                          overdue ? 'font-bold text-[var(--status-high-text)]' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {formatShortDate(task.dueDate)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <TaskStatusBadge status={task.status} />
                      <PriorityBadge priority={task.priority} />
                      {overdue ? (
                        <Badge tone="pink" icon={<AlertCircle className="h-3 w-3" />}>
                          {isId ? 'Terlambat' : 'Overdue'}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[var(--text-muted)]">
                      <span className="truncate">{task.contextName}</span>
                      <span className="shrink-0">{task.picName}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Tablet / Desktop table */}
            <div className="hidden sm:block">
              <TableContainer>
                <TableHead>
                  <tr>
                    <TableHeaderCell>{isId ? 'Tugas' : 'Task'}</TableHeaderCell>
                    <TableHeaderCell>{isId ? 'Konteks' : 'Context'}</TableHeaderCell>
                    <TableHeaderCell>PIC</TableHeaderCell>
                    <TableHeaderCell>{isId ? 'Prioritas' : 'Priority'}</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell className="text-right">{isId ? 'Tenggat' : 'Due Date'}</TableHeaderCell>
                  </tr>
                </TableHead>
                <TableBody>
                  {filtered.map((task) => {
                    const overdue = task.status !== 'done' && Boolean(task.dueDate) && task.dueDate < todayIso;
                    return (
                      <TableRow key={task.id} onClick={() => setSelectedTask(task)}>
                        <TableCell className="min-w-[200px] font-medium text-[var(--text-primary)]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{task.title}</span>
                            {overdue ? (
                              <Badge tone="pink" icon={<AlertCircle className="h-3 w-3" />}>
                                {isId ? 'Terlambat' : 'Overdue'}
                              </Badge>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                          {task.contextName}
                        </TableCell>
                        <TableCell className="text-xs text-[var(--text-secondary)] whitespace-nowrap">
                          {task.picName}
                        </TableCell>
                        <TableCell>
                          <PriorityBadge priority={task.priority} />
                        </TableCell>
                        <TableCell>
                          <TaskStatusBadge status={task.status} />
                        </TableCell>
                        <TableCell
                          className={`text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                            overdue ? 'font-bold text-[var(--status-high-text)]' : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {formatShortDate(task.dueDate)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </TableContainer>
            </div>
          </>
        ) : (
          <div className="p-6">
            <EmptyState
              icon={<CheckSquare className="h-5 w-5" />}
              title={tasks.length === 0 ? (isId ? 'Belum ada tugas' : 'No tasks yet') : dict.tasks.emptyTitle}
              description={
                tasks.length === 0
                  ? isId
                    ? 'Buat tugas pertama Anda dan tetapkan anggota tim.'
                    : 'Create your first task and assign a team member.'
                  : dict.tasks.emptyDesc
              }
              actionLabel={tasks.length === 0 ? dict.tasks.createTask : dict.tasks.allTasks}
              onAction={() => {
                if (tasks.length === 0) {
                  setCreateOpen(true);
                } else {
                  setScope('all');
                  setStatusFilter('all');
                  setPriorityFilter('all');
                  setSearch('');
                }
              }}
            />
          </div>
        )}
      </Card>

      {createOpen ? (
        <SimpleModal title={dict.tasks.createTask} onClose={() => setCreateOpen(false)}>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            {error ? (
              <div role="alert" className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]">
                {error}
              </div>
            ) : null}
            <Input
              label={dict.tasks.taskTitle}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={isId ? 'mis. Unggah deck sponsor ke Drive' : 'e.g. Upload sponsor deck to Drive'}
            />
            <div className="space-y-1">
              <Textarea
                label={dict.tasks.taskDescription}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder={dict.tasks.addDetailsPlaceholder}
              />
              <p className="text-[11px] text-[var(--text-muted)]">
                {isId
                  ? 'Tip: ketik @nama anggota untuk menyebut mereka di notifikasi.'
                  : 'Tip: type @name to mention teammates in the notification.'}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Select
                label={dict.tasks.primaryPic}
                value={newPicUid}
                onChange={(e) => setNewPicUid(e.target.value)}
                options={
                  members.length > 0
                    ? members.map((m) => ({ value: m.id, label: m.fullName }))
                    : [{ value: user?.uid ?? '', label: profile?.fullName ?? (isId ? 'Saya' : 'Me') }]
                }
              />
              <Input
                label={isId ? 'Tanggal Mulai' : 'Start Date'}
                type="date"
                value={newStartDate}
                onChange={(e) => setNewStartDate(e.target.value)}
              />
              <Input
                label={isId ? 'Tenggat Waktu' : 'Due Date'}
                type="date"
                value={newDue}
                onChange={(e) => setNewDue(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label={isId ? 'Prioritas' : 'Priority'}
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                options={[
                  { value: 'low', label: isId ? 'Rendah' : 'Low' },
                  { value: 'medium', label: isId ? 'Sedang' : 'Medium' },
                  { value: 'high', label: isId ? 'Tinggi' : 'High' },
                ]}
              />
              <Select
                label={isId ? 'Status Awal' : 'Initial Status'}
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as TaskStatus)}
                options={[
                  { value: 'todo', label: dict.status.todo },
                  { value: 'in_progress', label: dict.status.in_progress },
                  { value: 'in_review', label: dict.status.in_review },
                ]}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label={isId ? 'Jenis Konteks' : 'Context Type'}
                value={newContextType}
                onChange={(e) => {
                  const next = e.target.value as TaskContextType;
                  setNewContextType(next);
                  if (next === 'organization') setNewContextName(organization.name);
                  if (next === 'program') setNewContextName(programs[0]?.name ?? organization.name);
                  if (next === 'event') setNewContextName(events[0]?.name ?? organization.name);
                }}
                options={[
                  { value: 'organization', label: isId ? 'Organisasi' : 'Organization' },
                  { value: 'program', label: 'Program' },
                  { value: 'event', label: isId ? 'Acara' : 'Event' },
                ]}
              />
              {divisions.length > 0 ? (
                <Select
                  label={isId ? 'Divisi' : 'Division'}
                  value={newDivision}
                  onChange={(e) => setNewDivision(e.target.value)}
                  options={[
                    ...divisions.map((d) => ({ value: d.name, label: d.name })),
                    { value: 'General', label: isId ? 'Umum' : 'General' },
                  ]}
                />
              ) : (
                <Input
                  label={isId ? 'Divisi' : 'Division'}
                  value={newDivision}
                  onChange={(e) => setNewDivision(e.target.value)}
                />
              )}
            </div>
            {newContextType === 'program' ? (
              <Select
                label={dict.events.linkedProgram}
                value={newContextName}
                onChange={(e) => setNewContextName(e.target.value)}
                options={
                  programs.length > 0
                    ? programs.map((p) => ({ value: p.name, label: p.name }))
                    : [{ value: organization.name, label: `${organization.name} (${isId ? 'belum ada program' : 'no programs yet'})` }]
                }
              />
            ) : newContextType === 'event' ? (
              <Select
                label={isId ? 'Acara Terkait' : 'Linked Event'}
                value={newContextName}
                onChange={(e) => setNewContextName(e.target.value)}
                options={
                  events.length > 0
                    ? events.map((ev) => ({ value: ev.name, label: ev.name }))
                    : [{ value: organization.name, label: `${organization.name} (${isId ? 'belum ada acara' : 'no events yet'})` }]
                }
              />
            ) : null}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)}>
                {dict.common.cancel}
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={busy}>
                {busy ? (isId ? 'Membuat...' : 'Creating...') : dict.tasks.createTask}
              </Button>
            </div>
          </form>
        </SimpleModal>
      ) : null}

      <TaskDetailModal
        task={selectedTask}
        canManage={organization.currentUserRole === 'Organization Owner'}
        canEditScoped={Boolean(
          selectedTask &&
            user &&
            ((selectedTask.divisionId &&
              divisions.some(
                (d) =>
                  d.id === selectedTask.divisionId &&
                  d.currentUserDivisionRole === 'Division Coordinator',
              )) ||
              (selectedTask.programId &&
                programs.some(
                  (p) =>
                    p.id === selectedTask.programId &&
                    (p.picUid ? p.picUid === user.uid : p.createdBy === user.uid),
                )) ||
              (selectedTask.eventId &&
                events.some(
                  (ev) =>
                    ev.id === selectedTask.eventId &&
                    (ev.eventLeaderUid === user.uid ||
                      ev.currentUserEventRole === 'Event Leader' ||
                      ev.currentUserEventRole === 'Event Division Coordinator'),
                ))),
        )}
        currentUid={user?.uid}
        currentUserName={profile?.fullName}
        members={members}
        onUpdateTask={onUpdateTask}
        onDeleteTask={onDeleteTask}
        onClose={() => setSelectedTask(null)}
      />
    </PageContainer>
  );
}

/* 2. PROGRAMS */
export function ProgramsView({
  programs,
  events,
  tasks,
  organization,
  divisions = [],
  members = [],
  documents = [],
  initialProgramId = null,
  onClearInitialProgram,
  onOpenEvent,
  onProgramsChange,
  onTasksChange,
  onOpenDocuments,
}: {
  programs: Program[];
  events: CampusEvent[];
  tasks: TaskItem[];
  organization: Organization;
  divisions?: Division[];
  members?: OrganizationMember[];
  documents?: DocumentItem[];
  initialProgramId?: string | null;
  onClearInitialProgram?: () => void;
  onOpenEvent: (eventId: string) => void;
  onProgramsChange: (next: Program[]) => void;
  onTasksChange?: (next: TaskItem[]) => void;
  onOpenDocuments?: () => void;
}) {
  const { user, profile } = useFirebase();
  const { dict, language, fmt, translateStatus } = useLanguage();
  const { toast } = useToast();
  const isId = language === 'id';
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [background, setBackground] = useState('');
  const [period, setPeriod] = useState(organization.period);
  const [divisionId, setDivisionId] = useState('');
  const [picUid, setPicUid] = useState(user?.uid ?? '');
  const [picName, setPicName] = useState(profile?.fullName ?? '');
  const [startDate, setStartDate] = useState(getLocalDateIso());
  const [endDate, setEndDate] = useState(addLocalDaysIso(60));
  const [estimatedBudget, setEstimatedBudget] = useState('');
  const [objectives, setObjectives] = useState('');
  const [targetBeneficiaries, setTargetBeneficiaries] = useState('');
  const [expectedOutput, setExpectedOutput] = useState('');
  const [expectedOutcome, setExpectedOutcome] = useState('');
  const [risksAndMitigation, setRisksAndMitigation] = useState('');
  const [status, setStatus] = useState<ProgramStatus>('draft');
  const [busy, setBusy] = useState(false);
  const [confirmDeleteProgram, setConfirmDeleteProgram] = useState<Program | null>(null);
  const [deletingProgram, setDeletingProgram] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | CanonicalProgramStatus>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [workspaceProgramId, setWorkspaceProgramId] = useState<string | null>(initialProgramId);
  const [editingProgram, setEditingProgram] = useState<Program | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPeriod, setEditPeriod] = useState('');
  const [editDivisionId, setEditDivisionId] = useState('');
  const [editPicUid, setEditPicUid] = useState('');
  const [editPicName, setEditPicName] = useState('');
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editEstimatedBudget, setEditEstimatedBudget] = useState('');
  const [editStatus, setEditStatus] = useState<ProgramStatus>('draft');
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  useEffect(() => {
    if (initialProgramId) {
      setWorkspaceProgramId(initialProgramId);
      onClearInitialProgram?.();
    }
  }, [initialProgramId, onClearInitialProgram]);

  const canManage = isManagerRole(organization.currentUserRole);
  const isOwner = isOrgOwnerRole(organization.currentUserRole);

  const activeWorkspaceProgram = useMemo(
    () => (workspaceProgramId ? programs.find((p) => p.id === workspaceProgramId) ?? null : null),
    [workspaceProgramId, programs],
  );

  const programStats = useMemo(() => {
    const visible = programs.filter((p) => normalizeProgramStatus(p.status) !== 'archived');
    const submitted = visible.filter((p) => normalizeProgramStatus(p.status) === 'submitted').length;
    const atRisk = visible.filter((p) => normalizeProgramStatus(p.status) === 'at_risk').length;
    const planning = visible.filter((p) =>
      ['draft', 'submitted', 'approved', 'planned'].includes(normalizeProgramStatus(p.status)),
    ).length;
    const active = visible.filter((p) =>
      ['in_progress', 'at_risk', 'on_hold'].includes(normalizeProgramStatus(p.status)),
    ).length;
    const completed = visible.filter((p) =>
      ['completed', 'evaluated'].includes(normalizeProgramStatus(p.status)),
    ).length;
    const totalTasks = visible.reduce((sum, p) => sum + p.totalTasks, 0);
    const doneTasks = visible.reduce((sum, p) => sum + p.completedTasks, 0);
    const completionRate =
      totalTasks > 0
        ? Math.round((doneTasks / totalTasks) * 100)
        : visible.length > 0
        ? Math.round((completed / visible.length) * 100)
        : 0;
    return { total: visible.length, submitted, atRisk, planning, active, completed, completionRate };
  }, [programs]);

  const filteredPrograms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return programs.filter((program) => {
      const normalized = normalizeProgramStatus(program.status);
      if (!showArchived && normalized === 'archived' && statusFilter !== 'archived') return false;
      if (statusFilter !== 'all' && normalized !== statusFilter) return false;
      if (!q) return true;
      const divName = divisions.find((d) => d.id === program.divisionId)?.name ?? '';
      return (
        program.name.toLowerCase().includes(q) ||
        program.description.toLowerCase().includes(q) ||
        program.picName.toLowerCase().includes(q) ||
        program.period.toLowerCase().includes(q) ||
        divName.toLowerCase().includes(q)
      );
    });
  }, [programs, divisions, search, statusFilter, showArchived]);

  const openEditProgram = (prg: Program) => {
    setEditError(null);
    setEditingProgram(prg);
    setEditName(prg.name);
    setEditDescription(prg.description);
    setEditPeriod(prg.period);
    setEditDivisionId(prg.divisionId ?? '');
    setEditPicUid(prg.picUid ?? '');
    setEditPicName(prg.picName);
    setEditStartDate(prg.startDate ?? '');
    setEditEndDate(prg.endDate ?? '');
    setEditEstimatedBudget(prg.estimatedBudget !== undefined ? String(prg.estimatedBudget) : '');
    setEditStatus(normalizeProgramStatus(prg.status));
  };

  const handleUpdateProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProgram) return;
    if (editName.trim().length < 2) {
      setEditError(
        isId ? 'Nama program minimal 2 karakter.' : 'Program name must be at least 2 characters.',
      );
      return;
    }
    setEditBusy(true);
    setEditError(null);
    try {
      const selectedMember = members.find((m) => m.id === editPicUid);
      const nextPicUid = selectedMember ? selectedMember.id : (editingProgram.picUid || undefined);
      const nextPicName = selectedMember
        ? selectedMember.fullName
        : (editPicName.trim() || profile?.fullName || editingProgram.picName);
      const budgetNum = editEstimatedBudget.trim() ? Number(editEstimatedBudget) : undefined;
      const updates = {
        name: editName.trim(),
        description: editDescription.trim(),
        background: editingProgram.background,
        period: editPeriod.trim() || organization.period,
        divisionId: editDivisionId || undefined,
        picUid: nextPicUid,
        picName: nextPicName,
        startDate: editStartDate || undefined,
        endDate: editEndDate || undefined,
        objectives: editingProgram.objectives,
        targetBeneficiaries: editingProgram.targetBeneficiaries,
        expectedOutput: editingProgram.expectedOutput,
        expectedOutcome: editingProgram.expectedOutcome,
        successIndicators: editingProgram.successIndicators,
        baselineSummary: editingProgram.baselineSummary,
        targetSummary: editingProgram.targetSummary,
        measurementMethods: editingProgram.measurementMethods,
        estimatedBudget: typeof budgetNum === 'number' && Number.isFinite(budgetNum) && budgetNum >= 0 ? budgetNum : undefined,
        realizedBudget: editingProgram.realizedBudget,
        risksAndMitigation: editingProgram.risksAndMitigation,
        status: editingProgram.status,
      };
      await updateProgram(organization.id, editingProgram.id, updates);
      onProgramsChange(
        programs.map((p) => (p.id === editingProgram.id ? { ...p, ...updates } : p)),
      );
      toast.success(isId ? 'Program kerja diperbarui' : 'Program updated', updates.name);
      setEditingProgram(null);
    } catch (err) {
      setEditError(
        err instanceof Error
          ? err.message
          : isId ? 'Gagal memperbarui program.' : 'Unable to update program.',
      );
    } finally {
      setEditBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    if (name.trim().length < 2) {
      setError(
        isId ? 'Nama program minimal 2 karakter.' : 'Program name must be at least 2 characters.',
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const selectedMember = members.find((m) => m.id === (picUid || user.uid));
      const resolvedPicUid = selectedMember?.id ?? (picName.trim() === profile.fullName ? user.uid : user.uid);
      const resolvedPicName = selectedMember?.fullName ?? (picName.trim() || profile.fullName);
      const budgetNum = estimatedBudget.trim() ? Number(estimatedBudget) : undefined;
      const safeInitialStatus: ProgramStatus = isOwner ? status : (status === 'approved' || status === 'evaluated' ? 'draft' : status);
      const created = await createProgram(organization.id, user, {
        name,
        description,
        background: background.trim() || undefined,
        period,
        divisionId: divisionId || undefined,
        picUid: resolvedPicUid,
        picName: resolvedPicName,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        estimatedBudget: typeof budgetNum === 'number' && Number.isFinite(budgetNum) && budgetNum >= 0 ? budgetNum : undefined,
        objectives: objectives.trim() || undefined,
        targetBeneficiaries: targetBeneficiaries.trim() || undefined,
        expectedOutput: expectedOutput.trim() || undefined,
        expectedOutcome: expectedOutcome.trim() || undefined,
        risksAndMitigation: risksAndMitigation.trim() || undefined,
        status: safeInitialStatus,
      });
      onProgramsChange([created, ...programs]);
      toast.success(isId ? 'Program kerja dibuat' : 'Program created', created.name);
      setOpen(false);
      setName('');
      setDescription('');
      setBackground('');
      setObjectives('');
      setTargetBeneficiaries('');
      setExpectedOutput('');
      setExpectedOutcome('');
      setRisksAndMitigation('');
      setEstimatedBudget('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isId ? 'Gagal membuat program.' : 'Unable to create program.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleQuickApprove = async (prg: Program, nextStatus: 'approved' | 'rejected') => {
    if (!user || !profile || !isOwner) return;
    try {
      const reason =
        nextStatus === 'rejected'
          ? isId
            ? 'Perlu revisi proposal — silakan tinjau di ruang kerja program.'
            : 'Proposal needs revision — please review in the program workspace.'
          : undefined;
      await transitionProgramStatus(
        organization.id,
        prg,
        nextStatus,
        { uid: user.uid, fullName: profile.fullName },
        reason,
      );
      onProgramsChange(
        programs.map((p) =>
          p.id === prg.id ? { ...p, status: nextStatus, rejectionReason: reason } : p,
        ),
      );
      toast.success(
        nextStatus === 'approved'
          ? isId ? 'Program disetujui' : 'Program approved'
          : isId ? 'Program ditolak' : 'Program rejected',
        prg.name,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isId ? 'Gagal memperbarui status.' : 'Unable to update status.',
      );
    }
  };

  const handleDelete = async (prgId: string) => {
    setDeletingProgram(true);
    setError(null);
    const target = programs.find((p) => p.id === prgId);
    try {
      const deps = target ? computeProgramDependencies(target, events, tasks, [], programs) : undefined;
      await deleteProgram(organization.id, prgId, target?.name, deps);
      onProgramsChange(programs.filter((p) => p.id !== prgId));
      toast.success(isId ? 'Program kerja dihapus' : 'Program deleted', target?.name);
      setConfirmDeleteProgram(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isId ? 'Gagal menghapus program.' : 'Unable to delete program.',
      );
    } finally {
      setDeletingProgram(false);
    }
  };

  if (activeWorkspaceProgram) {
    return (
      <ProgramWorkspace
        program={activeWorkspaceProgram}
        allPrograms={programs}
        organization={organization}
        divisions={divisions}
        members={members}
        events={events}
        tasks={tasks}
        documents={documents}
        onBack={() => setWorkspaceProgramId(null)}
        onProgramUpdated={(next) =>
          onProgramsChange(programs.map((p) => (p.id === next.id ? next : p)))
        }
        onTasksChange={(next) => onTasksChange?.(next)}
        onOpenEvent={onOpenEvent}
        onOpenDocuments={() => onOpenDocuments?.()}
      />
    );
  }

  return (
    <PageContainer
      meta={`${organization.name} · ${isId ? 'Program Kerja' : 'Work Programs'}`}
      title={dict.programs.title}
      description={dict.programs.subtitle}
      action={
        <Button
          variant="accent"
          size="md"
          onClick={() => {
            setError(null);
            setPicUid(user?.uid ?? '');
            setPicName(profile?.fullName ?? '');
            setDivisionId(divisions[0]?.id ?? '');
            setOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          {dict.programs.newProgram}
        </Button>
      }
    >
      {error && !open && !confirmDeleteProgram ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-[12px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-4 py-3 text-xs text-[var(--status-high-text)]"
        >
          <span>{error}</span>
          <button
            type="button"
            aria-label={isId ? 'Tutup error' : 'Dismiss error'}
            onClick={() => setError(null)}
            className="shrink-0 rounded-[6px] p-1 hover:bg-black/10 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {isOwner && (programStats.submitted > 0 || programStats.atRisk > 0) ? (
        <Card
          variant="yellow"
          padding="sm"
          className="flex flex-wrap items-center justify-between gap-3 border-[#e5b84b]/65 bg-[image:linear-gradient(135deg,#fff6d6_0%,#fffbef_55%,#f3f0ff_100%)] text-[#1f2438] dark:bg-[image:linear-gradient(135deg,#1b2142_0%,#22284e_52%,#2e2544_100%)] dark:border-[#ffbd69]/45 dark:text-[#f4f7ff]"
        >
          <div className="flex items-center gap-2.5 text-xs font-medium">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#8a5204] dark:text-[#ffe28a]" />
            <span>
              {isId
                ? `${programStats.submitted} proposal menunggu persetujuan · ${programStats.atRisk} program berisiko`
                : `${programStats.submitted} proposal(s) awaiting approval · ${programStats.atRisk} at-risk program(s)`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {programStats.submitted > 0 ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-7 text-[11px]"
                onClick={() => setStatusFilter('submitted')}
              >
                {isId ? 'Tinjau Proposal' : 'Review Submitted'} ({programStats.submitted})
              </Button>
            ) : null}
            {programStats.atRisk > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-[11px]"
                onClick={() => setStatusFilter('at_risk')}
              >
                {isId ? 'Lihat Berisiko' : 'View At Risk'} ({programStats.atRisk})
              </Button>
            ) : null}
          </div>
        </Card>
      ) : null}

      {programs.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card variant="muted" padding="sm" className="space-y-0.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Total</div>
            <div className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">{programStats.total}</div>
          </Card>
          <Card
            variant="default"
            padding="sm"
            className="space-y-0.5 bg-[image:linear-gradient(135deg,#fff6d6_0%,#fffbef_55%,#f3f0ff_100%)] border-[#e5b84b]/65 text-[#1f2438] shadow-[0_12px_26px_-16px_rgba(146,102,10,0.28),inset_0_1px_0_rgba(255,255,255,0.92)] dark:bg-[image:linear-gradient(135deg,#1b2142_0%,#22284e_52%,#2e2544_100%)] dark:border-[#ffbd69]/45 dark:text-[#f4f7ff] dark:shadow-[0_14px_30px_-14px_rgba(19,27,48,0.45),inset_0_1px_0_rgba(255,226,138,0.22)]"
          >
            <div className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#7a5005] dark:text-[#ffe28a]/90">{dict.programs.planning}</div>
            <div className="font-display text-2xl font-bold tabular-nums text-[#8a5204] dark:text-[#ffe28a] dark:[text-shadow:0_0_12px_rgba(255,212,102,0.45)]">{programStats.planning}</div>
          </Card>
          <Card variant="violet" padding="sm" className="space-y-0.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">{dict.programs.active}</div>
            <div className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">{programStats.active}</div>
          </Card>
          <Card variant="mint" padding="sm" className="space-y-0.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">{isId ? 'Progres Tugas' : 'Task Progress'}</div>
            <div className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">{programStats.completionRate}%</div>
          </Card>
        </div>
      ) : null}

      {programs.length > 0 ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={dict.programs.searchPlaceholder}
            aria-label={dict.programs.searchPlaceholder}
            containerClassName="flex-1"
          />
          <Select
            aria-label={isId ? 'Filter program menurut status' : 'Filter programs by status'}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | CanonicalProgramStatus)}
            className="sm:w-48"
            options={[
              { value: 'all', label: isId ? 'Semua Status' : 'All Statuses' },
              ...CANONICAL_PROGRAM_STATUSES.map((st) => ({
                value: st,
                label: translateStatus(st),
              })),
            ]}
          />
          <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] whitespace-nowrap cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded border-[var(--border-strong)]"
            />
            {isId ? 'Tampilkan arsip' : 'Show archived'}
          </label>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {filteredPrograms.map((program) => {
          const normalized = normalizeProgramStatus(program.status);
          const isChair = isProgramChairActor({
            uid: user?.uid ?? '',
            organizationRole: organization.currentUserRole,
            programPicUid: program.picUid,
            programCreatedBy: program.createdBy,
          });
          const canEdit = canManage || (isChair && normalized !== 'completed' && normalized !== 'evaluated' && normalized !== 'archived');
          const canDelete = canManage || program.createdBy === user?.uid;
          const isActiveState = isActiveProgramStatus(program.status);
          const isDoneState = normalized === 'completed' || normalized === 'evaluated';
          const linkedDivName = program.divisionId
            ? divisions.find((d) => d.id === program.divisionId)?.name
            : undefined;
          const cardVariant = isActiveState ? 'violet' : isDoneState ? 'mint' : 'yellow';
          const cardSurface = isActiveState
            ? 'border-[#8f7be8]/35 dark:bg-[image:linear-gradient(135deg,#1c1f45_0%,#282257_54%,#1a2c4f_100%)] dark:border-[#9b7bff]/50 dark:shadow-[0_20px_42px_-20px_rgba(28,31,69,0.58),inset_0_1px_0_rgba(255,226,138,0.18)]'
            : isDoneState
            ? 'border-[#2fa6b5]/35 dark:bg-[image:linear-gradient(135deg,#122b3e_0%,#153048_52%,#1b2542_100%)] dark:border-[#43e6d1]/45 dark:shadow-[0_20px_42px_-20px_rgba(18,43,62,0.56),inset_0_1px_0_rgba(255,226,138,0.16)]'
            : 'bg-[image:linear-gradient(135deg,#fff8de_0%,#f7f5ff_56%,#eef6ff_100%)] border-[#dfba55]/55 dark:bg-[image:linear-gradient(135deg,#1b2142_0%,#22284e_52%,#2e2544_100%)] dark:border-[#ffbd69]/45 dark:shadow-[0_20px_42px_-20px_rgba(27,33,66,0.58),inset_0_1px_0_rgba(255,226,138,0.22)]';
          const barTone = isActiveState ? 'violet' : isDoneState ? 'mint' : 'yellow';
          return (
            <Card
              key={program.id}
              variant={cardVariant}
              padding="md"
              className={`flex flex-col justify-between gap-5 dark:[--text-primary:#f4f7ff] dark:[--text-secondary:#dbe5ff] dark:[--text-muted:#b9c8ea] dark:[--border-subtle:rgba(255,255,255,0.16)] dark:[--border-default:rgba(255,255,255,0.22)] ${cardSurface}`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <ProgramStatusBadge status={program.status} />
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-medium text-[#5c4814] dark:text-[#ffe28a]/90 tabular-nums">
                      {program.period}
                    </span>
                    {canEdit ? (
                      <button
                        type="button"
                        aria-label={`${isId ? 'Ubah' : 'Edit'} ${program.name}`}
                        onClick={() => openEditProgram(program)}
                        className="p-1 rounded-[6px] text-[#3f4b66] hover:text-[#1a2136] hover:bg-black/6 dark:text-[#dce5ff]/80 dark:hover:text-[#ffe28a] dark:hover:bg-white/10 cursor-pointer transition-colors"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                    {canDelete ? (
                      <button
                        type="button"
                        aria-label={`${isId ? 'Hapus' : 'Delete'} ${program.name}`}
                        onClick={() => {
                          setError(null);
                          setConfirmDeleteProgram(program);
                        }}
                        className="p-1 rounded-[6px] text-[#3f4b66] hover:text-[#a61b50] hover:bg-[#fce5f3] dark:text-[#dce5ff]/80 dark:hover:text-[#ff9fb2] dark:hover:bg-white/10 cursor-pointer transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => setWorkspaceProgramId(program.id)}
                    className="text-left font-display text-xl sm:text-[22px] font-bold leading-tight tracking-[-0.02em] text-[#1a2136] hover:underline dark:text-[#ffe28a] dark:[text-shadow:0_0_12px_rgba(255,212,102,0.42)] cursor-pointer"
                  >
                    {program.name}
                  </button>
                  <p className="line-clamp-2 text-sm leading-relaxed text-[#33405c] dark:text-[#e3ebff]/92">
                    {program.description || (isId ? 'Belum ada deskripsi.' : 'No description yet.')}
                  </p>
                  {linkedDivName ? (
                    <div className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wide text-[#4a3b14] dark:text-[#d7cbff]">
                      <Layers className="h-3 w-3" />
                      {linkedDivName}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="space-y-3 border-t border-[#1a2136]/12 dark:border-white/15 pt-4">
                <ProgressBar
                  label={isId ? 'Progres Tugas Operasional' : 'Operational Task Progress'}
                  value={program.completedTasks}
                  max={Math.max(1, program.totalTasks)}
                  tone={barTone}
                />
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] font-medium text-[#4a3b14] dark:text-[#ffe28a]/85">
                  <span className="truncate">{dict.programs.picLabel}: {program.picName}</span>
                  <span className="tabular-nums shrink-0">{fmt(dict.programs.linkedEvents, { count: program.linkedEventCount })}</span>
                </div>
                {isOwner && normalized === 'submitted' ? (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      className="flex-1 h-8 text-xs"
                      onClick={() => void handleQuickApprove(program, 'approved')}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {isId ? 'Setujui' : 'Approve'}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => void handleQuickApprove(program, 'rejected')}
                    >
                      {isId ? 'Tolak' : 'Reject'}
                    </Button>
                  </div>
                ) : null}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="w-full h-8 text-xs dark:!bg-white/14 dark:!border-white/25 dark:!text-[#f4f7ff] dark:hover:!bg-white/22"
                  onClick={() => setWorkspaceProgramId(program.id)}
                >
                  {isId ? 'Buka Ruang Kerja Program' : 'Open Program Workspace'}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          );
        })}

        {programs.length === 0 ? (
          <div className="md:col-span-2 lg:col-span-3">
            <EmptyState
              icon={<FolderKanban className="h-5 w-5" />}
              title={dict.programs.noPrograms}
              description={
                isId
                  ? 'Buat program kerja pertama Anda untuk mengorganisasi acara, tugas, milestone, dan KPI.'
                  : 'Create your first work program to organize events, tasks, milestones, and KPIs.'
              }
              actionLabel={dict.programs.newProgram}
              onAction={() => setOpen(true)}
            />
          </div>
        ) : filteredPrograms.length === 0 ? (
          <div className="md:col-span-2 lg:col-span-3">
            <EmptyState
              icon={<FolderKanban className="h-5 w-5" />}
              title={isId ? 'Tidak ada program yang cocok' : 'No matching programs'}
              description={isId ? 'Coba sesuaikan pencarian atau filter status.' : 'Try adjusting your search or status filter.'}
              actionLabel={isId ? 'Reset Filter' : 'Reset Filters'}
              onAction={() => {
                setSearch('');
                setStatusFilter('all');
                setShowArchived(false);
              }}
            />
          </div>
        ) : null}
      </div>

      {open ? (
        <SimpleModal title={dict.programs.createProgram} onClose={() => setOpen(false)}>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            {error ? (
              <div role="alert" className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]">
                {error}
              </div>
            ) : null}
            <Input label={isId ? 'Nama Program' : 'Program Name'} value={name} onChange={(e) => setName(e.target.value)} />
            <Textarea label={isId ? 'Deskripsi' : 'Description'} value={description} onChange={(e) => setDescription(e.target.value)} />
            <Textarea label={isId ? 'Latar Belakang' : 'Background'} value={background} onChange={(e) => setBackground(e.target.value)} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label={dict.programs.periodLabel} value={period} onChange={(e) => setPeriod(e.target.value)} />
              <Select
                label={isId ? 'Divisi Penanggung Jawab' : 'Responsible Division'}
                value={divisionId}
                onChange={(e) => setDivisionId(e.target.value)}
                options={[
                  { value: '', label: isId ? '— Tanpa divisi —' : '— No division —' },
                  ...divisions.map((d) => ({ value: d.id, label: d.name })),
                ]}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {members.length > 0 ? (
                <Select
                  label={isId ? 'Ketua Program (PIC)' : 'Program Chairperson (PIC)'}
                  value={picUid}
                  onChange={(e) => {
                    setPicUid(e.target.value);
                    const found = members.find((m) => m.id === e.target.value);
                    if (found) setPicName(found.fullName);
                  }}
                  options={members.map((m) => ({ value: m.id, label: m.fullName }))}
                />
              ) : (
                <Input label={isId ? 'Nama PIC' : 'PIC Name'} value={picName} onChange={(e) => setPicName(e.target.value)} />
              )}
              <Input
                label={isId ? 'Estimasi Anggaran' : 'Estimated Budget'}
                type="number"
                min={0}
                value={estimatedBudget}
                onChange={(e) => setEstimatedBudget(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label={isId ? 'Tanggal Mulai' : 'Start Date'} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              <Input label={isId ? 'Target Selesai' : 'End Date'} type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            <Textarea label={isId ? 'Tujuan' : 'Objectives'} value={objectives} onChange={(e) => setObjectives(e.target.value)} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label={isId ? 'Penerima Manfaat Target' : 'Target Beneficiaries'} value={targetBeneficiaries} onChange={(e) => setTargetBeneficiaries(e.target.value)} />
              <Input label={isId ? 'Output yang Diharapkan' : 'Expected Output'} value={expectedOutput} onChange={(e) => setExpectedOutput(e.target.value)} />
            </div>
            <Textarea label={isId ? 'Outcome yang Diharapkan' : 'Expected Outcome'} value={expectedOutcome} onChange={(e) => setExpectedOutcome(e.target.value)} />
            <Textarea label={isId ? 'Risiko & Strategi Mitigasi' : 'Risks & Mitigation'} value={risksAndMitigation} onChange={(e) => setRisksAndMitigation(e.target.value)} />
            <Select
              label={isId ? 'Status Awal' : 'Initial Status'}
              value={status}
              onChange={(e) => setStatus(e.target.value as ProgramStatus)}
              options={[
                { value: 'draft', label: translateStatus('draft') },
                { value: 'submitted', label: translateStatus('submitted') },
                { value: 'planned', label: translateStatus('planned') },
                ...(isOwner ? [{ value: 'approved', label: translateStatus('approved') }] : []),
              ]}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>{dict.common.cancel}</Button>
              <Button type="submit" variant="primary" size="sm" disabled={busy}>
                {busy ? (isId ? 'Menyimpan...' : 'Saving...') : dict.programs.createProgram}
              </Button>
            </div>
          </form>
        </SimpleModal>
      ) : null}

      {editingProgram ? (
        <SimpleModal title={dict.programs.editProgram} onClose={() => { if (!editBusy) setEditingProgram(null); }}>
          <form onSubmit={(e) => void handleUpdateProgram(e)} className="space-y-4">
            {editError ? (
              <div role="alert" className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]">
                {editError}
              </div>
            ) : null}
            <Input label={isId ? 'Nama Program' : 'Program Name'} value={editName} onChange={(e) => setEditName(e.target.value)} />
            <Textarea label={isId ? 'Deskripsi' : 'Description'} value={editDescription} onChange={(e) => setEditDescription(e.target.value)} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label={dict.programs.periodLabel} value={editPeriod} onChange={(e) => setEditPeriod(e.target.value)} />
              <Select
                label={isId ? 'Divisi Penanggung Jawab' : 'Responsible Division'}
                value={editDivisionId}
                onChange={(e) => setEditDivisionId(e.target.value)}
                options={[
                  { value: '', label: isId ? '— Tanpa divisi —' : '— No division —' },
                  ...divisions.map((d) => ({ value: d.id, label: d.name })),
                ]}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {members.length > 0 && canManage ? (
                <Select
                  label={isId ? 'Ketua Program (PIC)' : 'Program Chairperson (PIC)'}
                  value={editPicUid}
                  onChange={(e) => {
                    setEditPicUid(e.target.value);
                    const found = members.find((m) => m.id === e.target.value);
                    if (found) setEditPicName(found.fullName);
                  }}
                  options={[
                    { value: '', label: editPicName || '—' },
                    ...members.map((m) => ({ value: m.id, label: m.fullName })),
                  ]}
                />
              ) : (
                <Input label={isId ? 'Nama PIC' : 'PIC Name'} value={editPicName} onChange={(e) => setEditPicName(e.target.value)} />
              )}
              <Input
                label={isId ? 'Estimasi Anggaran' : 'Estimated Budget'}
                type="number"
                min={0}
                value={editEstimatedBudget}
                onChange={(e) => setEditEstimatedBudget(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label={isId ? 'Tanggal Mulai' : 'Start Date'} type="date" value={editStartDate} onChange={(e) => setEditStartDate(e.target.value)} />
              <Input label={isId ? 'Target Selesai' : 'End Date'} type="date" value={editEndDate} onChange={(e) => setEditEndDate(e.target.value)} />
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              {isId
                ? `Status saat ini: ${translateStatus(editStatus)}. Gunakan ruang kerja program untuk transisi siklus hidup dengan alasan & riwayat.`
                : `Current status: ${translateStatus(editStatus)}. Use the program workspace for lifecycle transitions with reasons & history.`}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" disabled={editBusy} onClick={() => setEditingProgram(null)}>{dict.common.cancel}</Button>
              <Button type="submit" variant="primary" size="sm" disabled={editBusy}>
                {editBusy ? (isId ? 'Menyimpan...' : 'Saving...') : (isId ? 'Simpan Perubahan' : 'Save Changes')}
              </Button>
            </div>
          </form>
        </SimpleModal>
      ) : null}

      <ConfirmDialog
        open={Boolean(confirmDeleteProgram)}
        title={dict.programs.deleteTitle}
        description={
          confirmDeleteProgram
            ? fmt(dict.programs.deleteDesc, { name: confirmDeleteProgram.name })
            : ''
        }
        confirmLabel={dict.common.delete}
        tone="danger"
        busy={deletingProgram}
        error={error}
        onConfirm={() => {
          if (confirmDeleteProgram) void handleDelete(confirmDeleteProgram.id);
        }}
        onCancel={() => {
          if (!deletingProgram) setConfirmDeleteProgram(null);
        }}
      />
    </PageContainer>
  );
}

/* 3. EVENTS */
export function EventsView({
  events,
  programs,
  organization,
  selectedEventId,
  onSelectEvent,
  onEventsChange,
}: {
  events: CampusEvent[];
  programs: Program[];
  organization: Organization;
  selectedEventId: string | null;
  onSelectEvent: (id: string | null) => void;
  onEventsChange: (next: CampusEvent[]) => void;
}) {
  const { user, profile } = useFirebase();
  const { dict, language, locale, formatShortDate, translateStatus, translateRole } = useLanguage();
  const { toast } = useToast();
  const isId = language === 'id';
  const formatDayMonth = (iso: string) => {
    const parsed = new Date(`${iso}T12:00:00`);
    if (Number.isNaN(parsed.getTime())) return { day: '--', month: '' };
    return {
      day: String(parsed.getDate()).padStart(2, '0'),
      month: parsed.toLocaleDateString(locale, { month: 'short' }),
    };
  };
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(addLocalDaysIso(14));
  const [endDate, setEndDate] = useState('');
  const [location, setLocation] = useState('');
  const [programId, setProgramId] = useState('');
  const [status, setStatus] = useState<EventStatus>('upcoming');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteDivision, setConfirmDeleteDivision] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EventStatus>('all');
  const [editingEvent, setEditingEvent] = useState<CampusEvent | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editProgramId, setEditProgramId] = useState('');
  const [editStatus, setEditStatus] = useState<EventStatus>('upcoming');
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Card 4: Event Divisions add/edit & member self-join state
  const [divFormOpen, setDivFormOpen] = useState(false);
  const [editingDivId, setEditingDivId] = useState<string | null>(null);
  const [divName, setDivName] = useState('');
  const [divCoordinator, setDivCoordinator] = useState('');
  const [divMemberCount, setDivMemberCount] = useState('1');
  const [divBusy, setDivBusy] = useState(false);
  const [divError, setDivError] = useState<string | null>(null);
  const [committeeList, setCommitteeList] = useState<EventCommitteeMember[]>([]);
  const [committeeLoading, setCommitteeLoading] = useState(false);
  const [joiningDivId, setJoiningDivId] = useState<string | null>(null);

  const activeEvent = events.find((e) => e.id === selectedEventId) ?? null;
  const canManage = isManagerRole(organization.currentUserRole);

  useEffect(() => {
    if (!selectedEventId) {
      setCommitteeList([]);
      return;
    }
    let cancelled = false;
    setCommitteeLoading(true);
    loadEventCommittee(organization.id, selectedEventId)
      .then((list) => {
        if (!cancelled) setCommitteeList(list);
      })
      .catch(() => {
        if (!cancelled) setCommitteeList([]);
      })
      .finally(() => {
        if (!cancelled) setCommitteeLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [organization.id, selectedEventId]);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((evt) => {
      if (statusFilter !== 'all' && evt.status !== statusFilter) return false;
      if (!q) return true;
      return (
        evt.name.toLowerCase().includes(q) ||
        evt.description.toLowerCase().includes(q) ||
        evt.location.toLowerCase().includes(q) ||
        (evt.programName ?? (isId ? 'event mandiri standalone event' : 'standalone event')).toLowerCase().includes(q) ||
        evt.eventLeaderName.toLowerCase().includes(q)
      );
    });
  }, [events, search, statusFilter, isId]);

  const resetDivisionForm = () => {
    setDivFormOpen(false);
    setEditingDivId(null);
    setDivName('');
    setDivCoordinator('');
    setDivMemberCount('1');
    setDivError(null);
  };

  const openAddDivision = () => {
    setEditingDivId(null);
    setDivName('');
    setDivCoordinator(profile?.fullName ?? '');
    setDivMemberCount('1');
    setDivError(null);
    setDivFormOpen(true);
  };

  const openEditDivision = (division: EventDivision) => {
    setEditingDivId(division.id);
    setDivName(division.name);
    setDivCoordinator(division.coordinatorName);
    setDivMemberCount(String(division.memberCount));
    setDivError(null);
    setDivFormOpen(true);
  };

  const handleSaveDivision = async (e: React.FormEvent, evt: CampusEvent) => {
    e.preventDefault();
    const cleanName = divName.trim();
    if (cleanName.length < 2) {
      setDivError(isId ? 'Nama divisi minimal 2 karakter.' : 'Division name must be at least 2 characters.');
      return;
    }
    const parsedCount = Math.max(0, Math.min(5000, Math.round(Number(divMemberCount) || 0)));
    const cleanCoord = divCoordinator.trim() || (isId ? 'Belum ditentukan' : 'TBD');

    setDivBusy(true);
    setDivError(null);
    try {
      const nextDivisions: EventDivision[] = editingDivId
        ? evt.eventDivisions.map((d) =>
            d.id === editingDivId
              ? { ...d, name: cleanName, coordinatorName: cleanCoord, memberCount: parsedCount }
              : d,
          )
        : [
            ...evt.eventDivisions,
            {
              id: `edv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
              name: cleanName,
              coordinatorName: cleanCoord,
              memberCount: parsedCount,
              completedTasks: 0,
              totalTasks: 0,
            },
          ];
      const saved = await updateEventDivisions(organization.id, evt.id, nextDivisions);
      onEventsChange(events.map((item) => (item.id === evt.id ? { ...item, eventDivisions: saved } : item)));
      resetDivisionForm();
    } catch (err) {
      setDivError(err instanceof Error ? err.message : (isId ? 'Gagal menyimpan divisi event.' : 'Failed to save event division.'));
    } finally {
      setDivBusy(false);
    }
  };

  const handleDeleteDivision = async (evt: CampusEvent, divisionId: string) => {
    setDivBusy(true);
    setDivError(null);
    try {
      const nextDivisions = evt.eventDivisions.filter((d) => d.id !== divisionId);
      const saved = await updateEventDivisions(organization.id, evt.id, nextDivisions);
      onEventsChange(events.map((item) => (item.id === evt.id ? { ...item, eventDivisions: saved } : item)));
      if (editingDivId === divisionId) {
        resetDivisionForm();
      }
      setConfirmDeleteDivision(null);
    } catch (err) {
      setDivError(err instanceof Error ? err.message : (isId ? 'Gagal menghapus divisi event.' : 'Failed to delete event division.'));
    } finally {
      setDivBusy(false);
    }
  };

  const handleJoinEventDivision = async (evt: CampusEvent, division: EventDivision) => {
    if (!user || !profile) return;
    setJoiningDivId(division.id);
    setDivError(null);
    try {
      const savedMember = await joinEventDivision(organization.id, evt.id, division, user, profile);
      setCommitteeList((prev) => {
        const exists = prev.some((m) => m.uid === savedMember.uid);
        return exists
          ? prev.map((m) => (m.uid === savedMember.uid ? savedMember : m))
          : [...prev, savedMember];
      });
      onEventsChange(
        events.map((item) =>
          item.id === evt.id
            ? {
                ...item,
                currentUserEventRole:
                  item.eventLeaderUid === user.uid ? 'Event Leader' : savedMember.eventRole,
                currentUserCommitteeDivisionId: savedMember.divisionId,
                currentUserCommitteeDivisionName: savedMember.divisionName,
              }
            : item,
        ),
      );
      toast.success(
        isId ? 'Bergabung ke divisi panitia' : 'Joined event division',
        `${evt.name} · ${division.name}`,
      );
    } catch (err) {
      setDivError(err instanceof Error ? err.message : (isId ? 'Gagal bergabung ke divisi event.' : 'Failed to join event division.'));
    } finally {
      setJoiningDivId(null);
    }
  };

  const handleLeaveEventDivision = async (evt: CampusEvent) => {
    if (!user) return;
    setJoiningDivId('__leave__');
    setDivError(null);
    try {
      await leaveEventDivision(organization.id, evt.id, user.uid, evt.name);
      setCommitteeList((prev) => prev.filter((m) => m.uid !== user.uid));
      onEventsChange(
        events.map((item) =>
          item.id === evt.id
            ? {
                ...item,
                currentUserEventRole: item.eventLeaderUid === user.uid ? 'Event Leader' : null,
                currentUserCommitteeDivisionId: null,
                currentUserCommitteeDivisionName: null,
              }
            : item,
        ),
      );
      toast.info(isId ? 'Keluar dari divisi panitia' : 'Left event division', evt.name);
    } catch (err) {
      setDivError(err instanceof Error ? err.message : (isId ? 'Gagal keluar dari divisi event.' : 'Failed to leave event division.'));
    } finally {
      setJoiningDivId(null);
    }
  };

  const openEditEvent = (evt: CampusEvent) => {
    setEditError(null);
    setEditingEvent(evt);
    setEditName(evt.name);
    setEditDescription(evt.description);
    setEditDate(evt.date);
    setEditEndDate(evt.endDate ?? '');
    setEditLocation(evt.location);
    setEditProgramId(evt.programId ?? '');
    setEditStatus(evt.status);
  };

  const handleUpdateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvent) return;
    if (editName.trim().length < 2 || !editLocation.trim()) {
      setEditError(isId ? 'Masukkan nama event dan lokasi acara.' : 'Enter both event name and venue location.');
      return;
    }
    if (editEndDate && editEndDate < editDate) {
      setEditError(isId ? 'Tanggal selesai harus sama atau setelah tanggal mulai.' : 'End date must be on or after the start date.');
      return;
    }
    setEditBusy(true);
    setEditError(null);
    try {
      const linked = canManage ? programs.find((p) => p.id === editProgramId) : undefined;
      const defaultDesc = isId ? 'Ruang kerja event kampus.' : 'Campus event workspace.';
      await updateEvent(organization.id, editingEvent.id, {
        name: editName.trim(),
        description: editDescription.trim() || defaultDesc,
        date: editDate,
        endDate: editEndDate || '',
        location: editLocation.trim(),
        status: editStatus,
        programId: canManage ? (linked?.id ?? null) : undefined,
        programName: canManage ? (linked?.name ?? null) : undefined,
        includeProgram: canManage,
      });
      onEventsChange(
        events
          .map((item) =>
            item.id === editingEvent.id
              ? {
                  ...item,
                  name: editName.trim(),
                  description: editDescription.trim() || defaultDesc,
                  date: editDate,
                  endDate: editEndDate || undefined,
                  location: editLocation.trim(),
                  status: editStatus,
                  programId: canManage ? (linked?.id ?? null) : item.programId,
                  programName: canManage ? (linked?.name ?? null) : item.programName,
                }
              : item,
          )
          .sort((a, b) => a.date.localeCompare(b.date)),
      );
      toast.success(isId ? 'Acara diperbarui' : 'Event updated', editName.trim());
      setEditingEvent(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : (isId ? 'Gagal memperbarui event.' : 'Unable to update event.'));
    } finally {
      setEditBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    if (name.trim().length < 2 || !location.trim()) {
      setError(isId ? 'Masukkan nama event dan lokasi acara.' : 'Enter both event name and venue location.');
      return;
    }
    if (endDate && endDate < date) {
      setError(isId ? 'Tanggal selesai harus sama atau setelah tanggal mulai.' : 'End date must be on or after the start date.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const linked = programs.find((p) => p.id === programId);
      const created = await createEvent(organization.id, user, {
        name,
        description: description || (isId ? 'Ruang kerja event kampus.' : 'Campus event workspace.'),
        date,
        endDate: endDate || undefined,
        location,
        status,
        programId: linked?.id ?? null,
        programName: linked?.name ?? null,
        eventLeaderName: profile.fullName,
        eventLeaderUid: user.uid,
        committeeCount: 1,
      });
      onEventsChange([...events, created].sort((a, b) => a.date.localeCompare(b.date)));
      toast.success(isId ? 'Acara baru dibuat' : 'Event created', created.name);
      setOpen(false);
      setName('');
      setDescription('');
      setEndDate('');
      setLocation('');
      setProgramId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : (isId ? 'Gagal membuat event.' : 'Unable to create event.'));
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (evt: CampusEvent, nextStatus: EventStatus) => {
    try {
      await updateEventStatus(organization.id, evt.id, nextStatus, evt.name);
      onEventsChange(events.map((e) => (e.id === evt.id ? { ...e, status: nextStatus } : e)));
      toast.info(isId ? 'Status acara diperbarui' : 'Event status updated', evt.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : (isId ? 'Gagal memperbarui status event.' : 'Unable to update event status.'));
    }
  };

  const handleDelete = async (evtId: string) => {
    const target = events.find((e) => e.id === evtId);
    try {
      const deps = target ? computeEventDependencies(target, [], [], events) : undefined;
      await deleteEvent(organization.id, evtId, target?.name, deps);
      onEventsChange(events.filter((e) => e.id !== evtId));
      toast.success(isId ? 'Acara dihapus' : 'Event deleted', target?.name);
      setConfirmDeleteId(null);
      if (selectedEventId === evtId) onSelectEvent(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : (isId ? 'Gagal menghapus event.' : 'Unable to delete event.'));
    }
  };

  const editEventModal = editingEvent ? (
    <SimpleModal title={dict.events.editEvent} onClose={() => { if (!editBusy) setEditingEvent(null); }}>
      <form onSubmit={(e) => void handleUpdateEvent(e)} className="space-y-4">
        {editError ? (
          <div role="alert" className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]">
            {editError}
          </div>
        ) : null}
        <Input label={isId ? 'Nama Event' : 'Event Name'} value={editName} onChange={(e) => setEditName(e.target.value)} />
        <Textarea label={dict.common.description} value={editDescription} onChange={(e) => setEditDescription(e.target.value)} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label={dict.events.startDate} type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} />
          <Input label={isId ? `${dict.events.endDate} (opsional)` : `${dict.events.endDate} (optional)`} type="date" value={editEndDate} onChange={(e) => setEditEndDate(e.target.value)} />
        </div>
        <Input label={dict.events.location} value={editLocation} onChange={(e) => setEditLocation(e.target.value)} placeholder={isId ? 'Aula atau Ruangan' : 'Hall or Room'} />
        <div className={`grid grid-cols-1 gap-3 ${canManage ? 'sm:grid-cols-2' : ''}`}>
          {canManage ? (
            <Select
              label={dict.events.linkedProgram}
              value={editProgramId}
              onChange={(e) => setEditProgramId(e.target.value)}
              options={[
                { value: '', label: dict.events.standalone },
                ...programs.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
          ) : null}
          <Select
            label={dict.common.status}
            value={editStatus}
            onChange={(e) => setEditStatus(e.target.value as EventStatus)}
            options={[
              { value: 'upcoming', label: translateStatus('upcoming') },
              { value: 'preparation', label: translateStatus('preparation') },
              { value: 'live', label: translateStatus('live') },
              { value: 'completed', label: translateStatus('completed') },
            ]}
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" size="sm" disabled={editBusy} onClick={() => setEditingEvent(null)}>{dict.common.cancel}</Button>
          <Button type="submit" variant="primary" size="sm" disabled={editBusy}>
            {editBusy ? dict.common.saving : dict.common.saveChanges}
          </Button>
        </div>
      </form>
    </SimpleModal>
  ) : null;

  if (activeEvent) {
    const canEdit = canManage || activeEvent.eventLeaderUid === user?.uid || activeEvent.createdBy === user?.uid;
    const canEditDivisions =
      canManage ||
      (activeEvent.status !== 'completed' &&
        (activeEvent.eventLeaderUid === user?.uid || activeEvent.createdBy === user?.uid));
    const taskPct =
      activeEvent.totalTasks > 0
        ? Math.round((activeEvent.completedTasks / activeEvent.totalTasks) * 100)
        : 0;
    const eventDivisions = activeEvent.eventDivisions ?? [];

    return (
      <PageContainer
        meta={`${organization.name} · ${isId ? 'Ruang Kerja Event' : 'Event Workspace'}`}
        title={activeEvent.name}
        description={activeEvent.description}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {canEdit ? (
              <Select
                aria-label={isId ? 'Status event' : 'Event status'}
                value={activeEvent.status}
                onChange={(e) => void handleStatusChange(activeEvent, e.target.value as EventStatus)}
                className="h-9 text-xs"
                options={[
                  { value: 'upcoming', label: translateStatus('upcoming') },
                  { value: 'preparation', label: translateStatus('preparation') },
                  { value: 'live', label: translateStatus('live') },
                  { value: 'completed', label: translateStatus('completed') },
                ]}
              />
            ) : null}
            {canEditDivisions ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => openEditEvent(activeEvent)}
              >
                <Pencil className="h-3.5 w-3.5" />
                {dict.events.editEvent}
              </Button>
            ) : null}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                resetDivisionForm();
                setConfirmDeleteId(null);
                onSelectEvent(null);
              }}
            >
              <ArrowLeft className="h-4 w-4" />
              {isId ? 'Semua Event' : 'All Events'}
            </Button>
          </div>
        }
      >
        {error && !editingEvent ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-[12px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-4 py-3 text-xs text-[var(--status-high-text)]"
          >
            <span>{error}</span>
            <button
              type="button"
              aria-label={isId ? 'Tutup error' : 'Dismiss error'}
              onClick={() => setError(null)}
              className="shrink-0 rounded-[6px] p-1 hover:bg-black/10 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {/* Boxes 1–3: Asymmetric Bento Grid matching mobile reference */}
        <div className="grid grid-cols-12 gap-2.5 sm:gap-4">
          {/* Box 1: Left tall card spanning 2 rows — Access Layer + Date & Venue */}
          <Card
            variant="hero"
            padding="none"
            className="col-span-7 row-span-2 lg:col-span-8 flex flex-col justify-between p-3.5 sm:p-5 min-w-0"
          >
            <div className="space-y-1 sm:space-y-1.5">
              <div className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.08em] text-[var(--bg-hero-muted)]">
                {isId ? 'Lapisan Akses' : 'Access Layer'}
              </div>
              <div className="font-display text-[15px] sm:text-xl font-bold leading-snug text-[var(--bg-hero-foreground)] break-words">
                Event: {activeEvent.currentUserEventRole ? translateRole(activeEvent.currentUserEventRole) : (isId ? 'Panitia' : 'Committee')}
              </div>
              <p className="font-mono text-[11px] text-[var(--bg-hero-muted)] leading-snug break-words">
                {isId ? 'Peran Organisasi' : 'Org Role'}: {translateRole(organization.currentUserRole)}
              </p>
            </div>

            <div className="my-3 sm:my-4 border-t border-white/15" />

            <div className="space-y-1 sm:space-y-1.5">
              <div className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.08em] text-[var(--bg-hero-muted)]">
                {isId ? 'Tanggal & Lokasi' : 'Date & Venue'}
              </div>
              <div className="font-display text-base sm:text-2xl font-bold leading-tight tabular-nums text-[var(--bg-hero-foreground)]">
                {formatShortDate(activeEvent.date)}
                {activeEvent.endDate && activeEvent.endDate !== activeEvent.date ? (
                  <span className="block sm:inline text-xs sm:text-sm font-semibold text-[var(--bg-hero-muted)] sm:ml-2">
                    – {formatShortDate(activeEvent.endDate)}
                  </span>
                ) : null}
              </div>
              <p className="flex items-start gap-1.5 text-xs sm:text-sm text-[var(--bg-hero-muted)] leading-snug break-words">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-85" aria-hidden="true" />
                <span className="min-w-0">{activeEvent.location}</span>
              </p>
            </div>
          </Card>

          {/* Box 2: Top-right compact card — Status & Readiness */}
          <Card
            variant="violet"
            padding="none"
            className="col-span-5 lg:col-span-4 flex flex-col justify-between gap-2 p-3 sm:p-4 min-w-0"
          >
            <div className="space-y-1.5">
              <div className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                {isId ? 'Kesiapan' : 'Readiness'}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <EventStatusBadge status={activeEvent.status} />
                <span className="font-display text-lg sm:text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                  {taskPct}%
                </span>
              </div>
            </div>
            <div className="space-y-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]/65">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#5271dc] to-[#67d4e6] transition-all duration-300"
                  style={{ width: `${taskPct}%` }}
                />
              </div>
              <div className="font-mono text-[10px] sm:text-[11px] tabular-nums text-[var(--text-secondary)]">
                {isId
                  ? `${activeEvent.completedTasks}/${activeEvent.totalTasks} tugas selesai`
                  : `${activeEvent.completedTasks}/${activeEvent.totalTasks} tasks done`}
              </div>
            </div>
          </Card>

          {/* Box 3: Bottom-right compact card — Committee & Divisions snapshot */}
          <Card
            variant="mint"
            padding="none"
            className="col-span-5 lg:col-span-4 flex flex-col justify-between gap-2 p-3 sm:p-4 min-w-0"
          >
            <div className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              {isId ? 'Kepanitiaan' : 'Committee'}
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 sm:gap-2">
              <div className="min-w-0 flex items-baseline justify-between sm:block">
                <div className="font-display text-lg sm:text-2xl font-bold leading-none tabular-nums text-[var(--text-primary)]">
                  {activeEvent.committeeMembers.length}
                </div>
                <div className="sm:mt-1 flex items-center gap-1 text-[10px] sm:text-[11px] text-[var(--text-secondary)]">
                  <Users className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{isId ? 'Anggota' : 'Members'}</span>
                </div>
              </div>
              <div className="min-w-0 flex items-baseline justify-between border-t border-[var(--border-subtle)] pt-1.5 sm:block sm:border-t-0 sm:border-l sm:pt-0 sm:pl-2">
                <div className="font-display text-lg sm:text-2xl font-bold leading-none tabular-nums text-[var(--text-primary)]">
                  {eventDivisions.length}
                </div>
                <div className="sm:mt-1 flex items-center gap-1 text-[10px] sm:text-[11px] text-[var(--text-secondary)]">
                  <Layers className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{isId ? 'Divisi' : 'Divisions'}</span>
                </div>
              </div>
            </div>
          </Card>

          {/* Box 4: Full-width middle card — Leader & Program + Add/Edit Event Divisions */}
          <Card variant="blue" padding="none" className="col-span-12 p-3.5 sm:p-5 space-y-3.5 sm:space-y-4 min-w-0">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1 min-w-0">
                <div className="font-display text-xs sm:text-[13px] font-semibold text-[var(--text-secondary)]">
                  {isId ? 'Ketua & Program' : 'Leader & Program'}
                </div>
                <div className="font-display text-xl sm:text-2xl font-bold leading-tight text-[var(--text-primary)] break-words">
                  {activeEvent.eventLeaderName}
                </div>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  {activeEvent.programName
                    ? `${isId ? 'Program' : 'Program'}: ${activeEvent.programName}`
                    : (isId ? 'Event mandiri' : 'Standalone event')}
                </p>
              </div>
              {canEditDivisions ? (
                <Button
                  variant="accent"
                  size="sm"
                  className="self-start shrink-0"
                  onClick={openAddDivision}
                >
                  <Plus className="h-4 w-4" />
                  {dict.events.addDivision}
                </Button>
              ) : null}
            </div>

            {/* Subtle orbital milestone timeline */}
            {(() => {
              const stages: { id: EventStatus; label: string; dot: string; glow: string }[] = [
                {
                  id: 'upcoming',
                  label: translateStatus('upcoming'),
                  dot: 'bg-[#45b8ff]',
                  glow: 'shadow-[0_0_10px_rgba(69,184,255,0.65)]',
                },
                {
                  id: 'preparation',
                  label: isId ? 'Persiapan' : 'Prep',
                  dot: 'bg-[#ffbd69]',
                  glow: 'shadow-[0_0_10px_rgba(255,189,105,0.65)]',
                },
                {
                  id: 'live',
                  label: translateStatus('live'),
                  dot: 'bg-[#ff718a]',
                  glow: 'shadow-[0_0_10px_rgba(255,113,138,0.65)]',
                },
                {
                  id: 'completed',
                  label: isId ? 'Selesai' : 'Done',
                  dot: 'bg-[#43e6d1]',
                  glow: 'shadow-[0_0_10px_rgba(67,230,209,0.65)]',
                },
              ];
              const activeIndex = Math.max(
                0,
                stages.findIndex((stage) => stage.id === activeEvent.status),
              );
              const progressPct = (activeIndex / (stages.length - 1)) * 100;
              return (
                <div className="border-t border-[var(--border-subtle)] pt-3.5" aria-label={isId ? 'Progres tahapan event' : 'Event milestone progress'}>
                  <div className="relative px-2">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute left-4 right-4 top-[9px] h-[2px] rounded-full bg-[var(--border-default)]/65 dark:bg-[#293550]"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute left-4 top-[9px] h-[2px] rounded-full bg-gradient-to-r from-[#45b8ff] via-[#9b7bff] to-[#43e6d1] transition-all duration-500"
                      style={{ width: `calc((100% - 2rem) * ${progressPct / 100})` }}
                    />
                    <div className="relative grid grid-cols-4 gap-1">
                      {stages.map((stage, sIdx) => {
                        const isReached = sIdx <= activeIndex;
                        const isCurrent = sIdx === activeIndex;
                        return (
                          <div key={stage.id} className="flex flex-col items-center gap-1.5 min-w-0">
                            <span
                              className={`flex h-5 w-5 items-center justify-center rounded-full border transition-all duration-300 ${
                                isCurrent
                                  ? 'border-white/70 bg-[var(--bg-surface)] dark:border-[#f1f4ff]/65 dark:bg-[#19243c] scale-110'
                                  : isReached
                                  ? 'border-[var(--border-strong)]/30 bg-[var(--bg-surface)]/90 dark:border-[#293550] dark:bg-[#131b30]'
                                  : 'border-[var(--border-default)] bg-[var(--bg-surface-muted)] dark:border-[#293550] dark:bg-[#0f172a]'
                              }`}
                            >
                              <span
                                className={`h-2 w-2 rounded-full transition-opacity ${
                                  isReached ? `${stage.dot} ${isCurrent ? `${stage.glow} cosmic-beacon` : ''}` : 'bg-[var(--text-muted)]/40'
                                }`}
                              />
                            </span>
                            <span
                              className={`truncate font-mono text-[10px] font-semibold tracking-wide ${
                                isCurrent
                                  ? 'text-[var(--text-primary)]'
                                  : isReached
                                  ? 'text-[var(--text-secondary)]'
                                  : 'text-[var(--text-muted)]'
                              }`}
                            >
                              {stage.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="border-t border-[var(--border-subtle)] pt-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
                  <h3 className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)]">
                    {isId ? 'Divisi Event' : 'Event Divisions'}
                  </h3>
                  <Badge tone="violet">{eventDivisions.length}</Badge>
                </div>
              </div>

              {divError ? (
                <div
                  role="alert"
                  className="rounded-[12px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]"
                >
                  {divError}
                </div>
              ) : null}

              {divFormOpen ? (
                <form
                  onSubmit={(e) => void handleSaveDivision(e, activeEvent)}
                  className="rounded-[16px] border border-[var(--border-default)] bg-[var(--bg-surface)]/80 p-3.5 sm:p-4 space-y-3 backdrop-blur-xl"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                      {editingDivId
                        ? (isId ? 'Edit Divisi Event' : 'Edit Event Division')
                        : (isId ? 'Tambah Divisi Baru' : 'Add New Division')}
                    </span>
                    <button
                      type="button"
                      onClick={resetDivisionForm}
                      aria-label={isId ? 'Tutup form divisi' : 'Close division form'}
                      className="rounded-[8px] p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Input
                      label={isId ? 'Nama Divisi' : 'Division Name'}
                      value={divName}
                      onChange={(e) => setDivName(e.target.value)}
                      placeholder={isId ? 'mis. Acara, Humas, Logistik' : 'e.g. Program, PR, Logistics'}
                    />
                    <Input
                      label={isId ? 'Koordinator' : 'Coordinator'}
                      value={divCoordinator}
                      onChange={(e) => setDivCoordinator(e.target.value)}
                      placeholder={isId ? 'Nama koordinator' : 'Coordinator name'}
                    />
                    <Input
                      label={isId ? 'Jumlah Anggota' : 'Member Count'}
                      type="number"
                      min={0}
                      max={5000}
                      value={divMemberCount}
                      onChange={(e) => setDivMemberCount(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    <Button type="button" variant="outline" size="sm" onClick={resetDivisionForm}>
                      {dict.common.cancel}
                    </Button>
                    <Button type="submit" variant="primary" size="sm" disabled={divBusy}>
                      {divBusy
                        ? dict.common.saving
                        : editingDivId
                        ? dict.common.saveChanges
                        : (isId ? 'Simpan Divisi' : 'Save Division')}
                    </Button>
                  </div>
                </form>
              ) : null}

              {eventDivisions.length > 0 ? (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {eventDivisions.map((division) => {
                    const myEntry = committeeList.find((m) => m.uid === user?.uid) ?? null;
                    const isJoinedThisDiv = myEntry?.divisionId === division.id;
                    const joinedInDiv = committeeList.filter((m) => m.divisionId === division.id);
                    const isBusyThisDiv = joiningDivId === division.id || joiningDivId === '__leave__';

                    return (
                      <div
                        key={division.id}
                        className={`flex flex-col justify-between gap-3 rounded-[14px] border p-3 backdrop-blur-md transition-colors ${
                          isJoinedThisDiv
                            ? 'border-[#43e6d1]/55 bg-[#dffaf6]/70 dark:bg-[#43e6d1]/10'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/65 hover:border-[var(--border-default)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate font-display text-sm font-bold text-[var(--text-primary)]">
                                {division.name}
                              </span>
                              {isJoinedThisDiv ? (
                                <Badge tone="mint">
                                  <UserCheck className="mr-1 inline h-3 w-3" aria-hidden="true" />
                                  {dict.events.joinedBadge}
                                </Badge>
                              ) : null}
                            </div>
                            <div className="truncate text-xs text-[var(--text-secondary)]">
                              {isId ? 'Koor' : 'Coord'}: {division.coordinatorName}
                            </div>
                            <div className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                              {joinedInDiv.length > 0
                                ? isId
                                  ? `${joinedInDiv.length} terdaftar · ${Math.max(division.memberCount, joinedInDiv.length)} anggota`
                                  : `${joinedInDiv.length} registered · ${Math.max(division.memberCount, joinedInDiv.length)} members`
                                : isId
                                ? `${division.memberCount} anggota`
                                : `${division.memberCount} members`}
                            </div>
                          </div>
                          {canEditDivisions ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditDivision(division)}
                                aria-label={isId ? `Edit divisi ${division.name}` : `Edit division ${division.name}`}
                                className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-default)] cursor-pointer transition-colors"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={divBusy}
                                onClick={() => {
                                  setDivError(null);
                                  setConfirmDeleteDivision({ id: division.id, name: division.name });
                                }}
                                aria-label={isId ? `Hapus divisi ${division.name}` : `Delete division ${division.name}`}
                                className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 p-1.5 text-[var(--text-muted)] hover:text-[var(--status-high-text)] hover:border-[var(--status-high-border)] cursor-pointer transition-colors disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : null}
                        </div>

                        {joinedInDiv.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1">
                            {joinedInDiv.slice(0, 3).map((m) => (
                              <span
                                key={m.uid}
                                title={m.fullName}
                                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-white/60 dark:bg-white/[0.08] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]"
                              >
                                <span className="font-mono font-bold text-[var(--text-primary)]">
                                  {m.initials}
                                </span>
                                <span className="max-w-[80px] truncate">{m.fullName.split(' ')[0]}</span>
                              </span>
                            ))}
                            {joinedInDiv.length > 3 ? (
                              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                                +{joinedInDiv.length - 3}
                              </span>
                            ) : null}
                          </div>
                        ) : null}

                        {user ? (
                          <div className="pt-1 border-t border-[var(--border-subtle)]/70 flex items-center justify-end gap-2">
                            {isJoinedThisDiv ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isBusyThisDiv}
                                onClick={() => void handleLeaveEventDivision(activeEvent)}
                                className="h-7 rounded-full px-3 text-[11px] text-[var(--status-high-text)] border-[var(--status-high-border)]/50 hover:bg-[var(--status-high-bg)]"
                              >
                                {joiningDivId === '__leave__'
                                  ? (isId ? 'Memproses...' : 'Processing...')
                                  : dict.events.leaveDivision}
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant={myEntry ? 'secondary' : 'accent'}
                                size="sm"
                                disabled={isBusyThisDiv}
                                onClick={() => void handleJoinEventDivision(activeEvent, division)}
                                className="h-7 rounded-full px-3 text-[11px]"
                              >
                                <UserPlus className="h-3 w-3" aria-hidden="true" />
                                {joiningDivId === division.id
                                  ? (isId ? 'Bergabung...' : 'Joining...')
                                  : myEntry
                                  ? dict.events.switchDivision
                                  : dict.events.joinDivision}
                              </Button>
                            )}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-col gap-2 rounded-[14px] border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)]/35 px-4 py-3.5 text-xs text-[var(--text-secondary)] sm:flex-row sm:items-center sm:justify-between">
                  <span>{dict.events.noCommitteeYet}</span>
                  {canEditDivisions ? (
                    <button
                      type="button"
                      onClick={openAddDivision}
                      className="self-start font-semibold text-[var(--brand-primary)] hover:underline cursor-pointer sm:self-auto"
                    >
                      {isId ? '+ Tambah divisi pertama' : '+ Add first division'}
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          </Card>

          {/* Box 5: Full-width bottom card — Committee Members (clean header & non-clipped mobile cards) */}
          <Card variant="default" padding="none" className="col-span-12 overflow-hidden min-w-0">
            <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div className="min-w-0 space-y-1">
                <h2 className="font-display text-lg sm:text-[22px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                  {dict.events.committeeSection}
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  {committeeLoading
                    ? (isId ? 'Memuat daftar panitia terdaftar...' : 'Loading registered committee members...')
                    : committeeList.length > 0
                    ? isId
                      ? `${committeeList.length} anggota sudah bergabung ke divisi kepanitiaan event ini.`
                      : `${committeeList.length} members have joined this event committee.`
                    : isId
                    ? 'Belum ada yang memilih divisi. Pilih "Gabung Divisi" di atas untuk terdaftar sebagai panitia.'
                    : 'No one has selected a division yet. Click "Join Division" above to register as committee.'}
                </p>
              </div>
              {canEdit ? (
                confirmDeleteId === activeEvent.id ? (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmDeleteId(null)}
                    >
                      {dict.common.cancel}
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      className="bg-[var(--status-high-text)] border-[var(--status-high-text)] text-white hover:opacity-90"
                      onClick={() => void handleDelete(activeEvent.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {dict.common.confirm}
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="self-start shrink-0 sm:self-auto border border-[var(--status-high-border)]/45 bg-[var(--status-high-bg)]/45 hover:bg-[var(--status-high-bg)]"
                    onClick={() => setConfirmDeleteId(activeEvent.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[var(--status-high-text)]" />
                    <span className="text-[var(--status-high-text)]">{isId ? 'Hapus Event' : 'Delete Event'}</span>
                  </Button>
                )
              ) : null}
            </div>

            {error ? (
              <div
                role="alert"
                className="mx-4 mt-4 rounded-[12px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)] sm:mx-5"
              >
                {error}
              </div>
            ) : null}

            {(() => {
              const displayedCommittee =
                committeeList.length > 0
                  ? committeeList.map((c) => ({
                      id: c.uid,
                      fullName: c.fullName,
                      initials: c.initials,
                      eventDivision: c.divisionName,
                      eventRole: c.eventRole,
                      orgRole:
                        c.uid === activeEvent.eventLeaderUid
                          ? translateRole('Event Leader')
                          : (isId ? 'Terdaftar' : 'Registered'),
                    }))
                  : activeEvent.committeeMembers.map((m) => ({
                      ...m,
                      orgRole: translateRole(m.orgRole),
                    }));

              return (
                <>
                  {/* Mobile stacked cards — prevents horizontal clipping */}
                  <div className="divide-y divide-[var(--border-subtle)] sm:hidden">
                    {displayedCommittee.map((member) => (
                      <div key={member.id} className="flex items-start gap-3 p-4">
                        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] font-mono text-[11px] font-bold text-[var(--text-primary)]">
                          {member.initials}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                              {member.fullName}
                            </span>
                            <Badge tone={member.eventRole === 'Event Leader' ? 'yellow' : 'violet'}>
                              {translateRole(member.eventRole)}
                            </Badge>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
                            <span className="text-[var(--text-secondary)]">
                              {isId ? 'Divisi' : 'Division'}: <strong className="font-medium text-[var(--text-primary)]">{member.eventDivision}</strong>
                            </span>
                            <span className="font-mono text-[var(--text-muted)]">
                              {member.orgRole}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Tablet / Desktop table */}
                  <div className="hidden sm:block">
                    <TableContainer>
                      <TableHead>
                        <tr>
                          <TableHeaderCell>{isId ? 'Anggota' : 'Member'}</TableHeaderCell>
                          <TableHeaderCell>{isId ? 'Divisi' : 'Division'}</TableHeaderCell>
                          <TableHeaderCell>{isId ? 'Peran Event' : 'Event Role'}</TableHeaderCell>
                          <TableHeaderCell>{committeeList.length > 0 ? dict.common.status : (isId ? 'Peran Org' : 'Org Role')}</TableHeaderCell>
                        </tr>
                      </TableHead>
                      <TableBody>
                        {displayedCommittee.map((member) => (
                          <TableRow key={member.id}>
                            <TableCell className="whitespace-nowrap">
                              <span className="inline-flex items-center gap-2 font-medium">
                                <span className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] font-mono text-[10px] font-bold">
                                  {member.initials}
                                </span>
                                {member.fullName}
                              </span>
                            </TableCell>
                            <TableCell className="text-xs text-[var(--text-secondary)]">{member.eventDivision}</TableCell>
                            <TableCell>
                              <Badge tone={member.eventRole === 'Event Leader' ? 'yellow' : 'violet'}>
                                {translateRole(member.eventRole)}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-mono text-[11px] text-[var(--text-muted)]">{member.orgRole}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </TableContainer>
                  </div>
                </>
              );
            })()}
          </Card>
        </div>
        <ConfirmDialog
          open={Boolean(confirmDeleteDivision)}
          title={isId ? 'Hapus Divisi Event?' : 'Delete Event Division?'}
          description={
            confirmDeleteDivision
              ? isId
                ? `Divisi "${confirmDeleteDivision.name}" akan dihapus dari ${activeEvent.name}.`
                : `Division "${confirmDeleteDivision.name}" will be removed from ${activeEvent.name}.`
              : ''
          }
          confirmLabel={isId ? 'Hapus Divisi' : 'Delete Division'}
          tone="danger"
          busy={divBusy}
          error={divError}
          onConfirm={() => {
            if (confirmDeleteDivision) {
              void handleDeleteDivision(activeEvent, confirmDeleteDivision.id);
            }
          }}
          onCancel={() => {
            if (!divBusy) setConfirmDeleteDivision(null);
          }}
        />
        {editEventModal}
      </PageContainer>
    );
  }

  return (
    <PageContainer
      meta={`${organization.name} · ${isId ? 'Ruang Kerja Event' : 'Event Workspaces'}`}
      title={dict.events.title}
      description={dict.events.subtitle}
      action={
        <Button variant="accent" size="md" onClick={() => { setError(null); setOpen(true); }}>
          <Plus className="h-4 w-4" />
          {dict.events.newEvent}
        </Button>
      }
    >
      {error && !open && !editingEvent ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-[12px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-4 py-3 text-xs text-[var(--status-high-text)]"
        >
          <span>{error}</span>
          <button
            type="button"
            aria-label={isId ? 'Tutup error' : 'Dismiss error'}
            onClick={() => setError(null)}
            className="shrink-0 rounded-[6px] p-1 hover:bg-black/10 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {events.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card variant="muted" padding="sm" className="space-y-0.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Total</div>
            <div className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">{events.length}</div>
          </Card>
          <Card variant="blue" padding="sm" className="space-y-0.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">{translateStatus('upcoming')}</div>
            <div className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              {events.filter((e) => e.status === 'upcoming').length}
            </div>
          </Card>
          <Card variant="yellow" padding="sm" className="space-y-0.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#25232b]/70 dark:text-[#ffef66]">
              {isId ? 'Persiapan / Berlangsung' : 'Prep / Live'}
            </div>
            <div className="font-display text-2xl font-bold tabular-nums text-[#25232b] dark:text-[#f1f4ff]">
              {events.filter((e) => e.status === 'preparation' || e.status === 'live').length}
            </div>
          </Card>
          <Card variant="mint" padding="sm" className="space-y-0.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">{translateStatus('completed')}</div>
            <div className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              {events.filter((e) => e.status === 'completed').length}
            </div>
          </Card>
        </div>
      ) : null}

      {events.length > 0 ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={dict.events.searchPlaceholder}
            aria-label={isId ? 'Cari event' : 'Search events'}
            containerClassName="flex-1"
          />
          <Select
            aria-label={isId ? 'Filter event berdasarkan status' : 'Filter events by status'}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | EventStatus)}
            className="sm:w-44"
            options={[
              { value: 'all', label: isId ? 'Semua Status' : 'All Statuses' },
              { value: 'upcoming', label: translateStatus('upcoming') },
              { value: 'preparation', label: translateStatus('preparation') },
              { value: 'live', label: translateStatus('live') },
              { value: 'completed', label: translateStatus('completed') },
            ]}
          />
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {filteredEvents.map((evt, idx) => {
          const { day, month } = formatDayMonth(evt.date);
          const canEditCard =
            canManage ||
            (evt.status !== 'completed' &&
              (evt.eventLeaderUid === user?.uid || evt.createdBy === user?.uid));
          return (
            <Card
              key={evt.id}
              variant={idx === 0 ? 'yellow' : idx % 2 === 1 ? 'violet' : 'blue'}
              padding="md"
              className="flex flex-col justify-between gap-5"
            >
              <div className="flex items-start gap-4">
                <div
                  className={`flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-[14px] border ${
                    idx === 0
                      ? 'border-[#25232b]/25 bg-[#fffdf8]/85 text-[#25232b] dark:border-[#ffe44d]/55 dark:bg-[#19243c] dark:text-[#ffef66]'
                      : 'border-[var(--border-default)] bg-[var(--bg-surface)]/80 text-[var(--text-primary)]'
                  }`}
                >
                  <span className="font-mono text-[10px] font-bold leading-none">{month.toUpperCase()}</span>
                  <span className="font-display text-2xl font-bold leading-tight tabular-nums">{day}</span>
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <EventStatusBadge status={evt.status} />
                      <span className={`font-mono text-xs ${idx === 0 ? 'text-[#25232b]/75 dark:text-[#d5def2]' : 'text-[var(--text-muted)]'}`}>
                        {evt.programName ?? (isId ? 'Event mandiri' : 'Standalone event')}
                      </span>
                    </div>
                    {canEditCard ? (
                      <button
                        type="button"
                        aria-label={isId ? `Edit ${evt.name}` : `Edit ${evt.name}`}
                        onClick={() => openEditEvent(evt)}
                        className={`p-1 rounded-[6px] cursor-pointer ${
                          idx === 0
                            ? 'text-[#25232b]/70 hover:text-[#25232b] dark:text-[#d5def2] dark:hover:text-[#f1f4ff]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                  <h2 className={`font-display text-xl sm:text-2xl font-bold tracking-[-0.02em] ${idx === 0 ? 'text-[#25232b] dark:text-[#f1f4ff]' : 'text-[var(--text-primary)]'}`}>{evt.name}</h2>
                  <p className={`text-sm leading-relaxed ${idx === 0 ? 'text-[#25232b]/85 dark:text-[#d5def2]' : 'text-[var(--text-secondary)]'}`}>{evt.description}</p>
                </div>
              </div>

              <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
                <ProgressBar
                  label={isId ? 'Kesiapan Event' : 'Event Readiness'}
                  value={evt.completedTasks}
                  max={Math.max(1, evt.totalTasks)}
                  tone={idx === 0 ? 'pink' : 'mint'}
                />
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5 text-xs text-[var(--text-muted)]">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{evt.location}</span>
                    </div>
                    <div className="font-mono text-[11px]">
                      {dict.events.eventLeader}: {evt.eventLeaderName}
                      {evt.endDate && evt.endDate !== evt.date
                        ? ` · ${isId ? 'Hingga' : 'Until'} ${formatShortDate(evt.endDate)}`
                        : ''}
                    </div>
                  </div>
                  <Button variant="primary" size="sm" onClick={() => onSelectEvent(evt.id)}>
                    {isId ? 'Buka Ruang Kerja' : 'Open Workspace'}
                  </Button>
                </div>
              </div>
            </Card>
          );
        })}

        {events.length === 0 ? (
          <div className="md:col-span-2">
            <EmptyState
              icon={<CalendarIcon className="h-5 w-5" />}
              title={dict.events.noEvents}
              description={
                isId
                  ? 'Tambahkan lokakarya, rapat, atau festival kampus berikutnya.'
                  : 'Add your next campus workshop, meeting, or festival.'
              }
              actionLabel={dict.events.newEvent}
              onAction={() => setOpen(true)}
            />
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="md:col-span-2">
            <EmptyState
              icon={<CalendarIcon className="h-5 w-5" />}
              title={isId ? 'Tidak ada event yang cocok' : 'No matching events'}
              description={
                isId
                  ? 'Coba sesuaikan pencarian atau filter status.'
                  : 'Try adjusting your search or status filter.'
              }
              actionLabel={isId ? 'Reset Filter' : 'Reset Filters'}
              onAction={() => {
                setSearch('');
                setStatusFilter('all');
              }}
            />
          </div>
        ) : null}
      </div>

      {open ? (
        <SimpleModal title={dict.events.createEvent} onClose={() => setOpen(false)}>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            {error ? (
              <div role="alert" className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]">
                {error}
              </div>
            ) : null}
            <Input label={isId ? 'Nama Event' : 'Event Name'} value={name} onChange={(e) => setName(e.target.value)} />
            <Textarea label={dict.common.description} value={description} onChange={(e) => setDescription(e.target.value)} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label={dict.events.startDate} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <Input label={isId ? `${dict.events.endDate} (opsional)` : `${dict.events.endDate} (optional)`} type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            <Input label={dict.events.location} value={location} onChange={(e) => setLocation(e.target.value)} placeholder={isId ? 'Aula atau Ruangan' : 'Hall or Room'} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label={dict.events.linkedProgram}
                value={programId}
                onChange={(e) => setProgramId(e.target.value)}
                options={[
                  { value: '', label: dict.events.standalone },
                  ...programs.map((p) => ({ value: p.id, label: p.name })),
                ]}
              />
              <Select
                label={dict.common.status}
                value={status}
                onChange={(e) => setStatus(e.target.value as EventStatus)}
                options={[
                  { value: 'upcoming', label: translateStatus('upcoming') },
                  { value: 'preparation', label: translateStatus('preparation') },
                  { value: 'live', label: translateStatus('live') },
                ]}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>{dict.common.cancel}</Button>
              <Button type="submit" variant="primary" size="sm" disabled={busy}>
                {busy ? dict.common.creating : dict.events.createEvent}
              </Button>
            </div>
          </form>
        </SimpleModal>
      ) : null}
      {editEventModal}
    </PageContainer>
  );
}

/* 4. CALENDAR */
export function CalendarView({
  events,
  tasks,
  programs = [],
  programMilestones = [],
  members = [],
  organization,
  currentUid,
  onOpenEvent,
  onOpenProgram,
  onUpdateTask,
  onDeleteTask,
}: {
  events: CampusEvent[];
  tasks: TaskItem[];
  programs?: Program[];
  programMilestones?: ProgramMilestone[];
  members?: OrganizationMember[];
  organization: Organization;
  currentUid?: string;
  onOpenEvent: (eventId: string) => void;
  onOpenProgram?: (programId: string) => void;
  onUpdateTask?: (taskId: string, updates: TaskUpdatePayload) => Promise<void>;
  onDeleteTask?: (taskId: string) => Promise<void>;
}) {
  const { dict, language } = useLanguage();
  const isId = language === 'id';
  return (
    <PageContainer
      meta={`${organization.name} · ${isId ? 'Jadwal Terintegrasi' : 'Derived Schedule'}`}
      title={dict.calendar.title}
      description={dict.calendar.subtitle}
    >
      <CalendarModule
        events={events}
        tasks={tasks}
        programs={programs}
        programMilestones={programMilestones}
        members={members}
        organization={organization}
        currentUid={currentUid}
        onOpenEvent={onOpenEvent}
        onOpenProgram={onOpenProgram}
        onUpdateTask={onUpdateTask}
        onDeleteTask={onDeleteTask}
      />
    </PageContainer>
  );
}

/* 5. DOCUMENT CENTER (Google Drive Replacement) */
export function DocumentsView(props: {
  documents: DocumentItem[];
  organization: Organization;
  divisions?: Division[];
  programs: Program[];
  events: CampusEvent[];
  onDocumentsChange: (next: DocumentItem[]) => void;
}) {
  return <DocumentsModule {...props} />;
}

/* 6. ANNOUNCEMENTS */
export function AnnouncementsView({
  announcements,
  organization,
  onAnnouncementsChange,
}: {
  announcements: AnnouncementItem[];
  organization: Organization;
  onAnnouncementsChange: (next: AnnouncementItem[]) => void;
}) {
  const { user, profile } = useFirebase();
  const { dict, language, fmt, translateRole, formatShortDate } = useLanguage();
  const { toast } = useToast();
  const isId = language === 'id';
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [audience, setAudience] = useState(isId ? 'Semua Anggota' : 'All Members');
  const [pinned, setPinned] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDeleteNotice, setConfirmDeleteNotice] = useState<AnnouncementItem | null>(null);
  const [deletingNotice, setDeletingNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [filterPinned, setFilterPinned] = useState<'all' | 'pinned'>('all');
  const [editingNotice, setEditingNotice] = useState<AnnouncementItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editAudience, setEditAudience] = useState('');
  const [editPinned, setEditPinned] = useState(false);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [togglingPinId, setTogglingPinId] = useState<string | null>(null);

  const canManage = isManagerRole(organization.currentUserRole);

  const sortNotices = (list: AnnouncementItem[]) =>
    [...list].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.publishedAt.localeCompare(a.publishedAt);
    });

  const filteredAnnouncements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return announcements.filter((item) => {
      if (filterPinned === 'pinned' && !item.pinned) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.audience.toLowerCase().includes(q) ||
        item.authorName.toLowerCase().includes(q)
      );
    });
  }, [announcements, search, filterPinned]);

  const openEditNotice = (item: AnnouncementItem) => {
    setEditError(null);
    setEditingNotice(item);
    setEditTitle(item.title);
    setEditSummary(item.summary);
    setEditAudience(item.audience);
    setEditPinned(Boolean(item.pinned));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    if (title.trim().length < 2 || summary.trim().length < 2) {
      setError(
        isId
          ? 'Masukkan judul dan isi pengumuman.'
          : 'Enter both title and announcement message.',
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await createAnnouncement(organization.id, user, profile, organization.currentUserRole, {
        title,
        summary,
        audience,
        pinned,
      });
      onAnnouncementsChange(sortNotices([created, ...announcements]));
      toast.success(isId ? 'Pengumuman diterbitkan' : 'Announcement posted', created.title);
      setOpen(false);
      setTitle('');
      setSummary('');
      setPinned(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isId ? 'Gagal memposting pengumuman.' : 'Unable to post announcement.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNotice) return;
    if (editTitle.trim().length < 2 || editSummary.trim().length < 2) {
      setEditError(
        isId
          ? 'Masukkan judul dan isi pengumuman.'
          : 'Enter both title and announcement message.',
      );
      return;
    }
    setEditBusy(true);
    setEditError(null);
    try {
      const updates = {
        title: editTitle.trim(),
        summary: editSummary.trim(),
        audience: editAudience.trim() || (isId ? 'Semua Anggota' : 'All Members'),
        pinned: editPinned,
      };
      await updateAnnouncement(organization.id, editingNotice.id, updates);
      onAnnouncementsChange(
        sortNotices(
          announcements.map((a) => (a.id === editingNotice.id ? { ...a, ...updates } : a)),
        ),
      );
      setEditingNotice(null);
    } catch (err) {
      setEditError(
        err instanceof Error
          ? err.message
          : isId ? 'Gagal memperbarui pengumuman.' : 'Unable to update announcement.',
      );
    } finally {
      setEditBusy(false);
    }
  };

  const handleTogglePin = async (item: AnnouncementItem) => {
    setTogglingPinId(item.id);
    setError(null);
    try {
      const nextPinned = !item.pinned;
      await updateAnnouncement(organization.id, item.id, {
        title: item.title,
        summary: item.summary,
        audience: item.audience,
        pinned: nextPinned,
      });
      onAnnouncementsChange(
        sortNotices(
          announcements.map((a) => (a.id === item.id ? { ...a, pinned: nextPinned } : a)),
        ),
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isId ? 'Gagal memperbarui status sematan.' : 'Unable to update pinned status.',
      );
    } finally {
      setTogglingPinId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingNotice(true);
    setError(null);
    try {
      await deleteAnnouncement(organization.id, id);
      onAnnouncementsChange(announcements.filter((a) => a.id !== id));
      setConfirmDeleteNotice(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isId ? 'Gagal menghapus pengumuman.' : 'Unable to delete announcement.',
      );
    } finally {
      setDeletingNotice(false);
    }
  };

  return (
    <PageContainer
      meta={`${organization.name} · ${isId ? 'Pengumuman Resmi' : 'Official Notices'}`}
      title={dict.announcements.title}
      description={dict.announcements.subtitle}
      action={
        <Button variant="accent" size="md" onClick={() => { setError(null); setOpen(true); }}>
          <Plus className="h-4 w-4" />
          {dict.announcements.newAnnouncement}
        </Button>
      }
    >
      {error && !open && !confirmDeleteNotice ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-[12px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-4 py-3 text-xs text-[var(--status-high-text)]"
        >
          <span>{error}</span>
          <button
            type="button"
            aria-label={isId ? 'Tutup error' : 'Dismiss error'}
            onClick={() => setError(null)}
            className="shrink-0 rounded-[6px] p-1 hover:bg-black/10 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {announcements.length > 0 ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isId ? 'Cari pengumuman, audiens, atau penulis...' : 'Search notices, audience, or author...'}
            aria-label={isId ? 'Cari pengumuman' : 'Search announcements'}
            containerClassName="flex-1"
          />
          <Select
            aria-label={isId ? 'Filter pengumuman' : 'Filter announcements'}
            value={filterPinned}
            onChange={(e) => setFilterPinned(e.target.value as 'all' | 'pinned')}
            className="sm:w-44"
            options={[
              { value: 'all', label: isId ? 'Semua Pengumuman' : 'All Notices' },
              { value: 'pinned', label: isId ? 'Hanya Disematkan' : 'Pinned Only' },
            ]}
          />
        </div>
      ) : null}

      <div className="space-y-4">
        {filteredAnnouncements.map((item) => {
          const canManageItem = canManage || item.authorUid === user?.uid;
          return (
            <Card key={item.id} variant={item.pinned ? 'pink' : 'default'} padding="md" className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {item.pinned ? (
                    <Badge tone="pink" icon={<Megaphone className="h-3 w-3" />}>{dict.announcements.pinnedBadge}</Badge>
                  ) : null}
                  <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                    {formatShortDate(item.publishedAt)} · {item.authorName} ({translateRole(item.authorRole)}) · {item.audience}
                  </span>
                </div>
                {canManageItem ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={togglingPinId === item.id}
                      aria-label={item.pinned ? (isId ? `Lepas sematan ${item.title}` : `Unpin ${item.title}`) : (isId ? `Sematkan ${item.title}` : `Pin ${item.title}`)}
                      title={item.pinned ? (isId ? 'Lepas sematan' : 'Unpin notice') : (isId ? 'Sematkan pengumuman' : 'Pin notice')}
                      onClick={() => void handleTogglePin(item)}
                      className={`p-1 rounded-[6px] cursor-pointer transition-colors disabled:opacity-50 ${
                        item.pinned
                          ? 'text-[var(--text-primary)] hover:opacity-75'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`${dict.common.edit} ${item.title}`}
                      onClick={() => openEditNotice(item)}
                      className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`${dict.common.delete} ${item.title}`}
                      onClick={() => {
                        setError(null);
                        setConfirmDeleteNotice(item);
                      }}
                      className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--status-high-text)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}
              </div>
              <h2 className="font-display text-xl sm:text-[22px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">{item.title}</h2>
              <p className="max-w-3xl text-sm sm:text-[15px] leading-relaxed text-[var(--text-secondary)]">{item.summary}</p>
            </Card>
          );
        })}

        {announcements.length === 0 ? (
          <EmptyState
            icon={<Megaphone className="h-5 w-5" />}
            title={dict.announcements.noAnnouncements}
            description={
              isId
                ? 'Posting pengumuman agar semua anggota melihat pembaruan penting saat masuk.'
                : 'Post a notice so everyone sees important updates after signing in.'
            }
            actionLabel={dict.announcements.newAnnouncement}
            onAction={() => setOpen(true)}
          />
        ) : filteredAnnouncements.length === 0 ? (
          <EmptyState
            icon={<Megaphone className="h-5 w-5" />}
            title={isId ? 'Tidak ada pengumuman yang cocok' : 'No matching announcements'}
            description={isId ? 'Coba sesuaikan pencarian atau filter Anda.' : 'Try adjusting your search or filter.'}
            actionLabel={isId ? 'Reset Filter' : 'Reset Filters'}
            onAction={() => {
              setSearch('');
              setFilterPinned('all');
            }}
          />
        ) : null}
      </div>

      {open ? (
        <SimpleModal title={dict.announcements.publish} onClose={() => setOpen(false)}>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            {error ? (
              <div role="alert" className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]">
                {error}
              </div>
            ) : null}
            <Input label={isId ? 'Judul' : 'Title'} value={title} onChange={(e) => setTitle(e.target.value)} />
            <Textarea label={dict.announcements.summary} value={summary} onChange={(e) => setSummary(e.target.value)} />
            <Input label={dict.announcements.audience} value={audience} onChange={(e) => setAudience(e.target.value)} />
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
              <span>{dict.announcements.pinNotice}</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>{dict.common.cancel}</Button>
              <Button type="submit" variant="primary" size="sm" disabled={busy}>
                {busy ? (isId ? 'Memposting...' : 'Posting...') : dict.announcements.publish}
              </Button>
            </div>
          </form>
        </SimpleModal>
      ) : null}

      {editingNotice ? (
        <SimpleModal title={isId ? 'Edit Pengumuman' : 'Edit Announcement'} onClose={() => { if (!editBusy) setEditingNotice(null); }}>
          <form onSubmit={(e) => void handleUpdateNotice(e)} className="space-y-4">
            {editError ? (
              <div role="alert" className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]">
                {editError}
              </div>
            ) : null}
            <Input label={isId ? 'Judul' : 'Title'} value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
            <Textarea label={dict.announcements.summary} value={editSummary} onChange={(e) => setEditSummary(e.target.value)} />
            <Input label={dict.announcements.audience} value={editAudience} onChange={(e) => setEditAudience(e.target.value)} />
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={editPinned} onChange={(e) => setEditPinned(e.target.checked)} />
              <span>{dict.announcements.pinNotice}</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" disabled={editBusy} onClick={() => setEditingNotice(null)}>{dict.common.cancel}</Button>
              <Button type="submit" variant="primary" size="sm" disabled={editBusy}>
                {editBusy ? (isId ? 'Menyimpan...' : 'Saving...') : (isId ? 'Simpan Perubahan' : 'Save Changes')}
              </Button>
            </div>
          </form>
        </SimpleModal>
      ) : null}

      <ConfirmDialog
        open={Boolean(confirmDeleteNotice)}
        title={dict.announcements.deleteTitle}
        description={
          confirmDeleteNotice
            ? fmt(dict.announcements.deleteDesc, { title: confirmDeleteNotice.title })
            : ''
        }
        confirmLabel={dict.common.delete}
        tone="danger"
        busy={deletingNotice}
        error={error}
        onConfirm={() => {
          if (confirmDeleteNotice) void handleDelete(confirmDeleteNotice.id);
        }}
        onCancel={() => {
          if (!deletingNotice) setConfirmDeleteNotice(null);
        }}
      />
    </PageContainer>
  );
}

/* 7. MEMBERS (Full Administrative Directory, Multi-Role Responsibilities & Role History) */
export function MembersView({
  members,
  divisions,
  organization,
  programs = [],
  events = [],
  tasks = [],
  roleHistory = [],
  onMembersChange,
  onDivisionsChange,
  onOrganizationChange,
  onRoleHistoryChange,
}: {
  members: OrganizationMember[];
  divisions: Division[];
  organization: Organization;
  programs?: Program[];
  events?: CampusEvent[];
  tasks?: TaskItem[];
  roleHistory?: RoleHistoryEntry[];
  onMembersChange: (next: OrganizationMember[]) => void;
  onDivisionsChange?: (next: Division[]) => void;
  onOrganizationChange: (next: Organization) => void;
  onRoleHistoryChange?: (next: RoleHistoryEntry[]) => void;
}) {
  const { user, profile } = useFirebase();
  const { dict, language, translateRole, translateStatus, formatShortDate } = useLanguage();
  const { toast } = useToast();
  const isId = language === 'id';
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | OrganizationRole>('all');
  const [divisionFilter, setDivisionFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Active' | 'Inactive' | 'Invited'>('all');
  const [copied, setCopied] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [confirmRotateOpen, setConfirmRotateOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  // Member profile inspection modal
  const [inspectMember, setInspectMember] = useState<OrganizationMember | null>(null);
  const [privateContact, setPrivateContact] = useState<{ email?: string; phone?: string; loading: boolean; restricted: boolean }>({
    loading: false,
    restricted: false,
  });

  // Add / reassign division modal
  const [assignDivMember, setAssignDivMember] = useState<OrganizationMember | null>(null);
  const [targetDivisionId, setTargetDivisionId] = useState('');
  const [assignDivBusy, setAssignDivBusy] = useState(false);
  const [assignDivError, setAssignDivError] = useState<string | null>(null);

  // Confirm dialogs for activate/deactivate & remove member
  const [confirmToggleStatus, setConfirmToggleStatus] = useState<OrganizationMember | null>(null);
  const [confirmRemoveMember, setConfirmRemoveMember] = useState<OrganizationMember | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const isOwner = isOwnerOrgRole(organization.currentUserRole);
  const isCore = isCoreOrgRole(organization.currentUserRole);
  const actorName = profile?.fullName || user?.displayName || 'Admin';

  const openInspectModal = (member: OrganizationMember) => {
    setInspectMember(member);
    const canViewPrivateContact = isOwner || member.id === user?.uid;
    if (!canViewPrivateContact) {
      setPrivateContact({ loading: false, restricted: true });
      return;
    }
    setPrivateContact({ loading: true, restricted: false });
    loadMemberPrivateContact(organization.id, member.id)
      .then((email) => {
        setPrivateContact({
          email: email || member.email || undefined,
          phone: undefined,
          loading: false,
          restricted: false,
        });
      })
      .catch(() => {
        setPrivateContact({ loading: false, restricted: true });
      });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (roleFilter !== 'all' && m.organizationRole !== roleFilter) return false;
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (divisionFilter !== 'all') {
        if (divisionFilter === '__unassigned__') {
          const matchesAny = divisions.some(
            (d) => d.name.trim().toLowerCase() === m.divisionName.trim().toLowerCase(),
          );
          if (matchesAny) return false;
        } else {
          const targetDiv = divisions.find((d) => d.id === divisionFilter);
          if (!targetDiv || m.divisionName.trim().toLowerCase() !== targetDiv.name.trim().toLowerCase()) {
            return false;
          }
        }
      }
      return (
        !q ||
        m.fullName.toLowerCase().includes(q) ||
        m.organizationRole.toLowerCase().includes(q) ||
        m.divisionName.toLowerCase().includes(q)
      );
    });
  }, [members, divisions, search, roleFilter, divisionFilter, statusFilter]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(organization.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setStatusMsg(`${isId ? 'Kode undangan' : 'Invite code'}: ${organization.inviteCode}`);
    }
  };

  const handleRotateCode = async () => {
    if (!user) return;
    setRotating(true);
    setStatusMsg(null);
    try {
      const nextCode = await rotateInviteCode(organization, user);
      onOrganizationChange({ ...organization, inviteCode: nextCode });
      setConfirmRotateOpen(false);
      setStatusMsg(
        isId
          ? 'Kode undangan baru berhasil dibuat. Kode sebelumnya telah dinonaktifkan.'
          : 'Generated a new invite code. Previous code has been deactivated.',
      );
    } catch (err) {
      setStatusMsg(
        err instanceof Error
          ? err.message
          : isId ? 'Gagal memperbarui kode undangan.' : 'Unable to rotate invite code.',
      );
    } finally {
      setRotating(false);
    }
  };

  const handleRoleChange = async (member: OrganizationMember, role: OrganizationRole) => {
    if (!user) return;
    setStatusMsg(null);
    try {
      const historyEntry = await updateMemberRole(organization.id, member.id, role, member.fullName, {
        previousRole: member.organizationRole,
        actorUid: user.uid,
        actorName,
      });
      onMembersChange(members.map((m) => (m.id === member.id ? { ...m, organizationRole: role } : m)));
      if (historyEntry && onRoleHistoryChange) {
        onRoleHistoryChange([historyEntry, ...roleHistory]);
      }
      setStatusMsg(
        isId
          ? `Peran ${member.fullName} diperbarui menjadi ${translateRole(role)}.`
          : `Updated ${member.fullName}'s role to ${role}.`,
      );
      toast.success(
        isId ? 'Peran anggota diperbarui' : 'Member role updated',
        `${member.fullName} → ${translateRole(role)}`,
      );
    } catch (err) {
      setStatusMsg(
        err instanceof Error
          ? err.message
          : isId ? 'Gagal memperbarui peran anggota.' : 'Unable to update member role.',
      );
    }
  };

  const handleAssignDivisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignDivMember || !user) return;
    const destDiv = divisions.find((d) => d.id === targetDivisionId);
    if (!destDiv) {
      setAssignDivError(isId ? 'Pilih divisi tujuan.' : 'Select a target division.');
      return;
    }
    const prevDiv = divisions.find(
      (d) => d.name.trim().toLowerCase() === assignDivMember.divisionName.trim().toLowerCase(),
    );
    setAssignDivBusy(true);
    setAssignDivError(null);
    try {
      const historyEntry = await reassignMemberDivision(
        organization.id,
        assignDivMember.id,
        prevDiv?.id ?? null,
        destDiv.id,
        destDiv.name,
        { fullName: assignDivMember.fullName, initials: assignDivMember.initials },
        {
          fromDivisionName: prevDiv?.name ?? assignDivMember.divisionName,
          actorUid: user.uid,
          actorName,
        },
      );
      onMembersChange(
        members.map((m) => (m.id === assignDivMember.id ? { ...m, divisionName: destDiv.name } : m)),
      );
      if (onDivisionsChange) {
        onDivisionsChange(
          divisions.map((d) => {
            if (prevDiv && d.id === prevDiv.id && d.id !== destDiv.id) {
              return { ...d, memberCount: Math.max(0, d.memberCount - 1) };
            }
            if (d.id === destDiv.id && prevDiv?.id !== destDiv.id) {
              return { ...d, memberCount: d.memberCount + 1 };
            }
            return d;
          }),
        );
      }
      if (historyEntry && onRoleHistoryChange) {
        onRoleHistoryChange([historyEntry, ...roleHistory]);
      }
      setStatusMsg(
        isId
          ? `${assignDivMember.fullName} dipindahkan ke divisi ${destDiv.name}.`
          : `Assigned ${assignDivMember.fullName} to ${destDiv.name}.`,
      );
      toast.success(
        isId ? 'Divisi anggota diperbarui' : 'Member division updated',
        `${assignDivMember.fullName} → ${destDiv.name}`,
      );
      setAssignDivMember(null);
      setTargetDivisionId('');
    } catch (err) {
      setAssignDivError(
        err instanceof Error
          ? err.message
          : isId ? 'Gagal memindahkan divisi.' : 'Unable to reassign division.',
      );
    } finally {
      setAssignDivBusy(false);
    }
  };

  const handleToggleStatusConfirm = async () => {
    if (!confirmToggleStatus || !user) return;
    const member = confirmToggleStatus;
    const nextStatus: 'Active' | 'Inactive' = member.status === 'Inactive' ? 'Active' : 'Inactive';
    setActionBusy(true);
    setStatusMsg(null);
    try {
      const historyEntry = await updateMemberStatus(
        organization.id,
        member.id,
        nextStatus,
        member.fullName,
        member.status,
        { uid: user.uid, name: actorName },
      );
      onMembersChange(members.map((m) => (m.id === member.id ? { ...m, status: nextStatus } : m)));
      if (historyEntry && onRoleHistoryChange) {
        onRoleHistoryChange([historyEntry, ...roleHistory]);
      }
      setConfirmToggleStatus(null);
      setStatusMsg(
        isId
          ? `Status ${member.fullName} diubah menjadi ${translateStatus(nextStatus)}.`
          : `Updated ${member.fullName}'s status to ${nextStatus}.`,
      );
      toast.success(
        isId ? 'Status keanggotaan diperbarui' : 'Membership status updated',
        `${member.fullName} → ${translateStatus(nextStatus)}`,
      );
    } catch (err) {
      setStatusMsg(
        err instanceof Error
          ? err.message
          : isId ? 'Gagal mengubah status anggota.' : 'Unable to update membership status.',
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleRemoveMemberConfirm = async () => {
    if (!confirmRemoveMember || !user) return;
    const member = confirmRemoveMember;
    const memberDivIds = divisions
      .filter((d) => d.name.trim().toLowerCase() === member.divisionName.trim().toLowerCase())
      .map((d) => d.id);
    const memberEventIds = events
      .filter((ev) => ev.committeeMembers.some((cm) => cm.id === member.id))
      .map((ev) => ev.id);

    setActionBusy(true);
    setStatusMsg(null);
    try {
      await removeOrgMember(
        organization.id,
        member.id,
        member.fullName,
        memberDivIds,
        memberEventIds,
        { uid: user.uid, name: actorName, previousRole: member.organizationRole },
      );
      const remaining = members.filter((m) => m.id !== member.id);
      onMembersChange(remaining);
      onOrganizationChange({ ...organization, memberCount: remaining.length });
      if (onDivisionsChange && memberDivIds.length > 0) {
        onDivisionsChange(
          divisions.map((d) =>
            memberDivIds.includes(d.id) ? { ...d, memberCount: Math.max(0, d.memberCount - 1) } : d,
          ),
        );
      }
      setConfirmRemoveMember(null);
      setStatusMsg(
        isId
          ? `${member.fullName} telah dikeluarkan dari organisasi. Akun Firebase & profil pribadi mereka tetap aman.`
          : `Removed ${member.fullName} from the organization. Their Firebase account and personal profile were preserved.`,
      );
      toast.success(isId ? 'Anggota dikeluarkan' : 'Member removed', member.fullName);
    } catch (err) {
      setStatusMsg(
        err instanceof Error
          ? err.message
          : isId ? 'Gagal mengeluarkan anggota.' : 'Unable to remove member.',
      );
    } finally {
      setActionBusy(false);
    }
  };

  const activeMembersCount = members.filter((m) => m.status === 'Active').length;
  const inactiveMembersCount = members.filter((m) => m.status === 'Inactive').length;

  return (
    <PageContainer
      meta={`${organization.name} · ${isId ? 'Tim & Akses' : 'Team & Access'}`}
      title={dict.members.title}
      description={dict.members.subtitle}
    >
      {/* Shareable Invite Code Card */}
      <Card variant="yellow" padding="md" className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#25232b] dark:text-[#ffef66]">
            <KeyRound className="h-4 w-4" />
            <span className="dark:text-[#f1f4ff]">{dict.members.inviteCodeCard}</span>
          </div>
          <p className="text-xs text-[#25232b]/85 dark:text-[#d5def2] max-w-xl">
            {dict.members.inviteCodeHint}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="rounded-[8px] border-2 border-[#25232b] bg-[#fffdf8] px-3.5 py-2 font-mono text-sm font-bold tracking-widest text-[#25232b] dark:border-[#ffe44d]/65 dark:bg-[#0f172a] dark:text-[#ffef66] select-all">
            {organization.inviteCode || '—'}
          </span>
          <Button variant="primary" size="sm" onClick={() => void handleCopyCode()}>
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? dict.common.copied : dict.common.copy}
          </Button>
          {isOwner ? (
            <Button variant="secondary" size="sm" disabled={rotating} onClick={() => setConfirmRotateOpen(true)}>
              <RefreshCw className="h-3.5 w-3.5" />
              {isId ? 'Acak Ulang' : 'Rotate'}
            </Button>
          ) : null}
        </div>
      </Card>

      {statusMsg ? (
        <div role="status" className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] px-4 py-2.5 text-xs text-[var(--text-primary)] flex items-center justify-between gap-2">
          <span>{statusMsg}</span>
          <button type="button" onClick={() => setStatusMsg(null)} aria-label={dict.common.dismiss} className="cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card variant="muted" padding="sm" className="space-y-0.5">
          <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
            {isId ? 'Total Anggota' : 'Total Members'}
          </div>
          <div className="font-display text-xl font-bold text-[var(--text-primary)] tabular-nums">
            {members.length}
          </div>
        </Card>
        <Card variant="muted" padding="sm" className="space-y-0.5">
          <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
            {isId ? 'Aktif' : 'Active'}
          </div>
          <div className="font-display text-xl font-bold text-[var(--text-primary)] tabular-nums">
            {activeMembersCount}
          </div>
        </Card>
        <Card variant="muted" padding="sm" className="space-y-0.5">
          <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
            {isId ? 'Nonaktif' : 'Inactive'}
          </div>
          <div className="font-display text-xl font-bold text-[var(--text-primary)] tabular-nums">
            {inactiveMembersCount}
          </div>
        </Card>
        <Card variant="muted" padding="sm" className="space-y-0.5">
          <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
            {isId ? 'Divisi' : 'Divisions'}
          </div>
          <div className="font-display text-xl font-bold text-[var(--text-primary)] tabular-nums">
            {divisions.length}
          </div>
        </Card>
      </div>

      <Card variant="default" padding="none">
        <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] p-3.5 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <ShieldCheck className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>
                {isId ? 'Peran Anda:' : 'Your role:'}{' '}
                <strong className="text-[var(--text-primary)]">{translateRole(organization.currentUserRole)}</strong>
              </span>
            </div>
            <SearchInput
              containerClassName="w-full sm:w-64"
              placeholder={dict.members.searchPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <Select
              aria-label={isId ? 'Filter berdasarkan peran' : 'Filter by role'}
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | OrganizationRole)}
              className="h-9 text-xs"
              options={[
                { value: 'all', label: dict.members.allRoles },
                { value: 'Organization Owner', label: translateRole('Organization Owner') },
                { value: 'Vice Chair', label: translateRole('Vice Chair') },
                { value: 'Secretary', label: translateRole('Secretary') },
                { value: 'Treasurer', label: translateRole('Treasurer') },
                { value: 'Division Coordinator', label: translateRole('Division Coordinator') },
                { value: 'Organization Member', label: translateRole('Organization Member') },
              ]}
            />
            <Select
              aria-label={isId ? 'Filter berdasarkan divisi' : 'Filter by division'}
              value={divisionFilter}
              onChange={(e) => setDivisionFilter(e.target.value)}
              className="h-9 text-xs"
              options={[
                { value: 'all', label: isId ? 'Semua Divisi' : 'All Divisions' },
                ...divisions.map((d) => ({ value: d.id, label: d.name })),
                { value: '__unassigned__', label: isId ? 'Belum Masuk Divisi' : 'Unassigned' },
              ]}
            />
            <Select
              aria-label={isId ? 'Filter berdasarkan status' : 'Filter by status'}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'Active' | 'Inactive' | 'Invited')}
              className="h-9 text-xs"
              options={[
                { value: 'all', label: isId ? 'Semua Status' : 'All Statuses' },
                { value: 'Active', label: translateStatus('Active') },
                { value: 'Inactive', label: translateStatus('Inactive') },
                { value: 'Invited', label: translateStatus('Invited') },
              ]}
            />
          </div>
        </div>

        {filtered.length > 0 ? (
          <TableContainer>
            <TableHead>
              <tr>
                <TableHeaderCell>{dict.members.memberColumn}</TableHeaderCell>
                <TableHeaderCell>{dict.members.roleColumn}</TableHeaderCell>
                <TableHeaderCell>{dict.members.divisionColumn}</TableHeaderCell>
                <TableHeaderCell>{dict.members.statusColumn}</TableHeaderCell>
                <TableHeaderCell className="text-right">{dict.common.actions}</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {filtered.map((member) => {
                const resp = computeMemberResponsibilities(member, divisions, programs, events, tasks);
                const canAdminRow = isOwner && member.id !== user?.uid && member.organizationRole !== 'Organization Owner';
                return (
                  <TableRow key={member.id}>
                    <TableCell className="min-w-[210px]">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] font-mono text-[11px] font-bold">
                          {member.initials}
                        </span>
                        <div className="min-w-0">
                          <div className="font-medium text-[var(--text-primary)] truncate">{member.fullName}</div>
                          <div className="font-mono text-[10px] text-[var(--text-muted)]">
                            {isId ? 'Bergabung' : 'Joined'} {formatShortDate(member.joinedAt)}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        {isOwner && member.id !== user?.uid && member.organizationRole !== 'Organization Owner' ? (
                          <Select
                            aria-label={isId ? `Peran untuk ${member.fullName}` : `Role for ${member.fullName}`}
                            value={member.organizationRole}
                            onChange={(e) => void handleRoleChange(member, e.target.value as OrganizationRole)}
                            className="h-8 text-xs min-w-[155px]"
                            options={[
                              { value: 'Organization Member', label: translateRole('Organization Member') },
                              { value: 'Division Coordinator', label: translateRole('Division Coordinator') },
                              { value: 'Treasurer', label: translateRole('Treasurer') },
                              { value: 'Secretary', label: translateRole('Secretary') },
                              { value: 'Vice Chair', label: translateRole('Vice Chair') },
                            ]}
                          />
                        ) : (
                          <Badge tone={member.organizationRole === 'Organization Owner' ? 'yellow' : 'neutral'}>
                            {translateRole(member.organizationRole)}
                          </Badge>
                        )}
                        {resp.roleBadges.length > 1 ? (
                          <div className="flex flex-wrap gap-1">
                            {resp.roleBadges
                              .filter((b) => b !== 'Member')
                              .slice(0, 3)
                              .map((b) => (
                                <span
                                  key={b}
                                  className="rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-muted)]"
                                >
                                  {b}
                                </span>
                              ))}
                          </div>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-[var(--text-secondary)]">
                      {member.divisionName}
                    </TableCell>
                    <TableCell>
                      <Badge
                        tone={
                          member.status === 'Active'
                            ? 'mint'
                            : member.status === 'Inactive'
                            ? 'neutral'
                            : 'violet'
                        }
                      >
                        {translateStatus(member.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title={isId ? 'Profil & Tanggung Jawab' : 'Profile & Responsibilities'}
                          aria-label={`${isId ? 'Lihat profil' : 'Inspect profile'} ${member.fullName}`}
                          onClick={() => openInspectModal(member)}
                          className="p-1.5 rounded-[6px] border border-[var(--border-default)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {canAdminRow && divisions.length > 0 ? (
                          <button
                            type="button"
                            title={isId ? 'Atur / Pindah Divisi' : 'Assign / Reassign Division'}
                            aria-label={`${isId ? 'Pindah divisi' : 'Reassign division'} ${member.fullName}`}
                            onClick={() => {
                              const currentDiv = divisions.find(
                                (d) => d.name.trim().toLowerCase() === member.divisionName.trim().toLowerCase(),
                              );
                              setAssignDivMember(member);
                              setTargetDivisionId(currentDiv?.id ?? divisions[0]?.id ?? '');
                              setAssignDivError(null);
                            }}
                            className="p-1.5 rounded-[6px] border border-[var(--border-default)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                          >
                            <ArrowRightLeft className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                        {canAdminRow ? (
                          <>
                            <button
                              type="button"
                              title={
                                member.status === 'Inactive'
                                  ? isId ? 'Aktifkan Anggota' : 'Activate Member'
                                  : isId ? 'Nonaktifkan Anggota' : 'Deactivate Member'
                              }
                              aria-label={`${member.status === 'Inactive' ? 'Activate' : 'Deactivate'} ${member.fullName}`}
                              onClick={() => setConfirmToggleStatus(member)}
                              className="p-1.5 rounded-[6px] border border-[var(--border-default)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                            >
                              {member.status === 'Inactive' ? (
                                <UserCheck className="h-3.5 w-3.5 text-[var(--status-done-text)]" />
                              ) : (
                                <UserX className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              title={isId ? 'Keluarkan dari Organisasi' : 'Remove from Organization'}
                              aria-label={`${isId ? 'Keluarkan' : 'Remove'} ${member.fullName}`}
                              onClick={() => setConfirmRemoveMember(member)}
                              className="p-1.5 rounded-[6px] border border-[var(--border-default)] text-[var(--status-high-text)] hover:border-[var(--status-high-border)] hover:bg-[var(--status-high-bg)] cursor-pointer"
                            >
                              <UserMinus className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </TableContainer>
        ) : (
          <div className="p-6">
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title={dict.members.noMembers}
              description={
                isId
                  ? 'Hapus filter atau kata kunci pencarian untuk melihat seluruh anggota.'
                  : 'Clear filters or the search input to view all directory members.'
              }
              actionLabel={isId ? 'Reset Filter' : 'Reset Filters'}
              onAction={() => {
                setSearch('');
                setRoleFilter('all');
                setDivisionFilter('all');
                setStatusFilter('all');
              }}
            />
          </div>
        )}
      </Card>

      {/* Role Assignment History (Append-Only Audit Trail) */}
      <Card variant="default" padding="md" className="space-y-3">
        <button
          type="button"
          onClick={() => setShowHistory((prev) => !prev)}
          className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[var(--brand-primary)]" />
            <h2 className="font-display text-base font-bold">
              {isCore
                ? isId ? 'Riwayat Perubahan Peran & Status' : 'Role & Status Assignment History'
                : isId ? 'Riwayat Peran Anda' : 'Your Role History'}
            </h2>
            <Badge tone="neutral">{roleHistory.length}</Badge>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            {showHistory ? (isId ? 'Sembunyikan' : 'Hide') : (isId ? 'Tampilkan' : 'Show')}
          </span>
        </button>

        {showHistory ? (
          roleHistory.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] pt-1">
              {isId
                ? 'Belum ada perubahan peran atau status yang tercatat.'
                : 'No role or membership status changes have been recorded yet.'}
            </p>
          ) : (
            <div className="space-y-2 pt-1 max-h-72 overflow-y-auto">
              {roleHistory.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-col gap-1 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/45 px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-[var(--text-primary)]">{entry.targetName}</span>{' '}
                    <span className="text-[var(--text-muted)]">
                      {entry.previousRole} → <strong className="text-[var(--text-primary)]">{entry.newRole}</strong>
                    </span>
                    {entry.scopeName ? (
                      <span className="ml-1.5 font-mono text-[10px] text-[var(--text-muted)]">
                        ({entry.scopeName})
                      </span>
                    ) : null}
                    {entry.note ? (
                      <div className="text-[11px] text-[var(--text-muted)]">{entry.note}</div>
                    ) : null}
                  </div>
                  <div className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">
                    {entry.actorName} · {formatShortDate(entry.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : null}
      </Card>

      {/* Inspect Member Profile & Contextual Responsibilities Modal */}
      {inspectMember ? (
        <SimpleModal
          title={inspectMember.fullName}
          onClose={() => setInspectMember(null)}
        >
          {(() => {
            const resp = computeMemberResponsibilities(
              inspectMember,
              divisions,
              programs,
              events,
              tasks,
            );
            const memberHistory = roleHistory.filter((h) => h.targetUid === inspectMember.id);
            return (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <UserAvatar
                    name={inspectMember.fullName}
                    initials={inspectMember.initials}
                    size="md"
                    tone={resp.isOwner ? 'pink' : resp.isCoreOfficer ? 'violet' : 'mint'}
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap gap-1.5">
                      {resp.roleBadges.map((badge) => (
                        <Badge
                          key={badge}
                          tone={badge === 'Organization Owner' ? 'yellow' : badge === 'Core Officer' ? 'violet' : 'mint'}
                        >
                          {badge}
                        </Badge>
                      ))}
                    </div>
                    <p className="font-mono text-[11px] text-[var(--text-muted)]">
                      {translateStatus(inspectMember.status)} · {inspectMember.divisionName} ·{' '}
                      {isId ? 'Bergabung' : 'Joined'} {formatShortDate(inspectMember.joinedAt)}
                    </p>
                  </div>
                </div>

                {/* Authorized private contact */}
                <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-[var(--text-muted)]">
                    <Mail className="h-3 w-3" />
                    {isId ? 'Kontak Pribadi (Terbatas)' : 'Private Contact (Authorized Only)'}
                  </div>
                  {privateContact.loading ? (
                    <p className="text-xs text-[var(--text-muted)]">{dict.common.loading}</p>
                  ) : privateContact.restricted ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      {isId
                        ? 'Hanya Pemilik Organisasi atau anggota bersangkutan yang dapat melihat kontak pribadi.'
                        : 'Only the Organization Owner or the member themselves can view private contact info.'}
                    </p>
                  ) : (
                    <div className="text-xs text-[var(--text-primary)] space-y-0.5">
                      <div>{privateContact.email || (isId ? 'Email tidak tersedia' : 'No email recorded')}</div>
                      {privateContact.phone ? <div className="font-mono text-[11px] text-[var(--text-muted)]">{privateContact.phone}</div> : null}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-[8px] border border-[var(--border-subtle)] p-2.5">
                    <div className="font-mono text-[10px] text-[var(--text-muted)]">
                      {isId ? 'Divisi Dikoordinasikan' : 'Coordinated Divisions'}
                    </div>
                    <div className="font-semibold text-[var(--text-primary)] mt-0.5">
                      {resp.coordinatedDivisions.length > 0
                        ? resp.coordinatedDivisions.map((d) => d.name).join(', ')
                        : '—'}
                    </div>
                  </div>
                  <div className="rounded-[8px] border border-[var(--border-subtle)] p-2.5">
                    <div className="font-mono text-[10px] text-[var(--text-muted)]">
                      {isId ? 'Program Dipimpin' : 'Chaired Programs'}
                    </div>
                    <div className="font-semibold text-[var(--text-primary)] mt-0.5">
                      {resp.chairedPrograms.length > 0
                        ? resp.chairedPrograms.map((p) => p.name).join(', ')
                        : '—'}
                    </div>
                  </div>
                  <div className="rounded-[8px] border border-[var(--border-subtle)] p-2.5">
                    <div className="font-mono text-[10px] text-[var(--text-muted)]">
                      {isId ? 'Acara & Panitia' : 'Events & Committee'}
                    </div>
                    <div className="font-semibold text-[var(--text-primary)] mt-0.5">
                      {resp.committeeEvents.length} {isId ? 'acara' : 'events'}
                    </div>
                  </div>
                  <div className="rounded-[8px] border border-[var(--border-subtle)] p-2.5">
                    <div className="font-mono text-[10px] text-[var(--text-muted)]">
                      {isId ? 'Tugas Ditugaskan' : 'Assigned Tasks'}
                    </div>
                    <div className="font-semibold text-[var(--text-primary)] mt-0.5">
                      {resp.assignedTasks.length} {isId ? 'tugas' : 'tasks'}
                    </div>
                  </div>
                </div>

                {!resp.hasOrgWideAdminAccess && resp.coordinatedDivisions.length > 0 ? (
                  <p className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
                    {isId
                      ? 'Peran Koordinator Divisi bersifat kontekstual dan tidak memberikan hak akses admin ke seluruh organisasi.'
                      : 'Division Coordinator access is scoped to assigned divisions and does not grant organization-wide admin privileges.'}
                  </p>
                ) : null}

                {memberHistory.length > 0 ? (
                  <div className="space-y-1.5">
                    <div className="font-mono text-[10px] font-bold uppercase text-[var(--text-muted)]">
                      {isId ? 'Riwayat Peran' : 'Role History'}
                    </div>
                    <div className="space-y-1 max-h-36 overflow-y-auto">
                      {memberHistory.slice(0, 6).map((h) => (
                        <div key={h.id} className="rounded-[6px] border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px]">
                          <span className="text-[var(--text-muted)]">{h.previousRole} → </span>
                          <span className="font-medium text-[var(--text-primary)]">{h.newRole}</span>
                          <span className="ml-1.5 font-mono text-[9px] text-[var(--text-muted)]">
                            {formatShortDate(h.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="flex justify-end pt-2">
                  <Button variant="outline" size="sm" onClick={() => setInspectMember(null)}>
                    {dict.common.close}
                  </Button>
                </div>
              </div>
            );
          })()}
        </SimpleModal>
      ) : null}

      {/* Add / Reassign Division Modal */}
      {assignDivMember ? (
        <SimpleModal
          title={
            isId
              ? `Atur Divisi · ${assignDivMember.fullName}`
              : `Assign Division · ${assignDivMember.fullName}`
          }
          onClose={() => {
            if (!assignDivBusy) setAssignDivMember(null);
          }}
        >
          <form onSubmit={(e) => void handleAssignDivisionSubmit(e)} className="space-y-4">
            <p className="text-xs text-[var(--text-muted)]">
              {isId
                ? `Divisi saat ini: ${assignDivMember.divisionName}`
                : `Current division: ${assignDivMember.divisionName}`}
            </p>
            <Select
              label={isId ? 'Divisi Tujuan' : 'Target Division'}
              value={targetDivisionId}
              onChange={(e) => setTargetDivisionId(e.target.value)}
              options={[
                { value: '', label: isId ? '— Pilih divisi —' : '— Select division —' },
                ...divisions.map((d) => ({ value: d.id, label: d.name })),
              ]}
            />
            {assignDivError ? (
              <div role="alert" className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]">
                {assignDivError}
              </div>
            ) : null}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" disabled={assignDivBusy} onClick={() => setAssignDivMember(null)}>
                {dict.common.cancel}
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={assignDivBusy || !targetDivisionId}>
                {assignDivBusy ? dict.common.saving : isId ? 'Simpan Divisi' : 'Save Division'}
              </Button>
            </div>
          </form>
        </SimpleModal>
      ) : null}

      <ConfirmDialog
        open={Boolean(confirmToggleStatus)}
        title={
          confirmToggleStatus?.status === 'Inactive'
            ? isId ? 'Aktifkan Kembali Anggota?' : 'Reactivate Member?'
            : isId ? 'Nonaktifkan Keanggotaan?' : 'Deactivate Membership?'
        }
        description={
          confirmToggleStatus
            ? confirmToggleStatus.status === 'Inactive'
              ? isId
                ? `${confirmToggleStatus.fullName} akan ditandai Aktif kembali di organisasi.`
                : `${confirmToggleStatus.fullName} will be marked Active again in the organization.`
              : isId
              ? `${confirmToggleStatus.fullName} akan ditandai Nonaktif. Catatan historis dan akun Firebase mereka tetap aman.`
              : `${confirmToggleStatus.fullName} will be marked Inactive. Historical records and their Firebase account are preserved.`
            : ''
        }
        confirmLabel={
          confirmToggleStatus?.status === 'Inactive'
            ? isId ? 'Aktifkan' : 'Activate'
            : isId ? 'Nonaktifkan' : 'Deactivate'
        }
        tone="warning"
        busy={actionBusy}
        onConfirm={() => void handleToggleStatusConfirm()}
        onCancel={() => {
          if (!actionBusy) setConfirmToggleStatus(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmRemoveMember)}
        title={isId ? 'Keluarkan Anggota dari Organisasi?' : 'Remove Member from Organization?'}
        description={
          confirmRemoveMember
            ? isId
              ? `${confirmRemoveMember.fullName} akan dikeluarkan dari organisasi, divisi, dan kepanitiaan acara. Akun Firebase serta profil pribadi mereka TIDAK akan dihapus.`
              : `${confirmRemoveMember.fullName} will be removed from this organization, its divisions, and event committees. Their Firebase account and personal profile will NOT be deleted.`
            : ''
        }
        confirmLabel={isId ? 'Keluarkan Anggota' : 'Remove Member'}
        tone="danger"
        busy={actionBusy}
        onConfirm={() => void handleRemoveMemberConfirm()}
        onCancel={() => {
          if (!actionBusy) setConfirmRemoveMember(null);
        }}
      />

      <ConfirmDialog
        open={confirmRotateOpen}
        title={isId ? 'Acak Ulang Kode Undangan?' : 'Rotate Invite Code?'}
        description={
          isId
            ? 'Kode undangan sebelumnya akan langsung dinonaktifkan. Bagikan kode baru kepada anggota yang menunggu.'
            : 'The previous invite code will be deactivated immediately. Share the new code with any pending members.'
        }
        confirmLabel={isId ? 'Buat Kode Baru' : 'Generate New Code'}
        tone="warning"
        busy={rotating}
        onConfirm={() => void handleRotateCode()}
        onCancel={() => {
          if (!rotating) setConfirmRotateOpen(false);
        }}
      />
    </PageContainer>
  );
}

/* 8. ORGANIZATION SETTINGS (Extended Profile + Owner-Only Danger Zone) */
export function SettingsView({
  organization,
  members = [],
  onOrganizationChange,
  onOwnershipTransferred,
  onOrganizationDeleted,
}: {
  organization: Organization;
  members?: OrganizationMember[];
  onOrganizationChange: (next: Organization) => void;
  onOwnershipTransferred?: (nextOwnerUid: string) => void;
  onOrganizationDeleted?: (orgId: string) => void;
}) {
  const { user, profile } = useFirebase();
  const { dict, language, translateRole } = useLanguage();
  const { toast } = useToast();
  const isId = language === 'id';
  const [name, setName] = useState(organization.name);
  const [shortName, setShortName] = useState(organization.shortName);
  const [orgType, setOrgType] = useState(organization.type);
  const [accentTone, setAccentTone] = useState<'violet' | 'pink' | 'mint'>(organization.accentTone);
  const [period, setPeriod] = useState(organization.period);
  const [description, setDescription] = useState(organization.description);
  const [contactEmail, setContactEmail] = useState(organization.contactEmail ?? '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Danger Zone state
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferTargetUid, setTransferTargetUid] = useState('');
  const [transferConfirmText, setTransferConfirmText] = useState('');
  const [transferBusy, setTransferBusy] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    setName(organization.name);
    setShortName(organization.shortName);
    setOrgType(organization.type);
    setAccentTone(organization.accentTone);
    setPeriod(organization.period);
    setDescription(organization.description);
    setContactEmail(organization.contactEmail ?? '');
    setMessage(null);
  }, [
    organization.id,
    organization.name,
    organization.shortName,
    organization.type,
    organization.accentTone,
    organization.period,
    organization.description,
    organization.contactEmail,
  ]);

  const isOwner = organization.currentUserRole === 'Organization Owner';
  const nameError =
    name.trim().length < 2
      ? isId ? 'Nama organisasi minimal 2 karakter.' : 'Organization name must be at least 2 characters.'
      : undefined;
  const emailError =
    contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)
      ? isId ? 'Masukkan format alamat email yang valid.' : 'Enter a valid email address format.'
      : undefined;

  const eligibleTransferTargets = members.filter(
    (m) => m.id !== (organization.ownerUid || user?.uid) && m.status === 'Active',
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    if (nameError || emailError) {
      setMessage(isId ? 'Perbaiki kesalahan yang disorot di atas.' : 'Please fix the highlighted errors above.');
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      await updateOrganizationSettings(
        organization.id,
        {
          name,
          shortName: shortName.trim() || organization.shortName,
          type: orgType.trim() || organization.type,
          accentTone,
          period,
          description,
          contactEmail,
        },
        {
          ownerUid: organization.ownerUid || undefined,
          inviteCode: organization.inviteCode || undefined,
        },
      );
      onOrganizationChange({
        ...organization,
        name: name.trim(),
        shortName: shortName.trim() || organization.shortName,
        type: orgType.trim() || organization.type,
        accentTone,
        period: period.trim(),
        description: description.trim(),
        contactEmail: contactEmail.trim(),
      });
      setMessage(dict.settings.savedSuccess);
      toast.success(isId ? 'Pengaturan organisasi disimpan' : 'Organization settings saved', name.trim());
    } catch (err) {
      setMessage(
        err instanceof Error
          ? err.message
          : isId ? 'Gagal menyimpan pengaturan.' : 'Unable to save settings.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !user) return;
    const targetMember = members.find((m) => m.id === transferTargetUid);
    const validation = validateTransferOwnership(
      organization.ownerUid || user.uid,
      targetMember,
      transferConfirmText,
    );
    if (!validation.valid || !targetMember) {
      setTransferError(validation.reason || (isId ? 'Input tidak valid.' : 'Invalid transfer input.'));
      return;
    }
    setTransferBusy(true);
    setTransferError(null);
    try {
      await transferOrganizationOwnership(
        organization.id,
        { uid: user.uid, fullName: profile?.fullName || user.displayName || 'Owner' },
        targetMember,
      );
      onOrganizationChange({
        ...organization,
        ownerUid: targetMember.id,
        currentUserRole: 'Vice Chair',
      });
      onOwnershipTransferred?.(targetMember.id);
      setTransferOpen(false);
      setTransferTargetUid('');
      setTransferConfirmText('');
      toast.success(
        isId ? 'Kepemilikan berhasil dipindahkan' : 'Ownership transferred',
        `${targetMember.fullName} → ${isId ? 'Pemilik Organisasi' : 'Organization Owner'}`,
      );
    } catch (err) {
      setTransferError(
        err instanceof Error
          ? err.message
          : isId ? 'Gagal memindahkan kepemilikan.' : 'Unable to transfer ownership.',
      );
    } finally {
      setTransferBusy(false);
    }
  };

  const handleDeleteOrgSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !user) return;
    if (deleteConfirmText.trim() !== organization.name.trim()) {
      setDeleteError(
        isId
          ? `Ketik persis "${organization.name}" untuk mengonfirmasi.`
          : `Type exactly "${organization.name}" to confirm.`,
      );
      return;
    }
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await deleteOrganizationWorkspace(organization.id, {
        inviteCode: organization.inviteCode || undefined,
        ownerUid: user.uid,
      });
      toast.success(isId ? 'Organisasi dihapus' : 'Organization deleted', organization.name);
      onOrganizationDeleted?.(organization.id);
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : isId ? 'Gagal menghapus organisasi.' : 'Unable to delete organization.',
      );
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <PageContainer
      meta={`${organization.name} · ${isId ? 'Konfigurasi' : 'Configuration'}`}
      title={dict.settings.title}
      description={isOwner ? dict.settings.subtitle : dict.settings.ownerOnlyNote}
    >
      <div className="space-y-6 max-w-2xl">
        <Card variant="default" padding="lg">
          <form onSubmit={(e) => void handleSave(e)} className="space-y-5" noValidate>
            <Input
              label={dict.settings.orgName}
              value={name}
              disabled={!isOwner}
              onChange={(e) => { setName(e.target.value); setMessage(null); }}
              error={nameError}
            />
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Input
                label={isId ? 'Nama Singkat / Akronim' : 'Short Name / Acronym'}
                value={shortName}
                disabled={!isOwner}
                onChange={(e) => { setShortName(e.target.value); setMessage(null); }}
                placeholder="e.g. HMPS"
              />
              <Input
                label={isId ? 'Jenis Organisasi' : 'Organization Type'}
                value={orgType}
                disabled={!isOwner}
                onChange={(e) => { setOrgType(e.target.value); setMessage(null); }}
                placeholder="Student Organization"
              />
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Input
                label={dict.settings.period}
                value={period}
                disabled={!isOwner}
                onChange={(e) => { setPeriod(e.target.value); setMessage(null); }}
              />
              <Input
                label={dict.settings.contactEmail}
                type="email"
                value={contactEmail}
                disabled={!isOwner}
                onChange={(e) => { setContactEmail(e.target.value); setMessage(null); }}
                error={emailError}
              />
            </div>
            <div className="space-y-2">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                {dict.settings.accentTone}
              </div>
              <div className="flex flex-wrap gap-2">
                {(['violet', 'pink', 'mint'] as const).map((tone) => {
                  const active = accentTone === tone;
                  const swatch =
                    tone === 'violet'
                      ? 'bg-[#6d4fd6]'
                      : tone === 'pink'
                      ? 'bg-[#e8558a]'
                      : 'bg-[#3db39f]';
                  const label =
                    tone === 'violet'
                      ? 'Cosmic Violet'
                      : tone === 'pink'
                      ? 'Nebula Pink'
                      : 'Orbital Mint';
                  return (
                    <button
                      key={tone}
                      type="button"
                      disabled={!isOwner}
                      onClick={() => { setAccentTone(tone); setMessage(null); }}
                      className={`inline-flex items-center gap-2 rounded-[10px] border px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                        active
                          ? 'border-[var(--border-strong)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                          : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                      } disabled:opacity-60 disabled:cursor-not-allowed`}
                    >
                      <span className={`h-3.5 w-3.5 rounded-full ${swatch}`} aria-hidden="true" />
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
            <Textarea
              label={dict.settings.description}
              value={description}
              disabled={!isOwner}
              onChange={(e) => { setDescription(e.target.value); setMessage(null); }}
            />
            {message ? (
              <div role="status" className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
                {message}
              </div>
            ) : null}
            {isOwner ? (
              <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border-subtle)] pt-4">
                <Button type="submit" variant="primary" size="md" disabled={saving}>
                  {saving ? (isId ? 'Menyimpan...' : 'Saving...') : dict.settings.saveSettings}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  onClick={() => {
                    setName(organization.name);
                    setShortName(organization.shortName);
                    setOrgType(organization.type);
                    setAccentTone(organization.accentTone);
                    setPeriod(organization.period);
                    setDescription(organization.description);
                    setContactEmail(organization.contactEmail ?? '');
                    setMessage(null);
                  }}
                >
                  {isId ? 'Atur Ulang' : 'Reset'}
                </Button>
              </div>
            ) : null}
          </form>
        </Card>

        {isOwner ? (
          <Card variant="default" padding="lg" className="border-[var(--status-high-border)] space-y-4">
            <div className="flex items-center gap-2 text-[var(--status-high-text)]">
              <AlertTriangle className="h-4 w-4" />
              <h2 className="font-display text-base font-bold">
                {isId ? 'Zona Berbahaya' : 'Danger Zone'}
              </h2>
            </div>

            <div className="flex flex-col gap-3 rounded-[10px] border border-[var(--border-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  {isId ? 'Pindahkan Kepemilikan Organisasi' : 'Transfer Organization Ownership'}
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  {isId
                    ? 'Serahkan peran Pemilik ke anggota aktif lain. Peran Anda akan menjadi Wakil Ketua.'
                    : 'Hand off the Owner role to another active member. You will become Vice Chair.'}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={eligibleTransferTargets.length === 0}
                onClick={() => {
                  setTransferTargetUid('');
                  setTransferConfirmText('');
                  setTransferError(null);
                  setTransferOpen(true);
                }}
              >
                {isId ? 'Pindahkan' : 'Transfer'}
              </Button>
            </div>

            <div className="flex flex-col gap-3 rounded-[10px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)]/40 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <div className="text-sm font-semibold text-[var(--status-high-text)]">
                  {isId ? 'Hapus Ruang Kerja Organisasi' : 'Delete Organization Workspace'}
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {isId
                    ? 'Menghapus data utama organisasi dan kode undangan. Sebagian arsip subkoleksi mungkin perlu dibersihkan terpisah.'
                    : 'Deletes the root organization record and invite code. Nested subcollection archives may require separate cleanup.'}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setDeleteConfirmText('');
                  setDeleteError(null);
                  setDeleteOpen(true);
                }}
                className="border-[var(--status-high-border)] text-[var(--status-high-text)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {isId ? 'Hapus' : 'Delete'}
              </Button>
            </div>
          </Card>
        ) : null}
      </div>

      {transferOpen ? (
        <SimpleModal
          title={isId ? 'Pindahkan Kepemilikan' : 'Transfer Ownership'}
          onClose={() => { if (!transferBusy) setTransferOpen(false); }}
        >
          <form onSubmit={(e) => void handleTransferSubmit(e)} className="space-y-4">
            <Select
              label={isId ? 'Pilih Pemilik Baru (Aktif)' : 'Select New Owner (Active)'}
              value={transferTargetUid}
              onChange={(e) => setTransferTargetUid(e.target.value)}
              options={[
                { value: '', label: isId ? '— Pilih anggota aktif —' : '— Select active member —' },
                ...eligibleTransferTargets.map((m) => ({
                  value: m.id,
                  label: `${m.fullName} (${translateRole(m.organizationRole)})`,
                })),
              ]}
            />
            <Input
              label={isId ? 'Ketik TRANSFER untuk konfirmasi' : 'Type TRANSFER to confirm'}
              value={transferConfirmText}
              onChange={(e) => setTransferConfirmText(e.target.value)}
              placeholder="TRANSFER"
            />
            {transferError ? (
              <div role="alert" className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]">
                {transferError}
              </div>
            ) : null}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" disabled={transferBusy} onClick={() => setTransferOpen(false)}>
                {dict.common.cancel}
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={transferBusy || !transferTargetUid}>
                {transferBusy ? dict.common.saving : isId ? 'Konfirmasi Transfer' : 'Confirm Transfer'}
              </Button>
            </div>
          </form>
        </SimpleModal>
      ) : null}

      {deleteOpen ? (
        <SimpleModal
          title={isId ? 'Hapus Organisasi?' : 'Delete Organization?'}
          onClose={() => { if (!deleteBusy) setDeleteOpen(false); }}
        >
          <form onSubmit={(e) => void handleDeleteOrgSubmit(e)} className="space-y-4">
            <p className="text-xs text-[var(--text-secondary)]">
              {isId
                ? `Tindakan ini tidak dapat dibatalkan. Ketik nama organisasi persis "${organization.name}" untuk menghapus.`
                : `This action cannot be undone. Type the exact organization name "${organization.name}" to delete.`}
            </p>
            <Input
              label={isId ? 'Konfirmasi Nama Organisasi' : 'Confirm Organization Name'}
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder={organization.name}
            />
            {deleteError ? (
              <div role="alert" className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]">
                {deleteError}
              </div>
            ) : null}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" disabled={deleteBusy} onClick={() => setDeleteOpen(false)}>
                {dict.common.cancel}
              </Button>
              <Button
                type="submit"
                variant="outline"
                size="sm"
                disabled={deleteBusy || deleteConfirmText.trim() !== organization.name.trim()}
                className="border-[var(--status-high-border)] bg-[var(--status-high-bg)] text-[var(--status-high-text)]"
              >
                {deleteBusy ? dict.common.saving : isId ? 'Hapus Permanen' : 'Delete Permanently'}
              </Button>
            </div>
          </form>
        </SimpleModal>
      ) : null}
    </PageContainer>
  );
}

/* 9. PROFILE & THEME PREFERENCES */
export function ProfileView({
  profile,
  organization,
}: {
  profile: UserProfile;
  organization: Organization;
}) {
  const { signOutUser, refreshProfile, viewMode, setViewMode } = useFirebase();
  const { dict, language, translateRole } = useLanguage();
  const isId = language === 'id';
  const isManager = isManagerRole(organization.currentUserRole);
  const [fullName, setFullName] = useState(profile.fullName);
  const [studentId, setStudentId] = useState(profile.studentId);
  const [faculty, setFaculty] = useState(profile.faculty);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const updated = await updateUserProfile(
        profile.id,
        { fullName, studentId, faculty },
        { orgIds: [organization.id] },
      );
      refreshProfile({
        ...profile,
        fullName: updated.fullName,
        initials: updated.initials || getInitials(updated.fullName),
        studentId: updated.studentId,
        faculty: updated.faculty,
      });
      setMessage(dict.profile.profileSaved);
    } catch (err) {
      setMessage(
        err instanceof Error
          ? err.message
          : isId ? 'Gagal menyimpan profil.' : 'Unable to save profile.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer
      meta={isId ? 'Akun & Tampilan' : 'Account & Display'}
      title={dict.profile.title}
      description={dict.profile.subtitle}
    >
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
        <Card variant="default" padding="md" className="space-y-4">
          <div className="flex items-center gap-4">
            <UserAvatar
              src={profile.photoURL}
              name={profile.fullName}
              initials={profile.initials}
              size="lg"
              tone="pink"
            />
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold truncate">{profile.fullName}</h2>
              <p className="font-mono text-xs text-[var(--text-muted)] truncate">{profile.email}</p>
              <p className="font-mono text-[11px] font-semibold text-[var(--brand-primary)]">
                {organization.shortName}: {translateRole(organization.currentUserRole)}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                {isId ? 'Peran resmi terverifikasi oleh organisasi' : 'Official role verified by organization'}
              </p>
            </div>
          </div>

          {/* Flexible Workspace View Focus */}
          <div className="rounded-[14px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)]/70 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--text-primary)]">
                {isId ? 'Fokus Tampilan Ruang Kerja' : 'Workspace View Focus'}
              </span>
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {translateRole(organization.currentUserRole)}
              </span>
            </div>
            {isManager ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setViewMode('auto')}
                    className={`rounded-[10px] border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      viewMode === 'auto'
                        ? 'border-[#9b7bff] bg-[#9b7bff]/15 text-[#4c30b8] dark:border-[#ffe44d]/70 dark:bg-[#1e2646] dark:text-[#fff275]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {isId ? 'Penuh Pengurus' : 'Full Officer View'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('member')}
                    className={`rounded-[10px] border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      viewMode === 'member'
                        ? 'border-[#9b7bff] bg-[#9b7bff]/15 text-[#4c30b8] dark:border-[#ffe44d]/70 dark:bg-[#1e2646] dark:text-[#fff275]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {isId ? 'Fokus Anggota' : 'Personal Member Focus'}
                  </button>
                </div>
                <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                  {isId
                    ? 'Sesuaikan beranda antara ringkasan organisasi atau fokus tugas & kepanitiaan pribadi. Hak akses data Anda tetap aman mengikuti peran resmi.'
                    : 'Switch your dashboard between organization-wide overview and personal member focus. Your actual data permissions remain enforced by your verified role.'}
                </p>
              </>
            ) : (
              <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                {isId
                  ? 'Semua anggota memulai dengan tampilan Fokus Anggota. Bila Anda ditunjuk sebagai Ketua Divisi, Ketua Pelaksana, atau Pengurus Inti oleh Pemilik Organisasi, fitur dan visibilitas akan terbuka otomatis sesuai peran resmi.'
                  : 'All members start in Personal Member Focus. When the Organization Owner assigns you as Division Lead, Event Chair, or Core Officer, expanded views unlock automatically based on your verified role.'}
              </p>
            )}
          </div>

          <form onSubmit={(e) => void handleSave(e)} className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
            <Input label={dict.profile.fullName} value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label={dict.profile.studentId} value={studentId} onChange={(e) => setStudentId(e.target.value)} />
              <Input label={dict.profile.faculty} value={faculty} onChange={(e) => setFaculty(e.target.value)} />
            </div>
            {message ? (
              <div role="status" className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] px-3 py-2 text-xs">
                {message}
              </div>
            ) : null}
            <div className="flex items-center justify-between pt-2">
              <Button type="submit" variant="primary" size="sm" disabled={saving}>
                {saving ? (isId ? 'Menyimpan...' : 'Saving...') : dict.profile.saveProfile}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => void signOutUser()}>
                <LogOut className="h-3.5 w-3.5" />
                {dict.common.signOut}
              </Button>
            </div>
          </form>
        </Card>

        <div className="space-y-6">
          <Card variant="violet" padding="md" className="space-y-4">
            <div className="space-y-1.5">
              <h2 className="font-display text-xl sm:text-[22px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                {dict.profile.appearanceTitle}
              </h2>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                {dict.profile.appearanceDesc}
              </p>
            </div>
            <div className="pt-1">
              <ThemeSwitcher />
            </div>
          </Card>

          <Card variant="default" padding="md" className="space-y-4 !overflow-visible relative z-20">
            <div className="space-y-1.5">
              <h2 className="font-display text-xl sm:text-[22px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                {dict.profile.languageTitle}
              </h2>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                {dict.profile.languageDesc}
              </p>
            </div>
            <div className="pt-1 max-w-xs">
              <LanguageSwitcher fullWidth align="left" />
            </div>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}
