import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar as CalendarIcon,
  CheckSquare,
  FileText,
  FolderKanban,
  Info,
  Lock,
  MapPin,
  Megaphone,
  Search,
  ShieldCheck,
  Users,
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
import {
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '../components/ui/Table';
import { TaskDetailModal } from '../components/TaskDetailModal';
import { formatDayMonth, formatShortDate } from '../data/mockData';
import type {
  AnnouncementItem,
  CampusEvent,
  Division,
  DocumentItem,
  Organization,
  OrganizationMember,
  Program,
  TaskItem,
  TaskPriority,
  TaskStatus,
  UserProfile,
} from '../types/campus';

/* Small honest notice banner reused across prototype modules */
function PrototypeBanner({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] px-4 py-3 text-xs text-[var(--text-secondary)]">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}

/* 1. MY TASKS */
export function MyTasksView({
  tasks,
  organization,
}: {
  tasks: TaskItem[];
  organization: Organization;
}) {
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');
  const [search, setSearch] = useState('');
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);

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

  return (
    <PageContainer
      meta={`${organization.name} · Work Tracking`}
      title="My Tasks"
      description="Track assigned deliverables across organizations, programs, and events. Each MVP task has exactly one primary PIC."
    >
      <PrototypeBanner text="Task creation and status updates are intentionally disabled in this foundation prototype until the backend database and authorization layer are connected." />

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
              title="No tasks match these filters"
              description="Reset filters to review the sample task list for this organization."
              actionLabel="Show All Org Tasks"
              onAction={() => {
                setScope('all');
                setStatusFilter('all');
                setPriorityFilter('all');
                setSearch('');
              }}
            />
          </div>
        )}
      </Card>

      <TaskDetailModal task={selectedTask} onClose={() => setSelectedTask(null)} />
    </PageContainer>
  );
}

/* 2. PROGRAMS */
export function ProgramsView({
  programs,
  organization,
}: {
  programs: Program[];
  organization: Organization;
}) {
  return (
    <PageContainer
      meta={`${organization.name} · Work Programs`}
      title="Programs"
      description="Structured work programs linking division goals, tasks, and related campus events."
    >
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {programs.map((program, idx) => (
          <Card
            key={program.id}
            variant={idx === 0 ? 'strong' : 'default'}
            padding="md"
            className="flex flex-col justify-between gap-5"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <ProgramStatusBadge status={program.status} />
                <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                  {program.period}
                </span>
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

            <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
              <ProgressBar
                label="Task Completion"
                value={program.completedTasks}
                max={program.totalTasks}
                tone={idx === 0 ? 'violet' : 'mint'}
              />
              <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[var(--text-muted)]">
                <span>PIC: {program.picName}</span>
                <span className="tabular-nums">{program.linkedEventCount} events</span>
              </div>
            </div>
          </Card>
        ))}

        {programs.length === 0 ? (
          <div className="md:col-span-2 lg:col-span-3">
            <EmptyState
              icon={<FolderKanban className="h-5 w-5" />}
              title="No sample programs yet"
              description="Switch organizations in the sidebar to view sample programs."
            />
          </div>
        ) : null}
      </div>
    </PageContainer>
  );
}

