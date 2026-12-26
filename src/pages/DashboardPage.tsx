import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  Calendar,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  FolderKanban,
  Layers,
  Megaphone,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { PrismOrbitRings } from '../components/ui/prism-orbit-rings';
import { Button } from '../components/ui/Button';
import {
  Badge,
  EventStatusBadge,
  PriorityBadge,
  ProgramStatusBadge,
  TaskStatusBadge,
} from '../components/ui/Badge';
import { SearchInput } from '../components/ui/Input';
import { EmptyState } from '../components/ui/EmptyState';
import { TaskDetailModal, type TaskUpdatePayload } from '../components/TaskDetailModal';
import { formatDayMonth } from '../data/mockData';
import { useLanguage } from '../context/LanguageContext';
import { useFirebase } from '../context/FirebaseContext';
import {
  getLocalDateIso,
  isTaskOverdue,
  matchesTaskDivision,
  matchesTaskEvent,
  matchesTaskProgram,
} from '../lib/dateAndRelations';
import {
  computeMemberWorkload,
  isActiveProgramStatus,
  isProgramChairActor,
  normalizeProgramStatus,
} from '../lib/programLogic';
import {
  isManagerRole,
  isOrgOwnerRole,
  type AnnouncementItem,
  type CampusEvent,
  type Division,
  type NavRoute,
  type Organization,
  type OrganizationMember,
  type Program,
  type TaskItem,
  type TaskPriority,
  type TaskStatus,
} from '../types/campus';

const STATUS_FILTER_IDS: (TaskStatus | 'all')[] = [
  'all',
  'todo',
  'in_progress',
  'in_review',
  'done',
];

export interface DashboardPageProps {
  organization: Organization;
  divisions: Division[];
  programs: Program[];
  events: CampusEvent[];
  tasks: TaskItem[];
  announcements: AnnouncementItem[];
  members: OrganizationMember[];
  currentUid: string;
  onNavigate: (route: NavRoute) => void;
  onOpenEvent: (eventId: string) => void;
  onOpenDivision: (divisionId: string) => void;
  onOpenProgram?: (programId: string) => void;
  onUpdateTask: (taskId: string, updates: TaskUpdatePayload) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
}

interface ChartPoint {
  label: string;
  fullLabel: string;
  primary: number;
  secondary: number;
}

const BAR_PALETTES = [
  { done: '#c4b5fd', rem: 'rgba(196, 181, 253, 0.34)' }, // lavender
  { done: '#a5b4fc', rem: 'rgba(165, 180, 252, 0.34)' }, // periwinkle
  { done: '#5e81f4', rem: 'rgba(147, 197, 253, 0.36)' }, // powder blue
  { done: '#7dd3e8', rem: 'rgba(165, 243, 252, 0.36)' }, // pale cyan
  { done: '#f6c2b0', rem: 'rgba(246, 194, 176, 0.34)' }, // soft peach
];

/**
 * Pastel stacked vertical column chart mirroring the reference "Net vs Fees" card.
 * Driven strictly by real division workloads or task status buckets.
 */
