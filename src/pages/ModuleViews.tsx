import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar as CalendarIcon,
  Check,
  CheckSquare,
  Copy,
  FolderKanban,
  KeyRound,
  LogOut,
  MapPin,
  Megaphone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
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
  rotateInviteCode,
  updateEventStatus,
  updateMemberRole,
  updateOrganizationSettings,
  updateProgramStatus,
  updateUserProfile,
} from '../services/campusService';
import {
  isManagerRole,
  type AnnouncementItem,
  type CampusEvent,
  type Division,
  type DocumentItem,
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
        className="absolute inset-0 bg-[#191720]/65 backdrop-blur-xs cursor-pointer"
      />
      <div className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[22px] border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-card)]">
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
  onUpdateTask: (taskId: string, updates: { status?: TaskStatus; priority?: TaskPriority }) => Promise<void>;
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
              {filtered.map((task) => (
                <TableRow key={task.id} onClick={() => setSelectedTask(task)}>
                  <TableCell className="min-w-[200px] font-medium text-[var(--text-primary)]">
                    {task.title}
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
                  <TableCell className="text-right font-mono text-xs tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                    {formatShortDate(task.dueDate)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </TableContainer>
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
              <Input
                label="Division"
                value={newDivision}
                onChange={(e) => setNewDivision(e.target.value)}
              />
            </div>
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
  organization,
  onProgramsChange,
}: {
  programs: Program[];
  organization: Organization;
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
  const [error, setError] = useState<string | null>(null);

  const canManage = isManagerRole(organization.currentUserRole);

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
    try {
      await deleteProgram(organization.id, prgId);
      onProgramsChange(programs.filter((p) => p.id !== prgId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete program.');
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
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {programs.map((program, idx) => {
          const canEdit = canManage || (program.createdBy === user?.uid && program.status !== 'completed');
          const canDelete = canManage || program.createdBy === user?.uid;
          return (
            <Card
              key={program.id}
              variant={idx === 0 ? 'strong' : 'default'}
              padding="md"
              className="flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <ProgramStatusBadge status={program.status} />
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                      {program.period}
                    </span>
                    {canDelete ? (
                      <button
                        type="button"
                        aria-label={`Delete ${program.name}`}
                        onClick={() => void handleDelete(program.id)}
                        className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--status-high-text)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                    {program.name}
                  </h2>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {program.description}
                  </p>
                </div>
              </div>

              <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                <ProgressBar
                  label="Task Completion"
                  value={program.completedTasks}
                  max={Math.max(1, program.totalTasks)}
                  tone={idx === 0 ? 'violet' : 'mint'}
                />
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[var(--text-muted)]">
                  <span>PIC: {program.picName}</span>
                  <span className="tabular-nums">{program.linkedEventCount} events</span>
                </div>
                {canEdit ? (
                  <Select
                    aria-label={`Update status for ${program.name}`}
                    value={program.status}
                    onChange={(e) => void handleStatusChange(program, e.target.value as ProgramStatus)}
                    className="h-8 text-xs"
                    options={[
                      { value: 'planning', label: 'Planning' },
                      { value: 'active', label: 'Active' },
                      { value: 'completed', label: 'Completed' },
                    ]}
                  />
                ) : null}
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
  const [location, setLocation] = useState('');
  const [programId, setProgramId] = useState('');
  const [status, setStatus] = useState<EventStatus>('upcoming');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeEvent = events.find((e) => e.id === selectedEventId) ?? null;
  const canManage = isManagerRole(organization.currentUserRole);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    if (name.trim().length < 2 || !location.trim()) {
      setError('Enter both event name and venue location.');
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
      setLocation('');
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
      if (selectedEventId === evtId) onSelectEvent(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete event.');
    }
  };

  if (activeEvent) {
    const canEdit = canManage || activeEvent.eventLeaderUid === user?.uid || activeEvent.createdBy === user?.uid;
    return (
      <PageContainer
        meta={`${organization.name} · Event Workspace`}
        title={activeEvent.name}
        description={activeEvent.description}
        action={
          <div className="flex items-center gap-2">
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
            <Button variant="secondary" size="sm" onClick={() => onSelectEvent(null)}>
              <ArrowLeft className="h-4 w-4" />
              All Events
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card variant="hero" padding="sm" className="space-y-1.5">
            <div className="font-mono text-[11px] text-[var(--bg-hero-muted)]">Access Layer</div>
            <div className="font-display text-lg font-bold text-[var(--bg-hero-foreground)]">
              Event: {activeEvent.currentUserEventRole ?? 'Committee'}
            </div>
            <p className="font-mono text-[11px] text-[var(--bg-hero-muted)]">
              Org Role: {organization.currentUserRole}
            </p>
          </Card>

          <Card variant="default" padding="sm" className="space-y-1.5">
            <div className="font-mono text-[11px] text-[var(--text-muted)]">Date &amp; Venue</div>
            <div className="font-display text-lg font-bold tabular-nums text-[var(--text-primary)]">
              {formatShortDate(activeEvent.date)}
            </div>
            <p className="text-xs text-[var(--text-secondary)]">{activeEvent.location}</p>
          </Card>

          <Card variant="default" padding="sm" className="space-y-1.5">
            <div className="font-mono text-[11px] text-[var(--text-muted)]">Leader &amp; Program</div>
            <div className="font-display text-lg font-bold text-[var(--text-primary)]">
              {activeEvent.eventLeaderName}
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              {activeEvent.programName ? `Program: ${activeEvent.programName}` : 'Standalone event'}
            </p>
          </Card>
        </div>

        <Card variant="default" padding="none">
          <div className="border-b border-[var(--border-subtle)] p-5 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold">Committee Members</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Synced directly from your organization directory.
              </p>
            </div>
            {canEdit ? (
              <Button variant="ghost" size="sm" onClick={() => void handleDelete(activeEvent.id)}>
                <Trash2 className="h-3.5 w-3.5 text-[var(--status-high-text)]" />
                <span className="text-[var(--status-high-text)]">Delete Event</span>
              </Button>
            ) : null}
          </div>
          <TableContainer>
            <TableHead>
              <tr>
                <TableHeaderCell>Member</TableHeaderCell>
                <TableHeaderCell>Division</TableHeaderCell>
                <TableHeaderCell>Event Role</TableHeaderCell>
                <TableHeaderCell>Org Role</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {activeEvent.committeeMembers.map((member) => (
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
        </Card>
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
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {events.map((evt, idx) => {
          const { day, month } = formatDayMonth(evt.date);
          return (
            <Card
              key={evt.id}
              variant={idx === 0 ? 'strong' : 'default'}
              padding="md"
              className="flex flex-col justify-between gap-5"
            >
              <div className="flex items-start gap-4">
                <div
                  className={`flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-[12px] border-2 border-[#25232b] ${
                    idx === 0 ? 'bg-[#ffd447] text-[#25232b]' : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] dark:border-[var(--border-strong)]'
                  }`}
                >
                  <span className="font-mono text-[10px] font-bold leading-none">{month.toUpperCase()}</span>
                  <span className="font-display text-2xl font-bold leading-tight tabular-nums">{day}</span>
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <EventStatusBadge status={evt.status} />
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {evt.programName ?? 'Standalone event'}
                    </span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">{evt.name}</h2>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{evt.description}</p>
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
                    <div className="font-mono text-[11px]">Leader: {evt.eventLeaderName}</div>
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
              <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <Input label="Location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Hall or Room" />
            </div>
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
    </PageContainer>
  );
}

/* 4. CALENDAR */
export function CalendarView({
  events,
  tasks,
  organization,
  onOpenEvent,
}: {
  events: CampusEvent[];
  tasks: TaskItem[];
  organization: Organization;
  onOpenEvent: (eventId: string) => void;
}) {
  const [kindFilter, setKindFilter] = useState<'all' | 'event' | 'task'>('all');

  const agenda = useMemo(() => {
    const items: {
      id: string;
      date: string;
      kind: 'event' | 'task';
      title: string;
      subtitle: string;
      eventId?: string;
      statusLabel: string;
    }[] = [
      ...events.map((evt) => ({
        id: `cal-e-${evt.id}`,
        date: evt.date,
        kind: 'event' as const,
        title: evt.name,
        subtitle: `${evt.location} · Event Leader: ${evt.eventLeaderName}`,
        eventId: evt.id,
        statusLabel: 'Event',
      })),
      ...tasks.map((tsk) => ({
        id: `cal-t-${tsk.id}`,
        date: tsk.dueDate,
        kind: 'task' as const,
        title: tsk.title,
        subtitle: `${tsk.contextName} · PIC: ${tsk.picName}`,
        statusLabel: 'Task Deadline',
      })),
    ];

    return items
      .filter((item) => kindFilter === 'all' || item.kind === kindFilter)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [events, tasks, kindFilter]);

  return (
    <PageContainer
      meta={`${organization.name} · Derived Schedule`}
      title="Calendar"
      description="Aggregates event dates and task deadlines directly from source entities without duplicating schedule records."
      action={
        <div
          role="tablist"
          aria-label="Filter schedule items"
          className="inline-flex items-center rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] p-0.5"
        >
          {(['all', 'event', 'task'] as const).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={kindFilter === key}
              onClick={() => setKindFilter(key)}
              className={`rounded-[6px] px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                kindFilter === key
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                  : 'border border-transparent text-[var(--text-muted)]'
              }`}
            >
              {key === 'all' ? 'All Items' : key === 'event' ? 'Events' : 'Task Deadlines'}
            </button>
          ))}
        </div>
      }
    >
      <Card variant="default" padding="none">
        {agenda.length > 0 ? (
          <div className="divide-y divide-[var(--border-subtle)]">
            {agenda.map((item) => {
              const { day, month } = formatDayMonth(item.date);
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-[var(--bg-surface-muted)]/40 transition-colors"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <div
                      className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-[10px] border border-[var(--border-strong)] ${
                        item.kind === 'event'
                          ? 'bg-[#ffd447] text-[#25232b]'
                          : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="font-mono text-[10px] font-bold leading-none">{month.toUpperCase()}</span>
                      <span className="font-display text-lg font-bold leading-tight tabular-nums">{day}</span>
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          tone={item.kind === 'event' ? 'yellow' : 'violet'}
                          icon={
                            item.kind === 'event' ? (
                              <CalendarIcon className="h-3 w-3" />
                            ) : (
                              <CheckSquare className="h-3 w-3" />
                            )
                          }
                        >
                          {item.statusLabel}
                        </Badge>
                        <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                          {formatShortDate(item.date)}
                        </span>
                      </div>
                      <div className="font-semibold text-[var(--text-primary)]">{item.title}</div>
                      <p className="text-xs text-[var(--text-muted)]">{item.subtitle}</p>
                    </div>
                  </div>

                  {item.eventId ? (
                    <Button variant="outline" size="sm" onClick={() => onOpenEvent(item.eventId!)}>
                      Open Event
                    </Button>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-6">
            <EmptyState
              icon={<CalendarIcon className="h-5 w-5" />}
              title="No schedule items yet"
              description="Add events or tasks with due dates to populate your timeline."
            />
          </div>
        )}
      </Card>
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
  const [error, setError] = useState<string | null>(null);

  const canManage = isManagerRole(organization.currentUserRole);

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
      const next = [created, ...announcements].sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.publishedAt.localeCompare(a.publishedAt);
      });
      onAnnouncementsChange(next);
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

  const handleDelete = async (id: string) => {
    try {
      await deleteAnnouncement(organization.id, id);
      onAnnouncementsChange(announcements.filter((a) => a.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete announcement.');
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
      <div className="space-y-4">
        {announcements.map((item) => {
          const canDelete = canManage || item.authorUid === user?.uid;
          return (
            <Card key={item.id} variant={item.pinned ? 'strong' : 'default'} padding="md" className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {item.pinned ? (
                    <Badge tone="pink" icon={<Megaphone className="h-3 w-3" />}>Pinned</Badge>
                  ) : null}
                  <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                    {formatShortDate(item.publishedAt)} · {item.authorName} ({item.authorRole}) · {item.audience}
                  </span>
                </div>
                {canDelete ? (
                  <button
                    type="button"
                    aria-label={`Delete ${item.title}`}
                    onClick={() => void handleDelete(item.id)}
                    className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--status-high-text)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">{item.title}</h2>
              <p className="max-w-3xl text-sm leading-relaxed text-[var(--text-secondary)]">{item.summary}</p>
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
  const [copied, setCopied] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const isOwner = organization.currentUserRole === 'Organization Owner';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter(
      (m) =>
        !q ||
        m.fullName.toLowerCase().includes(q) ||
        m.organizationRole.toLowerCase().includes(q) ||
        m.divisionName.toLowerCase().includes(q),
    );
  }, [members, search]);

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
          <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#25232b]">
            <KeyRound className="h-4 w-4" />
            Team Invite Code
          </div>
          <p className="text-xs text-[#25232b]/85 max-w-xl">
            Send this code to classmates or committee members. After signing in with Google, they can choose &ldquo;Join with Code&rdquo; to enter this workspace immediately.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="rounded-[8px] border-2 border-[#25232b] bg-[#fffdf8] px-3.5 py-2 font-mono text-sm font-bold tracking-widest text-[#25232b] select-all">
            {organization.inviteCode || '—'}
          </span>
          <Button variant="primary" size="sm" onClick={() => void handleCopyCode()}>
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
          {isOwner ? (
            <Button variant="secondary" size="sm" disabled={rotating} onClick={() => void handleRotateCode()}>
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
          <SearchInput
            containerClassName="w-full sm:w-64"
            placeholder="Search member or role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 text-xs"
          />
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

        <Card variant="default" padding="md" className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Appearance</h2>
            <p className="text-xs text-[var(--text-secondary)]">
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
