import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Bell,
  BellOff,
  BellRing,
  Building2,
  CalendarDays,
  CheckCheck,
  CheckSquare,
  FolderKanban,
  Layers,
  Megaphone,
  Users,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import type { NavRoute, NotificationCategory, OrgNotification } from '../types/campus';

type FilterTab = 'all' | 'unread' | 'organization' | 'program' | 'event';

export interface NotificationBellProps {
  notifications: OrgNotification[];
  unreadCount: number;
  onMarkAllRead: () => void;
  onSelectNotification: (item: OrgNotification) => void;
}

function getCategoryMeta(category: NotificationCategory, isId: boolean) {
  switch (category) {
    case 'program':
      return {
        label: isId ? 'Program' : 'Program',
        icon: <FolderKanban className="h-3.5 w-3.5 text-[#0f9cb0] dark:text-[#43e6d1]" aria-hidden="true" />,
        bg: 'bg-[#dff7f5] dark:bg-[#43e6d1]/16 border-[#8bd3df]/60 dark:border-[#43e6d1]/30',
      };
    case 'event':
      return {
        label: isId ? 'Acara' : 'Event',
        icon: <CalendarDays className="h-3.5 w-3.5 text-[#c2255c] dark:text-[#ff718a]" aria-hidden="true" />,
        bg: 'bg-[#fce8f2] dark:bg-[#ff718a]/16 border-[#f3b6d0]/60 dark:border-[#ff718a]/30',
      };
    case 'task':
      return {
        label: isId ? 'Tugas' : 'Task',
        icon: <CheckSquare className="h-3.5 w-3.5 text-[#b86d00] dark:text-[#ffea5c] dark:drop-shadow-[0_0_6px_rgba(255,228,77,0.65)]" aria-hidden="true" />,
        bg: 'bg-[#fff6cc] dark:bg-[#ffe44d]/20 border-[#f4d27d]/80 dark:border-[#ffe44d]/45',
      };
    case 'division':
      return {
        label: isId ? 'Divisi' : 'Division',
        icon: <Layers className="h-3.5 w-3.5 text-[#5c3cd1] dark:text-[#c4b5fd]" aria-hidden="true" />,
        bg: 'bg-[#efeaff] dark:bg-[#9b7bff]/18 border-[#c5b6f5]/60 dark:border-[#9b7bff]/32',
      };
    case 'announcement':
      return {
        label: isId ? 'Pengumuman' : 'Notice',
        icon: <Megaphone className="h-3.5 w-3.5 text-[#3557cf] dark:text-[#8cd4ff]" aria-hidden="true" />,
        bg: 'bg-[#e6efff] dark:bg-[#45b8ff]/16 border-[#a8c6f8]/60 dark:border-[#45b8ff]/30',
      };
    case 'meeting':
      return {
        label: isId ? 'Rapat AI' : 'Meet AI',
        icon: <AudioLines className="h-3.5 w-3.5 text-[#b86d00] dark:text-[#ffea5c] dark:drop-shadow-[0_0_6px_rgba(255,228,77,0.65)]" aria-hidden="true" />,
        bg: 'bg-[#fff6cc] dark:bg-[#ffe44d]/20 border-[#f4d27d]/80 dark:border-[#ffe44d]/45',
      };
    case 'member':
      return {
        label: isId ? 'Anggota' : 'Member',
        icon: <Users className="h-3.5 w-3.5 text-[#4c3399] dark:text-[#cab9ff]" aria-hidden="true" />,
        bg: 'bg-[#ede9ff] dark:bg-[#9b7bff]/18 border-[#c5b6f5]/60 dark:border-[#9b7bff]/32',
      };
    case 'organization':
    default:
      return {
        label: isId ? 'Organisasi' : 'Organization',
        icon: <Building2 className="h-3.5 w-3.5 text-[#3557cf] dark:text-[#8cd4ff]" aria-hidden="true" />,
        bg: 'bg-[#e6efff] dark:bg-[#45b8ff]/16 border-[#a8c6f8]/60 dark:border-[#45b8ff]/30',
      };
  }
}

