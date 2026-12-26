import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Calendar,
  CalendarDays,
  CheckSquare,
  CornerDownLeft,
  FileText,
  FolderKanban,
  Layers,
  LayoutDashboard,
  Megaphone,
  Search,
  Settings,
  User,
  Users,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import type {
  CampusEvent,
  Division,
  DocumentItem,
  NavRoute,
  OrganizationMember,
  Program,
  TaskItem,
} from '../types/campus';

type SearchCategory =
  | 'page'
  | 'division'
  | 'event'
  | 'program'
  | 'task'
  | 'document'
  | 'member';

interface SearchEntry {
  id: string;
  category: SearchCategory;
  title: string;
  subtitle: string;
  keywords: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

export interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  divisions: Division[];
  programs: Program[];
  events: CampusEvent[];
  tasks: TaskItem[];
  documents: DocumentItem[];
  members: OrganizationMember[];
  onNavigate: (route: NavRoute) => void;
  onOpenEvent: (eventId: string) => void;
  onOpenDivision: (divisionId: string) => void;
}

export function GlobalSearchModal({
  open,
  onClose,
  divisions,
  programs,
  events,
  tasks,
  documents,
  members,
  onNavigate,
  onOpenEvent,
  onOpenDivision,
}: GlobalSearchModalProps) {
  const { dict, language, translateCategory, translateStatus, translateRole } = useLanguage();
  const isId = language === 'id';
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      const t = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [open]);

  const categoryLabels: Record<SearchCategory, string> = useMemo(
    () => ({
      page: isId ? 'Navigasi' : 'Pages',
      division: isId ? 'Divisi' : 'Divisions',
      event: isId ? 'Acara' : 'Events',
      program: isId ? 'Program' : 'Programs',
      task: isId ? 'Tugas' : 'Tasks',
      document: isId ? 'Berkas' : 'Documents',
      member: isId ? 'Anggota' : 'Members',
    }),
    [isId],
  );

  const entries = useMemo<SearchEntry[]>(() => {
    const pages: Array<{ route: NavRoute; label: string; icon: React.ReactNode; kw: string }> = [
      { route: 'dashboard', label: dict.nav.dashboard, icon: <LayoutDashboard className="h-4 w-4" />, kw: 'home beranda overview' },
      { route: 'meetings', label: dict.nav.meetings, icon: <AudioLines className="h-4 w-4" />, kw: 'rapat ai meeting transcript summary infographic' },
      { route: 'divisions', label: dict.nav.divisions, icon: <Layers className="h-4 w-4" />, kw: 'divisi tim team code' },
      { route: 'programs', label: dict.nav.programs, icon: <FolderKanban className="h-4 w-4" />, kw: 'program kerja proker' },
      { route: 'events', label: dict.nav.events, icon: <CalendarDays className="h-4 w-4" />, kw: 'acara event kepanitiaan committee' },
      { route: 'my-tasks', label: dict.nav.myTasks, icon: <CheckSquare className="h-4 w-4" />, kw: 'tugas task todo pic deadline' },
      { route: 'calendar', label: dict.nav.calendar, icon: <Calendar className="h-4 w-4" />, kw: 'kalender jadwal schedule' },
      { route: 'documents', label: dict.nav.documents, icon: <FileText className="h-4 w-4" />, kw: 'berkas dokumen drive file upload' },
      { route: 'announcements', label: dict.nav.announcements, icon: <Megaphone className="h-4 w-4" />, kw: 'pengumuman info broadcast' },
      { route: 'members', label: dict.nav.members, icon: <Users className="h-4 w-4" />, kw: 'anggota member roster pengurus' },
      { route: 'settings', label: dict.nav.settingsLong, icon: <Settings className="h-4 w-4" />, kw: 'pengaturan organisasi invite code' },
      { route: 'profile', label: dict.nav.profile, icon: <User className="h-4 w-4" />, kw: 'profil akun bahasa tema language theme' },
    ];

    const list: SearchEntry[] = pages.map((p) => ({
      id: `page:${p.route}`,
      category: 'page',
      title: p.label,
      subtitle: isId ? 'Buka halaman' : 'Jump to page',
      keywords: `${p.label} ${p.kw}`.toLowerCase(),
      icon: p.icon,
      onSelect: () => {
        onNavigate(p.route);
        onClose();
      },
    }));

    for (const d of divisions) {
      list.push({
        id: `div:${d.id}`,
        category: 'division',
        title: d.name,
        subtitle: d.coordinatorName
          ? `${isId ? 'Koordinator' : 'Lead'}: ${d.coordinatorName}`
          : `${d.memberCount} ${isId ? 'anggota' : 'members'}`,
        keywords: `${d.name} ${d.description || ''} ${d.coordinatorName || ''}`.toLowerCase(),
        icon: <Layers className="h-4 w-4 text-[#9b7bff]" />,
        onSelect: () => {
          onOpenDivision(d.id);
          onClose();
        },
      });
    }

    for (const ev of events) {
      list.push({
        id: `evt:${ev.id}`,
        category: 'event',
        title: ev.name,
        subtitle: `${ev.date} · ${translateStatus(ev.status)}`,
        keywords: `${ev.name} ${ev.location || ''} ${ev.programName || ''} ${ev.date}`.toLowerCase(),
        icon: <CalendarDays className="h-4 w-4 text-[#ff6b9a]" />,
        onSelect: () => {
          onOpenEvent(ev.id);
          onClose();
        },
      });
    }

    for (const pr of programs) {
      list.push({
        id: `prg:${pr.id}`,
        category: 'program',
        title: pr.name,
        subtitle: `${translateStatus(pr.status)} · ${pr.picName || pr.period || ''}`,
        keywords: `${pr.name} ${pr.description || ''} ${pr.picName || ''} ${pr.period || ''}`.toLowerCase(),
        icon: <FolderKanban className="h-4 w-4 text-[#43e6d1]" />,
        onSelect: () => {
          onNavigate('programs');
          onClose();
        },
      });
    }

    for (const tk of tasks) {
      list.push({
        id: `tsk:${tk.id}`,
        category: 'task',
        title: tk.title,
        subtitle: `${tk.picName} · ${tk.dueDate} · ${translateStatus(tk.status)}`,
        keywords: `${tk.title} ${tk.picName} ${tk.divisionName} ${tk.contextName}`.toLowerCase(),
        icon: <CheckSquare className="h-4 w-4 text-[#ffbd69]" />,
        onSelect: () => {
          onNavigate('my-tasks');
          onClose();
        },
      });
    }

    for (const doc of documents) {
      list.push({
        id: `doc:${doc.id}`,
        category: 'document',
        title: doc.title,
        subtitle: `${translateCategory(doc.category)} · ${doc.originalName}`,
        keywords: `${doc.title} ${doc.originalName} ${doc.folder} ${doc.contextName}`.toLowerCase(),
        icon: <FileText className="h-4 w-4 text-[#45b8ff]" />,
        onSelect: () => {
          onNavigate('documents');
          onClose();
        },
      });
    }

    for (const mem of members) {
      list.push({
        id: `mem:${mem.id}`,
        category: 'member',
        title: mem.fullName,
        subtitle: `${translateRole(mem.organizationRole)}${mem.divisionName ? ` · ${mem.divisionName}` : ''}`,
        keywords: `${mem.fullName} ${mem.divisionName || ''} ${mem.organizationRole}`.toLowerCase(),
        icon: <Users className="h-4 w-4 text-[#a78bfa]" />,
        onSelect: () => {
          onNavigate('members');
          onClose();
        },
      });
    }

    return list;
  }, [
    dict.nav,
    divisions,
    documents,
    events,
    isId,
    members,
    onClose,
    onNavigate,
    onOpenDivision,
    onOpenEvent,
    programs,
    tasks,
    translateCategory,
    translateRole,
    translateStatus,
  ]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return entries.slice(0, 14);
    }
    return entries.filter((item) => item.keywords.includes(q) || item.title.toLowerCase().includes(q)).slice(0, 24);
  }, [entries, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((idx) => (results.length > 0 ? (idx + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((idx) => (results.length > 0 ? (idx - 1 + results.length) % results.length : 0));
      } else if (e.key === 'Enter' && results[activeIndex]) {
        e.preventDefault();
        results[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, onClose, open, results]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isId ? 'Pencarian cepat Orbyte' : 'Orbyte quick search'}
      className="fixed inset-0 z-[95] flex items-start justify-center bg-[#060916]/60 px-3 pt-16 sm:pt-24 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-[20px] border border-[var(--border-default)] bg-[var(--bg-surface-solid)] dark:border-[#293550] dark:bg-[#11192e] shadow-[0_28px_80px_-20px_rgba(6,10,24,0.65)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isId
                ? 'Cari menu, divisi, acara, program, tugas, berkas, atau anggota...'
                : 'Search pages, divisions, events, programs, tasks, docs, or members...'
            }
            className="flex-1 min-w-0 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            aria-label={isId ? 'Tutup pencarian' : 'Close search'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-1">
          {results.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)]">
              {isId ? 'Tidak ada hasil yang cocok.' : 'No matching results found.'}
            </div>
          ) : (
            results.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.onSelect}
                  className={`flex w-full items-center gap-3 rounded-[12px] px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#9b7bff]/15 text-[var(--text-primary)] dark:bg-[#1f2c4b]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]'
                  }`}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] dark:bg-[#17223b]">
                    {item.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </div>
                    <div className="truncate text-[11px] text-[var(--text-muted)]">
                      {categoryLabels[item.category]} · {item.subtitle}
                    </div>
                  </div>
                  {active ? (
                    <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  ) : null}
                </button>
              );
            })
          )}
        </div>

        <div className="hidden sm:flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/50 px-4 py-2 text-[10px] text-[var(--text-muted)]">
          <span>{isId ? '↑↓ pilih · Enter buka · Esc tutup' : '↑↓ navigate · Enter open · Esc close'}</span>
          <span className="font-mono">Ctrl + K / ⌘K</span>
        </div>
      </div>
    </div>
  );
}
