import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckSquare,
  FolderKanban,
  MapPin,
  Megaphone,
  Search,
  Users,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { PrismOrbitRings } from '../components/ui/prism-orbit-rings';
import { Button } from '../components/ui/Button';
import { Badge, PriorityBadge, TaskStatusBadge } from '../components/ui/Badge';
import { SearchInput } from '../components/ui/Input';
import { ProgressBar } from '../components/ui/ProgressBar';
import { EmptyState } from '../components/ui/EmptyState';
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
import {
  isManagerRole,
  type AnnouncementItem,
  type CampusEvent,
  type Division,
  type NavRoute,
  type Organization,
  type Program,
  type TaskItem,
  type TaskPriority,
  type TaskStatus,
} from '../types/campus';

const STATUS_FILTERS: { id: TaskStatus | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'todo', label: 'To Do' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'in_review', label: 'In Review' },
  { id: 'done', label: 'Done' },
];

export interface DashboardPageProps {
  organization: Organization;
  divisions: Division[];
  programs: Program[];
  events: CampusEvent[];
  tasks: TaskItem[];
  announcements: AnnouncementItem[];
  currentUid: string;
  onNavigate: (route: NavRoute) => void;
  onOpenEvent: (eventId: string) => void;
  onUpdateTask: (taskId: string, updates: { status?: TaskStatus; priority?: TaskPriority }) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
}