/* 3. EVENTS & EVENT WORKSPACE (Two-layer role separation from PRD Section 3) */
export function EventsView({
  events,
  organization,
  selectedEventId,
  onSelectEvent,
}: {
  events: CampusEvent[];
  organization: Organization;
  selectedEventId: string | null;
  onSelectEvent: (id: string | null) => void;
}) {
  const activeEvent = events.find((e) => e.id === selectedEventId) ?? null;

  if (activeEvent) {
    return (
      <PageContainer
        meta={`${organization.name} · Event Workspace`}
        title={activeEvent.name}
        description={activeEvent.description}
        action={
          <Button variant="secondary" size="sm" onClick={() => onSelectEvent(null)}>
            <ArrowLeft className="h-4 w-4" />
            All Events
          </Button>
        }
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card variant="hero" padding="sm" className="space-y-1.5">
            <div className="font-mono text-[11px] text-[var(--bg-hero-muted)]">
              Access Layer Check (PRD Rule)
            </div>
            <div className="font-display text-lg font-bold text-[var(--bg-hero-foreground)]">
              Event: {activeEvent.currentUserEventRole ?? 'No Role'}
            </div>
            <p className="font-mono text-[11px] text-[var(--bg-hero-muted)]">
              Org Role: {organization.currentUserRole} (evaluated separately)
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
            <div className="font-mono text-[11px] text-[var(--text-muted)]">Committee &amp; Link</div>
            <div className="font-display text-lg font-bold tabular-nums text-[var(--text-primary)]">
              {activeEvent.committeeCount} members
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              {activeEvent.programName ? `Program: ${activeEvent.programName}` : 'Standalone event (no parent program)'}
            </p>
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card variant="default" padding="md" className="space-y-4 lg:col-span-5">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Committee Divisions
            </h2>
            <div className="space-y-4">
              {activeEvent.eventDivisions.map((div, idx) => (
                <div
                  key={div.id}
                  className="space-y-2 border-b border-[var(--border-subtle)] pb-3.5 last:border-b-0 last:pb-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {div.name}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                      {div.memberCount} members
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">
                    Coordinator: {div.coordinatorName}
                  </p>
                  <ProgressBar
                    value={div.completedTasks}
                    max={div.totalTasks}
                    tone={idx % 2 === 0 ? 'mint' : 'yellow'}
                  />
                </div>
              ))}
            </div>
          </Card>

          <Card variant="default" padding="none" className="lg:col-span-7">
            <div className="border-b border-[var(--border-subtle)] p-5">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Committee Roles vs. Org Roles
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Sample illustration of independent event-level permissions inside CampusOS.
              </p>
            </div>
            <TableContainer>
              <TableHead>
                <tr>
                  <TableHeaderCell>Member</TableHeaderCell>
                  <TableHeaderCell>Event Division</TableHeaderCell>
                  <TableHeaderCell>Event Role</TableHeaderCell>
                  <TableHeaderCell>Org Role</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {activeEvent.committeeMembers.map((member) => (
                  <TableRow key={member.id}>
                    <TableCell className="whitespace-nowrap">
                      <span className="inline-flex items-center gap-2 font-medium text-[var(--text-primary)]">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] font-mono text-[10px] font-bold">
                          {member.initials}
                        </span>
                        {member.fullName}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-[var(--text-secondary)]">
                      {member.eventDivision}
                    </TableCell>
                    <TableCell>
                      <Badge tone={member.eventRole === 'Event Leader' ? 'yellow' : 'violet'}>
                        {member.eventRole}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                      {member.orgRole}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </TableContainer>
          </Card>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer
      meta={`${organization.name} · Event Workspaces`}
      title="Events"
      description="Events can belong to a work program or stand alone. Select an event to preview its committee workspace and dual-layer roles."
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
                  <span className="font-mono text-[10px] font-bold leading-none">
                    {month.toUpperCase()}
                  </span>
                  <span className="font-display text-2xl font-bold leading-tight tabular-nums">
                    {day}
                  </span>
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <EventStatusBadge status={evt.status} />
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {evt.programName ?? 'Standalone event'}
                    </span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                    {evt.name}
                  </h2>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {evt.description}
                  </p>
                </div>
              </div>

              <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
                <ProgressBar
                  label="Event Readiness"
                  value={evt.completedTasks}
                  max={evt.totalTasks}
                  tone={idx === 0 ? 'pink' : 'mint'}
                />
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5 text-xs text-[var(--text-muted)]">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{evt.location}</span>
                    </div>
                    <div className="font-mono text-[11px]">
                      Leader: {evt.eventLeaderName} · Your role: {evt.currentUserEventRole ?? 'None'}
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
      </div>
    </PageContainer>
  );
}

/* 4. CALENDAR (Derived aggregation from source Events + Task deadlines per PRD Section 6.7) */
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
                    <span className="font-mono text-[10px] font-bold leading-none">
                      {month.toUpperCase()}
                    </span>
                    <span className="font-display text-lg font-bold leading-tight tabular-nums">
                      {day}
                    </span>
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
                    <div className="font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">{item.subtitle}</p>
                  </div>
                </div>

                {item.eventId ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onOpenEvent(item.eventId!)}
                  >
                    Open Event
                  </Button>
                ) : null}
              </div>
            );
          })}
        </div>
      </Card>
    </PageContainer>
  );
}

