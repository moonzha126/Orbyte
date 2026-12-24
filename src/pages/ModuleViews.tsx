import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  Calendar as CalendarIcon,
  Check,
  CheckSquare,
  Copy,
  FolderKanban,
  KeyRound,
  Layers,
  LogOut,
  MapPin,
  Megaphone,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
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
import { TaskDetailModal } from '../components/TaskDetailModal';
import { DocumentsModule } from '../components/DocumentsModule';
import { CalendarModule } from '../components/CalendarModule';
import { LOGIN_ROLE_LABELS, useFirebase } from '../context/FirebaseContext';
import { formatDayMonth, formatShortDate } from '../data/mockData';
import {
  createAnnouncement,
  createEvent,
  createProgram,
  createTask,
  deleteAnnouncement,
  deleteEvent,
  deleteProgram,
  getInitials,
  joinEventDivision,
  leaveEventDivision,
  loadEventCommittee,
  rotateInviteCode,
  updateAnnouncement,
  updateEvent,
  updateEventDivisions,
  updateEventStatus,
  updateMemberRole,
  updateOrganizationSettings,
  updateProgram,
  updateProgramStatus,
  updateUserProfile,
} from '../services/campusService';
import {
  isManagerRole,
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
  type ProgramStatus,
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
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <button
        type="button"
        aria-label="Close modal"
        onClick={onClose}
        className="absolute inset-0 bg-[#191720]/65 dark:bg-[#0b1020]/78 backdrop-blur-xs cursor-pointer"
      />
      <div className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[22px] border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] dark:bg-[#131b30]/96 text-[var(--text-primary)] shadow-[var(--shadow-card)]">
        <div className="retro-checker-bar h-2 w-full" aria-hidden="true" />
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
          <h2 className="font-display text-lg font-bold">{title}</h2>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="p-1.5 rounded-[8px] border border-[var(--border-default)] hover:border-[var(--border-strong)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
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
  onUpdateTask: (
    taskId: string,
    updates: { status?: TaskStatus; priority?: TaskPriority; description?: string; dueDate?: string },
  ) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
}) {
  const { user, profile } = useFirebase();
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
  const [newDue, setNewDue] = useState(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [newContextType, setNewContextType] = useState<TaskContextType>('organization');
  const [newContextName, setNewContextName] = useState(organization.name);
  const [newDivision, setNewDivision] = useState(divisions[0]?.name ?? 'General');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const todayIso = new Date().toISOString().slice(0, 10);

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
      setError('Task title must be at least 2 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const picMember = members.find((m) => m.id === (newPicUid || user.uid));
      const picUid = picMember?.id ?? user.uid;
      const picName = picMember?.fullName ?? profile.fullName;
      const picInitials = picMember?.initials ?? profile.initials;
      const created = await createTask(organization.id, user, {
        title: newTitle,
        description: newDesc,
        picUid,
        picName,
        picInitials,
        priority: newPriority,
        status: newStatus,
        dueDate: newDue,
        contextType: newContextType,
        contextName: newContextName || organization.name,
        divisionName: newDivision || 'General',
      });
      onTasksChange([...tasks, created].sort((a, b) => a.dueDate.localeCompare(b.dueDate)));
      setCreateOpen(false);
      setNewTitle('');
      setNewDesc('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create task.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageContainer
      meta={`${organization.name} · Work Tracking`}
      title="My Tasks"
      description="Create, assign, and track deliverables across your organization, programs, and events."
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
          New Task
        </Button>
      }
    >
      <Card variant="default" padding="none">
        <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] p-5 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Task scope"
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
                All Org Tasks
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
                Assigned to Me
              </button>
            </div>

            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as TaskStatus | 'all')}
              options={[
                { value: 'all', label: 'All statuses' },
                { value: 'todo', label: 'To Do' },
                { value: 'in_progress', label: 'In Progress' },
                { value: 'in_review', label: 'In Review' },
                { value: 'done', label: 'Done' },
              ]}
              className="h-9 text-xs"
            />

            <Select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | 'all')}
              options={[
                { value: 'all', label: 'All priorities' },
                { value: 'high', label: 'High priority' },
                { value: 'medium', label: 'Medium priority' },
                { value: 'low', label: 'Low priority' },
              ]}
              className="h-9 text-xs"
            />
          </div>

          <SearchInput
            containerClassName="w-full md:w-56"
            placeholder="Filter by title or context..."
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
                          Overdue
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
                    <TableHeaderCell>Task</TableHeaderCell>
                    <TableHeaderCell>Context</TableHeaderCell>
                    <TableHeaderCell>PIC</TableHeaderCell>
                    <TableHeaderCell>Priority</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell className="text-right">Due Date</TableHeaderCell>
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
                                Overdue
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
              title={tasks.length === 0 ? 'No tasks yet' : 'No tasks match these filters'}
              description={
                tasks.length === 0
                  ? 'Create your first task and assign a team member.'
                  : 'Reset filters to view tasks for this organization.'
              }
              actionLabel={tasks.length === 0 ? 'Create Task' : 'Show All Org Tasks'}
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
        <SimpleModal title="Create New Task" onClose={() => setCreateOpen(false)}>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            {error ? (
              <div role="alert" className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]">
                {error}
              </div>
            ) : null}
            <Input
              label="Task Title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Upload sponsor deck to Drive"
            />
            <Textarea
              label="Description"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Clear deliverable details..."
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label="Primary PIC"
                value={newPicUid}
                onChange={(e) => setNewPicUid(e.target.value)}
                options={
                  members.length > 0
                    ? members.map((m) => ({ value: m.id, label: m.fullName }))
                    : [{ value: user?.uid ?? '', label: profile?.fullName ?? 'Me' }]
                }
              />
              <Input
                label="Due Date"
                type="date"
                value={newDue}
                onChange={(e) => setNewDue(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label="Priority"
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                options={[
                  { value: 'low', label: 'Low' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'high', label: 'High' },
                ]}
              />
              <Select
                label="Initial Status"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as TaskStatus)}
                options={[
                  { value: 'todo', label: 'To Do' },
                  { value: 'in_progress', label: 'In Progress' },
                  { value: 'in_review', label: 'In Review' },
                ]}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label="Context Type"
                value={newContextType}
                onChange={(e) => {
                  const next = e.target.value as TaskContextType;
                  setNewContextType(next);
                  if (next === 'organization') setNewContextName(organization.name);
                  if (next === 'program') setNewContextName(programs[0]?.name ?? organization.name);
                  if (next === 'event') setNewContextName(events[0]?.name ?? organization.name);
                }}
                options={[
                  { value: 'organization', label: 'Organization' },
                  { value: 'program', label: 'Program' },
                  { value: 'event', label: 'Event' },
                ]}
              />
              {divisions.length > 0 ? (
                <Select
                  label="Division"
                  value={newDivision}
                  onChange={(e) => setNewDivision(e.target.value)}
                  options={[
                    ...divisions.map((d) => ({ value: d.name, label: d.name })),
                    { value: 'General', label: 'General' },
                  ]}
                />
              ) : (
                <Input
                  label="Division"
                  value={newDivision}
                  onChange={(e) => setNewDivision(e.target.value)}
                />
              )}
            </div>
            {newContextType === 'program' ? (
              <Select
                label="Linked Program"
                value={newContextName}
                onChange={(e) => setNewContextName(e.target.value)}
                options={
                  programs.length > 0
                    ? programs.map((p) => ({ value: p.name, label: p.name }))
                    : [{ value: organization.name, label: `${organization.name} (no programs yet)` }]
                }
              />
            ) : newContextType === 'event' ? (
              <Select
                label="Linked Event"
                value={newContextName}
                onChange={(e) => setNewContextName(e.target.value)}
                options={
                  events.length > 0
                    ? events.map((ev) => ({ value: ev.name, label: ev.name }))
                    : [{ value: organization.name, label: `${organization.name} (no events yet)` }]
                }
              />
            ) : null}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={busy}>
                {busy ? 'Creating...' : 'Create Task'}
              </Button>
            </div>
          </form>
        </SimpleModal>
      ) : null}

      <TaskDetailModal
        task={selectedTask}
        canManage={isManagerRole(organization.currentUserRole)}
        currentUid={user?.uid}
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
  onOpenEvent,
  onProgramsChange,
}: {
  programs: Program[];
  events: CampusEvent[];
  tasks: TaskItem[];
  organization: Organization;
  onOpenEvent: (eventId: string) => void;
  onProgramsChange: (next: Program[]) => void;
}) {
  const { user, profile } = useFirebase();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [period, setPeriod] = useState(organization.period);
  const [picName, setPicName] = useState(profile?.fullName ?? '');
  const [status, setStatus] = useState<ProgramStatus>('planning');
  const [busy, setBusy] = useState(false);
  const [confirmDeleteProgram, setConfirmDeleteProgram] = useState<Program | null>(null);
  const [deletingProgram, setDeletingProgram] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProgramStatus>('all');
  const [inspectingProgram, setInspectingProgram] = useState<Program | null>(null);
  const [editingProgram, setEditingProgram] = useState<Program | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPeriod, setEditPeriod] = useState('');
  const [editPicName, setEditPicName] = useState('');
  const [editStatus, setEditStatus] = useState<ProgramStatus>('planning');
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const canManage = isManagerRole(organization.currentUserRole);
  const todayIso = new Date().toISOString().slice(0, 10);

  const programStats = useMemo(() => {
    const planning = programs.filter((p) => p.status === 'planning').length;
    const active = programs.filter((p) => p.status === 'active').length;
    const completed = programs.filter((p) => p.status === 'completed').length;
    const totalTasks = programs.reduce((sum, p) => sum + p.totalTasks, 0);
    const doneTasks = programs.reduce((sum, p) => sum + p.completedTasks, 0);
    const completionRate =
      totalTasks > 0
        ? Math.round((doneTasks / totalTasks) * 100)
        : programs.length > 0
        ? Math.round((completed / programs.length) * 100)
        : 0;
    return { total: programs.length, planning, active, completed, completionRate };
  }, [programs]);

  const filteredPrograms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return programs.filter((program) => {
      if (statusFilter !== 'all' && program.status !== statusFilter) return false;
      if (!q) return true;
      return (
        program.name.toLowerCase().includes(q) ||
        program.description.toLowerCase().includes(q) ||
        program.picName.toLowerCase().includes(q) ||
        program.period.toLowerCase().includes(q)
      );
    });
  }, [programs, search, statusFilter]);

  const openEditProgram = (prg: Program) => {
    setEditError(null);
    setEditingProgram(prg);
    setEditName(prg.name);
    setEditDescription(prg.description);
    setEditPeriod(prg.period);
    setEditPicName(prg.picName);
    setEditStatus(prg.status);
  };

  const handleUpdateProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProgram) return;
    if (editName.trim().length < 2) {
      setEditError('Program name must be at least 2 characters.');
      return;
    }
    setEditBusy(true);
    setEditError(null);
    try {
      const updates = {
        name: editName.trim(),
        description: editDescription.trim(),
        period: editPeriod.trim() || organization.period,
        picName: editPicName.trim() || profile?.fullName || editingProgram.picName,
        status: editStatus,
      };
      await updateProgram(organization.id, editingProgram.id, updates);
      onProgramsChange(
        programs.map((p) => (p.id === editingProgram.id ? { ...p, ...updates } : p)),
      );
      setEditingProgram(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to update program.');
    } finally {
      setEditBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    if (name.trim().length < 2) {
      setError('Program name must be at least 2 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await createProgram(organization.id, user, {
        name,
        description,
        period,
        picName: picName || profile.fullName,
        status,
      });
      onProgramsChange([created, ...programs]);
      setOpen(false);
      setName('');
      setDescription('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create program.');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (prg: Program, nextStatus: ProgramStatus) => {
    try {
      await updateProgramStatus(organization.id, prg.id, nextStatus);
      onProgramsChange(programs.map((p) => (p.id === prg.id ? { ...p, status: nextStatus } : p)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update status.');
    }
  };

  const handleDelete = async (prgId: string) => {
    setDeletingProgram(true);
    setError(null);
    try {
      await deleteProgram(organization.id, prgId);
      onProgramsChange(programs.filter((p) => p.id !== prgId));
      setConfirmDeleteProgram(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete program.');
    } finally {
      setDeletingProgram(false);
    }
  };

  return (
    <PageContainer
      meta={`${organization.name} · Work Programs`}
      title="Programs"
      description="Structured work programs linking division goals, tasks, and related campus events."
      action={
        <Button variant="accent" size="md" onClick={() => { setError(null); setOpen(true); }}>
          <Plus className="h-4 w-4" />
          New Program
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
            aria-label="Dismiss error"
            onClick={() => setError(null)}
            className="shrink-0 rounded-[6px] p-1 hover:bg-black/10 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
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
            className="space-y-0.5 !bg-none bg-gradient-to-br from-[#1b2142] via-[#22284e] to-[#2e2544] border-[#ffbd69]/45 text-[#f4f7ff] shadow-[0_14px_30px_-14px_rgba(19,27,48,0.45),inset_0_1px_0_rgba(255,226,138,0.22)]"
          >
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#ffe28a]/90">Planning</div>
            <div className="font-display text-2xl font-bold tabular-nums text-[#ffe28a] [text-shadow:0_0_12px_rgba(255,212,102,0.45)]">{programStats.planning}</div>
          </Card>
          <Card variant="violet" padding="sm" className="space-y-0.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Active</div>
            <div className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">{programStats.active}</div>
          </Card>
          <Card variant="mint" padding="sm" className="space-y-0.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Completion</div>
            <div className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">{programStats.completionRate}%</div>
          </Card>
        </div>
      ) : null}

      {programs.length > 0 ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search programs, PIC, or period..."
            aria-label="Search programs"
            containerClassName="flex-1"
          />
          <Select
            aria-label="Filter programs by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ProgramStatus)}
            className="sm:w-44"
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'planning', label: 'Planning' },
              { value: 'active', label: 'Active' },
              { value: 'completed', label: 'Completed' },
            ]}
          />
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {filteredPrograms.map((program) => {
          const canEdit = canManage || (program.createdBy === user?.uid && program.status !== 'completed');
          const canDelete = canManage || program.createdBy === user?.uid;
          const cardSurface =
            program.status === 'active'
              ? '!bg-none bg-gradient-to-br from-[#1c1f45] via-[#282257] to-[#1a2c4f] border-[#9b7bff]/50 shadow-[0_20px_42px_-20px_rgba(28,31,69,0.58),inset_0_1px_0_rgba(255,226,138,0.18)]'
              : program.status === 'completed'
              ? '!bg-none bg-gradient-to-br from-[#122b3e] via-[#153048] to-[#1b2542] border-[#43e6d1]/45 shadow-[0_20px_42px_-20px_rgba(18,43,62,0.56),inset_0_1px_0_rgba(255,226,138,0.16)]'
              : '!bg-none bg-gradient-to-br from-[#1b2142] via-[#22284e] to-[#2e2544] border-[#ffbd69]/45 shadow-[0_20px_42px_-20px_rgba(27,33,66,0.58),inset_0_1px_0_rgba(255,226,138,0.22)]';
          const barTone =
            program.status === 'active'
              ? 'violet'
              : program.status === 'completed'
              ? 'mint'
              : 'yellow';
          return (
            <Card
              key={program.id}
              variant="default"
              padding="md"
              className={`flex flex-col justify-between gap-5 [--text-primary:#f4f7ff] [--text-secondary:#dbe5ff] [--text-muted:#b9c8ea] [--border-subtle:rgba(255,255,255,0.16)] [--border-default:rgba(255,255,255,0.22)] ${cardSurface}`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <ProgramStatusBadge status={program.status} />
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs text-[#ffe28a]/90 tabular-nums">
                      {program.period}
                    </span>
                    {canEdit ? (
                      <button
                        type="button"
                        aria-label={`Edit ${program.name}`}
                        onClick={() => openEditProgram(program)}
                        className="p-1 rounded-[6px] text-[#dce5ff]/80 hover:text-[#ffe28a] hover:bg-white/10 cursor-pointer transition-colors"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                    {canDelete ? (
                      <button
                        type="button"
                        aria-label={`Delete ${program.name}`}
                        onClick={() => {
                          setError(null);
                          setConfirmDeleteProgram(program);
                        }}
                        className="p-1 rounded-[6px] text-[#dce5ff]/80 hover:text-[#ff9fb2] hover:bg-white/10 cursor-pointer transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-display text-xl sm:text-[22px] font-bold leading-tight tracking-[-0.02em] text-[#ffe28a] [text-shadow:0_0_12px_rgba(255,212,102,0.42)]">
                    {program.name}
                  </h2>
                  <p className="text-sm leading-relaxed text-[#e3ebff]/92">
                    {program.description}
                  </p>
                </div>
              </div>

              <div className="space-y-3 border-t border-white/15 pt-4">
                <ProgressBar
                  label="Task Completion"
                  value={program.completedTasks}
                  max={Math.max(1, program.totalTasks)}
                  tone={barTone}
                />
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[#ffe28a]/85">
                  <span className="truncate">PIC: {program.picName}</span>
                  <span className="tabular-nums shrink-0">{program.linkedEventCount} events</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="flex-1 h-8 text-xs !bg-white/14 !border-white/25 !text-[#f4f7ff] hover:!bg-white/22"
                    onClick={() => setInspectingProgram(program)}
                  >
                    View Details
                  </Button>
                  {canEdit ? (
                    <Select
                      aria-label={`Update status for ${program.name}`}
                      value={program.status}
                      onChange={(e) => void handleStatusChange(program, e.target.value as ProgramStatus)}
                      className="h-8 text-xs !bg-[#111933]/85 !border-white/25 !text-[#f4f7ff]"
                      options={[
                        { value: 'planning', label: 'Planning' },
                        { value: 'active', label: 'Active' },
                        { value: 'completed', label: 'Completed' },
                      ]}
                    />
                  ) : null}
                </div>
              </div>
            </Card>
          );
        })}

        {programs.length === 0 ? (
          <div className="md:col-span-2 lg:col-span-3">
            <EmptyState
              icon={<FolderKanban className="h-5 w-5" />}
              title="No programs yet"
              description="Create your first work program to organize events and tasks."
              actionLabel="New Program"
              onAction={() => setOpen(true)}
            />
          </div>
        ) : filteredPrograms.length === 0 ? (
          <div className="md:col-span-2 lg:col-span-3">
            <EmptyState
              icon={<FolderKanban className="h-5 w-5" />}
              title="No matching programs"
              description="Try adjusting your search or status filter."
              actionLabel="Reset Filters"
              onAction={() => {
                setSearch('');
                setStatusFilter('all');
              }}
            />
          </div>
        ) : null}
      </div>

      {open ? (
        <SimpleModal title="Create Work Program" onClose={() => setOpen(false)}>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            {error ? (
              <div role="alert" className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]">
                {error}
              </div>
            ) : null}
            <Input label="Program Name" value={name} onChange={(e) => setName(e.target.value)} />
            <Textarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label="Period" value={period} onChange={(e) => setPeriod(e.target.value)} />
              <Input label="PIC Name" value={picName} onChange={(e) => setPicName(e.target.value)} />
            </div>
            <Select
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ProgramStatus)}
              options={[
                { value: 'planning', label: 'Planning' },
                { value: 'active', label: 'Active' },
                { value: 'completed', label: 'Completed' },
              ]}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" size="sm" disabled={busy}>
                {busy ? 'Saving...' : 'Create Program'}
              </Button>
            </div>
          </form>
        </SimpleModal>
      ) : null}

      {editingProgram ? (
        <SimpleModal title="Edit Work Program" onClose={() => { if (!editBusy) setEditingProgram(null); }}>
          <form onSubmit={(e) => void handleUpdateProgram(e)} className="space-y-4">
            {editError ? (
              <div role="alert" className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]">
                {editError}
              </div>
            ) : null}
            <Input label="Program Name" value={editName} onChange={(e) => setEditName(e.target.value)} />
            <Textarea label="Description" value={editDescription} onChange={(e) => setEditDescription(e.target.value)} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label="Period" value={editPeriod} onChange={(e) => setEditPeriod(e.target.value)} />
              <Input label="PIC Name" value={editPicName} onChange={(e) => setEditPicName(e.target.value)} />
            </div>
            <Select
              label="Status"
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as ProgramStatus)}
              options={[
                { value: 'planning', label: 'Planning' },
                { value: 'active', label: 'Active' },
                { value: 'completed', label: 'Completed' },
              ]}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" disabled={editBusy} onClick={() => setEditingProgram(null)}>Cancel</Button>
              <Button type="submit" variant="primary" size="sm" disabled={editBusy}>
                {editBusy ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </SimpleModal>
      ) : null}

      {inspectingProgram ? (() => {
        const linkedEvents = events.filter((e) => e.programId === inspectingProgram.id);
        const linkedTasks = tasks.filter(
          (t) =>
            (t.contextType === 'program' && t.contextName === inspectingProgram.name) ||
            (t.contextType === 'event' && linkedEvents.some((ev) => ev.name === t.contextName)),
        );
        const doneCount = linkedTasks.filter((t) => t.status === 'done').length;
        return (
          <SimpleModal
            title={inspectingProgram.name}
            onClose={() => setInspectingProgram(null)}
          >
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <ProgramStatusBadge status={inspectingProgram.status} />
                  <span className="font-mono text-xs text-[var(--text-muted)]">
                    {inspectingProgram.period} · PIC: {inspectingProgram.picName}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  {inspectingProgram.description || 'No description added yet.'}
                </p>
                <ProgressBar
                  label="Overall Progress"
                  value={doneCount}
                  max={Math.max(1, linkedTasks.length)}
                  tone={inspectingProgram.status === 'completed' ? 'mint' : 'violet'}
                />
              </div>

              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  Linked Events ({linkedEvents.length})
                </h3>
                {linkedEvents.length > 0 ? (
                  <div className="space-y-2">
                    {linkedEvents.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => {
                          setInspectingProgram(null);
                          onOpenEvent(ev.id);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-[12px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)]/60 px-3.5 py-2.5 text-left transition-colors hover:border-[var(--border-strong)] cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                            {ev.name}
                          </div>
                          <div className="font-mono text-[11px] text-[var(--text-muted)]">
                            {formatShortDate(ev.date)} · {ev.location}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <EventStatusBadge status={ev.status} />
                          <ArrowUpRight className="h-4 w-4 text-[var(--text-muted)]" />
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">
                    No events linked yet. Link events from the Events module.
                  </p>
                )}
              </div>

              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  Related Tasks ({linkedTasks.length})
                </h3>
                {linkedTasks.length > 0 ? (
                  <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                    {linkedTasks.map((t) => {
                      const overdue = t.status !== 'done' && Boolean(t.dueDate) && t.dueDate < todayIso;
                      return (
                        <div
                          key={t.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border-subtle)] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium text-[var(--text-primary)]">{t.title}</div>
                            <div className="font-mono text-[10px] text-[var(--text-muted)]">
                              {t.picName} · {t.contextName}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {overdue ? (
                              <Badge tone="pink">Overdue</Badge>
                            ) : null}
                            <TaskStatusBadge status={t.status} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">
                    No tasks linked to this program or its events yet.
                  </p>
                )}
              </div>
            </div>
          </SimpleModal>
        );
      })() : null}

      <ConfirmDialog
        open={Boolean(confirmDeleteProgram)}
        title="Delete Work Program?"
        description={
          confirmDeleteProgram
            ? `"${confirmDeleteProgram.name}" will be permanently deleted. Linked events will remain standalone.`
            : ''
        }
        confirmLabel="Delete Program"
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
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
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
        (evt.programName ?? 'standalone event').toLowerCase().includes(q) ||
        evt.eventLeaderName.toLowerCase().includes(q)
      );
    });
  }, [events, search, statusFilter]);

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
      setDivError('Nama divisi minimal 2 karakter.');
      return;
    }
    const parsedCount = Math.max(0, Math.min(5000, Math.round(Number(divMemberCount) || 0)));
    const cleanCoord = divCoordinator.trim() || 'TBD';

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
      setDivError(err instanceof Error ? err.message : 'Gagal menyimpan divisi event.');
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
      setDivError(err instanceof Error ? err.message : 'Gagal menghapus divisi event.');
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
    } catch (err) {
      setDivError(err instanceof Error ? err.message : 'Gagal bergabung ke divisi event.');
    } finally {
      setJoiningDivId(null);
    }
  };

  const handleLeaveEventDivision = async (evt: CampusEvent) => {
    if (!user) return;
    setJoiningDivId('__leave__');
    setDivError(null);
    try {
      await leaveEventDivision(organization.id, evt.id, user.uid);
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
    } catch (err) {
      setDivError(err instanceof Error ? err.message : 'Gagal keluar dari divisi event.');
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
      setEditError('Enter both event name and venue location.');
      return;
    }
    if (editEndDate && editEndDate < editDate) {
      setEditError('End date must be on or after the start date.');
      return;
    }
    setEditBusy(true);
    setEditError(null);
    try {
      const linked = canManage ? programs.find((p) => p.id === editProgramId) : undefined;
      await updateEvent(organization.id, editingEvent.id, {
        name: editName.trim(),
        description: editDescription.trim() || 'Campus event workspace.',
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
                  description: editDescription.trim() || 'Campus event workspace.',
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
      setEditingEvent(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to update event.');
    } finally {
      setEditBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    if (name.trim().length < 2 || !location.trim()) {
      setError('Enter both event name and venue location.');
      return;
    }
    if (endDate && endDate < date) {
      setError('End date must be on or after the start date.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const linked = programs.find((p) => p.id === programId);
      const created = await createEvent(organization.id, user, {
        name,
        description: description || 'Campus event workspace.',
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
      setOpen(false);
      setName('');
      setDescription('');
      setEndDate('');
      setLocation('');
      setProgramId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create event.');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (evt: CampusEvent, nextStatus: EventStatus) => {
    try {
      await updateEventStatus(organization.id, evt.id, nextStatus);
      onEventsChange(events.map((e) => (e.id === evt.id ? { ...e, status: nextStatus } : e)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update event status.');
    }
  };

  const handleDelete = async (evtId: string) => {
    try {
      await deleteEvent(organization.id, evtId);
      onEventsChange(events.filter((e) => e.id !== evtId));
      setConfirmDeleteId(null);
      if (selectedEventId === evtId) onSelectEvent(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete event.');
    }
  };

  const editEventModal = editingEvent ? (
    <SimpleModal title="Edit Event" onClose={() => { if (!editBusy) setEditingEvent(null); }}>
      <form onSubmit={(e) => void handleUpdateEvent(e)} className="space-y-4">
        {editError ? (
          <div role="alert" className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]">
            {editError}
          </div>
        ) : null}
        <Input label="Event Name" value={editName} onChange={(e) => setEditName(e.target.value)} />
        <Textarea label="Description" value={editDescription} onChange={(e) => setEditDescription(e.target.value)} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label="Start Date" type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} />
          <Input label="End Date (optional)" type="date" value={editEndDate} onChange={(e) => setEditEndDate(e.target.value)} />
        </div>
        <Input label="Location" value={editLocation} onChange={(e) => setEditLocation(e.target.value)} placeholder="Hall or Room" />
        <div className={`grid grid-cols-1 gap-3 ${canManage ? 'sm:grid-cols-2' : ''}`}>
          {canManage ? (
            <Select
              label="Linked Program"
              value={editProgramId}
              onChange={(e) => setEditProgramId(e.target.value)}
              options={[
                { value: '', label: 'Standalone (no program)' },
                ...programs.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
          ) : null}
          <Select
            label="Status"
            value={editStatus}
            onChange={(e) => setEditStatus(e.target.value as EventStatus)}
            options={[
              { value: 'upcoming', label: 'Upcoming' },
              { value: 'preparation', label: 'Preparation' },
              { value: 'live', label: 'Live' },
              { value: 'completed', label: 'Completed' },
            ]}
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" size="sm" disabled={editBusy} onClick={() => setEditingEvent(null)}>Cancel</Button>
          <Button type="submit" variant="primary" size="sm" disabled={editBusy}>
            {editBusy ? 'Saving...' : 'Save Changes'}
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
        meta={`${organization.name} · Event Workspace`}
        title={activeEvent.name}
        description={activeEvent.description}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {canEdit ? (
              <Select
                aria-label="Event status"
                value={activeEvent.status}
                onChange={(e) => void handleStatusChange(activeEvent, e.target.value as EventStatus)}
                className="h-9 text-xs"
                options={[
                  { value: 'upcoming', label: 'Upcoming' },
                  { value: 'preparation', label: 'Preparation' },
                  { value: 'live', label: 'Live' },
                  { value: 'completed', label: 'Completed' },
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
                Edit Event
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
              All Events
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
              aria-label="Dismiss error"
              onClick={() => setError(null)}
              className="shrink-0 rounded-[6px] p-1 hover:bg-black/10 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {/* Boxes 1–3: Asymmetric Bento Grid matching mobile reference */}
        <div className="grid grid-cols-12 gap-3 sm:gap-4">
          {/* Box 1: Left tall card spanning 2 rows — Access Layer + Date & Venue */}
          <Card
            variant="hero"
            padding="none"
            className="col-span-7 row-span-2 lg:col-span-8 flex flex-col justify-between p-3.5 sm:p-5 min-w-0"
          >
            <div className="space-y-1 sm:space-y-1.5">
              <div className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.08em] text-[var(--bg-hero-muted)]">
                Access Layer
              </div>
              <div className="font-display text-[15px] sm:text-xl font-bold leading-snug text-[var(--bg-hero-foreground)] break-words">
                Event: {activeEvent.currentUserEventRole ?? 'Committee'}
              </div>
              <p className="font-mono text-[11px] text-[var(--bg-hero-muted)] leading-snug break-words">
                Org Role: {organization.currentUserRole}
              </p>
            </div>

            <div className="my-3 sm:my-4 border-t border-white/15" />

            <div className="space-y-1 sm:space-y-1.5">
              <div className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.08em] text-[var(--bg-hero-muted)]">
                Date &amp; Venue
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
            className="col-span-5 lg:col-span-4 flex flex-col justify-between gap-2 p-3.5 sm:p-4 min-w-0"
          >
            <div className="space-y-1.5">
              <div className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                Readiness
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
                {activeEvent.completedTasks}/{activeEvent.totalTasks} tasks done
              </div>
            </div>
          </Card>

          {/* Box 3: Bottom-right compact card — Committee & Divisions snapshot */}
          <Card
            variant="mint"
            padding="none"
            className="col-span-5 lg:col-span-4 flex flex-col justify-between gap-2 p-3.5 sm:p-4 min-w-0"
          >
            <div className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Committee
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="min-w-0">
                <div className="font-display text-lg sm:text-2xl font-bold leading-none tabular-nums text-[var(--text-primary)]">
                  {activeEvent.committeeMembers.length}
                </div>
                <div className="mt-1 flex items-center gap-1 text-[10px] sm:text-[11px] text-[var(--text-secondary)]">
                  <Users className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">Members</span>
                </div>
              </div>
              <div className="min-w-0 border-l border-[var(--border-subtle)] pl-2">
                <div className="font-display text-lg sm:text-2xl font-bold leading-none tabular-nums text-[var(--text-primary)]">
                  {eventDivisions.length}
                </div>
                <div className="mt-1 flex items-center gap-1 text-[10px] sm:text-[11px] text-[var(--text-secondary)]">
                  <Layers className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">Divisi</span>
                </div>
              </div>
            </div>
          </Card>

          {/* Box 4: Full-width middle card — Leader & Program + Add/Edit Event Divisions */}
          <Card variant="blue" padding="none" className="col-span-12 p-4 sm:p-5 space-y-4 min-w-0">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1 min-w-0">
                <div className="font-display text-xs sm:text-[13px] font-semibold text-[var(--text-secondary)]">
                  Leader &amp; Program
                </div>
                <div className="font-display text-xl sm:text-2xl font-bold leading-tight text-[var(--text-primary)] break-words">
                  {activeEvent.eventLeaderName}
                </div>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  {activeEvent.programName ? `Program: ${activeEvent.programName}` : 'Standalone event'}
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
                  Tambah Divisi
                </Button>
              ) : null}
            </div>

            {/* Subtle orbital milestone timeline */}
            {(() => {
              const stages: { id: EventStatus; label: string; dot: string; glow: string }[] = [
                {
                  id: 'upcoming',
                  label: 'Upcoming',
                  dot: 'bg-[#45b8ff]',
                  glow: 'shadow-[0_0_10px_rgba(69,184,255,0.65)]',
                },
                {
                  id: 'preparation',
                  label: 'Prep',
                  dot: 'bg-[#ffbd69]',
                  glow: 'shadow-[0_0_10px_rgba(255,189,105,0.65)]',
                },
                {
                  id: 'live',
                  label: 'Live',
                  dot: 'bg-[#ff718a]',
                  glow: 'shadow-[0_0_10px_rgba(255,113,138,0.65)]',
                },
                {
                  id: 'completed',
                  label: 'Done',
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
                <div className="border-t border-[var(--border-subtle)] pt-3.5" aria-label="Event milestone progress">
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
                    Divisi Event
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
                      {editingDivId ? 'Edit Divisi Event' : 'Tambah Divisi Baru'}
                    </span>
                    <button
                      type="button"
                      onClick={resetDivisionForm}
                      aria-label="Tutup form divisi"
                      className="rounded-[8px] p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Input
                      label="Nama Divisi"
                      value={divName}
                      onChange={(e) => setDivName(e.target.value)}
                      placeholder="mis. Acara, Humas, Logistik"
                    />
                    <Input
                      label="Koordinator"
                      value={divCoordinator}
                      onChange={(e) => setDivCoordinator(e.target.value)}
                      placeholder="Nama koordinator"
                    />
                    <Input
                      label="Jumlah Anggota"
                      type="number"
                      min={0}
                      max={5000}
                      value={divMemberCount}
                      onChange={(e) => setDivMemberCount(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    <Button type="button" variant="outline" size="sm" onClick={resetDivisionForm}>
                      Batal
                    </Button>
                    <Button type="submit" variant="primary" size="sm" disabled={divBusy}>
                      {divBusy ? 'Menyimpan...' : editingDivId ? 'Simpan Perubahan' : 'Simpan Divisi'}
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
                                  Tergabung
                                </Badge>
                              ) : null}
                            </div>
                            <div className="truncate text-xs text-[var(--text-secondary)]">
                              Koor: {division.coordinatorName}
                            </div>
                            <div className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                              {joinedInDiv.length > 0
                                ? `${joinedInDiv.length} terdaftar · ${Math.max(division.memberCount, joinedInDiv.length)} anggota`
                                : `${division.memberCount} anggota`}
                            </div>
                          </div>
                          {canEditDivisions ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditDivision(division)}
                                aria-label={`Edit divisi ${division.name}`}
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
                                aria-label={`Hapus divisi ${division.name}`}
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
                                {joiningDivId === '__leave__' ? 'Memproses...' : 'Keluar'}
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
                                  ? 'Bergabung...'
                                  : myEntry
                                  ? 'Pindah ke Divisi Ini'
                                  : 'Gabung Divisi'}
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
                  <span>
                    Belum ada divisi kepanitiaan untuk event ini.
                  </span>
                  {canEditDivisions ? (
                    <button
                      type="button"
                      onClick={openAddDivision}
                      className="self-start font-semibold text-[var(--brand-primary)] hover:underline cursor-pointer sm:self-auto"
                    >
                      + Tambah divisi pertama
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
                  Committee Members
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  {committeeLoading
                    ? 'Memuat daftar panitia terdaftar...'
                    : committeeList.length > 0
                    ? `${committeeList.length} anggota sudah bergabung ke divisi kepanitiaan event ini.`
                    : 'Belum ada yang memilih divisi. Pilih "Gabung Divisi" di atas untuk terdaftar sebagai panitia.'}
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
                      Cancel
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      className="bg-[var(--status-high-text)] border-[var(--status-high-text)] text-white hover:opacity-90"
                      onClick={() => void handleDelete(activeEvent.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Confirm Delete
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
                    <span className="text-[var(--status-high-text)]">Delete Event</span>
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
                      orgRole: c.uid === activeEvent.eventLeaderUid ? 'Event Leader' : 'Registered',
                    }))
                  : activeEvent.committeeMembers;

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
                              {member.eventRole}
                            </Badge>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
                            <span className="text-[var(--text-secondary)]">
                              Divisi: <strong className="font-medium text-[var(--text-primary)]">{member.eventDivision}</strong>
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
                          <TableHeaderCell>Member</TableHeaderCell>
                          <TableHeaderCell>Division</TableHeaderCell>
                          <TableHeaderCell>Event Role</TableHeaderCell>
                          <TableHeaderCell>{committeeList.length > 0 ? 'Status' : 'Org Role'}</TableHeaderCell>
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
                                {member.eventRole}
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
          title="Hapus Divisi Event?"
          description={
            confirmDeleteDivision
              ? `Divisi "${confirmDeleteDivision.name}" akan dihapus dari ${activeEvent.name}.`
              : ''
          }
          confirmLabel="Hapus Divisi"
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
      meta={`${organization.name} · Event Workspaces`}
      title="Events"
      description="Create standalone events or link them to a work program."
      action={
        <Button variant="accent" size="md" onClick={() => { setError(null); setOpen(true); }}>
          <Plus className="h-4 w-4" />
          New Event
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
            aria-label="Dismiss error"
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
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Upcoming</div>
            <div className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              {events.filter((e) => e.status === 'upcoming').length}
            </div>
          </Card>
          <Card variant="yellow" padding="sm" className="space-y-0.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#25232b]/70 dark:text-[#ffbd69]">Prep / Live</div>
            <div className="font-display text-2xl font-bold tabular-nums text-[#25232b] dark:text-[#f1f4ff]">
              {events.filter((e) => e.status === 'preparation' || e.status === 'live').length}
            </div>
          </Card>
          <Card variant="mint" padding="sm" className="space-y-0.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Completed</div>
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
            placeholder="Search events, venue, program, or leader..."
            aria-label="Search events"
            containerClassName="flex-1"
          />
          <Select
            aria-label="Filter events by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | EventStatus)}
            className="sm:w-44"
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'upcoming', label: 'Upcoming' },
              { value: 'preparation', label: 'Preparation' },
              { value: 'live', label: 'Live' },
              { value: 'completed', label: 'Completed' },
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
                      ? 'border-[#25232b]/25 bg-[#fffdf8]/85 text-[#25232b] dark:border-[#ffbd69]/35 dark:bg-[#19243c] dark:text-[#ffbd69]'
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
                      <span className={`font-mono text-xs ${idx === 0 ? 'text-[#25232b]/75 dark:text-[#aab6d1]' : 'text-[var(--text-muted)]'}`}>
                        {evt.programName ?? 'Standalone event'}
                      </span>
                    </div>
                    {canEditCard ? (
                      <button
                        type="button"
                        aria-label={`Edit ${evt.name}`}
                        onClick={() => openEditEvent(evt)}
                        className={`p-1 rounded-[6px] cursor-pointer ${
                          idx === 0
                            ? 'text-[#25232b]/70 hover:text-[#25232b] dark:text-[#aab6d1] dark:hover:text-[#f1f4ff]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                  <h2 className={`font-display text-xl sm:text-2xl font-bold tracking-[-0.02em] ${idx === 0 ? 'text-[#25232b] dark:text-[#f1f4ff]' : 'text-[var(--text-primary)]'}`}>{evt.name}</h2>
                  <p className={`text-sm leading-relaxed ${idx === 0 ? 'text-[#25232b]/85 dark:text-[#aab6d1]' : 'text-[var(--text-secondary)]'}`}>{evt.description}</p>
                </div>
              </div>

              <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
                <ProgressBar
                  label="Event Readiness"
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
                      Leader: {evt.eventLeaderName}
                      {evt.endDate && evt.endDate !== evt.date ? ` · Until ${formatShortDate(evt.endDate)}` : ''}
                    </div>
                  </div>
                  <Button variant="primary" size="sm" onClick={() => onSelectEvent(evt.id)}>
                    Open Workspace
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
              title="No events scheduled"
              description="Add your next campus workshop, meeting, or festival."
              actionLabel="New Event"
              onAction={() => setOpen(true)}
            />
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="md:col-span-2">
            <EmptyState
              icon={<CalendarIcon className="h-5 w-5" />}
              title="No matching events"
              description="Try adjusting your search or status filter."
              actionLabel="Reset Filters"
              onAction={() => {
                setSearch('');
                setStatusFilter('all');
              }}
            />
          </div>
        ) : null}
      </div>

      {open ? (
        <SimpleModal title="Create Event" onClose={() => setOpen(false)}>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            {error ? (
              <div role="alert" className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]">
                {error}
              </div>
            ) : null}
            <Input label="Event Name" value={name} onChange={(e) => setName(e.target.value)} />
            <Textarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label="Start Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <Input label="End Date (optional)" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            <Input label="Location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Hall or Room" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label="Linked Program"
                value={programId}
                onChange={(e) => setProgramId(e.target.value)}
                options={[
                  { value: '', label: 'Standalone (no program)' },
                  ...programs.map((p) => ({ value: p.id, label: p.name })),
                ]}
              />
              <Select
                label="Status"
                value={status}
                onChange={(e) => setStatus(e.target.value as EventStatus)}
                options={[
                  { value: 'upcoming', label: 'Upcoming' },
                  { value: 'preparation', label: 'Preparation' },
                  { value: 'live', label: 'Live' },
                ]}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" size="sm" disabled={busy}>
                {busy ? 'Creating...' : 'Create Event'}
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
  organization,
  currentUid,
  onOpenEvent,
  onUpdateTask,
  onDeleteTask,
}: {
  events: CampusEvent[];
  tasks: TaskItem[];
  organization: Organization;
  currentUid?: string;
  onOpenEvent: (eventId: string) => void;
  onUpdateTask?: (
    taskId: string,
    updates: { status?: TaskStatus; priority?: TaskPriority; description?: string; dueDate?: string },
  ) => Promise<void>;
  onDeleteTask?: (taskId: string) => Promise<void>;
}) {
  return (
    <PageContainer
      meta={`${organization.name} · Derived Schedule`}
      title="Calendar"
      description="Monthly calendar, weekly timetable, and daily agenda showing color-coded events and task deadlines."
    >
      <CalendarModule
        events={events}
        tasks={tasks}
        organization={organization}
        currentUid={currentUid}
        onOpenEvent={onOpenEvent}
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
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [audience, setAudience] = useState('All Members');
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
      setError('Enter both title and announcement message.');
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
      setOpen(false);
      setTitle('');
      setSummary('');
      setPinned(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to post announcement.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNotice) return;
    if (editTitle.trim().length < 2 || editSummary.trim().length < 2) {
      setEditError('Enter both title and announcement message.');
      return;
    }
    setEditBusy(true);
    setEditError(null);
    try {
      const updates = {
        title: editTitle.trim(),
        summary: editSummary.trim(),
        audience: editAudience.trim() || 'All Members',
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
      setEditError(err instanceof Error ? err.message : 'Unable to update announcement.');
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
      setError(err instanceof Error ? err.message : 'Unable to update pinned status.');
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
      setError(err instanceof Error ? err.message : 'Unable to delete announcement.');
    } finally {
      setDeletingNotice(false);
    }
  };

  return (
    <PageContainer
      meta={`${organization.name} · Official Notices`}
      title="Announcements"
      description="Share official updates and pin important notices for every organization member."
      action={
        <Button variant="accent" size="md" onClick={() => { setError(null); setOpen(true); }}>
          <Plus className="h-4 w-4" />
          New Notice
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
            aria-label="Dismiss error"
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
            placeholder="Search notices, audience, or author..."
            aria-label="Search announcements"
            containerClassName="flex-1"
          />
          <Select
            aria-label="Filter announcements"
            value={filterPinned}
            onChange={(e) => setFilterPinned(e.target.value as 'all' | 'pinned')}
            className="sm:w-44"
            options={[
              { value: 'all', label: 'All Notices' },
              { value: 'pinned', label: 'Pinned Only' },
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
                    <Badge tone="pink" icon={<Megaphone className="h-3 w-3" />}>Pinned</Badge>
                  ) : null}
                  <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                    {formatShortDate(item.publishedAt)} · {item.authorName} ({item.authorRole}) · {item.audience}
                  </span>
                </div>
                {canManageItem ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={togglingPinId === item.id}
                      aria-label={item.pinned ? `Unpin ${item.title}` : `Pin ${item.title}`}
                      title={item.pinned ? 'Unpin notice' : 'Pin notice'}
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
                      aria-label={`Edit ${item.title}`}
                      onClick={() => openEditNotice(item)}
                      className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${item.title}`}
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
            title="No announcements yet"
            description="Post a notice so everyone sees important updates after signing in."
            actionLabel="Post Notice"
            onAction={() => setOpen(true)}
          />
        ) : filteredAnnouncements.length === 0 ? (
          <EmptyState
            icon={<Megaphone className="h-5 w-5" />}
            title="No matching announcements"
            description="Try adjusting your search or filter."
            actionLabel="Reset Filters"
            onAction={() => {
              setSearch('');
              setFilterPinned('all');
            }}
          />
        ) : null}
      </div>

      {open ? (
        <SimpleModal title="Post Announcement" onClose={() => setOpen(false)}>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            {error ? (
              <div role="alert" className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]">
                {error}
              </div>
            ) : null}
            <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <Textarea label="Message" value={summary} onChange={(e) => setSummary(e.target.value)} />
            <Input label="Audience" value={audience} onChange={(e) => setAudience(e.target.value)} />
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
              <span>Pin to top of announcements</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" size="sm" disabled={busy}>
                {busy ? 'Posting...' : 'Publish'}
              </Button>
            </div>
          </form>
        </SimpleModal>
      ) : null}

      {editingNotice ? (
        <SimpleModal title="Edit Announcement" onClose={() => { if (!editBusy) setEditingNotice(null); }}>
          <form onSubmit={(e) => void handleUpdateNotice(e)} className="space-y-4">
            {editError ? (
              <div role="alert" className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3 py-2 text-xs text-[var(--status-high-text)]">
                {editError}
              </div>
            ) : null}
            <Input label="Title" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
            <Textarea label="Message" value={editSummary} onChange={(e) => setEditSummary(e.target.value)} />
            <Input label="Audience" value={editAudience} onChange={(e) => setEditAudience(e.target.value)} />
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={editPinned} onChange={(e) => setEditPinned(e.target.checked)} />
              <span>Pin to top of announcements</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" disabled={editBusy} onClick={() => setEditingNotice(null)}>Cancel</Button>
              <Button type="submit" variant="primary" size="sm" disabled={editBusy}>
                {editBusy ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </SimpleModal>
      ) : null}

      <ConfirmDialog
        open={Boolean(confirmDeleteNotice)}
        title="Delete Announcement?"
        description={
          confirmDeleteNotice
            ? `"${confirmDeleteNotice.title}" will be removed for every organization member.`
            : ''
        }
        confirmLabel="Delete Notice"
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

/* 7. MEMBERS (With Invite Code & Role Management) */
export function MembersView({
  members,
  divisions,
  organization,
  onMembersChange,
  onOrganizationChange,
}: {
  members: OrganizationMember[];
  divisions: Division[];
  organization: Organization;
  onMembersChange: (next: OrganizationMember[]) => void;
  onOrganizationChange: (next: Organization) => void;
}) {
  const { user } = useFirebase();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | OrganizationRole>('all');
  const [copied, setCopied] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [confirmRotateOpen, setConfirmRotateOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const isOwner = organization.currentUserRole === 'Organization Owner';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (roleFilter !== 'all' && m.organizationRole !== roleFilter) return false;
      return (
        !q ||
        m.fullName.toLowerCase().includes(q) ||
        m.organizationRole.toLowerCase().includes(q) ||
        m.divisionName.toLowerCase().includes(q)
      );
    });
  }, [members, search, roleFilter]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(organization.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setStatusMsg(`Invite code: ${organization.inviteCode}`);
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
      setStatusMsg('Generated a new invite code. Previous code has been deactivated.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to rotate invite code.');
    } finally {
      setRotating(false);
    }
  };

  const handleRoleChange = async (member: OrganizationMember, role: OrganizationRole) => {
    setStatusMsg(null);
    try {
      await updateMemberRole(organization.id, member.id, role);
      onMembersChange(members.map((m) => (m.id === member.id ? { ...m, organizationRole: role } : m)));
      setStatusMsg(`Updated ${member.fullName}'s role to ${role}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to update member role.');
    }
  };

  return (
    <PageContainer
      meta={`${organization.name} · Team & Access`}
      title="Members"
      description="Share your invite code so teammates can sign in with Google, collaborate, and upload files."
    >
      {/* Shareable Invite Code Card */}
      <Card variant="yellow" padding="md" className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#25232b] dark:text-[#ffbd69]">
            <KeyRound className="h-4 w-4" />
            <span className="dark:text-[#f1f4ff]">Team Invite Code</span>
          </div>
          <p className="text-xs text-[#25232b]/85 dark:text-[#aab6d1] max-w-xl">
            Send this code to classmates or committee members. After signing in with Google, they can choose &ldquo;Join with Code&rdquo; to enter this workspace immediately.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="rounded-[8px] border-2 border-[#25232b] bg-[#fffdf8] px-3.5 py-2 font-mono text-sm font-bold tracking-widest text-[#25232b] dark:border-[#ffbd69]/45 dark:bg-[#0f172a] dark:text-[#ffbd69] select-all">
            {organization.inviteCode || '—'}
          </span>
          <Button variant="primary" size="sm" onClick={() => void handleCopyCode()}>
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
          {isOwner ? (
            <Button variant="secondary" size="sm" disabled={rotating} onClick={() => setConfirmRotateOpen(true)}>
              <RefreshCw className="h-3.5 w-3.5" />
              Rotate
            </Button>
          ) : null}
        </div>
      </Card>

      {statusMsg ? (
        <div role="status" className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] px-4 py-2.5 text-xs text-[var(--text-primary)]">
          {statusMsg}
        </div>
      ) : null}

      {divisions.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {divisions.slice(0, 4).map((div) => (
            <Card key={div.id} variant="muted" padding="sm" className="space-y-1">
              <div className="text-sm font-semibold text-[var(--text-primary)]">{div.name}</div>
              <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                {div.memberCount} members · Coord: {div.coordinatorName.split(' ')[0]}
              </p>
            </Card>
          ))}
        </div>
      ) : null}

      <Card variant="default" padding="none">
        <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <ShieldCheck className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>Your role: <strong className="text-[var(--text-primary)]">{organization.currentUserRole}</strong></span>
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <Select
              aria-label="Filter members by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | OrganizationRole)}
              className="h-9 text-xs sm:w-48"
              options={[
                { value: 'all', label: 'All Roles' },
                { value: 'Organization Owner', label: 'Organization Owner' },
                { value: 'Vice Chair', label: 'Vice Chair' },
                { value: 'Secretary', label: 'Secretary' },
                { value: 'Treasurer', label: 'Treasurer' },
                { value: 'Division Coordinator', label: 'Division Coordinator' },
                { value: 'Organization Member', label: 'Organization Member' },
              ]}
            />
            <SearchInput
              containerClassName="w-full sm:w-64"
              placeholder="Search member or role..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
        </div>

        {filtered.length > 0 ? (
          <TableContainer>
            <TableHead>
              <tr>
                <TableHeaderCell>Member</TableHeaderCell>
                <TableHeaderCell>Organization Role</TableHeaderCell>
                <TableHeaderCell>Division</TableHeaderCell>
                <TableHeaderCell>Status</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {filtered.map((member) => (
                <TableRow key={member.id}>
                  <TableCell className="min-w-[200px]">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] font-mono text-[11px] font-bold">
                        {member.initials}
                      </span>
                      <div>
                        <div className="font-medium text-[var(--text-primary)]">{member.fullName}</div>
                        <div className="font-mono text-[11px] text-[var(--text-muted)]">
                          Joined {formatShortDate(member.joinedAt)}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    {isOwner && member.id !== user?.uid ? (
                      <Select
                        aria-label={`Role for ${member.fullName}`}
                        value={member.organizationRole}
                        onChange={(e) => void handleRoleChange(member, e.target.value as OrganizationRole)}
                        className="h-8 text-xs"
                        options={[
                          { value: 'Organization Member', label: 'Organization Member' },
                          { value: 'Division Coordinator', label: 'Division Coordinator' },
                          { value: 'Treasurer', label: 'Treasurer' },
                          { value: 'Secretary', label: 'Secretary' },
                          { value: 'Vice Chair', label: 'Vice Chair' },
                        ]}
                      />
                    ) : (
                      <Badge tone={member.organizationRole === 'Organization Owner' ? 'yellow' : 'neutral'}>
                        {member.organizationRole}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-[var(--text-secondary)]">{member.divisionName}</TableCell>
                  <TableCell>
                    <Badge tone={member.status === 'Active' ? 'mint' : 'violet'}>{member.status}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </TableContainer>
        ) : (
          <div className="p-6">
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="No matching members"
              description="Clear the search input to view all directory members."
              actionLabel="Reset Search"
              onAction={() => setSearch('')}
            />
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={confirmRotateOpen}
        title="Rotate Invite Code?"
        description="The previous invite code will be deactivated immediately. Share the new code with any pending members."
        confirmLabel="Generate New Code"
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

/* 8. ORGANIZATION SETTINGS */
export function SettingsView({
  organization,
  onOrganizationChange,
}: {
  organization: Organization;
  onOrganizationChange: (next: Organization) => void;
}) {
  const [name, setName] = useState(organization.name);
  const [period, setPeriod] = useState(organization.period);
  const [description, setDescription] = useState(organization.description);
  const [contactEmail, setContactEmail] = useState(organization.contactEmail ?? '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setName(organization.name);
    setPeriod(organization.period);
    setDescription(organization.description);
    setContactEmail(organization.contactEmail ?? '');
    setMessage(null);
  }, [
    organization.id,
    organization.name,
    organization.period,
    organization.description,
    organization.contactEmail,
  ]);

  const isOwner = organization.currentUserRole === 'Organization Owner';
  const nameError = name.trim().length < 2 ? 'Organization name must be at least 2 characters.' : undefined;
  const emailError =
    contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)
      ? 'Enter a valid email address format.'
      : undefined;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    if (nameError || emailError) {
      setMessage('Please fix the highlighted errors above.');
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      await updateOrganizationSettings(organization.id, {
        name,
        period,
        description,
        contactEmail,
      });
      onOrganizationChange({
        ...organization,
        name: name.trim(),
        period: period.trim(),
        description: description.trim(),
        contactEmail: contactEmail.trim(),
      });
      setMessage('Organization settings saved to Firestore.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer
      meta={`${organization.name} · Configuration`}
      title="Organization Settings"
      description={
        isOwner
          ? 'Update workspace identity and contact information stored in Firestore.'
          : 'Only the Organization Owner can modify workspace settings.'
      }
    >
      <Card variant="default" padding="lg" className="max-w-2xl">
        <form onSubmit={(e) => void handleSave(e)} className="space-y-5" noValidate>
          <Input
            label="Organization Name"
            value={name}
            disabled={!isOwner}
            onChange={(e) => { setName(e.target.value); setMessage(null); }}
            error={nameError}
          />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Input
              label="Active Period"
              value={period}
              disabled={!isOwner}
              onChange={(e) => { setPeriod(e.target.value); setMessage(null); }}
            />
            <Input
              label="Official Contact Email"
              type="email"
              value={contactEmail}
              disabled={!isOwner}
              onChange={(e) => { setContactEmail(e.target.value); setMessage(null); }}
              error={emailError}
            />
          </div>
          <Textarea
            label="Description"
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
                {saving ? 'Saving...' : 'Save Settings'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => {
                  setName(organization.name);
                  setPeriod(organization.period);
                  setDescription(organization.description);
                  setContactEmail(organization.contactEmail ?? '');
                  setMessage(null);
                }}
              >
                Reset
              </Button>
            </div>
          ) : null}
        </form>
      </Card>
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
  const { signOutUser, refreshProfile, preferredRole } = useFirebase();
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
      const updated = await updateUserProfile(profile.id, { fullName, studentId, faculty });
      refreshProfile({
        ...profile,
        fullName: updated.fullName,
        initials: updated.initials || getInitials(updated.fullName),
        studentId: updated.studentId,
        faculty: updated.faculty,
      });
      setMessage('Profile updated.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer
      meta="Account & Display"
      title="Profile & Preferences"
      description="Manage your Google-authenticated Orbyte profile and theme preference."
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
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
              <p className="font-mono text-[11px] text-[var(--brand-primary)]">
                {organization.shortName}: {organization.currentUserRole}
              </p>
              <p className="font-mono text-[10px] text-[var(--text-muted)]">
                Login role preference: {LOGIN_ROLE_LABELS[preferredRole]}
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSave(e)} className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
            <Input label="Display Name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label="Student ID" value={studentId} onChange={(e) => setStudentId(e.target.value)} />
              <Input label="Faculty / Department" value={faculty} onChange={(e) => setFaculty(e.target.value)} />
            </div>
            {message ? (
              <div role="status" className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] px-3 py-2 text-xs">
                {message}
              </div>
            ) : null}
            <div className="flex items-center justify-between pt-2">
              <Button type="submit" variant="primary" size="sm" disabled={saving}>
                {saving ? 'Saving...' : 'Save Profile'}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => void signOutUser()}>
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </Button>
            </div>
          </form>
        </Card>

        <Card variant="violet" padding="md" className="space-y-4">
          <div className="space-y-1.5">
            <h2 className="font-display text-xl sm:text-[22px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">Appearance</h2>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              Switch between Warm Ivory light mode and Ink dark mode, or follow your device setting.
            </p>
          </div>
          <div className="pt-1">
            <ThemeSwitcher />
          </div>
        </Card>
      </div>
    </PageContainer>
  );
}
