import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CalendarDays,
  CheckSquare,
  FolderKanban,
  Layers,
  Megaphone,
  Search,
  Upload,
  Users,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { PrismOrbitRings } from '../components/ui/prism-orbit-rings';
import { Button } from '../components/ui/Button';
import { Badge, PriorityBadge, TaskStatusBadge } from '../components/ui/Badge';
import { SearchInput } from '../components/ui/Input';
import { EmptyState } from '../components/ui/EmptyState';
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
  { id: 'in_review', label: 'Review' },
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

function buildSmoothPath(coords: { x: number; y: number }[]): string {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

/**
 * Smooth dual-wave Liquid Glass SVG chart mirroring the reference "Payout Timeline" card.
 * Driven strictly by real org events, divisions, or task workflow stages.
 */
function TaskTimelineChart({
  data,
  primaryLabel,
  secondaryLabel,
}: {
  data: ChartPoint[];
  primaryLabel: string;
  secondaryLabel: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const width = 320;
  const height = 140;
  const padX = 18;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const maxVal = Math.max(
    2,
    ...data.map((d) => Math.max(d.primary, d.secondary))
  );

  const stepX = data.length > 1 ? innerW / (data.length - 1) : 0;

  const primaryCoords = data.map((d, idx) => ({
    x: data.length === 1 ? width / 2 : padX + idx * stepX,
    y: padY + innerH - (d.primary / maxVal) * innerH,
  }));

  const secondaryCoords = data.map((d, idx) => ({
    x: data.length === 1 ? width / 2 : padX + idx * stepX,
    y: padY + innerH - (d.secondary / maxVal) * innerH,
  }));

  const primaryPath = buildSmoothPath(primaryCoords);
  const secondaryPath = buildSmoothPath(secondaryCoords);

  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#6d89e8]" aria-hidden="true" />
            {primaryLabel}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#f0a38e]" aria-hidden="true" />
            {secondaryLabel}
          </span>
        </div>
        {activePoint ? (
          <span className="font-mono text-[10px] font-semibold text-[var(--text-primary)] tabular-nums truncate">
            {activePoint.fullLabel}: {activePoint.primary}/{activePoint.secondary}
          </span>
        ) : null}
      </div>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-[138px] w-full overflow-visible"
          role="img"
          aria-label={`${primaryLabel} and ${secondaryLabel} timeline chart`}
        >
          <defs>
            <linearGradient id="orbyteWaveBlue" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#45b8ff" />
              <stop offset="55%" stopColor="#9b7bff" />
              <stop offset="100%" stopColor="#43e6d1" />
            </linearGradient>
            <linearGradient id="orbyteWavePeach" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#ffbd69" />
              <stop offset="52%" stopColor="#ff9f87" />
              <stop offset="100%" stopColor="#9b7bff" />
            </linearGradient>
            <linearGradient id="orbyteAreaCyan" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#45b8ff" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#45b8ff" stopOpacity="0" />
            </linearGradient>
            <filter id="orbyteNodeSoftGlow" x="-80%" y="-80%" width="260%" height="260%">
              <feGaussianBlur stdDeviation="3.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle frosted horizontal guide lines */}
          {[0.25, 0.55, 0.85].map((ratio) => (
            <line
              key={ratio}
              x1={padX}
              x2={width - padX}
              y1={padY + innerH * ratio}
              y2={padY + innerH * ratio}
              stroke="currentColor"
              className="text-[#8da0c4]/20 dark:text-white/10"
              strokeWidth="1"
            />
          ))}

          {/* Gentle cyan area wash under primary curve */}
          {primaryCoords.length > 1 ? (
            <path
              d={`${primaryPath} L ${primaryCoords[primaryCoords.length - 1].x} ${height - padY} L ${primaryCoords[0].x} ${height - padY} Z`}
              fill="url(#orbyteAreaCyan)"
            />
          ) : null}

          {/* Glowing dual smooth splines */}
          <path
            d={secondaryPath}
            fill="none"
            stroke="url(#orbyteWavePeach)"
            strokeWidth="2.6"
            strokeLinecap="round"
            filter="url(#orbyteNodeSoftGlow)"
          />
          <path
            d={primaryPath}
            fill="none"
            stroke="url(#orbyteWaveBlue)"
            strokeWidth="2.6"
            strokeLinecap="round"
          />

          {/* Interactive luminous dot markers */}
          {primaryCoords.map((pt, idx) => (
            <g
              key={`${data[idx].label}-p`}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <circle cx={pt.x} cy={pt.y} r="10" fill="transparent" />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={hoveredIdx === idx ? 5 : 3.2}
                fill="#ffffff"
                stroke="#5e81f4"
                strokeWidth="2"
                filter={hoveredIdx === idx ? 'url(#orbyteNodeSoftGlow)' : undefined}
              />
            </g>
          ))}

          {secondaryCoords.map((pt, idx) => (
            <circle
              key={`${data[idx].label}-s`}
              cx={pt.x}
              cy={pt.y}
              r={hoveredIdx === idx ? 4.5 : 2.8}
              fill="#fff7f3"
              stroke="#f0a38e"
              strokeWidth="2"
              pointerEvents="none"
            />
          ))}
        </svg>

        <div className="mt-1 flex items-center justify-between px-2">
          {data.map((d) => (
            <span
              key={d.label}
              className="font-mono text-[10px] text-[var(--text-muted)] truncate max-w-[60px]"
              title={d.fullLabel}
            >
              {d.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Pastel stacked vertical column chart mirroring the reference "Net vs Fees" card.
 * Driven strictly by real division workloads or task status buckets.
 */
function WorkloadColumnsChart({ data }: { data: ChartPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxTotal = Math.max(1, ...data.map((d) => d.primary));
  const active = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 min-h-[18px]">
        <span className="text-[11px] text-[var(--text-muted)]">
          Completed vs total tasks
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
          return (
            <div
              key={item.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="flex h-full flex-col items-center justify-end gap-1.5 group cursor-pointer"
              title={`${item.fullLabel}: ${item.secondary}/${item.primary} done`}
            >
              <div className="relative flex w-full max-w-[44px] flex-1 items-end overflow-hidden rounded-[10px] bg-white/35 dark:bg-white/[0.05] border border-white/60 dark:border-white/[0.08]">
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
              <span className="font-mono text-[10px] text-[var(--text-muted)] truncate max-w-full">
                {item.label}
              </span>
            </div>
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

  // 4 mini preview tiles under the Organization hero card (Next Event + Divisions/Events)
  const quickDockItems = useMemo(() => {
    const tiles: {
      id: string;
      badge: string;
      title: string;
      subtitle: string;
      gradient: string;
      accentText: string;
      onClick: () => void;
    }[] = [];

    if (nextEvent) {
      const { day, month } = formatDayMonth(nextEvent.date);
      tiles.push({
        id: `evt-${nextEvent.id}`,
        badge: `${month.toUpperCase()} ${day}`,
        title: nextEvent.name,
        subtitle: `${nextEvent.completedTasks}/${nextEvent.totalTasks} done`,
        gradient:
          'from-[#e6e1ff]/90 via-[#dbeafe]/85 to-[#d6f5fb]/85 dark:from-[#3d3478]/85 dark:to-[#1e4661]/85',
        accentText: 'text-[#3b5bdb] dark:text-[#bfdbfe]',
        onClick: () => onOpenEvent(nextEvent.id),
      });
    }

    const divGradients = [
      'from-[#f0e7ff]/90 to-[#dbeafe]/82 dark:from-[#423270]/80 dark:to-[#243963]/80',
      'from-[#dcf4fa]/90 to-[#e0f2fe]/82 dark:from-[#1d4e61]/80 dark:to-[#203a61]/80',
      'from-[#fbe8f3]/90 to-[#ede9fe]/82 dark:from-[#572f54]/80 dark:to-[#332a63]/80',
      'from-[#e0ecff]/90 to-[#e8e3ff]/82 dark:from-[#263f73]/80 dark:to-[#392d6b]/80',
    ];

    divisions.forEach((div, idx) => {
      if (tiles.length >= 4) return;
      tiles.push({
        id: `div-${div.id}`,
        badge: `${div.completedTasks}/${div.totalTasks}`,
        title: div.name,
        subtitle: `${div.memberCount} members`,
        gradient: divGradients[idx % divGradients.length],
        accentText: 'text-[#4c3399] dark:text-[#ddd6fe]',
        onClick: () => onNavigate('divisions'),
      });
    });

    events.slice(nextEvent ? 1 : 0).forEach((evt) => {
      if (tiles.length >= 4) return;
      const { day, month } = formatDayMonth(evt.date);
      tiles.push({
        id: `evt-extra-${evt.id}`,
        badge: `${month.toUpperCase()} ${day}`,
        title: evt.name,
        subtitle: `${evt.committeeCount} team`,
        gradient: divGradients[tiles.length % divGradients.length],
        accentText: 'text-[#0f7688] dark:text-[#a5f3fc]',
        onClick: () => onOpenEvent(evt.id),
      });
    });

    return tiles.slice(0, 4);
  }, [divisions, events, nextEvent, onNavigate, onOpenEvent]);

  // Real data series for smooth dual-wave timeline chart
  const timelineChartData = useMemo<{
    points: ChartPoint[];
    primaryLabel: string;
    secondaryLabel: string;
  }>(() => {
    if (events.length >= 2) {
      const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
      return {
        primaryLabel: 'Total',
        secondaryLabel: 'Done',
        points: sorted.map((evt) => {
          const d = formatDayMonth(evt.date);
          return {
            label: `${d.month} ${d.day}`,
            fullLabel: evt.name,
            primary: evt.totalTasks,
            secondary: evt.completedTasks,
          };
        }),
      };
    }

    if (divisions.length >= 2) {
      return {
        primaryLabel: 'Total',
        secondaryLabel: 'Done',
        points: divisions.slice(0, 5).map((div) => ({
          label: div.name.slice(0, 6),
          fullLabel: div.name,
          primary: div.totalTasks,
          secondary: div.completedTasks,
        })),
      };
    }

    const stages: { key: TaskStatus; label: string; full: string }[] = [
      { key: 'todo', label: 'To Do', full: 'To Do' },
      { key: 'in_progress', label: 'Active', full: 'In Progress' },
      { key: 'in_review', label: 'Review', full: 'In Review' },
      { key: 'done', label: 'Done', full: 'Done' },
    ];
    return {
      primaryLabel: 'All Tasks',
      secondaryLabel: 'Assigned',
      points: stages.map((st) => ({
        label: st.label,
        fullLabel: st.full,
        primary: tasks.filter((t) => t.status === st.key).length,
        secondary: tasks.filter((t) => t.status === st.key && t.isAssignedToCurrentUser).length,
      })),
    };
  }, [divisions, events, tasks]);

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
      { key: 'todo', label: 'To Do', full: 'To Do' },
      { key: 'in_progress', label: 'Active', full: 'In Progress' },
      { key: 'in_review', label: 'Review', full: 'In Review' },
      { key: 'done', label: 'Done', full: 'Done' },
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
  }, [divisions, tasks]);

  const nextEventDate = nextEvent ? formatDayMonth(nextEvent.date) : null;

  return (
    <div className="mx-auto w-full max-w-[1360px] space-y-5 px-4 py-5 pb-28 md:px-6 md:py-7 md:pb-12">
      {/* Main 2-column Liquid Glass Bento Grid mirroring the reference layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* ================= LEFT COLUMN (Hero Virtual Card + Mini Dock + Inbox + Shortcuts) ================= */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          {/* 1. Featured Organization Hero Card (mirrors iridescent virtual card with action pill) */}
          <Card variant="hero" padding="none" className="relative bg-[#131b30] rounded-[24px]">
            <div className="relative flex min-h-[228px] sm:min-h-[248px] flex-col justify-between overflow-hidden p-5 sm:p-6">
              <PrismOrbitRings />
              {/* Subtle cosmic-navy contrast scrim so silk orbital rings glow cleanly */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#0b1020]/78 via-[#131b30]/48 to-[#0f172a]/32"
              />

              {/* Top row: Org emblem chip + type & period */}
              <div className="relative z-10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-11 shrink-0 items-center justify-center rounded-[10px] border border-white/40 bg-white/18 backdrop-blur-md font-mono text-xs font-bold tracking-wider text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]">
                    {organization.shortName.slice(0, 3).toUpperCase()}
                  </div>
                  <p className="truncate font-mono text-[11px] sm:text-xs text-[#dce5ff]">
                    {organization.type} · {organization.period}
                  </p>
                </div>
                <span className="rounded-full border border-white/25 bg-white/12 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#e6ecff] backdrop-blur-md shrink-0">
                  {organization.currentUserRole}
                </span>
              </div>

              {/* Center: Organization headline & description */}
              <div className="relative z-10 my-4 space-y-1.5">
                <h1 className="font-display text-3xl sm:text-4xl font-bold leading-[1.06] tracking-tight text-[#fbfcff] [text-shadow:0_2px_20px_rgba(12,16,40,0.48)]">
                  {organization.name}
                </h1>
                <p className="line-clamp-2 text-[13px] sm:text-sm leading-relaxed text-[#e6ecff]/92">
                  {organization.description}
                </p>
              </div>

              {/* Bottom row: org stats + primary floating pill action ("Upload to Drive") */}
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-col">
                  <span className="font-mono text-[11px] text-[#dce5ff]/85 tabular-nums">
                    {organization.memberCount} members · {organization.divisionCount} divisions
                  </span>
                  {nextEvent && nextEventDate ? (
                    <button
                      type="button"
                      onClick={() => onOpenEvent(nextEvent.id)}
                      className="mt-0.5 text-left text-xs font-medium text-white/95 hover:underline cursor-pointer truncate max-w-[200px]"
                    >
                      Next: {nextEvent.name} ({nextEventDate.month} {nextEventDate.day})
                    </button>
                  ) : null}
                </div>
                <Button variant="accent" size="sm" className="rounded-full px-4" onClick={() => onNavigate('documents')}>
                  Upload to Drive
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
            <div className="retro-checker-bar relative z-10 h-1.5 w-full opacity-90" aria-hidden="true" />
          </Card>

          {/* 2. Floating Dock of 4 Mini Preview Tiles (mirrors 4 card thumbnails beneath virtual card) */}
          {quickDockItems.length > 0 ? (
            <Card variant="default" padding="none" className="p-2.5 sm:p-3 rounded-[20px]">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {quickDockItems.map((tile) => (
                  <button
                    key={tile.id}
                    type="button"
                    onClick={tile.onClick}
                    className={`group flex flex-col justify-between gap-2 rounded-[14px] border border-white/80 dark:border-white/14 bg-gradient-to-br ${tile.gradient} p-2.5 text-left transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-none min-h-[76px]`}
                  >
                    <span className={`font-mono text-[9px] font-bold tracking-wide truncate ${tile.accentText}`}>
                      {tile.badge}
                    </span>
                    <div className="space-y-0.5 min-w-0">
                      <div className="truncate font-display text-[11px] font-bold leading-tight text-[var(--text-primary)]">
                        {tile.title}
                      </div>
                      <div className="truncate text-[10px] text-[var(--text-secondary)]">
                        {tile.subtitle}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </Card>
          ) : null}

          {/* 3. Announcements Inbox Card (mirrors "Dispute inbox" card on lower-left) */}
          <Card variant="pink" padding="md" className="space-y-3.5 rounded-[22px]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Megaphone className="h-4.5 w-4.5 shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-[var(--text-primary)] truncate">
                  Announcements
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('announcements')}
                className="font-mono text-[11px] font-medium text-[var(--brand-primary)] hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                All notices
              </button>
            </div>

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
                            Pinned
                          </Badge>
                        ) : null}
                        <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums truncate">
                          {formatShortDate(item.publishedAt)} · {item.audience}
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
                No announcements posted yet.
              </p>
            )}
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
                  Org Calendar
                </span>
                <span className="block truncate text-[10px] text-[var(--text-muted)]">
                  {events.length} events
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
                  Programs
                </span>
                <span className="block truncate text-[10px] text-[var(--text-muted)]">
                  {activePrograms} active
                </span>
              </span>
            </button>
          </div>
        </div>

        {/* ================= RIGHT COLUMN (3 KPIs + 2 Charts + Action Bar + Task Board Table) ================= */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          {/* 1. Three Compact Top KPI Cards (mirrors Balance / Spend / Rewards) */}
          <section aria-label="Organization overview metrics" className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
            {/* Open Tasks */}
            <Card variant="blue" padding="none" className="col-span-1 flex min-w-0 flex-col justify-between gap-2 p-4 sm:p-5 rounded-[20px]">
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-display text-xs font-semibold text-[var(--text-secondary)] truncate">
                  Open Tasks
                </span>
                <CheckSquare className="h-4 w-4 shrink-0 text-[#5271dc] dark:text-[#93c5fd]" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <div className="font-display text-3xl sm:text-[34px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--text-primary)]">
                  {openTasks}
                </div>
                <p className="inline-flex items-center rounded-full bg-[#e0f5f7]/80 dark:bg-[#195360]/45 px-2 py-0.5 text-[10px] font-medium tabular-nums text-[#156975] dark:text-[#86eff5]">
                  {completedTasks} completed
                </p>
              </div>
            </Card>

            {/* Programs */}
            <Card variant="violet" padding="none" className="col-span-1 flex min-w-0 flex-col justify-between gap-2 p-4 sm:p-5 rounded-[20px]">
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-display text-xs font-semibold text-[var(--text-secondary)] truncate">
                  Programs
                </span>
                <FolderKanban className="h-4 w-4 shrink-0 text-[#6e56cf] dark:text-[#c4b5fd]" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <div className="font-display text-3xl sm:text-[34px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--text-primary)]">
                  {programs.length}
                </div>
                <p className="inline-flex items-center rounded-full bg-[#f5e1f0]/80 dark:bg-[#5c2a53]/45 px-2 py-0.5 text-[10px] font-medium tabular-nums text-[#7a2a6b] dark:text-[#f5c2e7]">
                  {activePrograms} active · {events.length} events
                </p>
              </div>
            </Card>

            {/* Members (with compact division count badge on right like Rewards card) */}
            <Card variant="default" padding="none" className="col-span-2 sm:col-span-1 flex min-w-0 flex-col justify-between gap-2 p-4 sm:p-5 rounded-[20px]">
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-display text-xs font-semibold text-[var(--text-secondary)] truncate">
                  Members
                </span>
                <Users className="h-4 w-4 shrink-0 text-[#0f9cb0] dark:text-[#67e8f9]" aria-hidden="true" />
              </div>
              <div className="flex items-end justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="font-display text-3xl sm:text-[34px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[var(--text-primary)]">
                    {organization.memberCount}
                  </div>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">
                    {organization.divisionCount} divisions
                  </p>
                </div>
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/85 dark:border-white/14 bg-white/75 dark:bg-white/[0.08] font-display text-base font-bold tabular-nums text-[var(--text-primary)] shadow-[0_6px_14px_-8px_rgba(64,78,120,0.22)]"
                  title={`${organization.divisionCount} active divisions`}
                >
                  {organization.divisionCount}
                </div>
              </div>
            </Card>
          </section>

          {/* 2. Two Side-by-Side Frosted Glass Charts (mirrors Payout Timeline + Net vs Fees) */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card variant="default" padding="md" className="rounded-[22px] space-y-2">
              <h2 className="font-display text-[15px] font-bold tracking-[-0.015em] text-[var(--text-primary)]">
                Task Timeline
              </h2>
              <TaskTimelineChart
                data={timelineChartData.points}
                primaryLabel={timelineChartData.primaryLabel}
                secondaryLabel={timelineChartData.secondaryLabel}
              />
            </Card>

            <Card variant="default" padding="md" className="rounded-[22px] space-y-2">
              <h2 className="font-display text-[15px] font-bold tracking-[-0.015em] text-[var(--text-primary)]">
                Division Workload
              </h2>
              <WorkloadColumnsChart data={workloadChartData} />
            </Card>
          </div>

          {/* 3. Horizontal Floating Quick-Action Strip (mirrors New payout / Issue card / Search strip) */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('my-tasks')}
                className="inline-flex items-center gap-2 rounded-full border border-white/90 dark:border-white/16 bg-white/88 dark:bg-white/[0.12] backdrop-blur-xl px-4 py-2 text-xs font-semibold text-[#3b5bdb] dark:text-[#bfdbfe] shadow-[0_8px_20px_-10px_rgba(82,113,220,0.32),inset_0_1px_0_rgba(255,255,255,1)] dark:shadow-none hover:bg-white dark:hover:bg-white/[0.18] transition-colors cursor-pointer whitespace-nowrap"
              >
                <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                My Tasks ({myOpenTasks})
              </button>
              <button
                type="button"
                onClick={() => onNavigate('events')}
                className="inline-flex items-center gap-2 rounded-full border border-white/80 dark:border-white/12 bg-white/58 dark:bg-white/[0.06] backdrop-blur-xl px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] shadow-[0_6px_16px_-10px_rgba(64,78,120,0.20),inset_0_1px_0_rgba(255,255,255,0.88)] dark:shadow-none hover:bg-white/80 dark:hover:bg-white/[0.12] transition-colors cursor-pointer whitespace-nowrap"
              >
                <CalendarDays className="h-3.5 w-3.5 text-[#6e56cf] dark:text-[#c4b5fd]" aria-hidden="true" />
                Events
              </button>
              <button
                type="button"
                onClick={() => onNavigate('divisions')}
                className="inline-flex items-center gap-2 rounded-full border border-white/80 dark:border-white/12 bg-white/58 dark:bg-white/[0.06] backdrop-blur-xl px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] shadow-[0_6px_16px_-10px_rgba(64,78,120,0.20),inset_0_1px_0_rgba(255,255,255,0.88)] dark:shadow-none hover:bg-white/80 dark:hover:bg-white/[0.12] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Layers className="h-3.5 w-3.5 text-[#0f9cb0] dark:text-[#67e8f9]" aria-hidden="true" />
                Divisions
              </button>
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="inline-flex items-center gap-2 rounded-full border border-white/80 dark:border-white/12 bg-white/58 dark:bg-white/[0.06] backdrop-blur-xl px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] shadow-[0_6px_16px_-10px_rgba(64,78,120,0.20),inset_0_1px_0_rgba(255,255,255,0.88)] dark:shadow-none hover:bg-white/80 dark:hover:bg-white/[0.12] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5 text-[#5271dc] dark:text-[#93c5fd]" aria-hidden="true" />
                Upload
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('members')}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/75 dark:border-white/12 bg-white/48 dark:bg-white/[0.05] backdrop-blur-md px-3 py-1.5 font-mono text-[11px] text-[var(--text-secondary)] hover:bg-white/75 dark:hover:bg-white/[0.1] cursor-pointer whitespace-nowrap"
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              {organization.memberCount} team
            </button>
          </div>

          {/* 4. Bottom-Right Frosted Active Task Board Table (mirrors segmented filter + rows + blue action pills) */}
          <Card variant="default" padding="none" className="rounded-[22px]">
            <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                {/* Segmented Pill Tabs with glowing powder-blue active pill */}
                <div
                  role="tablist"
                  aria-label="Filter tasks by status"
                  className="flex items-center gap-1 overflow-x-auto rounded-full border border-white/75 dark:border-white/[0.12] bg-white/45 dark:bg-white/[0.05] backdrop-blur-md p-1 shadow-[inset_0_1px_2px_rgba(64,78,120,0.06)] dark:shadow-none"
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
                        className={`rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                          active
                            ? 'bg-gradient-to-r from-[#5a79e6] to-[#7c90f2] text-white shadow-[0_6px_16px_-6px_rgba(82,113,220,0.55),inset_0_1px_0_rgba(255,255,255,0.45)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/45 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        {filter.label}
                      </button>
                    );
                  })}
                </div>

                <SearchInput
                  containerClassName="w-full sm:w-48"
                  className="h-9 rounded-full text-xs"
                  placeholder="Search task or PIC..."
                  aria-label="Search tasks"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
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
                        Inspect
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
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