export function DashboardPage({
  organization,
  divisions,
  programs,
  events,
  tasks,
  announcements,
  currentUid,
  onNavigate,
  onOpenEvent,
  onUpdateTask,
  onDeleteTask,
}: DashboardPageProps) {
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);

  const openTasks = tasks.filter((t) => t.status !== 'done').length;
  const completedTasks = tasks.filter((t) => t.status === 'done').length;
  const activePrograms = programs.filter((p) => p.status === 'active').length;
  const myOpenTasks = tasks.filter((t) => t.isAssignedToCurrentUser && t.status !== 'done').length;

  const nextEvent = useMemo(() => {
    const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date));
    return sorted[0] ?? null;
  }, [events]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      const matchesStatus = statusFilter === 'all' || task.status === statusFilter;
      const matchesSearch =
        !q ||
        task.title.toLowerCase().includes(q) ||
        task.picName.toLowerCase().includes(q) ||
        task.contextName.toLowerCase().includes(q) ||
        task.divisionName.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [tasks, statusFilter, searchQuery]);

  const nextEventDate = nextEvent ? formatDayMonth(nextEvent.date) : null;

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-6 px-4 py-6 pb-28 md:px-6 md:py-8 md:pb-12">
      {/* 1. Primary Focal Anchor — Organization Hero Card with Prism Orbit Rings Shader */}
      <Card variant="hero" padding="none" className="relative bg-[#181031]">
        <div className="relative overflow-hidden p-6 sm:p-7 md:p-9">
          <PrismOrbitRings />
          {/* Measured contrast scrim so white headline and metadata remain razor-sharp */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#120a28]/82 via-[#181031]/52 to-[#120a28]/24"
          />
          <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl space-y-3">
              <p className="font-mono text-xs sm:text-sm text-[#e6dcfa]">
                {organization.type} · Period {organization.period}
              </p>
              <h1 className="font-display text-4xl font-bold leading-[1.06] tracking-tight text-[#fffdf8] sm:text-5xl lg:text-[3.5rem] [text-shadow:0_2px_20px_rgba(12,6,30,0.45)]">
                {organization.name}
              </h1>
              <p className="text-[15px] leading-relaxed text-[#e9e1f9] sm:text-base md:text-[1.125rem]">
                {organization.description}
              </p>
            </div>

            <div className="relative z-10 flex flex-wrap items-center gap-2.5 shrink-0">
              <Button variant="accent" size="md" onClick={() => onNavigate('documents')}>
                Upload to Drive
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={() => onNavigate('my-tasks')}
                className="bg-[#fffdf8] text-[#25232b] border-[#25232b] hover:bg-[#fff0d9]"
              >
                My Tasks ({myOpenTasks})
              </Button>
            </div>
          </div>
        </div>
        {/* Selective Retro Pop geometric accent bar */}
        <div className="retro-checker-bar relative z-10 h-2.5 w-full" aria-hidden="true" />
      </Card>

      {/* 2. Centered Announcements Banner directly under Organization Hero Card */}
      <section aria-label="Organization announcements" className="mx-auto w-full max-w-4xl">
        <Card variant="pink" padding="md" className="space-y-4">
          <div className="relative flex flex-col items-center gap-1 text-center sm:flex-row sm:justify-center">
            <div className="inline-flex items-center gap-2.5">
              <Megaphone className="h-5 w-5 shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
              <h2 className="font-display text-xl sm:text-[22px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                Announcements
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('announcements')}
              className="font-mono text-xs font-medium text-[var(--brand-primary)] hover:underline cursor-pointer whitespace-nowrap sm:absolute sm:right-0"
            >
              All notices
            </button>
          </div>

          {announcements.length > 0 ? (
            <div
              className={`grid grid-cols-1 gap-3.5 ${
                announcements.length > 1 ? 'md:grid-cols-2' : 'mx-auto max-w-2xl text-center'
              }`}
            >
              {announcements.map((item) => (
                <article
                  key={item.id}
                  className={`rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 dark:bg-[#171226]/60 p-4 space-y-2 ${
                    announcements.length === 1 ? 'flex flex-col items-center' : ''
                  }`}
                >
                  <div
                    className={`flex flex-wrap items-center gap-2 ${
                      announcements.length === 1 ? 'justify-center' : ''
                    }`}
                  >
                    {item.pinned ? (
                      <Badge tone="pink" icon={<Megaphone className="h-3 w-3" />}>
                        Pinned
                      </Badge>
                    ) : null}
                    <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                      {formatShortDate(item.publishedAt)} · {item.audience}
                    </span>
                  </div>
                  <h3 className="font-display text-[15px] sm:text-base font-bold leading-snug text-[var(--text-primary)]">
                    {item.title}
                  </h3>
                  <p className="text-[13px] sm:text-sm leading-relaxed text-[var(--text-secondary)]">
                    {item.summary}
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <p className="text-center text-sm text-[var(--text-muted)]">
              No announcements posted yet.
            </p>
          )}
        </Card>
      </section>

      {/* 3. Key Metrics Strip (Finance Bento tonal harmony; mobile: Next Event full, Open Tasks & Programs side-by-side, Members full; desktop: 4 columns) */}
      <section aria-label="Organization overview metrics" className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4">
        {/* Highlight card: Next Event (Warm Prism Gold) */}
        <Card
          variant="yellow"
          padding="none"
          className={`col-span-2 lg:col-span-1 flex min-w-0 flex-col justify-between gap-3.5 p-5 ${nextEvent ? 'cursor-pointer transition-transform duration-150 hover:-translate-y-0.5' : ''}`}
          onClick={nextEvent ? () => onOpenEvent(nextEvent.id) : undefined}
          tabIndex={nextEvent ? 0 : undefined}
          role={nextEvent ? 'button' : undefined}
          onKeyDown={
            nextEvent
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenEvent(nextEvent.id);
                  }
                }
              : undefined
          }
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-xs sm:text-[13px] font-semibold text-[#25232b]/80">
              Next Event
            </span>
            <Calendar className="h-[18px] w-[18px] shrink-0 text-[#25232b]/80" aria-hidden="true" />
          </div>
          {nextEvent && nextEventDate ? (
            <div className="space-y-1.5">
              <div className="font-display text-xl sm:text-2xl font-bold leading-tight tracking-[-0.02em] text-[#25232b] break-words">
                {nextEvent.name}
              </div>
              <p className="text-xs sm:text-[13px] tabular-nums text-[#25232b]/80">
                {formatShortDate(nextEvent.date)} · {nextEvent.completedTasks}/{nextEvent.totalTasks} tasks done
              </p>
            </div>
          ) : (
            <div className="font-display text-lg font-semibold text-[#25232b]">No scheduled events</div>
          )}
        </Card>

        {/* Open Tasks (Soft Lilac-Violet Bento) */}
        <Card variant="violet" padding="none" className="col-span-1 flex min-w-0 flex-col justify-between gap-3 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="font-display text-xs sm:text-[13px] font-semibold text-[var(--text-secondary)] truncate">
              Open Tasks
            </span>
            <CheckSquare className="h-[18px] w-[18px] shrink-0 text-[#7c3aed] dark:text-[#c4b5fd]" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <div className="font-display text-3xl sm:text-[38px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--text-primary)]">
              {openTasks}
            </div>
            <p className="text-xs sm:text-[13px] leading-snug tabular-nums text-[var(--text-secondary)] break-words">
              {completedTasks} completed · {myOpenTasks} assigned to you
            </p>
          </div>
        </Card>

        {/* Programs (Soft Sage-Mint Bento) */}
        <Card variant="mint" padding="none" className="col-span-1 flex min-w-0 flex-col justify-between gap-3 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="font-display text-xs sm:text-[13px] font-semibold text-[var(--text-secondary)] truncate">
              Programs
            </span>
            <FolderKanban className="h-[18px] w-[18px] shrink-0 text-[#0d9488] dark:text-[#5eead4]" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <div className="font-display text-3xl sm:text-[38px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--text-primary)]">
              {programs.length}
            </div>
            <p className="text-xs sm:text-[13px] leading-snug tabular-nums text-[var(--text-secondary)] break-words">
              {activePrograms} active · {events.length} org events
            </p>
          </div>
        </Card>

        {/* Members (Soft Prism-Blue Bento) */}
        <Card variant="blue" padding="none" className="col-span-2 lg:col-span-1 flex min-w-0 flex-col justify-between gap-3.5 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-xs sm:text-[13px] font-semibold text-[var(--text-secondary)]">
              Members
            </span>
            <Users className="h-[18px] w-[18px] shrink-0 text-[#2563eb] dark:text-[#93c5fd]" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <div className="font-display text-3xl sm:text-[38px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--text-primary)]">
              {organization.memberCount}
            </div>
            <p className="text-xs sm:text-[13px] leading-snug text-[var(--text-secondary)]">
              {organization.divisionCount} divisions · Role: {organization.currentUserRole}
            </p>
          </div>
        </Card>
      </section>

      {/* 3. Main Asymmetric Workspace Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Calm, structured Operational Tasks Table */}
        <Card variant="default" padding="none" className="lg:col-span-8">
          <div className="flex flex-col gap-4 border-b border-[var(--border-subtle)] p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <h2 className="font-display text-xl sm:text-[22px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                  Active Task Board
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  Every task enforces one primary PIC for clear accountability. Click a row to inspect details.
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => onNavigate('my-tasks')}>
                View My Tasks
              </Button>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div
                role="tablist"
                aria-label="Filter tasks by status"
                className="flex items-center gap-1 overflow-x-auto rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1"
              >
                {STATUS_FILTERS.map((filter) => {
                  const active = statusFilter === filter.id;
                  return (
                    <button
                      key={filter.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStatusFilter(filter.id)}
                      className={`rounded-[6px] px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] shadow-xs'
                          : 'border border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {filter.label}
                    </button>
                  );
                })}
              </div>

              <SearchInput
                containerClassName="w-full sm:w-56"
                placeholder="Search task or PIC..."
                aria-label="Search tasks"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {filteredTasks.length > 0 ? (
            <TableContainer>
              <TableHead>
                <tr>
                  <TableHeaderCell>Task &amp; Context</TableHeaderCell>
                  <TableHeaderCell>PIC</TableHeaderCell>
                  <TableHeaderCell>Priority</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                  <TableHeaderCell className="text-right">Due Date</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {filteredTasks.map((task) => (
                  <TableRow key={task.id} onClick={() => setSelectedTask(task)}>
                    <TableCell className="min-w-[220px]">
                      <div className="font-medium text-[var(--text-primary)]">
                        {task.title}
                      </div>
                      <div className="font-mono text-[11px] text-[var(--text-muted)]">
                        {task.contextName} · {task.divisionName}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] font-mono text-[10px] font-bold text-[var(--text-primary)]">
                          {task.picInitials}
                        </span>
                        <span>{task.picName.split(' ')[0]}</span>
                      </span>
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
                icon={<Search className="h-5 w-5" />}
                title="No matching tasks"
                description="Try clearing your search query or switching to a different status filter."
                actionLabel="Reset Filters"
                onAction={() => {
                  setStatusFilter('all');
                  setSearchQuery('');
                }}
              />
            </div>
          )}
        </Card>

        {/* Right: Upcoming Events & Division Progress */}
        <div className="space-y-6 lg:col-span-4">
          {/* Upcoming Events */}
          <Card variant="default" padding="md" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl sm:text-[22px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                Upcoming Events
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('events')}
                className="font-mono text-xs font-medium text-[var(--brand-primary)] hover:underline cursor-pointer whitespace-nowrap"
              >
                See all
              </button>
            </div>

            <div className="divide-y divide-[var(--border-subtle)]">
              {events.map((evt) => {
                const { day, month } = formatDayMonth(evt.date);
                return (
                  <button
                    key={evt.id}
                    type="button"
                    onClick={() => onOpenEvent(evt.id)}
                    className="flex w-full items-start gap-3.5 py-3.5 text-left transition-colors hover:bg-[var(--bg-surface-muted)]/60 rounded-[12px] px-2 -mx-2 cursor-pointer"
                  >
                    <div className="flex h-13 w-13 shrink-0 flex-col items-center justify-center rounded-[12px] border border-[var(--bento-violet-border)] bg-[image:var(--bento-violet-bg)]">
                      <span className="font-mono text-[10px] font-bold leading-none text-[var(--brand-primary)]">
                        {month.toUpperCase()}
                      </span>
                      <span className="font-display text-xl font-bold leading-tight tabular-nums text-[var(--text-primary)]">
                        {day}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="truncate font-display text-[15px] sm:text-base font-bold text-[var(--text-primary)]">
                        {evt.name}
                      </div>
                      <div className="flex items-center gap-1.5 text-[13px] text-[var(--text-secondary)]">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                        <span className="truncate">{evt.location}</span>
                      </div>
                      <div className="font-mono text-xs text-[var(--text-muted)]">
                        {evt.currentUserEventRole
                          ? `Event Role: ${evt.currentUserEventRole}`
                          : 'No event role assigned'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Division Progress */}
          <Card variant="violet" padding="md" className="space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-xl sm:text-[22px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                Division Progress
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Task completion by active division
              </p>
            </div>

            <div className="space-y-3.5">
              {divisions.slice(0, 4).map((div, idx) => {
                const tones: ('mint' | 'violet' | 'yellow' | 'pink')[] = [
                  'mint',
                  'violet',
                  'yellow',
                  'pink',
                ];
                return (
                  <ProgressBar
                    key={div.id}
                    label={div.name}
                    value={div.completedTasks}
                    max={div.totalTasks}
                    tone={tones[idx % tones.length]}
                  />
                );
              })}
            </div>
          </Card>
        </div>
      </div>

      <footer className="flex flex-col gap-1 border-t border-[var(--border-subtle)] pt-4 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between">
        <span>Orbyte · One Platform. Every Organization. Every Division.</span>
        <span className="font-mono text-[11px]">
          Synced with Firestore &amp; authenticated file storage.
        </span>
      </footer>

      <TaskDetailModal
        task={selectedTask}
        canManage={isManagerRole(organization.currentUserRole)}
        currentUid={currentUid}
        onUpdateTask={onUpdateTask}
        onDeleteTask={onDeleteTask}
        onClose={() => setSelectedTask(null)}
      />
    </div>
  );
}