export function formatNotificationSummary(item: OrgNotification, isId: boolean): string {
  const actor = item.actorName || (isId ? 'Anggota' : 'Member');
  const subjectMapId: Record<NotificationCategory, string> = {
    organization: 'pengaturan organisasi',
    program: 'program kerja',
    event: 'acara',
    task: 'tugas',
    division: 'divisi',
    announcement: 'pengumuman',
    meeting: 'rapat AI',
    member: 'peran anggota',
  };
  const subjectMapEn: Record<NotificationCategory, string> = {
    organization: 'organization settings',
    program: 'work program',
    event: 'event',
    task: 'task',
    division: 'division',
    announcement: 'announcement',
    meeting: 'AI meeting',
    member: 'member role',
  };
  const subject = isId ? subjectMapId[item.category] : subjectMapEn[item.category];

  if (isId) {
    switch (item.action) {
      case 'created':
        return `${actor} menambahkan ${subject} baru`;
      case 'deleted':
        return `${actor} menghapus ${subject}`;
      case 'status_changed':
        return `${actor} mengubah status ${subject}`;
      case 'joined':
        return `${actor} bergabung ke kepanitiaan`;
      case 'left':
        return `${actor} keluar dari kepanitiaan`;
      case 'updated':
      default:
        return `${actor} memperbarui ${subject}`;
    }
  }

  switch (item.action) {
    case 'created':
      return `${actor} added a new ${subject}`;
    case 'deleted':
      return `${actor} removed a ${subject}`;
    case 'status_changed':
      return `${actor} updated ${subject} status`;
    case 'joined':
      return `${actor} joined the event committee`;
    case 'left':
      return `${actor} left the event committee`;
    case 'updated':
    default:
      return `${actor} updated ${subject}`;
  }
}

