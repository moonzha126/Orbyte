import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  FolderKanban,
  MapPin,
  Sparkles,
  User,
} from 'lucide-react';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { EmptyState } from './ui/EmptyState';
import { UserAvatar } from './ui/UserAvatar';
import { TaskDetailModal, type TaskUpdatePayload } from './TaskDetailModal';
import { useFirebase } from '../context/FirebaseContext';
import { useLanguage } from '../context/LanguageContext';
import { buildProgramCalendarItems } from '../lib/programLogic';
import {
  isManagerRole,
  type CampusEvent,
  type Organization,
  type OrganizationMember,
  type Program,
  type ProgramMilestone,
  type TaskItem,
  type TaskPriority,
} from '../types/campus';

type CalendarMode = 'day' | 'week' | 'month';
type KindFilter = 'all' | 'event' | 'task' | 'program';
type AccentKey = 'pink' | 'yellow' | 'purple' | 'mint' | 'blue';

interface CalendarEntry {
  id: string;
  dateKey: string;
  kind: 'event' | 'task' | 'program' | 'milestone';
  title: string;
  subtitle: string;
  accent: AccentKey;
  badgeLabel: string;
  secondaryTag?: string;
  metaText: string;
  eventId?: string;
  programId?: string;
  task?: TaskItem;
  isDone?: boolean;
  isSpanContinuation?: boolean;
}

const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const WEEKDAYS_FULL_EN = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
const WEEKDAYS_FULL_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

const ACCENT_STYLES: Record<
  AccentKey,
  {
    hex: string;
    card: string;
    tag: string;
    dot: string;
    cellTint: string;
    text: string;
  }