/* 5. DOCUMENT CENTER */
export function DocumentsView({
  documents,
  organization,
}: {
  documents: DocumentItem[];
  organization: Organization;
}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((doc) => {
      const matchCat = category === 'all' || doc.category === category;
      const matchSearch =
        !q ||
        doc.title.toLowerCase().includes(q) ||
        doc.contextName.toLowerCase().includes(q) ||
        doc.uploadedBy.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [documents, search, category]);

  return (
    <PageContainer
      meta={`${organization.name} · Private Document Center`}
      title="Documents"
      description="Centralized metadata for proposals, minutes, and letters. Actual files will live in private storage enforced by context permissions."
    >
      <PrototypeBanner text="Private file uploads and downloads require backend storage policies and are not active in this UI foundation prototype." />

      <Card variant="default" padding="none">
        <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] p-5 sm:flex-row sm:items-center sm:justify-between">
          <Select
            aria-label="Filter by document category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            options={[
              { value: 'all', label: 'All categories' },
              { value: 'Proposal', label: 'Proposal' },
              { value: 'Meeting Minutes', label: 'Meeting Minutes' },
              { value: 'Administrative Letter', label: 'Administrative Letter' },
              { value: 'Guidelines', label: 'Guidelines' },
            ]}
            className="h-9 text-xs sm:w-52"
          />
          <SearchInput
            containerClassName="w-full sm:w-64"
            placeholder="Search documents..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 text-xs"
          />
        </div>

        {filtered.length > 0 ? (
          <TableContainer>
            <TableHead>
              <tr>
                <TableHeaderCell>Document Title</TableHeaderCell>
                <TableHeaderCell>Category</TableHeaderCell>
                <TableHeaderCell>Context</TableHeaderCell>
                <TableHeaderCell>Visibility</TableHeaderCell>
                <TableHeaderCell>Updated</TableHeaderCell>
                <TableHeaderCell className="text-right">Size</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {filtered.map((doc) => (
                <TableRow key={doc.id}>
                  <TableCell className="min-w-[220px]">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex h-8 w-10 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] font-mono text-[10px] font-bold text-[var(--text-primary)]">
                        {doc.fileType}
                      </span>
                      <div>
                        <div className="font-medium text-[var(--text-primary)]">{doc.title}</div>
                        <div className="font-mono text-[11px] text-[var(--text-muted)]">
                          By {doc.uploadedBy}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-[var(--text-secondary)] whitespace-nowrap">
                    {doc.category}
                  </TableCell>
                  <TableCell className="font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                    {doc.contextName}
                  </TableCell>
                  <TableCell>
                    <Badge tone="neutral" icon={<Lock className="h-3 w-3" />}>
                      {doc.visibility}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                    {formatShortDate(doc.updatedAt)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                    {doc.fileSize}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </TableContainer>
        ) : (
          <div className="p-6">
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No matching documents"
              description="Clear search or category filters to view sample metadata entries."
              actionLabel="Reset Filters"
              onAction={() => {
                setCategory('all');
                setSearch('');
              }}
            />
          </div>
        )}
      </Card>
    </PageContainer>
  );
}

/* 6. ANNOUNCEMENTS */
export function AnnouncementsView({
  announcements,
  organization,
}: {
  announcements: AnnouncementItem[];
  organization: Organization;
}) {
  return (
    <PageContainer
      meta={`${organization.name} · Official Notices`}
      title="Announcements"
      description="One-way operational announcements from organization leadership. Informal discussion stays on WhatsApp."
    >
      <div className="space-y-4">
        {announcements.map((item) => (
          <Card
            key={item.id}
            variant={item.pinned ? 'strong' : 'default'}
            padding="md"
            className="space-y-2.5"
          >
            <div className="flex flex-wrap items-center gap-2">
              {item.pinned ? (
                <Badge tone="pink" icon={<Megaphone className="h-3 w-3" />}>
                  Pinned
                </Badge>
              ) : null}
              <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                {formatShortDate(item.publishedAt)} · {item.authorName} ({item.authorRole}) · {item.audience}
              </span>
            </div>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              {item.title}
            </h2>
            <p className="max-w-3xl text-sm leading-relaxed text-[var(--text-secondary)]">
              {item.summary}
            </p>
          </Card>
        ))}
      </div>
    </PageContainer>
  );
}

/* 7. MEMBERS */
export function MembersView({
  members,
  divisions,
  organization,
}: {
  members: OrganizationMember[];
  divisions: Division[];
  organization: Organization;
}) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter(
      (m) =>
        !q ||
        m.fullName.toLowerCase().includes(q) ||
        m.organizationRole.toLowerCase().includes(q) ||
        m.divisionName.toLowerCase().includes(q)
    );
  }, [members, search]);

  return (
    <PageContainer
      meta={`${organization.name} · Access Directory`}
      title="Members"
      description="Manage organization roles and divisions. Role changes and invitations will be enforced via backend policies."
    >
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

      <Card variant="default" padding="none">
        <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <ShieldCheck className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>Your current organization role: <strong className="text-[var(--text-primary)]">{organization.currentUserRole}</strong></span>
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
                <TableHeaderCell>Active Event Role</TableHeaderCell>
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
                        <div className="font-medium text-[var(--text-primary)]">
                          {member.fullName}
                        </div>
                        <div className="font-mono text-[11px] text-[var(--text-muted)]">
                          {member.email}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge tone={member.organizationRole === 'Organization Owner' ? 'yellow' : 'neutral'}>
                      {member.organizationRole}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-[var(--text-secondary)]">
                    {member.divisionName}
                  </TableCell>
                  <TableCell className="font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                    {member.activeEventRole ?? '—'}
                  </TableCell>
                  <TableCell>
                    <Badge tone={member.status === 'Active' ? 'mint' : 'violet'}>
                      {member.status}
                    </Badge>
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
              description="Clear the search input to view all sample directory entries."
              actionLabel="Reset Search"
              onAction={() => setSearch('')}
            />
          </div>
        )}
      </Card>
    </PageContainer>
  );
}