function WorkloadColumnsChart({ data }: { data: ChartPoint[] }) {
  const { language } = useLanguage();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const maxTotal = Math.max(1, ...data.map((d) => d.primary));
  const activeIdx = hoveredIdx ?? selectedIdx;
  const active = activeIdx !== null ? data[activeIdx] : null;
  const isId = language === 'id';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 min-h-[18px]">
        <span className="text-[11px] text-[var(--text-muted)]">
          {isId ? 'Ketuk batang untuk detail · Selesai vs total' : 'Tap a bar for detail · Completed vs total'}
        </span>
        {active ? (
          <span className="font-mono text-[10px] font-semibold text-[var(--text-primary)] tabular-nums truncate">
            {active.fullLabel}: {active.secondary}/{active.primary}
          </span>
        ) : null}
      </div>

      <div className="grid h-[152px] items-end gap-2.5 pt-2" style={{ gridTemplateColumns: `repeat(${Math.max(1, data.length)}, minmax(0, 1fr))` }}>
        {data.map((item, idx) => {
          const palette = BAR_PALETTES[idx % BAR_PALETTES.length];
          const totalPct = item.primary === 0 ? 12 : Math.max(18, Math.round((item.primary / maxTotal) * 100));
          const donePctOfBar = item.primary === 0 ? 0 : Math.round((item.secondary / item.primary) * 100);
          const isActive = activeIdx === idx;
          return (
            <button
              key={item.label}
              type="button"
              aria-pressed={selectedIdx === idx}
              aria-label={`${item.fullLabel}: ${item.secondary}/${item.primary} ${isId ? 'selesai' : 'done'}`}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => setSelectedIdx((prev) => (prev === idx ? null : idx))}
              className="flex h-full flex-col items-center justify-end gap-1.5 group cursor-pointer rounded-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]"
              title={`${item.fullLabel}: ${item.secondary}/${item.primary} ${isId ? 'selesai' : 'done'}`}
            >
              <div
                className={`relative flex w-full max-w-[44px] flex-1 items-end overflow-hidden rounded-[10px] bg-white/35 dark:bg-white/[0.05] border transition-colors ${
                  isActive
                    ? 'border-[var(--brand-primary)]/70 dark:border-[#ffd84d]/75'
                    : 'border-white/60 dark:border-white/[0.08]'
                }`}
              >
                <div
                  className="relative w-full rounded-[9px] transition-all duration-300 group-hover:brightness-105 overflow-hidden"
                  style={{
                    height: `${totalPct}%`,
                    backgroundColor: palette.rem,
                  }}
                >
                  <div
                    className="absolute inset-x-0 bottom-0 rounded-t-[6px] transition-all duration-300"
                    style={{
                      height: `${donePctOfBar}%`,
                      backgroundColor: palette.done,
                    }}
                  />
                </div>
              </div>
              <span
                className={`font-mono text-[10px] truncate max-w-full transition-colors ${
                  isActive ? 'font-semibold text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DashboardPage({
  organization,
  divisions,
  programs,
  events,
  tasks,
  announcements,
  members,
  currentUid,
  onNavigate,
  onOpenEvent,
  onOpenDivision,
  onOpenProgram,
  onUpdateTask,
  onDeleteTask,
}: DashboardPageProps) {
  const { language, dict, fmt, translateRole, translateStatus, translateCategory, formatShortDate } = useLanguage();
  const { viewMode, setViewMode } = useFirebase();
  const isId = language === 'id';
  const isManager = isManagerRole(organization.currentUserRole);
  const isMemberView = !isManager || viewMode === 'member';

  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [taskScope, setTaskScope] = useState<'all' | 'mine'>(isMemberView ? 'mine' : 'all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [mobileCollapsed, setMobileCollapsed] = useState<
    Record<'involvement' | 'tasks' | 'announcements', boolean>
  >(() => {
    try {
      const raw = window.localStorage.getItem('orbyte_dash_collapsed_mobile');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Record<'involvement' | 'tasks' | 'announcements', boolean>>;
        return {
          involvement: Boolean(parsed.involvement),
          tasks: Boolean(parsed.tasks),
          announcements: Boolean(parsed.announcements),
        };
      }
    } catch {
      // Ignore storage access errors
    }
    return { involvement: false, tasks: false, announcements: false };
  });

  const toggleMobileSection = (key: 'involvement' | 'tasks' | 'announcements') => {
    setMobileCollapsed((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        window.localStorage.setItem('orbyte_dash_collapsed_mobile', JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    setTaskScope(isMemberView ? 'mine' : 'all');
  }, [organization.id, isMemberView]);

  const openTasks = tasks.filter((t) => t.status !== 'done').length;
  const completedTasks = tasks.filter((t) => t.status === 'done').length;
  const activePrograms = programs.filter((p) => isActiveProgramStatus(p.status)).length;
  const myOpenTasks = tasks.filter((t) => t.isAssignedToCurrentUser && t.status !== 'done').length;
  const myCompletedTasks = tasks.filter((t) => t.isAssignedToCurrentUser && t.status === 'done').length;

  const currentMember = useMemo(
    () => members.find((m) => m.id === currentUid) ?? null,
    [members, currentUid],
  );
  const currentNameLower = (currentMember?.fullName ?? '').trim().toLowerCase();

  // Real divisions where the signed-in user is registered
  const myDivisions = useMemo(
    () => divisions.filter((d) => d.isCurrentUserMember),
    [divisions],
  );
  const profileDivisionFallback = useMemo(() => {
    const raw = (currentMember?.divisionName ?? '').trim();
    if (!raw || raw.toLowerCase() === 'general' || raw.toLowerCase() === 'general members') {
      return null;
    }
    return raw;
  }, [currentMember]);

  // Real events the user leads, creates, holds assigned tasks in, or shares an event division with
  const myEventsWithRole = useMemo(() => {
    const myDivNameSet = new Set(myDivisions.map((d) => d.name.trim().toLowerCase()));
    if (profileDivisionFallback) {
      myDivNameSet.add(profileDivisionFallback.toLowerCase());
    }

    const results: {
      event: CampusEvent;
      roleLabel: string;
      tone: 'yellow' | 'blue' | 'violet' | 'mint';
    }[] = [];

    for (const evt of events) {
      const hasAssignedTask = tasks.some(
        (t) => t.isAssignedToCurrentUser && matchesTaskEvent(t, evt, events),
      );
      const inEventDivision = evt.eventDivisions.some(
        (ed) =>
          myDivNameSet.has(ed.name.trim().toLowerCase()) ||
          (Boolean(currentNameLower) && ed.coordinatorName.trim().toLowerCase() === currentNameLower),
      );

      if (evt.eventLeaderUid === currentUid) {
        results.push({ event: evt, roleLabel: translateRole('Event Leader'), tone: 'yellow' });
      } else if (evt.currentUserCommitteeDivisionName) {
        results.push({
          event: evt,
          roleLabel: fmt(dict.dashboard.committeeBadge, { division: evt.currentUserCommitteeDivisionName }),
          tone: 'mint',
        });
      } else if (hasAssignedTask) {
        results.push({ event: evt, roleLabel: isId ? 'PIC Tugas' : 'Task PIC', tone: 'blue' });
      } else if (inEventDivision) {
        results.push({ event: evt, roleLabel: isId ? 'Divisi Panitia' : 'Committee Division', tone: 'violet' });
      } else if (evt.createdBy === currentUid) {
        results.push({ event: evt, roleLabel: isId ? 'Koordinator Acara' : 'Event Coordinator', tone: 'mint' });
      }
    }

    return results.sort((a, b) => a.event.date.localeCompare(b.event.date));
  }, [events, tasks, myDivisions, profileDivisionFallback, currentUid, currentNameLower, translateRole, fmt, dict.dashboard.committeeBadge, isId]);

  // Real work programs the user owns, contributes tasks to, or joins through a linked event
  const myProgramsWithRole = useMemo(() => {
    const myEventProgramIds = new Set(
      myEventsWithRole
        .map((item) => item.event.programId)
        .filter((pid): pid is string => Boolean(pid)),
    );

    const results: {
      program: Program;
      roleLabel: string;
      tone: 'violet' | 'blue' | 'mint';
    }[] = [];

    for (const prg of programs) {
      const isPic =
        prg.createdBy === currentUid ||
        (Boolean(currentNameLower) && prg.picName.trim().toLowerCase() === currentNameLower);
      const hasAssignedTask = tasks.some(
        (t) => t.isAssignedToCurrentUser && matchesTaskProgram(t, prg, programs),
      );
      const viaEvent = myEventProgramIds.has(prg.id);

      if (isPic) {
        results.push({ program: prg, roleLabel: isId ? 'PIC Program' : 'Program PIC', tone: 'violet' });
      } else if (hasAssignedTask) {
        results.push({ program: prg, roleLabel: isId ? 'Kontributor' : 'Contributor', tone: 'blue' });
      } else if (viaEvent) {
        results.push({ program: prg, roleLabel: isId ? 'Acara Terkait' : 'Linked Event', tone: 'mint' });
      }
    }

    return results;
  }, [programs, tasks, myEventsWithRole, currentUid, currentNameLower, isId]);

  const nextEvent = useMemo(() => {
    const source = isMemberView && myEventsWithRole.length > 0
      ? myEventsWithRole.map((item) => item.event)
      : events;
    const sorted = [...source].sort((a, b) => a.date.localeCompare(b.date));
    return sorted[0] ?? null;
  }, [events, isMemberView, myEventsWithRole]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      const matchesScope = taskScope === 'all' || task.isAssignedToCurrentUser;
      const matchesStatus = statusFilter === 'all' || task.status === statusFilter;
      const matchesSearch =
        !q ||
        task.title.toLowerCase().includes(q) ||
        task.picName.toLowerCase().includes(q) ||
        task.contextName.toLowerCase().includes(q) ||
        task.divisionName.toLowerCase().includes(q);
      return matchesScope && matchesStatus && matchesSearch;
    });
  }, [tasks, taskScope, statusFilter, searchQuery]);

  // 4 mini preview tiles under the Organization hero card (Next Event + Divisions/Events)
  const quickDockItems = useMemo(() => {
    const tiles: {
      id: string;
      badge: string;
      title: string;
      subtitle: string;
      gradient: string;
      borderClass?: string;
      accentText: string;
      titleClass?: string;
      subtitleClass?: string;
      onClick: () => void;
    }[] = [];

    if (nextEvent) {
      const { day, month } = formatDayMonth(nextEvent.date);
      tiles.push({
        id: `evt-${nextEvent.id}`,
        badge: `${month.toUpperCase()} ${day}`,
        title: nextEvent.name,
        subtitle: `${nextEvent.completedTasks}/${nextEvent.totalTasks} ${isId ? 'selesai' : 'done'}`,
        gradient:
          'from-[#e6e1ff]/90 via-[#dbeafe]/85 to-[#d6f5fb]/85 dark:from-[#fff0a6] dark:via-[#ffd84d] dark:to-[#ffbe55]',
        borderClass:
          'border-white/80 dark:border-[#fff3b8]/85 dark:shadow-[0_12px_28px_-12px_rgba(255,212,71,0.52),inset_0_1px_0_rgba(255,255,255,0.72)]',
        accentText: 'text-[#3b5bdb] dark:text-[#4a2e00]',
        titleClass: 'text-[var(--text-primary)] dark:text-[#1b1406]',
        subtitleClass: 'text-[var(--text-secondary)] dark:text-[#3d2905]',
        onClick: () => onOpenEvent(nextEvent.id),
      });
    }

    const divGradients = [
      'from-[#f0e7ff]/90 to-[#dbeafe]/82 dark:from-[#423270]/80 dark:to-[#243963]/80',
      'from-[#dcf4fa]/90 to-[#e0f2fe]/82 dark:from-[#1d4e61]/80 dark:to-[#203a61]/80',
      'from-[#fbe8f3]/90 to-[#ede9fe]/82 dark:from-[#572f54]/80 dark:to-[#332a63]/80',
      'from-[#e0ecff]/90 to-[#e8e3ff]/82 dark:from-[#263f73]/80 dark:to-[#392d6b]/80',
    ];

    const dockDivisions = isMemberView ? myDivisions : divisions;
    dockDivisions.forEach((div, idx) => {
      if (tiles.length >= 4) return;
      tiles.push({
        id: `div-${div.id}`,
        badge: `${div.completedTasks}/${div.totalTasks}`,
        title: div.name,
        subtitle: fmt(dict.dashboard.memberCount, { count: div.memberCount }),
        gradient: divGradients[idx % divGradients.length],
        accentText: 'text-[#4c3399] dark:text-[#e4ddff]',
        onClick: () => onOpenDivision(div.id),
      });
    });

    events.slice(nextEvent ? 1 : 0).forEach((evt) => {
      if (tiles.length >= 4) return;
      const { day, month } = formatDayMonth(evt.date);
      tiles.push({
        id: `evt-extra-${evt.id}`,
        badge: `${month.toUpperCase()} ${day}`,
        title: evt.name,
        subtitle: `${evt.committeeCount} ${isId ? 'tim' : 'team'}`,
        gradient: divGradients[tiles.length % divGradients.length],
        accentText: 'text-[#0f7688] dark:text-[#a5f3fc]',
        onClick: () => onOpenEvent(evt.id),
      });
    });

    return tiles.slice(0, 4);
  }, [divisions, myDivisions, isMemberView, events, nextEvent, onOpenDivision, onOpenEvent, isId, fmt, dict.dashboard.memberCount]);

  // Shared local YYYY-MM-DD for accurate overdue comparisons across timezones
  const todayIso = useMemo(() => getLocalDateIso(), []);

  // Open tasks assigned directly to the user or belonging to their division(s)
  const myDivisionTasks = useMemo(() => {
    const myDivNameSet = new Set(myDivisions.map((d) => d.name.trim().toLowerCase()));
    if (profileDivisionFallback) {
      myDivNameSet.add(profileDivisionFallback.toLowerCase());
    }

    const priorityRank: Record<TaskPriority, number> = {
      high: 0,
      medium: 1,
      low: 2,
    };

    return tasks
      .filter((task) => {
        if (task.status === 'done') return false;
        if (task.isAssignedToCurrentUser) return true;
        if (myDivisions.some((d) => matchesTaskDivision(task, d, divisions))) return true;
        if (profileDivisionFallback && !task.divisionId) {
          return task.divisionName.trim().toLowerCase() === profileDivisionFallback.toLowerCase();
        }
        return false;
      })
      .sort((a, b) => {
        if (a.isAssignedToCurrentUser !== b.isAssignedToCurrentUser) {
          return a.isAssignedToCurrentUser ? -1 : 1;
        }
        const dateCmp = a.dueDate.localeCompare(b.dueDate);
        if (dateCmp !== 0) return dateCmp;
        return priorityRank[a.priority] - priorityRank[b.priority];
      });
  }, [tasks, divisions, myDivisions, profileDivisionFallback]);

  const myDivisionOverdueCount = useMemo(
    () => myDivisionTasks.filter((t) => isTaskOverdue(t, todayIso)).length,
    [myDivisionTasks, todayIso],
  );

  // Real data series for vertical pastel workload column chart
  const workloadChartData = useMemo<ChartPoint[]>(() => {
    if (divisions.length > 0) {
      return divisions.slice(0, 5).map((div) => ({
        label: div.name.length > 7 ? `${div.name.slice(0, 6)}…` : div.name,
        fullLabel: div.name,
        primary: div.totalTasks,
        secondary: div.completedTasks,
      }));
    }

    const stages: { key: TaskStatus; label: string; full: string }[] = [
      { key: 'todo', label: translateStatus('todo'), full: translateStatus('todo') },
      { key: 'in_progress', label: dict.status.active, full: translateStatus('in_progress') },
      { key: 'in_review', label: isId ? 'Tinjauan' : 'Review', full: translateStatus('in_review') },
      { key: 'done', label: translateStatus('done'), full: translateStatus('done') },
    ];
    return stages.map((st) => {
      const count = tasks.filter((t) => t.status === st.key).length;
      return {
        label: st.label,
        fullLabel: st.full,
        primary: count,
        secondary: st.key === 'done' ? count : 0,
      };
    });
  }, [divisions, tasks, translateStatus, dict.status.active, isId]);

  const nextEventDate = nextEvent ? formatDayMonth(nextEvent.date) : null;

  const myInvolvementCard = (
    <Card
      variant="default"
      padding="md"
      className="rounded-[20px] sm:rounded-[24px] space-y-3.5 sm:space-y-4 !bg-none bg-gradient-to-br from-[#c3d2f8]/95 via-[#cec8f7]/92 to-[#bcd6f6]/92 border-[#94a8e4]/80 shadow-[0_20px_48px_-22px_rgba(68,82,166,0.34),inset_0_1px_0_rgba(255,255,255,0.68)] dark:from-[#1b2242]/92 dark:via-[#221d42]/92 dark:to-[#182644]/92 dark:border-[#9b7bff]/35 dark:shadow-[0_20px_48px_-22px_rgba(3,7,18,0.78)]"
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border border-white/85 dark:border-[#9b7bff]/35 bg-white/75 dark:bg-gradient-to-br dark:from-[#9b7bff]/22 dark:to-[#45b8ff]/16 text-[#4634ad] dark:text-[#c7b8ff] shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-none">
              <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-[#17203f] dark:text-[var(--text-primary)]">
                  {dict.dashboard.myRoleTitle}
                </h2>
                <Badge tone={isMemberView ? 'blue' : 'violet'}>
                  {translateRole(organization.currentUserRole)}
                </Badge>
                {isManager ? (
                  <button
                    type="button"
                    onClick={() => setViewMode(viewMode === 'member' ? 'auto' : 'member')}
                    className="rounded-md border border-[#8e7ce0]/45 bg-white/65 px-2 py-0.5 text-[10px] font-semibold text-[#312369] hover:bg-white dark:border-white/20 dark:bg-white/10 dark:text-[#e6e9ff] dark:hover:bg-white/18 transition-colors cursor-pointer"
                  >
                    {viewMode === 'member'
                      ? isId ? 'Tampilkan Penuh' : 'Full View'
                      : isId ? 'Fokus Anggota' : 'Member Focus'}
                  </button>
                ) : null}
              </div>
              <p className="text-xs text-[#2f3d6c] dark:text-[var(--text-muted)]">
                {isId
                  ? 'Divisi yang Anda ikuti, acara & kepanitiaan, serta program kerja aktif.'
                  : 'Divisions you joined, events & committees you support, and active work programs.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => toggleMobileSection('involvement')}
            aria-expanded={!mobileCollapsed.involvement}
            aria-label={
              mobileCollapsed.involvement
                ? isId ? 'Tampilkan ringkasan peran' : 'Expand role summary'
                : isId ? 'Ringkas ringkasan peran' : 'Collapse role summary'
            }
            className="lg:hidden mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#8e7ce0]/35 dark:border-white/15 bg-white/60 dark:bg-white/10 text-[#312369] dark:text-[#e6e9ff] cursor-pointer transition-colors"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${mobileCollapsed.involvement ? '-rotate-90' : 'rotate-0'}`}
              aria-hidden="true"
            />
          </button>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px] font-medium text-[#2c3a68] dark:text-[var(--text-muted)] tabular-nums shrink-0 pl-11">
          <span>{myDivisions.length} div</span>
          <span aria-hidden="true">·</span>
          <span>{myEventsWithRole.length} {isId ? 'acara' : 'events'}</span>
          <span aria-hidden="true">·</span>
          <span>{myProgramsWithRole.length} {isId ? 'program' : 'programs'}</span>
        </div>
      </div>

      <div className={mobileCollapsed.involvement ? 'hidden lg:grid lg:grid-cols-1 gap-3' : 'grid grid-cols-1 gap-3'}>
        {/* 1. My Divisions */}
        <div className="flex flex-col justify-between gap-3 rounded-[18px] border border-[#b6a6ec]/75 bg-gradient-to-br from-[#f6f3ff]/92 to-[#ece6ff]/82 p-4 shadow-[0_8px_20px_-14px_rgba(74,56,160,0.28),inset_0_1px_0_rgba(255,255,255,0.92)] dark:border-[var(--bento-violet-border)] dark:bg-[image:var(--bento-violet-bg)] dark:shadow-none">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-[0.04em] text-[#5b47c6] dark:text-[#c4b5fd]">
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                {dict.dashboard.myDivisions}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('divisions')}
                className="font-mono text-[10px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:underline cursor-pointer"
              >
                {isId ? 'Semua Divisi' : 'All Divisions'}
              </button>
            </div>

            {myDivisions.length > 0 ? (
              <div className="space-y-2">
                {myDivisions.map((div) => (
                  <button
                    key={div.id}
                    type="button"
                    onClick={() => onOpenDivision(div.id)}
                    className="group flex w-full items-center justify-between gap-2 rounded-[12px] border border-white/95 dark:border-white/[0.12] bg-white/88 dark:bg-white/[0.07] px-3 py-2 text-left transition-colors hover:bg-white dark:hover:bg-white/[0.12] shadow-[0_2px_6px_-2px_rgba(74,56,160,0.12)] dark:shadow-none cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-display text-[13px] font-bold text-[var(--text-primary)]">
                        {div.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                        <span>{translateRole(div.currentUserDivisionRole ?? 'Division Member')}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{fmt(dict.dashboard.tasksDoneOfTotal, { done: div.completedTasks, total: div.totalTasks })}</span>
                      </div>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </button>
                ))}
                {isMemberView && divisions.length > myDivisions.length ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('divisions')}
                    className="w-full pt-0.5 text-left font-mono text-[10px] font-medium text-[#5b47c6] dark:text-[#d7cbff] hover:underline cursor-pointer"
                  >
                    {isId
                      ? 'Gabung divisi lain dengan kode akses →'
                      : 'Join another division with an access code →'}
                  </button>
                ) : null}
              </div>
            ) : profileDivisionFallback ? (
              <div className="rounded-[12px] border border-white/70 dark:border-white/[0.10] bg-white/55 dark:bg-white/[0.05] px-3 py-2.5 space-y-1">
                <div className="font-display text-[13px] font-bold text-[var(--text-primary)]">
                  {profileDivisionFallback}
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {isId
                    ? 'Tercantum di direktori anggota Anda. Gabung ruang divisi untuk membuka catatan.'
                    : 'Listed in your member directory. Join the division workspace to unlock notes.'}
                </p>
              </div>
            ) : (
              <div className="rounded-[12px] border border-dashed border-[var(--border-default)] bg-white/40 dark:bg-white/[0.03] px-3 py-3 text-center space-y-1.5">
                <p className="text-xs text-[var(--text-muted)]">
                  {dict.dashboard.myDivisionsEmpty}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-7 rounded-full text-[11px]"
                  onClick={() => onNavigate('divisions')}
                >
                  {dict.dashboard.joinDivisionCta}
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* 2. Events & Committees */}
        <div className="flex flex-col justify-between gap-3 rounded-[18px] border border-[#96c0f5]/75 bg-gradient-to-br from-[#f2f8ff]/92 to-[#e0efff]/82 p-4 shadow-[0_8px_20px_-14px_rgba(45,90,185,0.26),inset_0_1px_0_rgba(255,255,255,0.92)] dark:border-[var(--bento-blue-border)] dark:bg-[image:var(--bento-blue-bg)] dark:shadow-none">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-[0.04em] text-[#3557cf] dark:text-[#7cc8ff]">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                {dict.dashboard.eventsCommittees}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('events')}
                className="font-mono text-[10px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:underline cursor-pointer"
              >
                {dict.common.all}
              </button>
            </div>

            {myEventsWithRole.length > 0 ? (
              <div className="space-y-2">
                {myEventsWithRole.slice(0, 3).map(({ event: evt, roleLabel, tone }) => (
                  <button
                    key={evt.id}
                    type="button"
                    onClick={() => onOpenEvent(evt.id)}
                    className="group flex w-full items-start justify-between gap-2 rounded-[12px] border border-white/95 dark:border-white/[0.10] bg-white/88 dark:bg-white/[0.06] px-3 py-2 text-left transition-colors hover:bg-white dark:hover:bg-white/[0.10] shadow-[0_2px_6px_-2px_rgba(45,90,185,0.12)] dark:shadow-none cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="truncate font-display text-[13px] font-bold text-[var(--text-primary)]">
                        {evt.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={tone}>{roleLabel}</Badge>
                        <EventStatusBadge status={evt.status} />
                      </div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums truncate">
                        {formatShortDate(evt.date)} · {evt.location}
                      </div>
                    </div>
                    <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-[12px] border border-dashed border-[var(--border-default)] bg-white/40 dark:bg-white/[0.03] px-3 py-3 text-center space-y-1.5">
                <p className="text-xs text-[var(--text-muted)]">
                  {dict.dashboard.eventsCommitteesEmpty}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-7 rounded-full text-[11px]"
                  onClick={() => onNavigate('events')}
                >
                  {dict.dashboard.viewEventsCta}
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* 3. Work Programs */}
        <div className="flex flex-col justify-between gap-3 rounded-[18px] border border-[#8bd3df]/75 bg-gradient-to-br from-[#effbfd]/92 to-[#daf4f8]/82 p-4 shadow-[0_8px_20px_-14px_rgba(20,118,136,0.25),inset_0_1px_0_rgba(255,255,255,0.92)] dark:border-[var(--bento-mint-border)] dark:bg-[image:var(--bento-mint-bg)] dark:shadow-none">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-[0.04em] text-[#0f7688] dark:text-[#67e8f9]">
                <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                {dict.dashboard.workPrograms}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('programs')}
                className="font-mono text-[10px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:underline cursor-pointer"
              >
                {dict.common.all}
              </button>
            </div>

            {myProgramsWithRole.length > 0 ? (
              <div className="space-y-2">
                {myProgramsWithRole.slice(0, 3).map(({ program: prg, roleLabel, tone }) => (
                  <button
                    key={prg.id}
                    type="button"
                    onClick={() => onNavigate('programs')}
                    className="group flex w-full items-start justify-between gap-2 rounded-[12px] border border-white/95 dark:border-white/[0.10] bg-white/88 dark:bg-white/[0.06] px-3 py-2 text-left transition-colors hover:bg-white dark:hover:bg-white/[0.10] shadow-[0_2px_6px_-2px_rgba(20,118,136,0.12)] dark:shadow-none cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="truncate font-display text-[13px] font-bold text-[var(--text-primary)]">
                        {prg.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={tone}>{roleLabel}</Badge>
                        <ProgramStatusBadge status={prg.status} />
                      </div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums truncate">
                        {prg.period} · {fmt(dict.dashboard.tasksDoneOfTotal, { done: prg.completedTasks, total: prg.totalTasks })}
                      </div>
                    </div>
                    <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-[12px] border border-dashed border-[var(--border-default)] bg-white/40 dark:bg-white/[0.03] px-3 py-3 text-center space-y-1.5">
                <p className="text-xs text-[var(--text-muted)]">
                  {dict.dashboard.workProgramsEmpty}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-7 rounded-full text-[11px]"
                  onClick={() => onNavigate('programs')}
                >
                  {isId ? 'Lihat Program' : 'View Programs'}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </Card>
  );

  const myDivisionTasksCard = (
    <Card variant="default" padding="md" className="rounded-[20px] sm:rounded-[24px] space-y-3 sm:space-y-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border border-[#f5d15f]/65 dark:border-[#ffe44d]/60 bg-gradient-to-br from-[#fff7c2] to-[#e4ecff] dark:from-[#ffe44d]/28 dark:to-[#45b8ff]/16 text-[#a66000] dark:text-[#fff275] dark:drop-shadow-[0_0_10px_rgba(255,228,77,0.58)]">
            <CheckSquare className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                {dict.dashboard.myDivisionTasks}
              </h2>
              <Badge tone="blue">{myDivisionTasks.length} {isId ? 'aktif' : 'open'}</Badge>
              {myDivisionOverdueCount > 0 ? (
                <Badge tone="pink">
                  <AlertCircle className="mr-1 inline h-3 w-3" aria-hidden="true" />
                  {myDivisionOverdueCount} {dict.common.overdue.toLowerCase()}
                </Badge>
              ) : null}
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              {dict.dashboard.myDivisionTasksSubtitle}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
          <button
            type="button"
            onClick={() => onNavigate('my-tasks')}
            className="shrink-0 font-mono text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:underline cursor-pointer"
          >
            {dict.common.viewAll}
          </button>
          <button
            type="button"
            onClick={() => toggleMobileSection('tasks')}
            aria-expanded={!mobileCollapsed.tasks}
            aria-label={
              mobileCollapsed.tasks
                ? isId ? 'Tampilkan daftar tugas' : 'Expand tasks'
                : isId ? 'Ringkas daftar tugas' : 'Collapse tasks'
            }
            className="lg:hidden flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/55 dark:bg-white/[0.08] text-[var(--text-secondary)] cursor-pointer transition-colors"
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-200 ${mobileCollapsed.tasks ? '-rotate-90' : 'rotate-0'}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      <div className={mobileCollapsed.tasks ? 'hidden lg:block' : 'block'}>
      {myDivisionTasks.length > 0 ? (
        <div className="space-y-2">
          {myDivisionTasks.slice(0, 5).map((task) => {
            const isOverdue = Boolean(task.dueDate) && task.dueDate < todayIso;
            return (
              <button
                key={task.id}
                type="button"
                onClick={() => setSelectedTask(task)}
                className="group flex w-full flex-col gap-2 rounded-[14px] border border-white/75 dark:border-white/[0.10] bg-white/58 dark:bg-white/[0.05] px-3.5 py-3 text-left transition-colors hover:bg-white/85 dark:hover:bg-white/[0.09] cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="truncate font-display text-[13.5px] font-bold text-[var(--text-primary)]">
                      {task.title}
                    </div>
                    <div className="truncate font-mono text-[10.5px] text-[var(--text-muted)]">
                      {task.contextName} · {task.divisionName}
                    </div>
                  </div>
                  <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={task.isAssignedToCurrentUser ? 'yellow' : 'violet'}>
                    {task.isAssignedToCurrentUser
                      ? dict.tasks.assignedToMe
                      : isId
                        ? 'Tugas Divisi'
                        : 'Division Task'}
                  </Badge>
                  {isOverdue ? <Badge tone="pink">{dict.common.overdue}</Badge> : null}
                  <TaskStatusBadge status={task.status} />
                  <PriorityBadge priority={task.priority} />
                  <span
                    className={`ml-auto font-mono text-[10.5px] tabular-nums ${
                      isOverdue
                        ? 'font-semibold text-[#d94862] dark:text-[#ff718a]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {isId ? 'Tenggat' : 'Due'} {formatShortDate(task.dueDate)}
                  </span>
                </div>
              </button>
            );
          })}

          {myDivisionTasks.length > 5 ? (
            <button
              type="button"
              onClick={() => onNavigate('my-tasks')}
              className="w-full rounded-[12px] border border-dashed border-[var(--border-default)] py-2 text-center font-mono text-[11px] font-medium text-[var(--text-muted)] hover:bg-white/40 dark:hover:bg-white/[0.04] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {isId
                ? `Lihat semua ${myDivisionTasks.length} tugas di Tugas Saya`
                : `See all ${myDivisionTasks.length} tasks in My Tasks`}
            </button>
          ) : null}
        </div>
      ) : (
        <div className="rounded-[16px] border border-dashed border-[var(--border-default)] bg-white/35 dark:bg-white/[0.03] px-4 py-5 text-center space-y-2">
          <p className="text-xs text-[var(--text-muted)]">
            {myDivisions.length > 0 || profileDivisionFallback
              ? dict.dashboard.noDivisionTasks
              : isId
                ? 'Gabung ke divisi untuk melihat tugas tim Anda di sini.'
                : 'Join a division to see tasks shared with your team here.'}
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="h-8 rounded-full text-xs"
            onClick={() =>
              onNavigate(myDivisions.length > 0 || profileDivisionFallback ? 'my-tasks' : 'divisions')
            }
          >
            {myDivisions.length > 0 || profileDivisionFallback
              ? dict.nav.myTasks
              : dict.dashboard.joinDivisionCta}
          </Button>
        </div>
      )}
      </div>
    </Card>
  );

  return (
    <div className="mx-auto w-full max-w-[1360px] space-y-4 sm:space-y-5 px-3.5 sm:px-4 py-4 pb-28 sm:py-5 md:px-6 md:py-7 md:pb-12 overflow-x-clip">

      {/* Main 2-column Liquid Glass Bento Grid mirroring the reference layout */}
      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-12 lg:items-start">
        {/* ================= LEFT COLUMN (Hero Virtual Card + Mini Dock + Inbox + Shortcuts) ================= */}
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5 lg:col-span-5">
          {/* 1. Featured Organization Hero Card (mirrors iridescent virtual card with action pill) */}
          <Card variant="hero" padding="none" className="relative bg-[#131b30] rounded-[20px] sm:rounded-[24px]">
            <div className="relative flex min-h-[196px] sm:min-h-[248px] flex-col justify-between overflow-hidden p-4 sm:p-6">
              <PrismOrbitRings />
              {/* Subtle cosmic-navy contrast scrim so silk orbital rings glow cleanly */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#0b1020]/78 via-[#131b30]/48 to-[#0f172a]/32"
              />

              {/* Top row: Org emblem chip + type & period */}
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                  <div className="flex h-8 w-10 sm:h-9 sm:w-11 shrink-0 items-center justify-center rounded-[10px] border border-white/40 bg-white/18 backdrop-blur-md font-mono text-[11px] sm:text-xs font-bold tracking-wider text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]">
                    {organization.shortName.slice(0, 3).toUpperCase()}
                  </div>
                  <p className="truncate font-mono text-[11px] sm:text-xs text-[#dce5ff]">
                    {organization.type} · {organization.period}
                  </p>
                </div>
                <span className="rounded-full border border-white/25 bg-white/12 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#e6ecff] backdrop-blur-md shrink-0">
                  {translateRole(organization.currentUserRole)}
                </span>
              </div>

              {/* Center: Organization headline & description */}
              <div className="relative z-10 my-3 sm:my-4 space-y-1 sm:space-y-1.5">
                <h1 className="font-display text-2xl sm:text-4xl font-bold leading-[1.08] tracking-tight text-[#fbfcff] [text-shadow:0_2px_20px_rgba(12,16,40,0.48)]">
                  {organization.name}
                </h1>
                <p className="line-clamp-2 text-[12.5px] sm:text-sm leading-relaxed text-[#e6ecff]/92">
                  {organization.description}
                </p>
              </div>

              {/* Bottom row: org stats + primary floating pill action ("Upload to Drive") */}
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 pt-1">
                <div className="flex flex-col min-w-0">
                  <span className="font-mono text-[11px] text-[#dce5ff]/85 tabular-nums">
                    {fmt(dict.dashboard.memberCount, { count: organization.memberCount })} · {organization.divisionCount} {dict.dashboard.divisionsCount.toLowerCase()}
                  </span>
                  {nextEvent && nextEventDate ? (
                    <button
                      type="button"
                      onClick={() => onOpenEvent(nextEvent.id)}
                      className="mt-0.5 text-left text-xs font-medium text-white/95 hover:underline cursor-pointer truncate max-w-full"
                    >
                      {isId ? 'Berikutnya' : 'Next'}: {nextEvent.name} ({nextEventDate.month} {nextEventDate.day})
                    </button>
                  ) : null}
                </div>
                <Button
                  variant="accent"
                  size="sm"
                  className="rounded-full px-3.5 sm:px-4 shrink-0"
                  onClick={() => onNavigate(isMemberView ? 'my-tasks' : 'documents')}
                >
                  {isMemberView ? dict.nav.myTasks : isId ? 'Unggah ke Drive' : 'Upload to Drive'}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
            <div className="retro-checker-bar relative z-10 h-1.5 w-full opacity-90" aria-hidden="true" />
          </Card>

          {/* 1b. Personalized Role & Involvement directly below the Organization card */}
          {myInvolvementCard}

          {/* 1c. Division & Personal Tasks directly below My Role & Involvement */}
          {myDivisionTasksCard}

          {/* 2. Floating Dock of 4 Mini Preview Tiles (mirrors 4 card thumbnails beneath virtual card) */}
          {quickDockItems.length > 0 ? (
            <Card variant="default" padding="none" className="p-2.5 sm:p-3 rounded-[20px]">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {quickDockItems.map((tile) => (
                  <button
                    key={tile.id}
                    type="button"
                    onClick={tile.onClick}
                    className={`group flex flex-col justify-between gap-2 rounded-[14px] border ${tile.borderClass ?? 'border-white/80 dark:border-white/14 dark:shadow-none'} bg-gradient-to-br ${tile.gradient} p-2.5 text-left transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] min-h-[76px]`}
                  >
                    <span className={`font-mono text-[9px] font-bold tracking-wide truncate ${tile.accentText}`}>
                      {tile.badge}
                    </span>
                    <div className="space-y-0.5 min-w-0">
                      <div className={`truncate font-display text-[11px] font-bold leading-tight ${tile.titleClass ?? 'text-[var(--text-primary)]'}`}>
                        {tile.title}
                      </div>
                      <div className={`truncate text-[10px] font-medium ${tile.subtitleClass ?? 'text-[var(--text-secondary)]'}`}>
                        {tile.subtitle}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </Card>
          ) : null}

          {/* 3. Announcements Inbox Card (mirrors "Dispute inbox" card on lower-left) */}
          <Card variant="pink" padding="md" className="space-y-3 sm:space-y-3.5 rounded-[18px] sm:rounded-[22px]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Megaphone className="h-4.5 w-4.5 shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-[var(--text-primary)] truncate">
                  {dict.nav.announcements}
                </h2>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('announcements')}
                  className="font-mono text-[11px] font-medium text-[var(--brand-primary)] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  {dict.common.viewAll}
                </button>
                <button
                  type="button"
                  onClick={() => toggleMobileSection('announcements')}
                  aria-expanded={!mobileCollapsed.announcements}
                  aria-label={
                    mobileCollapsed.announcements
                      ? isId ? 'Tampilkan pengumuman' : 'Expand announcements'
                      : isId ? 'Ringkas pengumuman' : 'Collapse announcements'
                  }
                  className="lg:hidden flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-white/55 dark:bg-white/[0.08] text-[var(--text-secondary)] cursor-pointer transition-colors"
                >
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${mobileCollapsed.announcements ? '-rotate-90' : 'rotate-0'}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            <div className={mobileCollapsed.announcements ? 'hidden lg:block' : 'block'}>
            {announcements.length > 0 ? (
              <div className="space-y-2.5">
                {announcements.slice(0, 3).map((item) => (
                  <article
                    key={item.id}
                    onClick={() => onNavigate('announcements')}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onNavigate('announcements');
                      }
                    }}
                    className="rounded-[15px] border border-white/80 dark:border-white/[0.12] bg-white/64 dark:bg-white/[0.06] backdrop-blur-md p-3.5 space-y-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.88)] dark:shadow-none transition-colors hover:bg-white/82 dark:hover:bg-white/[0.10] cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {item.pinned ? (
                          <Badge tone="pink" icon={<Megaphone className="h-2.5 w-2.5" />}>
                            {dict.announcements.pinnedBadge}
                          </Badge>
                        ) : null}
                        <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums truncate">
                          {formatShortDate(item.publishedAt)} · {translateCategory(item.audience)}
                        </span>
                      </div>
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-primary)] shrink-0" aria-hidden="true" />
                    </div>
                    <h3 className="font-display text-sm font-bold leading-snug text-[var(--text-primary)] truncate">
                      {item.title}
                    </h3>
                    <p className="line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {item.summary}
                    </p>
                  </article>
                ))}
              </div>
            ) : (
              <p className="rounded-[14px] border border-white/65 dark:border-white/[0.08] bg-white/45 dark:bg-white/[0.04] p-4 text-center text-xs text-[var(--text-muted)]">
                {dict.dashboard.noAnnouncements}
              </p>
            )}
            </div>
          </Card>

          {/* 4. Two Bottom Quick Shortcut Pills (mirrors "Save codes" & "Download report") */}
          <div className="grid grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="liquid-glass-surface liquid-glass-float flex items-center gap-2.5 rounded-[18px] border border-[var(--bento-mint-border)] bg-[image:var(--bento-mint-bg)] px-4 py-3.5 text-left shadow-[var(--shadow-card-sm)] cursor-pointer"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-white/75 dark:bg-white/[0.12] text-[#0f9cb0] dark:text-[#67e8f9] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-none">
                <Calendar className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-display text-xs sm:text-[13px] font-bold text-[var(--text-primary)]">
                  {dict.nav.calendar}
                </span>
                <span className="block truncate text-[10px] text-[var(--text-muted)]">
                  {events.length} {isId ? 'acara' : 'events'}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('programs')}
              className="liquid-glass-surface liquid-glass-float flex items-center gap-2.5 rounded-[18px] border border-[var(--bento-violet-border)] bg-[image:var(--bento-violet-bg)] px-4 py-3.5 text-left shadow-[var(--shadow-card-sm)] cursor-pointer"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-white/75 dark:bg-white/[0.12] text-[#6e56cf] dark:text-[#c4b5fd] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-none">
                <FolderKanban className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-display text-xs sm:text-[13px] font-bold text-[var(--text-primary)]">
                  {dict.nav.programs}
                </span>
                <span className="block truncate text-[10px] text-[var(--text-muted)]">
                  {activePrograms} {isId ? 'aktif' : 'active'}
                </span>
              </span>
            </button>
          </div>
        </div>

        {/* ================= RIGHT COLUMN (3 KPIs + 2 Charts + Action Bar + Task Board Table) ================= */}
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5 lg:col-span-7">
          {/* 1. Three Compact Top KPI Cards — tailored to Member vs Manager role */}
          <section
            aria-label={dict.dashboard.workspaceOverview}
            className="grid grid-cols-2 gap-2.5 sm:gap-3.5 sm:grid-cols-3"
          >
            {/* Card 1: My Tasks (Member) / Open Tasks (Manager) */}
            <Card variant="blue" padding="none" className="col-span-1 flex min-w-0 flex-col justify-between gap-1.5 sm:gap-2 p-3.5 sm:p-5 rounded-[18px] sm:rounded-[20px]">
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-display text-xs font-semibold text-[var(--text-secondary)] truncate">
                  {isMemberView ? (isId ? 'Tugas Aktif Saya' : 'My Open Tasks') : dict.dashboard.openTasks}
                </span>
                <CheckSquare className="h-4 w-4 shrink-0 text-[#5271dc] dark:text-[#93c5fd]" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <div className="font-display text-2xl sm:text-[34px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--text-primary)]">
                  {isMemberView ? myOpenTasks : openTasks}
                </div>
                <p className="inline-flex items-center rounded-full bg-[#e0f5f7]/80 dark:bg-[#195360]/45 px-2 py-0.5 text-[10px] font-medium tabular-nums text-[#156975] dark:text-[#86eff5]">
                  {isMemberView ? myCompletedTasks : completedTasks} {dict.dashboard.completedTasks.toLowerCase()}
                </p>
              </div>
            </Card>

            {/* Card 2: My Divisions (Member) / Programs (Manager) */}
            <Card variant="violet" padding="none" className="col-span-1 flex min-w-0 flex-col justify-between gap-1.5 sm:gap-2 p-3.5 sm:p-5 rounded-[18px] sm:rounded-[20px]">
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-display text-xs font-semibold text-[var(--text-secondary)] truncate">
                  {isMemberView ? dict.dashboard.myDivisions : dict.nav.programs}
                </span>
                {isMemberView ? (
                  <Layers className="h-4 w-4 shrink-0 text-[#6e56cf] dark:text-[#c4b5fd]" aria-hidden="true" />
                ) : (
                  <FolderKanban className="h-4 w-4 shrink-0 text-[#6e56cf] dark:text-[#c4b5fd]" aria-hidden="true" />
                )}
              </div>
              <div className="space-y-1">
                <div className="font-display text-2xl sm:text-[34px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--text-primary)]">
                  {isMemberView ? myDivisions.length : programs.length}
                </div>
                <p className="inline-flex items-center rounded-full bg-[#f5e1f0]/80 dark:bg-[#5c2a53]/45 px-2 py-0.5 text-[10px] font-medium tabular-nums text-[#7a2a6b] dark:text-[#f5c2e7]">
                  {isMemberView
                    ? isId
                      ? `dari ${organization.divisionCount} divisi org`
                      : `of ${organization.divisionCount} org divisions`
                    : `${activePrograms} ${isId ? 'aktif' : 'active'} · ${events.length} ${isId ? 'acara' : 'events'}`}
                </p>
              </div>
            </Card>

            {/* Card 3: Events & Programs Joined (Member) / Members (Manager) */}
            <Card variant="default" padding="none" className="col-span-2 sm:col-span-1 flex min-w-0 flex-col justify-between gap-1.5 sm:gap-2 p-3.5 sm:p-5 rounded-[18px] sm:rounded-[20px]">
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-display text-xs font-semibold text-[var(--text-secondary)] truncate">
                  {isMemberView ? (isId ? 'Kepanitiaan & Program' : 'Committees & Programs') : dict.nav.members}
                </span>
                {isMemberView ? (
                  <CalendarDays className="h-4 w-4 shrink-0 text-[#0f9cb0] dark:text-[#67e8f9]" aria-hidden="true" />
                ) : (
                  <Users className="h-4 w-4 shrink-0 text-[#0f9cb0] dark:text-[#67e8f9]" aria-hidden="true" />
                )}
              </div>
              <div className="flex items-end justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="font-display text-3xl sm:text-[34px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--text-primary)]">
                    {isMemberView
                      ? myEventsWithRole.length + myProgramsWithRole.length
                      : organization.memberCount}
                  </div>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">
                    {isMemberView
                      ? `${myEventsWithRole.length} ${isId ? 'acara' : 'events'} · ${myProgramsWithRole.length} ${isId ? 'program' : 'programs'}`
                      : `${organization.divisionCount} ${dict.dashboard.divisionsCount.toLowerCase()}`}
                  </p>
                </div>
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/85 dark:border-white/14 bg-white/75 dark:bg-white/[0.08] font-display text-base font-bold tabular-nums text-[var(--text-primary)] shadow-[0_6px_14px_-8px_rgba(64,78,120,0.22)]"
                  title={
                    isMemberView
                      ? `${myEventsWithRole.length} ${isId ? 'acara diikuti' : 'events joined'}`
                      : `${organization.divisionCount} ${isId ? 'divisi aktif' : 'active divisions'}`
                  }
                >
                  {isMemberView ? myEventsWithRole.length : organization.divisionCount}
                </div>
              </div>
            </Card>
          </section>

          {/* 2. Role-Based Program & Task Insights (Phase 3) */}
          {(() => {
            const nonArchivedPrograms = programs.filter(
              (p) => normalizeProgramStatus(p.status) !== 'archived',
            );
            const submittedPrograms = nonArchivedPrograms.filter(
              (p) => normalizeProgramStatus(p.status) === 'submitted',
            );
            const atRiskPrograms = nonArchivedPrograms.filter(
              (p) => normalizeProgramStatus(p.status) === 'at_risk',
            );
            const evaluatedCount = nonArchivedPrograms.filter((p) =>
              ['completed', 'evaluated'].includes(normalizeProgramStatus(p.status)),
            ).length;
            const chairedPrograms = nonArchivedPrograms.filter((p) =>
              isProgramChairActor({
                uid: currentUid,
                organizationRole: organization.currentUserRole,
                programPicUid: p.picUid,
                programCreatedBy: p.createdBy,
              }),
            );
            const coordinatedDivisions = divisions.filter(
              (d) => d.currentUserDivisionRole === 'Division Coordinator',
            );
            const isOwnerDash = isOrgOwnerRole(organization.currentUserRole) && !isMemberView;

            if (isOwnerDash) {
              return (
                <Card variant="default" padding="sm" className="rounded-[18px] sm:rounded-[22px] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
                      <h2 className="font-display text-[15px] font-bold tracking-[-0.015em] text-[var(--text-primary)] truncate">
                        {isId ? 'Ringkasan Program Pemilik' : 'Owner Program Overview'}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('programs')}
                      className="font-mono text-[11px] font-medium text-[var(--brand-primary)] hover:underline cursor-pointer"
                    >
                      {dict.common.viewAll}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:gap-2.5 sm:grid-cols-4">
                    <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 p-3">
                      <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                        {isId ? 'Total Aktif' : 'Total Programs'}
                      </div>
                      <div className="font-display text-xl font-bold tabular-nums text-[var(--text-primary)]">
                        {nonArchivedPrograms.length}
                      </div>
                    </div>
                    <div className="rounded-[12px] border border-[#e5b84b]/55 bg-[#fff9e6]/80 dark:bg-[#3a3016]/55 p-3">
                      <div className="font-mono text-[10px] uppercase text-[#7a5005] dark:text-[#ffe28a]">
                        {isId ? 'Menunggu Persetujuan' : 'Pending Approval'}
                      </div>
                      <div className="font-display text-xl font-bold tabular-nums text-[#8a5204] dark:text-[#ffe28a]">
                        {submittedPrograms.length}
                      </div>
                    </div>
                    <div className="rounded-[12px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)]/80 p-3">
                      <div className="font-mono text-[10px] uppercase text-[var(--status-high-text)]">
                        {isId ? 'Berisiko' : 'At Risk'}
                      </div>
                      <div className="font-display text-xl font-bold tabular-nums text-[var(--status-high-text)]">
                        {atRiskPrograms.length}
                      </div>
                    </div>
                    <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[#effaf6]/80 dark:bg-[#19332d]/55 p-3">
                      <div className="font-mono text-[10px] uppercase text-[#1f6a5c] dark:text-[#8fe0d0]">
                        {isId ? 'Selesai / Dievaluasi' : 'Completed / Eval'}
                      </div>
                      <div className="font-display text-xl font-bold tabular-nums text-[#16584b] dark:text-[#8fe0d0]">
                        {evaluatedCount}
                      </div>
                    </div>
                  </div>
                  {(submittedPrograms.length > 0 || atRiskPrograms.length > 0) ? (
                    <div className="flex flex-wrap gap-2">
                      {[...submittedPrograms, ...atRiskPrograms].slice(0, 3).map((prg) => (
                        <button
                          key={prg.id}
                          type="button"
                          onClick={() => (onOpenProgram ? onOpenProgram(prg.id) : onNavigate('programs'))}
                          className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
                        >
                          <AlertTriangle className="h-3 w-3 text-[#d98218] dark:text-[#ffe28a]" />
                          <span className="truncate max-w-[160px]">{prg.name}</span>
                          <ProgramStatusBadge status={prg.status} />
                        </button>
                      ))}
                    </div>
                  ) : null}
                </Card>
              );
            }

            if (coordinatedDivisions.length > 0 && !isMemberView) {
              const coordDivIds = new Set(coordinatedDivisions.map((d) => d.id));
              const divPrograms = nonArchivedPrograms.filter(
                (p) => p.divisionId && coordDivIds.has(p.divisionId),
              );
              const divTasks = tasks.filter((t) => t.divisionId && coordDivIds.has(t.divisionId));
              const memberRefs = members.map((m) => ({
                uid: m.id,
                fullName: m.fullName,
                initials: m.initials,
              }));
              const workload = computeMemberWorkload(memberRefs, divTasks, todayIso)
                .filter((row) => row.totalTasks > 0)
                .slice(0, 3);
              return (
                <Card variant="default" padding="sm" className="rounded-[18px] sm:rounded-[22px] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-[var(--brand-primary)]" />
                      <h2 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
                        {isId ? 'Ringkasan Kepala Divisi' : 'Division Head Insights'}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('programs')}
                      className="font-mono text-[11px] text-[var(--brand-primary)] hover:underline cursor-pointer"
                    >
                      {dict.nav.programs} ({divPrograms.length})
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {workload.length > 0 ? workload.map((row) => (
                      <div key={row.uid} className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 p-2.5 text-xs">
                        <div className="truncate font-semibold text-[var(--text-primary)]">{row.fullName}</div>
                        <div className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                          {row.doneTasks}/{row.totalTasks} {isId ? 'selesai' : 'done'}
                          {row.overdueTasks > 0 ? ` · ${row.overdueTasks} ${isId ? 'terlambat' : 'overdue'}` : ''}
                        </div>
                      </div>
                    )) : (
                      <p className="text-xs text-[var(--text-muted)] sm:col-span-3">
                        {isId ? 'Belum ada tugas divisi yang aktif.' : 'No active division tasks yet.'}
                      </p>
                    )}
                  </div>
                </Card>
              );
            }

            if (chairedPrograms.length > 0) {
              return (
                <Card variant="default" padding="sm" className="rounded-[18px] sm:rounded-[22px] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FolderKanban className="h-4 w-4 text-[var(--brand-primary)]" />
                      <h2 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
                        {isId ? 'Program yang Saya Pimpin' : 'Programs I Chair'}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('programs')}
                      className="font-mono text-[11px] text-[var(--brand-primary)] hover:underline cursor-pointer"
                    >
                      {dict.common.viewAll}
                    </button>
                  </div>
                  <div className="space-y-2">
                    {chairedPrograms.slice(0, 3).map((prg) => {
                      const pct = prg.totalTasks > 0 ? Math.round((prg.completedTasks / prg.totalTasks) * 100) : 0;
                      return (
                        <button
                          key={prg.id}
                          type="button"
                          onClick={() => (onOpenProgram ? onOpenProgram(prg.id) : onNavigate('programs'))}
                          className="flex w-full items-center justify-between gap-3 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 px-3 py-2 text-left hover:border-[var(--border-strong)] cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-[var(--text-primary)]">{prg.name}</div>
                            <div className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                              {prg.completedTasks}/{prg.totalTasks} {isId ? 'tugas' : 'tasks'} ({pct}%)
                            </div>
                          </div>
                          <ProgramStatusBadge status={prg.status} />
                        </button>
                      );
                    })}
                  </div>
                </Card>
              );
            }

            const myTasksAll = tasks.filter((t) => t.isAssignedToCurrentUser);
            const myRevision = myTasksAll.filter((t) => t.status === 'revision_required').length;
            const myInReview = myTasksAll.filter((t) => t.status === 'in_review').length;
            const myOverdue = myTasksAll.filter((t) => isTaskOverdue(t, todayIso)).length;
            return (
              <Card variant="default" padding="sm" className="rounded-[18px] sm:rounded-[22px] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckSquare className="h-4 w-4 text-[var(--brand-primary)]" />
                    <h2 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
                      {isId ? 'Ringkasan Tugas Saya' : 'My Task Status'}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('my-tasks')}
                    className="font-mono text-[11px] text-[var(--brand-primary)] hover:underline cursor-pointer"
                  >
                    {dict.nav.myTasks}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 p-2.5">
                    <div className="font-mono text-[10px] text-[var(--text-muted)]">{isId ? 'Aktif' : 'Open'}</div>
                    <div className="font-display text-lg font-bold tabular-nums text-[var(--text-primary)]">{myOpenTasks}</div>
                  </div>
                  <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 p-2.5">
                    <div className="font-mono text-[10px] text-[var(--text-muted)]">{isId ? 'Tinjauan' : 'In Review'}</div>
                    <div className="font-display text-lg font-bold tabular-nums text-[var(--text-primary)]">{myInReview}</div>
                  </div>
                  <div className="rounded-[10px] border border-[#e5b84b]/55 bg-[#fff9e6]/70 dark:bg-[#3a3016]/50 p-2.5">
                    <div className="font-mono text-[10px] text-[#7a5005] dark:text-[#ffe28a]">{isId ? 'Perlu Revisi' : 'Revision'}</div>
                    <div className="font-display text-lg font-bold tabular-nums text-[#8a5204] dark:text-[#ffe28a]">{myRevision}</div>
                  </div>
                  <div className="rounded-[10px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)]/70 p-2.5">
                    <div className="font-mono text-[10px] text-[var(--status-high-text)]">{isId ? 'Terlambat' : 'Overdue'}</div>
                    <div className="font-display text-lg font-bold tabular-nums text-[var(--status-high-text)]">{myOverdue}</div>
                  </div>
                </div>
              </Card>
            );
          })()}

          {/* 3. Frosted Glass Division Workload Chart (managers/leaders only) */}
          {!isMemberView ? (
            <Card variant="default" padding="sm" className="rounded-[18px] sm:rounded-[22px] space-y-2">
              <h2 className="font-display text-[15px] font-bold tracking-[-0.015em] text-[var(--text-primary)]">
                {dict.dashboard.divisionWorkload}
              </h2>
              <WorkloadColumnsChart data={workloadChartData} />
            </Card>
          ) : null}

          {/* 3. Horizontal Floating Quick-Action Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('my-tasks')}
                className="inline-flex items-center gap-2 rounded-full border border-white/90 dark:border-white/16 bg-white/88 dark:bg-white/[0.12] backdrop-blur-xl px-4 py-2 text-xs font-semibold text-[#3b5bdb] dark:text-[#bfdbfe] shadow-[0_8px_20px_-10px_rgba(82,113,220,0.32),inset_0_1px_0_rgba(255,255,255,1)] dark:shadow-none hover:bg-white dark:hover:bg-white/[0.18] transition-colors cursor-pointer whitespace-nowrap"
              >
                <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                {dict.nav.myTasks} ({myOpenTasks})
              </button>
              <button
                type="button"
                onClick={() => onNavigate('events')}
                className="inline-flex items-center gap-2 rounded-full border border-white/80 dark:border-white/12 bg-white/58 dark:bg-white/[0.06] backdrop-blur-xl px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] shadow-[0_6px_16px_-10px_rgba(64,78,120,0.20),inset_0_1px_0_rgba(255,255,255,0.88)] dark:shadow-none hover:bg-white/80 dark:hover:bg-white/[0.12] transition-colors cursor-pointer whitespace-nowrap"
              >
                <CalendarDays className="h-3.5 w-3.5 text-[#6e56cf] dark:text-[#c4b5fd]" aria-hidden="true" />
                {dict.nav.events}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('divisions')}
                className="inline-flex items-center gap-2 rounded-full border border-white/80 dark:border-white/12 bg-white/58 dark:bg-white/[0.06] backdrop-blur-xl px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] shadow-[0_6px_16px_-10px_rgba(64,78,120,0.20),inset_0_1px_0_rgba(255,255,255,0.88)] dark:shadow-none hover:bg-white/80 dark:hover:bg-white/[0.12] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Layers className="h-3.5 w-3.5 text-[#0f9cb0] dark:text-[#67e8f9]" aria-hidden="true" />
                {dict.nav.divisions}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="inline-flex items-center gap-2 rounded-full border border-white/80 dark:border-white/12 bg-white/58 dark:bg-white/[0.06] backdrop-blur-md px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] shadow-[0_6px_16px_-10px_rgba(64,78,120,0.20),inset_0_1px_0_rgba(255,255,255,0.88)] dark:shadow-none hover:bg-white/80 dark:hover:bg-white/[0.12] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5 text-[#5271dc] dark:text-[#93c5fd]" aria-hidden="true" />
                {dict.common.upload}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('meetings')}
                className="inline-flex items-center gap-2 rounded-full border border-[#f2c94c]/70 dark:border-[#ffe44d]/65 bg-[#fff9cf]/90 dark:bg-[#ffe44d]/18 backdrop-blur-md px-3.5 py-2 text-xs font-semibold text-[#5e3b00] dark:text-[#fff48a] shadow-[0_6px_16px_-10px_rgba(217,130,24,0.32)] dark:shadow-[0_0_18px_-8px_rgba(255,228,77,0.5)] hover:bg-[#fff0a8] dark:hover:bg-[#ffe44d]/28 transition-colors cursor-pointer whitespace-nowrap"
              >
                <AudioLines className="h-3.5 w-3.5 text-[#b86d00] dark:text-[#ffe84d] dark:drop-shadow-[0_0_8px_rgba(255,228,77,0.75)]" aria-hidden="true" />
                {isId ? 'Rapat AI' : 'Meet AI'}
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('members')}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/75 dark:border-white/12 bg-white/48 dark:bg-white/[0.05] backdrop-blur-md px-3 py-1.5 font-mono text-[11px] text-[var(--text-secondary)] hover:bg-white/75 dark:hover:bg-white/[0.1] cursor-pointer whitespace-nowrap"
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              {organization.memberCount} {isId ? 'tim' : 'team'}
            </button>
          </div>

          {/* 4. Bottom-Right Frosted Active Task Board Table */}
          <Card variant="default" padding="none" className="rounded-[18px] sm:rounded-[22px]">
            <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] p-3.5 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 rounded-full border border-white/75 dark:border-white/[0.12] bg-white/45 dark:bg-white/[0.05] p-1">
                  <button
                    type="button"
                    onClick={() => setTaskScope('mine')}
                    className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                      taskScope === 'mine'
                        ? 'bg-white text-[#1a2136] dark:bg-[#9b7bff]/28 dark:text-[#f1f4ff] shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {dict.tasks.assignedToMe} ({tasks.filter((t) => t.isAssignedToCurrentUser).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaskScope('all')}
                    className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                      taskScope === 'all'
                        ? 'bg-white text-[#1a2136] dark:bg-[#9b7bff]/28 dark:text-[#f1f4ff] shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {isId ? 'Semua Org' : 'All Org'} ({tasks.length})
                  </button>
                </div>

                <SearchInput
                  containerClassName="w-full sm:w-48"
                  className="h-9 rounded-full text-xs"
                  placeholder={dict.tasks.searchPlaceholder}
                  aria-label={dict.common.search}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                {/* Segmented Pill Tabs with glowing powder-blue active pill */}
                <div
                  role="tablist"
                  aria-label={dict.tasks.filterStatus}
                  className="flex items-center gap-1 overflow-x-auto rounded-full border border-white/75 dark:border-white/[0.12] bg-white/45 dark:bg-white/[0.05] backdrop-blur-md p-1 shadow-[inset_0_1px_2px_rgba(64,78,120,0.06)] dark:shadow-none"
                >
                  {STATUS_FILTER_IDS.map((filterId) => {
                    const active = statusFilter === filterId;
                    const label = filterId === 'all' ? dict.common.all : translateStatus(filterId);
                    return (
                      <button
                        key={filterId}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setStatusFilter(filterId)}
                        className={`rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                          active
                            ? 'bg-gradient-to-r from-[#5a79e6] to-[#7c90f2] text-white shadow-[0_6px_16px_-6px_rgba(82,113,220,0.55),inset_0_1px_0_rgba(255,255,255,0.45)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/45 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {filteredTasks.length > 0 ? (
              <div className="divide-y divide-[var(--border-subtle)]/70 p-2 sm:p-3">
                {filteredTasks.map((task) => (
                  <div
                    key={task.id}
                    onClick={() => setSelectedTask(task)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedTask(task);
                      }
                    }}
                    className="flex flex-col gap-3 rounded-[14px] px-3 py-3 transition-colors hover:bg-white/55 dark:hover:bg-white/[0.06] sm:flex-row sm:items-center sm:justify-between cursor-pointer"
                  >
                    {/* Task Title & Context */}
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-white/80 dark:border-white/14 bg-white/70 dark:bg-white/[0.08] font-mono text-[10px] font-bold text-[#3b5bdb] dark:text-[#bfdbfe] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-none">
                        {task.picInitials}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {task.title}
                        </div>
                        <div className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                          {task.contextName} · {task.divisionName} · {task.picName.split(' ')[0]}
                        </div>
                      </div>
                    </div>

                    {/* Metadata badges + Due date + Glowing Inspect Pill */}
                    <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:justify-end shrink-0">
                      <PriorityBadge priority={task.priority} />
                      <TaskStatusBadge status={task.status} />
                      <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)] whitespace-nowrap hidden xl:inline px-1">
                        {formatShortDate(task.dueDate)}
                      </span>
                      <Button
                        variant="accent"
                        size="sm"
                        className="rounded-full min-h-[28px] px-3.5 py-1 text-[11px]"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedTask(task);
                        }}
                      >
                        {isId ? 'Lihat' : 'Inspect'}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6">
                <EmptyState
                  icon={<Search className="h-5 w-5" />}
                  title={dict.tasks.emptyTitle}
                  description={dict.tasks.emptyDesc}
                  actionLabel={taskScope === 'mine' ? dict.tasks.allTasks : dict.common.reset}
                  onAction={() => {
                    setStatusFilter('all');
                    setSearchQuery('');
                    if (taskScope === 'mine') setTaskScope('all');
                  }}
                />
              </div>
            )}
          </Card>
        </div>
      </div>

      <footer className="flex flex-col gap-1 border-t border-[var(--border-subtle)] pt-4 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between">
        <span>
          {isId
            ? 'Orbyte · Satu Platform. Setiap Organisasi. Setiap Divisi.'
            : 'Orbyte · One Platform. Every Organization. Every Division.'}
        </span>
        <span className="font-mono text-[11px]">
          {isId
            ? 'Tersinkron otomatis di semua perangkat Anda.'
            : 'Automatically synced across all your devices.'}
        </span>
      </footer>

      <TaskDetailModal
        task={selectedTask}
        canManage={organization.currentUserRole === 'Organization Owner'}
        canEditScoped={Boolean(
          selectedTask &&
            currentUid &&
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
                    (p.picUid ? p.picUid === currentUid : p.createdBy === currentUid),
                )) ||
              (selectedTask.eventId &&
                events.some(
                  (ev) =>
                    ev.id === selectedTask.eventId &&
                    (ev.eventLeaderUid === currentUid ||
                      ev.currentUserEventRole === 'Event Leader' ||
                      ev.currentUserEventRole === 'Event Division Coordinator'),
                ))),
        )}
        currentUid={currentUid}
        currentUserName={currentMember?.fullName}
        members={members}
        onUpdateTask={onUpdateTask}
        onDeleteTask={onDeleteTask}
        onClose={() => setSelectedTask(null)}
      />
    </div>
  );
}