> = {
  pink: {
    hex: '#ed719b',
    card: 'border-[#ed719b] bg-[#fff5f8] dark:bg-[#3a1f2c] hover:shadow-[0_4px_12px_rgba(237,113,155,0.2)]',
    tag: 'bg-[#ed719b] text-white',
    dot: 'bg-[#ed719b]',
    cellTint: 'bg-[#ed719b]/[0.07] dark:bg-[#ed719b]/[0.12]',
    text: 'text-[#c23b6b] dark:text-[#ffb3cb]',
  },
  purple: {
    hex: '#9678c7',
    card: 'border-[#9678c7] bg-[#f7f4fc] dark:bg-[#2c2440] hover:shadow-[0_4px_12px_rgba(150,120,199,0.22)]',
    tag: 'bg-[#9678c7] text-white',
    dot: 'bg-[#9678c7]',
    cellTint: 'bg-[#9678c7]/[0.07] dark:bg-[#9678c7]/[0.13]',
    text: 'text-[#523b82] dark:text-[#d6c6f5]',
  },
  yellow: {
    hex: '#e0a916',
    card: 'border-[#e0a916] bg-[#fff9e6] dark:bg-[#3a3016] hover:shadow-[0_4px_12px_rgba(224,169,22,0.22)]',
    tag: 'bg-[#ffd447] text-[#25232b]',
    dot: 'bg-[#f0bc25]',
    cellTint: 'bg-[#ffd447]/[0.11] dark:bg-[#ffd447]/[0.11]',
    text: 'text-[#8c6700] dark:text-[#ffe380]',
  },
  mint: {
    hex: '#55b9a8',
    card: 'border-[#55b9a8] bg-[#effaf6] dark:bg-[#19332d] hover:shadow-[0_4px_12px_rgba(85,185,168,0.2)]',
    tag: 'bg-[#55b9a8] text-[#15312a]',
    dot: 'bg-[#55b9a8]',
    cellTint: 'bg-[#55b9a8]/[0.08] dark:bg-[#55b9a8]/[0.12]',
    text: 'text-[#217061] dark:text-[#8fe0d0]',
  },
  blue: {
    hex: '#54c4dc',
    card: 'border-[#54c4dc] bg-[#eff9fc] dark:bg-[#18313b] hover:shadow-[0_4px_12px_rgba(84,196,220,0.2)]',
    tag: 'bg-[#54c4dc] text-[#15323b]',
    dot: 'bg-[#54c4dc]',
    cellTint: 'bg-[#54c4dc]/[0.08] dark:bg-[#54c4dc]/[0.12]',
    text: 'text-[#1c7c93] dark:text-[#96e3f2]',
  },
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parseDateKey(raw: string): Date | null {
  if (!raw) return null;
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const d = new Date(year, month, day);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

function addDays(date: Date, delta: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta);
  return next;
}

function startOfWeek(date: Date): Date {
  return addDays(date, -date.getDay());
}

function getEventAccent(evt: CampusEvent): AccentKey {
  switch (evt.status) {
    case 'live':
      return 'pink';
    case 'preparation':
      return 'yellow';
    case 'completed':
      return 'mint';
    default:
      return 'purple';
  }
}

function getEventStatusLabel(status: CampusEvent['status'], isId: boolean): string {
  switch (status) {
    case 'live':
      return isId ? 'Berlangsung' : 'Ongoing';
    case 'preparation':
      return isId ? 'Persiapan' : 'Prep';
    case 'completed':
      return isId ? 'Selesai' : 'Done';
    default:
      return isId ? 'Mendatang' : 'Upcoming';
  }
}

function getTaskAccent(task: TaskItem): AccentKey {
  if (task.status === 'done') return 'mint';
  if (task.priority === 'high') return 'pink';
  if (task.priority === 'medium') return 'yellow';
  return 'blue';
}

function getTaskTagLabel(task: TaskItem, isId: boolean): string {
  if (task.status === 'done') return isId ? 'Selesai' : 'Done';
  if (task.priority === 'high') return isId ? 'Tinggi' : 'High';
  if (task.priority === 'medium') return isId ? 'Sedang' : 'Medium';
  return isId ? 'Rendah' : 'Low';
}

function expandEventDates(evt: CampusEvent): { key: string; isContinuation: boolean }[] {
  const start = parseDateKey(evt.date);
  if (!start) return [];
  const endRaw = evt.endDate ? parseDateKey(evt.endDate) : null;
  const end = endRaw && endRaw >= start ? endRaw : start;
  const result: { key: string; isContinuation: boolean }[] = [];
  let cursor = start;
  let guard = 0;
  while (cursor <= end && guard < 31) {
    result.push({ key: toDateKey(cursor), isContinuation: guard > 0 });
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return result;
}

export interface CalendarModuleProps {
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
}

export function CalendarModule({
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
}: CalendarModuleProps) {
  const { profile } = useFirebase();
  const { dict, language, locale, translateRole, formatShortDate } = useLanguage();
  const isId = language === 'id';
  const weekdays = isId ? WEEKDAYS_ID : WEEKDAYS_EN;
  const weekdaysFull = isId ? WEEKDAYS_FULL_ID : WEEKDAYS_FULL_EN;
  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);
  const todayKey = toDateKey(today);

  const [viewMode, setViewMode] = useState<CalendarMode>('month');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [divisionFilter, setDivisionFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [currentMonth, setCurrentMonth] = useState<Date>(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const [selectedDate, setSelectedDate] = useState<Date>(today);
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);

  const divisionOptions = useMemo(() => {
    const set = new Set<string>();
    tasks.forEach((t) => {
      if (t.divisionName) set.add(t.divisionName);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [tasks]);

  const allEntries = useMemo<CalendarEntry[]>(() => {
    const list: CalendarEntry[] = [];

    if (kindFilter === 'all' || kindFilter === 'event') {
      events.forEach((evt) => {
        const accent = getEventAccent(evt);
        const days = expandEventDates(evt);
        days.forEach(({ key, isContinuation }) => {
          list.push({
            id: `evt-${evt.id}-${key}`,
            dateKey: key,
            kind: 'event',
            title: evt.name,
            subtitle: evt.location || (isId ? 'Lokasi kampus' : 'Campus venue'),
            accent,
            badgeLabel: isContinuation
              ? isId ? 'Acara · Lanjutan' : 'Event · Cont.'
              : getEventStatusLabel(evt.status, isId),
            secondaryTag: evt.programName ?? (isId ? 'Acara' : 'Event'),
            metaText: evt.eventLeaderName || 'TBD',
            eventId: evt.id,
            isDone: evt.status === 'completed',
            isSpanContinuation: isContinuation,
          });
        });
      });
    }

    if (kindFilter === 'all' || kindFilter === 'task') {
      tasks.forEach((tsk) => {
        if (divisionFilter !== 'all' && tsk.divisionName !== divisionFilter) return;
        if (priorityFilter !== 'all' && tsk.priority !== priorityFilter) return;
        const parsed = parseDateKey(tsk.dueDate);
        if (!parsed) return;
        const key = toDateKey(parsed);
        list.push({
          id: `tsk-${tsk.id}`,
          dateKey: key,
          kind: 'task',
          title: tsk.title,
          subtitle: tsk.contextName || organization.shortName,
          accent: getTaskAccent(tsk),
          badgeLabel: getTaskTagLabel(tsk, isId),
          secondaryTag: tsk.divisionName || (isId ? 'Tugas' : 'Task'),
          metaText: tsk.picName || (isId ? 'Belum ditugaskan' : 'Unassigned'),
          task: tsk,
          isDone: tsk.status === 'done',
        });
      });
    }

    if (kindFilter === 'all' || kindFilter === 'program') {
      const programItems = buildProgramCalendarItems(programs, programMilestones);
      programItems.forEach((item) => {
        const parsed = parseDateKey(item.date);
        if (!parsed) return;
        const key = toDateKey(parsed);
        const isMilestone = item.kind === 'milestone';
        list.push({
          id: item.id,
          dateKey: key,
          kind: isMilestone ? 'milestone' : 'program',
          title: item.title,
          subtitle: item.programName,
          accent: item.isDone ? 'mint' : isMilestone ? 'yellow' : 'purple',
          badgeLabel: isMilestone
            ? (isId ? 'Target' : 'Milestone')
            : (isId ? 'Program' : 'Program'),
          secondaryTag: isMilestone
            ? (isId ? 'Milestone Program' : 'Program Milestone')
            : (isId ? 'Batas Program' : 'Program Deadline'),
          metaText: item.programName,
          programId: item.programId,
          isDone: item.isDone,
        });
      });
    }

    return list.sort((a, b) => {
      if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey);
      const rank = (k: CalendarEntry['kind']) =>
        k === 'event' ? 0 : k === 'program' ? 1 : k === 'milestone' ? 2 : 3;
      if (a.kind !== b.kind) return rank(a.kind) - rank(b.kind);
      return a.title.localeCompare(b.title);
    });
  }, [events, tasks, programs, programMilestones, kindFilter, divisionFilter, priorityFilter, organization.shortName, isId]);

  const entriesByDate = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>();
    for (const entry of allEntries) {
      const bucket = map.get(entry.dateKey);
      if (bucket) {
        bucket.push(entry);
      } else {
        map.set(entry.dateKey, [entry]);
      }
    }
    return map;
  }, [allEntries]);

  const selectedKey = toDateKey(selectedDate);
  const selectedDayEntries = entriesByDate.get(selectedKey) ?? [];

  const monthTitle = currentMonth.toLocaleDateString(locale, {
    month: 'long',
    year: 'numeric',
  });

  // Build 42-cell (6-week) or 35-cell (5-week) monthly calendar grid
  const monthGridCells = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const cellCount = firstWeekday + totalDays > 35 ? 42 : 35;

    const cells: { date: Date; key: string; inCurrentMonth: boolean }[] = [];
    for (let i = 0; i < cellCount; i += 1) {
      const d = new Date(year, month, i - firstWeekday + 1);
      cells.push({
        date: d,
        key: toDateKey(d),
        inCurrentMonth: d.getMonth() === month,
      });
    }
    return cells;
  }, [currentMonth]);

  // Week rows around selectedDate
  const weekDays = useMemo(() => {
    const start = startOfWeek(selectedDate);
    return Array.from({ length: 7 }, (_, i) => {
      const d = addDays(start, i);
      return { date: d, key: toDateKey(d) };
    });
  }, [selectedDate]);

  // Weekly & monthly item counts for the greeting summary card
  const weekCount = useMemo(() => {
    return weekDays.reduce((acc, wd) => acc + (entriesByDate.get(wd.key)?.length ?? 0), 0);
  }, [weekDays, entriesByDate]);

  const monthCount = useMemo(() => {
    const prefix = `${currentMonth.getFullYear()}-${pad2(currentMonth.getMonth() + 1)}-`;
    return allEntries.filter((e) => e.dateKey.startsWith(prefix)).length;
  }, [allEntries, currentMonth]);

  const nextScheduledDate = useMemo(() => {
    if (monthCount > 0 || allEntries.length === 0) return null;
    const prefix = `${currentMonth.getFullYear()}-${pad2(currentMonth.getMonth() + 1)}-`;
    const upcoming =
      allEntries.find((e) => e.dateKey >= todayKey) ?? allEntries[0];
    if (!upcoming || upcoming.dateKey.startsWith(prefix)) return null;
    return parseDateKey(upcoming.dateKey);
  }, [monthCount, allEntries, currentMonth, todayKey]);

  const handleSelectDate = (date: Date) => {
    setSelectedDate(date);
    if (
      date.getMonth() !== currentMonth.getMonth() ||
      date.getFullYear() !== currentMonth.getFullYear()
    ) {
      setCurrentMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    }
  };

  const handlePrev = () => {
    if (viewMode === 'day') {
      handleSelectDate(addDays(selectedDate, -1));
    } else if (viewMode === 'week') {
      handleSelectDate(addDays(selectedDate, -7));
    } else {
      setCurrentMonth(
        (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1),
      );
    }
  };

  const handleNext = () => {
    if (viewMode === 'day') {
      handleSelectDate(addDays(selectedDate, 1));
    } else if (viewMode === 'week') {
      handleSelectDate(addDays(selectedDate, 7));
    } else {
      setCurrentMonth(
        (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1),
      );
    }
  };

  const handleToday = () => {
    setSelectedDate(today);
    setCurrentMonth(new Date(today.getFullYear(), today.getMonth(), 1));
  };

  const handleEntryClick = (entry: CalendarEntry) => {
    if (entry.kind === 'event' && entry.eventId) {
      onOpenEvent(entry.eventId);
    } else if ((entry.kind === 'program' || entry.kind === 'milestone') && entry.programId) {
      onOpenProgram?.(entry.programId);
    } else if (entry.kind === 'task' && entry.task) {
      setSelectedTask(entry.task);
    }
  };

  const firstName = (profile?.fullName || (isId ? 'Anggota' : 'Member')).split(' ')[0];
  const selectedWeekdayLabel = selectedDate.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'long',
    weekday: 'long',
  });

  const headingText =
    viewMode === 'day'
      ? selectedDate.toLocaleDateString(locale, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      : viewMode === 'week'
      ? `${weekDays[0].date.toLocaleDateString(locale, {
          day: 'numeric',
          month: 'short',
        })} – ${weekDays[6].date.toLocaleDateString(locale, {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })}`
      : monthTitle;

  return (
    <div className="grid w-full min-w-0 grid-cols-1 gap-5 lg:grid-cols-12 items-start">
      {/* LEFT PANEL: Profile Greeting, Mini Monthly Calendar & Color Legend */}
      <aside className="min-w-0 lg:col-span-3 space-y-4">
        <Card variant="default" padding="md" className="space-y-4">
          {/* Org & Member Profile */}
          <div className="flex items-center gap-3 pb-3 border-b-2 border-[#f1a4b9]">
            <UserAvatar
              src={profile?.photoURL}
              name={profile?.fullName || 'Member'}
              initials={profile?.initials || 'M'}
              size="md"
              tone="pink"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-bold text-[var(--text-primary)]">
                {profile?.fullName || 'Member'}
              </div>
              <div className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                {organization.shortName} · {translateRole(organization.currentUserRole)}
              </div>
            </div>
          </div>

          {/* Mini Calendar */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="font-display text-sm font-bold text-[var(--text-primary)]">
                {monthTitle}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={dict.calendar.prevMonth}
                  onClick={() =>
                    setCurrentMonth(
                      (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1),
                    )
                  }
                  className="flex h-7 w-7 items-center justify-center rounded-[7px] hover:bg-[var(--bg-surface-muted)] text-[var(--text-primary)] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={dict.calendar.nextMonth}
                  onClick={() =>
                    setCurrentMonth(
                      (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1),
                    )
                  }
                  className="flex h-7 w-7 items-center justify-center rounded-[7px] hover:bg-[var(--bg-surface-muted)] text-[var(--text-primary)] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-y-1 text-center">
              {weekdays.map((wd) => (
                <div
                  key={wd}
                  className="pb-1 font-mono text-[10px] font-bold text-[var(--text-muted)]"
                >
                  {wd.slice(0, 2)}
                </div>
              ))}
              {monthGridCells.map((cell) => {
                const cellEntries = entriesByDate.get(cell.key) ?? [];
                const isSelected = cell.key === selectedKey;
                const isToday = cell.key === todayKey;
                const uniqueColors = Array.from(
                  new Set(cellEntries.map((e) => e.accent)),
                ).slice(0, 3);

                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => handleSelectDate(cell.date)}
                    className={`relative flex flex-col items-center justify-center rounded-[8px] py-1.5 text-[11px] transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#ed719b] text-white font-bold shadow-[1px_1px_0px_0px_#25232b]'
                        : isToday
                        ? 'bg-[#ed719b]/15 text-[#d94b7b] dark:text-[#ffb3cb] font-bold'
                        : cell.inCurrentMonth
                        ? 'text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] font-medium'
                        : 'text-[var(--text-muted)]/50 hover:bg-[var(--bg-surface-muted)]/60'
                    }`}
                  >
                    <span className="leading-none tabular-nums">
                      {cell.date.getDate()}
                    </span>
                    <span className="mt-1 flex h-1.5 items-center gap-0.5">
                      {uniqueColors.map((accent) => (
                        <span
                          key={accent}
                          className={`h-1 w-1 rounded-full ${
                            isSelected ? 'bg-white' : ACCENT_STYLES[accent].dot
                          }`}
                        />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </Card>

        {/* Greeting & Schedule Summary Card */}
        <Card variant="yellow" padding="md" className="space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-lg sm:text-xl font-bold tracking-[-0.02em] text-[#25232b] dark:text-[#f1f4ff]">
                {isId ? `Halo, ${firstName}!` : `Hello, ${firstName}!`}
              </h3>
              <p className="font-mono text-xs text-[#25232b]/80 dark:text-[#d5def2]">
                {selectedWeekdayLabel}
              </p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[#25232b]/20 bg-[#fffdf8]/90 text-[#25232b] dark:border-[#ffe44d]/60 dark:bg-[#ffe44d]/20 dark:text-[#ffef66]">
              <Sparkles className="h-4 w-4" />
            </div>
          </div>
          <p className="text-sm leading-relaxed text-[#25232b]/90 dark:text-[#d5def2]">
            {isId ? (
              <>
                <strong className="dark:text-[#f1f4ff]">{weekCount}</strong> item minggu ini dan{' '}
                <strong className="dark:text-[#f1f4ff]">{monthCount}</strong> pada{' '}
                {currentMonth.toLocaleDateString(locale, { month: 'long' })}.
              </>
            ) : (
              <>
                <strong className="dark:text-[#f1f4ff]">{weekCount}</strong> item{weekCount === 1 ? '' : 's'} this week and{' '}
                <strong className="dark:text-[#f1f4ff]">{monthCount}</strong> in{' '}
                {currentMonth.toLocaleDateString(locale, { month: 'long' })}.
              </>
            )}
          </p>
          {nextScheduledDate ? (
            <button
              type="button"
              onClick={() => handleSelectDate(nextScheduledDate)}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#25232b]/20 bg-[#fffdf8]/95 px-3 py-1.5 font-mono text-xs font-semibold text-[#25232b] hover:bg-[#fffdf8] dark:border-[#ffe44d]/60 dark:bg-[#19243c] dark:text-[#ffef66] dark:hover:bg-[#202d48] cursor-pointer"
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              {isId ? 'Ke ' : 'Jump to '}
              {nextScheduledDate.toLocaleDateString(locale, {
                month: 'short',
                year: 'numeric',
              })}
            </button>
          ) : null}
        </Card>

        {/* Color Legend */}
        <Card variant="violet" padding="md" className="space-y-3">
          <div className="font-display text-sm font-bold text-[var(--text-primary)]">
            {isId ? 'Panduan Warna' : 'Color Guide'}
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-xs text-[var(--text-secondary)]">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#ed719b] shrink-0" />
              <span className="truncate">{isId ? 'Tinggi / Live' : 'High / Live'}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#f0bc25] shrink-0" />
              <span className="truncate">{isId ? 'Sedang / Prep' : 'Medium / Prep'}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#9678c7] shrink-0" />
              <span className="truncate">{isId ? 'Acara Mendatang' : 'Event Upcoming'}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#54c4dc] shrink-0" />
              <span className="truncate">{isId ? 'Prioritas Rendah' : 'Low Priority'}</span>
            </div>
            <div className="flex items-center gap-2 col-span-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#55b9a8] shrink-0" />
              <span>{isId ? 'Acara / Tugas Selesai' : 'Completed Event / Task'}</span>
            </div>
          </div>
        </Card>
      </aside>

      {/* RIGHT PANEL: Main Calendar & Timetable */}
      <div className="min-w-0 lg:col-span-9 space-y-4">
        <Card variant="default" padding="none" className="overflow-hidden w-full min-w-0">
          {/* Top Scope Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b-2 border-[#f1a4b9] px-3.5 sm:px-5 pt-4 pb-3">
            <div className="flex w-full sm:w-auto flex-wrap items-center gap-x-3.5 gap-y-2 sm:gap-5" role="tablist" aria-label={isId ? 'Kategori jadwal' : 'Schedule category'}>
              {(
                [
                  { id: 'all', label: isId ? 'Semua Jadwal' : 'All Schedule' },
                  { id: 'event', label: dict.calendar.eventsLabel },
                  { id: 'task', label: isId ? 'Tugas' : 'Tasks' },
                  { id: 'program', label: isId ? 'Program & Milestone' : 'Programs & Milestones' },
                ] as const
              ).map((tab) => {
                const active = kindFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setKindFilter(tab.id)}
                    className={`flex items-center gap-1.5 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'text-[#d94b7b] dark:text-[#ff8ab2]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {tab.id === 'event' ? (
                      <CalendarIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                    ) : tab.id === 'task' ? (
                      <CheckSquare className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                    ) : tab.id === 'program' ? (
                      <FolderKanban className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                    ) : (
                      <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                    )}
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap">
              {allEntries.length} {isId ? 'total item' : 'total items'}
            </div>
          </div>

          {/* Heading + Filters + View Toggle */}
          <div className="px-3.5 sm:px-5 py-4 space-y-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/35">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <h2 className="min-w-0 font-display text-lg sm:text-xl font-bold text-[var(--text-primary)] md:text-2xl break-words">
                {headingText}
              </h2>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button variant="outline" size="sm" onClick={handlePrev} aria-label={isId ? 'Sebelumnya' : 'Previous'}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button variant="secondary" size="sm" onClick={handleToday}>
                  {dict.calendar.today}
                </Button>
                <Button variant="outline" size="sm" onClick={handleNext} aria-label={isId ? 'Berikutnya' : 'Next'}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex min-w-0 flex-wrap items-center gap-2.5 text-xs font-semibold text-[var(--text-secondary)]">
                {divisionOptions.length > 0 && (kindFilter === 'all' || kindFilter === 'task') ? (
                  <label className="flex min-w-0 max-w-full items-center gap-1.5">
                    <span className="shrink-0">{isId ? 'Divisi:' : 'Division:'}</span>
                    <select
                      value={divisionFilter}
                      onChange={(e) => setDivisionFilter(e.target.value)}
                      className="min-w-0 max-w-[140px] sm:max-w-[200px] truncate rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-bold text-[#d94b7b] dark:text-[#ff8ab2] cursor-pointer"
                    >
                      <option value="all">{dict.common.all}</option>
                      {divisionOptions.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}

                {(kindFilter === 'all' || kindFilter === 'task') ? (
                  <label className="flex min-w-0 max-w-full items-center gap-1.5">
                    <span className="shrink-0">{isId ? 'Prioritas:' : 'Priority:'}</span>
                    <select
                      value={priorityFilter}
                      onChange={(e) =>
                        setPriorityFilter(e.target.value as 'all' | TaskPriority)
                      }
                      className="min-w-0 max-w-[120px] sm:max-w-none rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-bold text-[#d94b7b] dark:text-[#ff8ab2] cursor-pointer"
                    >
                      <option value="all">{dict.common.all}</option>
                      <option value="high">{isId ? 'Tinggi' : 'High'}</option>
                      <option value="medium">{isId ? 'Sedang' : 'Medium'}</option>
                      <option value="low">{isId ? 'Rendah' : 'Low'}</option>
                    </select>
                  </label>
                ) : null}
              </div>

              <div
                className="inline-flex shrink-0 rounded-[9px] border border-[var(--border-strong)] bg-[#6f7fa1] p-0.5 dark:bg-[#2c2a3a]"
                role="tablist"
                aria-label={isId ? 'Mode tampilan kalender' : 'Calendar view mode'}
              >
                {(
                  [
                    { id: 'day', label: isId ? 'Hari' : 'Day' },
                    { id: 'week', label: dict.calendar.week },
                    { id: 'month', label: dict.calendar.month },
                  ] as const
                ).map((mode) => {
                  const active = viewMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setViewMode(mode.id)}
                      className={`rounded-[7px] px-2.5 sm:px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-white text-[#35415d] shadow-xs dark:bg-[#9b7bff] dark:text-[#f1f4ff]'
                          : 'text-white/90 hover:text-white'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* VIEW 1: MONTH (Full Colored Monthly Calendar Grid — non-clipped on mobile!) */}
          {viewMode === 'month' ? (
            <>
              {/* Mobile compact full-width 7-column calendar (zero horizontal clipping) */}
              <div className="sm:hidden w-full">
                <div className="grid grid-cols-7 border-b border-[var(--border-default)] bg-[var(--bg-surface-muted)]/60">
                  {weekdays.map((wd) => (
                    <div
                      key={wd}
                      className="py-2 text-center font-mono text-[10px] font-bold uppercase tracking-wide text-[var(--text-muted)] border-r border-[var(--border-subtle)] last:border-r-0"
                    >
                      {wd.slice(0, 2)}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7">
                  {monthGridCells.map((cell) => {
                    const cellEntries = entriesByDate.get(cell.key) ?? [];
                    const isSelected = cell.key === selectedKey;
                    const isToday = cell.key === todayKey;
                    const primaryTint =
                      cellEntries.length > 0
                        ? ACCENT_STYLES[cellEntries[0].accent].cellTint
                        : '';
                    const dots = cellEntries.slice(0, 3);

                    return (
                      <button
                        key={`m-${cell.key}`}
                        type="button"
                        onClick={() => handleSelectDate(cell.date)}
                        className={`flex min-h-[58px] min-w-0 flex-col items-center justify-start gap-1 border-r border-b border-[var(--border-subtle)] p-1 transition-colors cursor-pointer ${
                          primaryTint
                        } ${!cell.inCurrentMonth ? 'opacity-45' : ''} ${
                          isSelected
                            ? 'ring-2 ring-inset ring-[#ed719b] bg-[#ed719b]/[0.14]'
                            : ''
                        }`}
                      >
                        <span
                          className={`inline-flex h-6 min-w-6 items-center justify-center rounded-[7px] px-1 font-mono text-[11px] font-bold tabular-nums ${
                            isToday
                              ? 'bg-[#ed719b] text-white'
                              : isSelected
                              ? 'bg-[#25232b] text-white dark:bg-[#9b7bff] dark:text-[#f1f4ff]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {cell.date.getDate()}
                        </span>
                        {dots.length > 0 ? (
                          <span className="flex w-full flex-col gap-0.5 px-0.5">
                            {dots.map((entry) => (
                              <span
                                key={entry.id}
                                className={`h-1.5 w-full rounded-full ${ACCENT_STYLES[entry.accent].dot}`}
                              />
                            ))}
                            {cellEntries.length > 3 ? (
                              <span className="text-center font-mono text-[8px] font-bold leading-none text-[var(--brand-primary)]">
                                +{cellEntries.length - 3}
                              </span>
                            ) : null}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tablet & Desktop full detailed monthly timetable grid */}
              <div className="hidden sm:block overflow-x-auto">
                <div className="min-w-[640px]">
                  {/* Weekday Header */}
                  <div className="grid grid-cols-7 border-b border-[var(--border-default)] bg-[var(--bg-surface-muted)]/60">
                    {weekdays.map((wd) => (
                      <div
                        key={wd}
                        className="px-2 py-2.5 text-center font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] border-r border-[var(--border-subtle)] last:border-r-0"
                      >
                        {wd}
                      </div>
                    ))}
                  </div>

                  {/* Day Cells */}
                  <div className="grid grid-cols-7">
                    {monthGridCells.map((cell) => {
                      const cellEntries = entriesByDate.get(cell.key) ?? [];
                      const isSelected = cell.key === selectedKey;
                      const isToday = cell.key === todayKey;
                      const primaryTint =
                        cellEntries.length > 0
                          ? ACCENT_STYLES[cellEntries[0].accent].cellTint
                          : '';

                      return (
                        <div
                          key={cell.key}
                          onClick={() => handleSelectDate(cell.date)}
                          className={`min-h-[112px] p-1.5 border-r border-b border-[var(--border-subtle)] transition-colors cursor-pointer flex flex-col gap-1 ${
                            primaryTint
                          } ${
                            !cell.inCurrentMonth ? 'opacity-50' : ''
                          } ${
                            isSelected
                              ? 'ring-2 ring-inset ring-[#ed719b] bg-[#ed719b]/[0.12]'
                              : 'hover:bg-[var(--bg-surface-muted)]/60'
                          }`}
                        >
                          <div className="flex items-center justify-between px-0.5">
                            <span
                              className={`inline-flex h-6 min-w-6 items-center justify-center rounded-[7px] px-1 font-mono text-xs font-bold tabular-nums ${
                                isToday
                                  ? 'bg-[#ed719b] text-white'
                                  : isSelected
                                  ? 'bg-[#25232b] text-white dark:bg-[#9b7bff] dark:text-[#f1f4ff]'
                                  : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {cell.date.getDate()}
                            </span>
                            {cellEntries.length > 0 ? (
                              <span className="font-mono text-[9px] font-bold text-[var(--text-muted)]">
                                {cellEntries.length}
                              </span>
                            ) : null}
                          </div>

                          <div className="flex flex-col gap-1 min-w-0">
                            {cellEntries.slice(0, 3).map((entry) => {
                              const style = ACCENT_STYLES[entry.accent];
                              return (
                                <button
                                  key={entry.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSelectDate(cell.date);
                                    handleEntryClick(entry);
                                  }}
                                  title={`${entry.title} — ${entry.subtitle}`}
                                  className={`w-full rounded-[6px] border px-1.5 py-1 text-left transition-transform hover:-translate-y-[1px] cursor-pointer ${style.card}`}
                                >
                                  <div className="flex items-center gap-1 min-w-0">
                                    <span
                                      className={`shrink-0 rounded-[4px] px-1 py-[1px] font-mono text-[8px] font-bold uppercase leading-none ${style.tag}`}
                                    >
                                      {entry.kind === 'event'
                                        ? (isId ? 'ACR' : 'EVT')
                                        : entry.kind === 'program'
                                        ? 'PRG'
                                        : entry.kind === 'milestone'
                                        ? 'MLS'
                                        : entry.badgeLabel}
                                    </span>
                                    <span
                                      className={`truncate text-[10px] font-semibold leading-tight text-[var(--text-primary)] ${
                                        entry.isDone ? 'line-through opacity-75' : ''
                                      }`}
                                    >
                                      {entry.title}
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                            {cellEntries.length > 3 ? (
                              <span className="px-1 font-mono text-[10px] font-bold text-[var(--brand-primary)]">
                                +{cellEntries.length - 3} {isId ? 'lagi' : 'more'}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          ) : null}

          {/* VIEW 2: WEEK (Stacked cards on mobile + Timetable grid on desktop) */}
          {viewMode === 'week' ? (
            <>
              <div className="sm:hidden divide-y divide-[var(--border-subtle)]">
                {weekDays.map((wd) => {
                  const dayItems = entriesByDate.get(wd.key) ?? [];
                  const isToday = wd.key === todayKey;
                  const isSelected = wd.key === selectedKey;
                  return (
                    <div
                      key={`mw-${wd.key}`}
                      onClick={() => handleSelectDate(wd.date)}
                      className={`p-3.5 space-y-2 cursor-pointer ${
                        isSelected ? 'bg-[#ed719b]/[0.08]' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex h-7 min-w-7 items-center justify-center rounded-[8px] px-1.5 font-mono text-xs font-bold tabular-nums ${
                              isToday
                                ? 'bg-[#ed719b] text-white'
                                : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                            }`}
                          >
                            {wd.date.getDate()}
                          </span>
                          <span className="text-sm font-bold text-[var(--text-primary)]">
                            {weekdaysFull[wd.date.getDay()]}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          {dayItems.length} {isId ? 'item' : `item${dayItems.length === 1 ? '' : 's'}`}
                        </span>
                      </div>
                      {dayItems.length > 0 ? (
                        <div className="space-y-1.5">
                          {dayItems.map((entry) => {
                            const style = ACCENT_STYLES[entry.accent];
                            return (
                              <button
                                key={entry.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleEntryClick(entry);
                                }}
                                className={`w-full rounded-[10px] border p-2.5 text-left cursor-pointer ${style.card}`}
                              >
                                <div className="flex items-center justify-between gap-2 min-w-0">
                                  <span
                                    className={`truncate text-xs font-bold text-[var(--text-primary)] ${
                                      entry.isDone ? 'line-through opacity-75' : ''
                                    }`}
                                  >
                                    {entry.title}
                                  </span>
                                  <span
                                    className={`shrink-0 rounded-[4px] px-1.5 py-0.5 font-mono text-[9px] font-bold ${style.tag}`}
                                  >
                                    {entry.badgeLabel}
                                  </span>
                                </div>
                                <div className={`mt-1 text-[10px] font-medium truncate ${style.text}`}>
                                  {entry.subtitle} · {entry.metaText}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              <div className="hidden sm:block overflow-x-auto">
              <div className="min-w-[660px]">
                <div className="grid grid-cols-[92px_repeat(3,minmax(0,1fr))] border-b border-[var(--border-default)] bg-[var(--bg-surface-muted)]/60">
                  <div className="p-2.5 border-r border-[var(--border-subtle)]" />
                  <div className="p-2.5 text-center text-xs font-bold text-[var(--text-primary)] border-r border-[var(--border-subtle)]">
                    {dict.calendar.eventsLabel}
                  </div>
                  <div className="p-2.5 text-center text-xs font-bold text-[var(--text-primary)] border-r border-[var(--border-subtle)]">
                    {isId ? 'Tugas Prioritas / Aktif' : 'Priority / Active Tasks'}
                  </div>
                  <div className="p-2.5 text-center text-xs font-bold text-[var(--text-primary)]">
                    {isId ? 'Lainnya / Selesai' : 'Other / Done'}
                  </div>
                </div>

                {weekDays.map((wd) => {
                  const dayItems = entriesByDate.get(wd.key) ?? [];
                  const eventItems = dayItems.filter(
                    (i) => i.kind === 'event' || i.kind === 'program' || i.kind === 'milestone',
                  );
                  const activeTasks = dayItems.filter(
                    (i) => i.kind === 'task' && !i.isDone && i.task?.priority !== 'low',
                  );
                  const otherTasks = dayItems.filter(
                    (i) => i.kind === 'task' && (i.isDone || i.task?.priority === 'low'),
                  );
                  const isToday = wd.key === todayKey;
                  const isSelected = wd.key === selectedKey;

                  const renderSlot = (items: CalendarEntry[], tinted: boolean) => (
                    <div
                      className={`min-h-[82px] p-2 border-r border-[var(--border-subtle)] last:border-r-0 space-y-1.5 ${
                        tinted ? 'bg-[#ed719b]/[0.09]' : ''
                      }`}
                    >
                      {items.map((entry) => {
                        const style = ACCENT_STYLES[entry.accent];
                        return (
                          <button
                            key={entry.id}
                            type="button"
                            onClick={() => handleEntryClick(entry)}
                            className={`w-full rounded-[8px] border p-2 text-left transition-transform hover:-translate-y-[1px] cursor-pointer ${style.card}`}
                          >
                            <div
                              className={`text-xs font-bold leading-snug text-[var(--text-primary)] truncate ${
                                entry.isDone ? 'line-through opacity-75' : ''
                              }`}
                            >
                              {entry.title}
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1">
                              <span
                                className={`rounded-[4px] px-1.5 py-0.5 font-mono text-[9px] font-bold ${style.tag}`}
                              >
                                {entry.badgeLabel}
                              </span>
                              {entry.secondaryTag ? (
                                <span className="rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-secondary)] truncate max-w-[120px]">
                                  {entry.secondaryTag}
                                </span>
                              ) : null}
                            </div>
                            <div className={`mt-1 text-[10px] font-semibold truncate ${style.text}`}>
                              {entry.metaText}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  );

                  return (
                    <div
                      key={wd.key}
                      onClick={() => handleSelectDate(wd.date)}
                      className={`grid grid-cols-[92px_repeat(3,minmax(0,1fr))] border-b border-[var(--border-subtle)] last:border-b-0 cursor-pointer ${
                        isSelected ? 'bg-[#ed719b]/[0.06]' : ''
                      }`}
                    >
                      <div className="flex flex-col items-center justify-center p-2 border-r border-[var(--border-subtle)] text-center">
                        <span
                          className={`font-display text-lg font-bold leading-tight tabular-nums ${
                            isToday ? 'text-[#d94b7b] dark:text-[#ff8ab2]' : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {wd.date.getDate()}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          {weekdaysFull[wd.date.getDay()]}
                        </span>
                      </div>
                      {renderSlot(eventItems, isSelected && eventItems.length > 0)}
                      {renderSlot(activeTasks, isSelected && activeTasks.length > 0)}
                      {renderSlot(otherTasks, isSelected && otherTasks.length > 0)}
                    </div>
                  );
                })}
              </div>
              </div>
            </>
          ) : null}

          {/* VIEW 3: DAY (Focused Agenda) */}
          {viewMode === 'day' ? (
            <div className="p-5 space-y-3">
              {selectedDayEntries.length === 0 ? (
                <EmptyState
                  icon={<CalendarIcon className="h-5 w-5" />}
                  title={isId ? 'Tidak ada acara atau tugas hari ini' : 'No events or tasks on this day'}
                  description={
                    isId
                      ? 'Pilih tanggal lain yang ditandai pada kalender mini atau beralih ke tampilan Bulan untuk melihat jadwal lengkap.'
                      : 'Pick another highlighted date on the mini calendar or switch to Month view to browse the full schedule.'
                  }
                />
              ) : (
                selectedDayEntries.map((entry) => {
                  const style = ACCENT_STYLES[entry.accent];
                  return (
                    <div
                      key={entry.id}
                      onClick={() => handleEntryClick(entry)}
                      className={`flex flex-col gap-3 rounded-[12px] border-2 p-4 sm:flex-row sm:items-center sm:justify-between cursor-pointer transition-transform hover:-translate-y-[1px] ${style.card}`}
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-[5px] px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${style.tag}`}
                          >
                            {entry.kind === 'event'
                              ? (isId ? 'Acara' : 'Event')
                              : entry.kind === 'program'
                              ? 'Program'
                              : entry.kind === 'milestone'
                              ? 'Milestone'
                              : (isId ? 'Tugas' : 'Task')} · {entry.badgeLabel}
                          </span>
                          {entry.secondaryTag ? (
                            <span className="font-mono text-[11px] text-[var(--text-muted)]">
                              {entry.secondaryTag}
                            </span>
                          ) : null}
                        </div>
                        <div
                          className={`font-display text-base font-bold text-[var(--text-primary)] ${
                            entry.isDone ? 'line-through opacity-75' : ''
                          }`}
                        >
                          {entry.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
                          <span className="inline-flex items-center gap-1">
                            {entry.kind === 'event' ? (
                              <MapPin className="h-3.5 w-3.5" />
                            ) : entry.kind === 'program' ? (
                              <FolderKanban className="h-3.5 w-3.5" />
                            ) : entry.kind === 'milestone' ? (
                              <Flag className="h-3.5 w-3.5" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            {entry.subtitle}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <User className="h-3.5 w-3.5" />
                            {entry.metaText}
                          </span>
                        </div>
                      </div>
                      <Button variant="secondary" size="sm" onClick={(e) => {
                        e.stopPropagation();
                        handleEntryClick(entry);
                      }}>
                        {entry.kind === 'event'
                          ? isId ? 'Buka Acara' : 'Open Event'
                          : entry.kind === 'program' || entry.kind === 'milestone'
                          ? isId ? 'Buka Program' : 'Open Program'
                          : isId ? 'Lihat Tugas' : 'View Task'}
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          ) : null}
        </Card>

        {/* Selected Day Quick Agenda below Month & Week views */}
        {viewMode !== 'day' ? (
          <Card variant="default" padding="md" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1">
                <h3 className="font-display text-lg sm:text-xl font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                  {isId
                    ? `Jadwal untuk ${formatShortDate(selectedKey)}`
                    : `Schedule for ${formatShortDate(selectedKey)}`}
                </h3>
                <p className="text-sm text-[var(--text-secondary)]">
                  {selectedDayEntries.length === 0
                    ? dict.calendar.noItemsOnDay
                    : isId
                    ? `${selectedDayEntries.length} item terjadwal — klik item untuk melihat detail.`
                    : `${selectedDayEntries.length} scheduled item${selectedDayEntries.length === 1 ? '' : 's'} — click any item for details.`}
                </p>
              </div>
              {selectedDayEntries.length > 0 ? (
                <Badge tone="pink" icon={<CalendarIcon className="h-3 w-3" />}>
                  {selectedDayEntries.length} {isId ? 'item' : `item${selectedDayEntries.length === 1 ? '' : 's'}`}
                </Badge>
              ) : null}
            </div>

            {selectedDayEntries.length > 0 ? (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {selectedDayEntries.map((entry) => {
                  const style = ACCENT_STYLES[entry.accent];
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => handleEntryClick(entry)}
                      className={`flex items-start justify-between gap-3 rounded-[10px] border p-3 text-left transition-transform hover:-translate-y-[1px] cursor-pointer ${style.card}`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`rounded-[4px] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${style.tag}`}
                          >
                            {entry.kind === 'event'
                              ? (isId ? 'Acara' : 'Event')
                              : entry.kind === 'program'
                              ? 'Program'
                              : entry.kind === 'milestone'
                              ? 'Milestone'
                              : (isId ? 'Tugas' : 'Task')} · {entry.badgeLabel}
                          </span>
                        </div>
                        <div
                          className={`text-sm font-bold text-[var(--text-primary)] truncate ${
                            entry.isDone ? 'line-through opacity-75' : ''
                          }`}
                        >
                          {entry.title}
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] truncate">
                          {entry.subtitle} · {entry.metaText}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </Card>
        ) : null}
      </div>

      <TaskDetailModal
        task={selectedTask}
        canManage={isManagerRole(organization.currentUserRole)}
        currentUid={currentUid}
        currentUserName={profile?.fullName}
        members={members}
        onUpdateTask={onUpdateTask}
        onDeleteTask={onDeleteTask}
        onClose={() => setSelectedTask(null)}
      />
    </div>
  );
}