/* 8. ORGANIZATION SETTINGS (Demonstrates accessible form input & validation states) */
export function SettingsView({ organization }: { organization: Organization }) {
  const [name, setName] = useState(organization.name);
  const [period, setPeriod] = useState(organization.period);
  const [description, setDescription] = useState(organization.description);
  const [contactEmail, setContactEmail] = useState('board@campus.example.edu');
  const [validationMessage, setValidationMessage] = useState<string | null>(null);

  const nameError = name.trim().length < 3 ? 'Organization name must be at least 3 characters.' : undefined;
  const emailError =
    contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)
      ? 'Enter a valid email address format.'
      : undefined;

  const handleValidate = (e: React.FormEvent) => {
    e.preventDefault();
    if (nameError || emailError) {
      setValidationMessage('Please fix the highlighted validation errors above.');
      return;
    }
    setValidationMessage(
      'Form validation passed. Saving is disabled in this prototype until the backend is connected.'
    );
  };

  return (
    <PageContainer
      meta={`${organization.name} · Configuration`}
      title="Organization Settings"
      description="Demonstrates reusable form controls and live client-side validation states. Changes are not persisted."
    >
      <Card variant="default" padding="lg" className="max-w-2xl">
        <form onSubmit={handleValidate} className="space-y-5" noValidate>
          <Input
            label="Organization Name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setValidationMessage(null);
            }}
            error={nameError}
            helperText="Displayed across workspaces and member directories."
          />

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Input
              label="Active Period"
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value);
                setValidationMessage(null);
              }}
              helperText="Provisional period format pending final ERD."
            />
            <Input
              label="Official Contact Email"
              type="email"
              value={contactEmail}
              onChange={(e) => {
                setContactEmail(e.target.value);
                setValidationMessage(null);
              }}
              error={emailError}
            />
          </div>

          <Textarea
            label="Description"
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setValidationMessage(null);
            }}
            helperText="Keep it concise so new members understand the workspace purpose."
          />

          {validationMessage ? (
            <div
              role="status"
              className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]"
            >
              {validationMessage}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border-subtle)] pt-4">
            <Button type="submit" variant="primary" size="md">
              Validate Form
            </Button>
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={() => {
                setName(organization.name);
                setPeriod(organization.period);
                setDescription(organization.description);
                setContactEmail('board@campus.example.edu');
                setValidationMessage(null);
              }}
            >
              Reset Fields
            </Button>
          </div>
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
  return (
    <PageContainer
      meta="Account & Display"
      title="Profile & Preferences"
      description="Sample profile preview and persistent Light, Dark, or System display preferences."
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card variant="default" padding="md" className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[14px] border-2 border-[#25232b] bg-[#ff6b9a] font-display text-xl font-bold text-[#25232b]">
              {profile.initials}
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                {profile.fullName}
              </h2>
              <p className="font-mono text-xs text-[var(--text-muted)]">{profile.email}</p>
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2 text-sm">
            <div>
              <dt className="font-mono text-[11px] text-[var(--text-muted)]">Student ID</dt>
              <dd className="font-mono font-medium tabular-nums">{profile.studentId}</dd>
            </div>
            <div>
              <dt className="font-mono text-[11px] text-[var(--text-muted)]">Faculty</dt>
              <dd className="font-medium">{profile.faculty}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="font-mono text-[11px] text-[var(--text-muted)]">
                Current Organization Role ({organization.shortName})
              </dt>
              <dd className="font-medium">{organization.currentUserRole}</dd>
            </div>
          </dl>

          <PrototypeBanner text="Authentication is not connected yet. This view displays a fictional sample profile." />
        </Card>

        <Card variant="default" padding="md" className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Appearance
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Switch between deliberately designed Warm Ivory light surfaces and Ink charcoal dark surfaces, or follow your device setting.
            </p>
          </div>
          <div className="pt-1">
            <ThemeSwitcher />
          </div>
          <p className="font-mono text-[11px] text-[var(--text-muted)]">
            Only your display theme preference is remembered in this browser.
          </p>
        </Card>
      </div>
    </PageContainer>
  );
}