function formatRelativeTime(iso: string, isId: boolean): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 45) return isId ? 'Baru saja' : 'Just now';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return isId ? `${diffMin} mnt lalu` : `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return isId ? `${diffHr} jam lalu` : `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  if (diffDay < 7) return isId ? `${diffDay} hr lalu` : `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString(isId ? 'id-ID' : 'en-US', { day: 'numeric', month: 'short' });
}

export function NotificationBell({
  notifications,
  unreadCount,
  onMarkAllRead,
  onSelectNotification,
}: NotificationBellProps) {
  const { language, translateRole, translateStatus } = useLanguage();
  const isId = language === 'id';
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<FilterTab>('all');
  const [lastSeenMs, setLastSeenMs] = useState<number>(() => 0);
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
  });
  const containerRef = useRef<HTMLDivElement | null>(null);

  const handleRequestBrowserAlerts = async () => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      setBrowserPerm('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setBrowserPerm(result);
    } catch {
      setBrowserPerm(Notification.permission);
    }
  };

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const handlePointer = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next && unreadCount > 0) {
        // Snapshot current unread boundary so items remain highlighted while open,
        // and user can clearly see what just arrived.
        setLastSeenMs(Date.now());
      }
      return next;
    });
  };

  const unreadItems = useMemo(
    () => notifications.slice(0, unreadCount),
    [notifications, unreadCount],
  );

  const filtered = useMemo(() => {
    switch (tab) {
      case 'unread':
        return unreadItems;
      case 'organization':
        return notifications.filter((n) =>
          n.category === 'organization' || n.category === 'division' || n.category === 'member' || n.category === 'announcement',
        );
      case 'program':
        return notifications.filter((n) => n.category === 'program');
      case 'event':
        return notifications.filter((n) => n.category === 'event');
      case 'all':
      default:
        return notifications;
    }
  }, [notifications, unreadItems, tab]);

  const tabs: { id: FilterTab; label: string }[] = [
    { id: 'all', label: isId ? 'Semua' : 'All' },
    { id: 'unread', label: isId ? `Baru (${unreadCount})` : `New (${unreadCount})` },
    { id: 'organization', label: 'Org' },
    { id: 'program', label: 'Program' },
    { id: 'event', label: isId ? 'Acara' : 'Events' },
  ];

  const displayDetail = (item: OrgNotification): string | null => {
    if (!item.detail) return null;
    if (item.action === 'status_changed') {
      return translateStatus(item.detail);
    }
    if (item.category === 'member') {
      return translateRole(item.detail);
    }
    return item.detail;
  };

  const unreadIdSet = useMemo(() => new Set(unreadItems.map((i) => i.id)), [unreadItems]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={isId ? 'Notifikasi aktivitas' : 'Activity notifications'}
        aria-expanded={open}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/80 dark:border-[#293550] bg-white/60 dark:bg-[#19243c]/90 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/85 dark:hover:bg-[#202d48] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-none transition-colors cursor-pointer"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span
            data-testid="notif-unread-badge"
            className="absolute -right-1 -top-1 flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-[#ffd84d] dark:bg-[#ffd84d] px-1 font-mono text-[10px] font-bold leading-none text-[#1b1406] shadow-[0_2px_8px_rgba(255,216,77,0.55)] ring-2 ring-white dark:ring-[#0f172a]"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label={isId ? 'Pusat notifikasi' : 'Notification center'}
          className="fixed inset-x-3.5 top-[60px] z-50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[372px] overflow-hidden rounded-[18px] sm:rounded-[22px] border border-white/90 dark:border-[#293550] bg-white/96 dark:bg-[#131b30]/96 backdrop-blur-md shadow-[0_24px_56px_-18px_rgba(28,36,78,0.34)] dark:shadow-[0_24px_60px_-16px_rgba(0,0,0,0.82)] text-[var(--text-primary)]"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-display text-sm font-bold tracking-[-0.015em]">
                {isId ? 'Notifikasi Terbaru' : 'Recent Updates'}
              </span>
              {unreadCount > 0 ? (
                <span className="rounded-full bg-[#ffe44d]/35 dark:bg-[#ffe44d]/24 px-2 py-0.5 font-mono text-[10px] font-bold text-[#6e4200] dark:text-[#fff380] tabular-nums">
                  {unreadCount}
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {unreadCount > 0 ? (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold text-[#3557cf] dark:text-[#8cd4ff] hover:bg-black/[0.04] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isId ? 'Tandai dibaca' : 'Mark read'}</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={isId ? 'Tutup panel notifikasi' : 'Close notifications'}
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--border-subtle)] px-3 py-2">
            {tabs.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#5271dc] text-white dark:bg-[#ffe44d] dark:text-[#1b1406] dark:shadow-[0_0_12px_rgba(255,228,77,0.5)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Notification List */}
          <div className="max-h-[min(62vh,400px)] overflow-y-auto divide-y divide-[var(--border-subtle)]/70">
            {filtered.length === 0 ? (
              <div className="px-6 py-10 text-center space-y-1.5">
                <Bell className="mx-auto h-6 w-6 text-[var(--text-muted)]/60" aria-hidden="true" />
                <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  {isId ? 'Belum ada pembaruan' : 'No updates yet'}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {isId
                    ? 'Perubahan pada organisasi, program, acara, atau tugas akan muncul di sini.'
                    : 'Changes to your organization, programs, events, or tasks will appear here.'}
                </p>
              </div>
            ) : (
              filtered.map((item) => {
                const meta = getCategoryMeta(item.category, isId);
                const isUnread = unreadIdSet.has(item.id) || (lastSeenMs > 0 && Date.parse(item.createdAt) > lastSeenMs);
                const detailText = displayDetail(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectNotification(item);
                      setOpen(false);
                    }}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                      isUnread
                        ? 'bg-[#eef4ff]/70 dark:bg-[#ffd84d]/[0.06] hover:bg-[#e5efff] dark:hover:bg-[#ffd84d]/[0.11]'
                        : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border ${meta.bg}`}
                    >
                      {meta.icon}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[12px] leading-snug text-[var(--text-primary)]">
                          <span className="font-semibold">
                            {formatNotificationSummary(item, isId)}
                          </span>
                        </p>
                        {isUnread ? (
                          <span
                            className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#3557cf] dark:bg-[#ffd84d]"
                            aria-label={isId ? 'Belum dibaca' : 'Unread'}
                          />
                        ) : null}
                      </div>
                      <p className="truncate font-display text-[12.5px] font-bold text-[var(--text-primary)]">
                        {item.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[var(--text-muted)]">
                        <span>{meta.label}</span>
                        {detailText ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-[160px]">{detailText}</span>
                          </>
                        ) : null}
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatRelativeTime(item.createdAt, isId)}</span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {browserPerm !== 'unsupported' ? (
            <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-black/[0.015] dark:bg-white/[0.02] px-4 py-2.5">
              <div className="flex items-center gap-1.5 min-w-0 text-[11px] text-[var(--text-muted)]">
                {browserPerm === 'granted' ? (
                  <BellRing className="h-3.5 w-3.5 shrink-0 text-[#0f9cb0] dark:text-[#43e6d1]" aria-hidden="true" />
                ) : (
                  <BellOff className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                )}
                <span className="truncate">
                  {browserPerm === 'granted'
                    ? isId
                      ? 'Notifikasi browser aktif'
                      : 'Browser alerts enabled'
                    : browserPerm === 'denied'
                      ? isId
                        ? 'Izin browser diblokir'
                        : 'Browser alerts blocked'
                      : isId
                        ? 'Info saat tab diminimalkan'
                        : 'Alert when tab is hidden'}
                </span>
              </div>
              {browserPerm === 'default' ? (
                <button
                  type="button"
                  onClick={() => void handleRequestBrowserAlerts()}
                  className="shrink-0 rounded-full border border-[#5271dc]/35 dark:border-[#ffe44d]/55 bg-[#eef3ff] dark:bg-[#ffe44d]/20 px-2.5 py-1 text-[10.5px] font-semibold text-[#3557cf] dark:text-[#fff380] hover:bg-[#dfe9ff] dark:hover:bg-[#ffe44d]/30 transition-colors cursor-pointer"
                >
                  {isId ? 'Aktifkan' : 'Enable'}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
