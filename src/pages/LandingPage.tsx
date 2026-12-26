import React, { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckSquare,
  Crown,
  FileText,
  KeyRound,
  Layers,
  Lock,
  LockOpen,
  ShieldCheck,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import { OrbyteMark } from '../components/ui/BrandLogo';
import { LanguageSwitcher } from '../components/ui/LanguageSwitcher';
import { OrbitalHeroVisual } from '../components/OrbitalHeroVisual';
import { useFirebase, type LoginRoleOption } from '../context/FirebaseContext';
import { useLanguage } from '../context/LanguageContext';

const ROLE_OPTIONS: {
  id: LoginRoleOption;
  label: string;
  hint: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'member',
    label: 'Member',
    hint: 'Join org & divisions',
    icon: <Users className="h-4 w-4" />,
  },
  {
    id: 'division-coordinator',
    label: 'Division Lead',
    hint: 'Lead a division team',
    icon: <Layers className="h-4 w-4" />,
  },
  {
    id: 'core-officer',
    label: 'Core Officer',
    hint: 'Chair, Sec, Treasurer',
    icon: <UserCheck className="h-4 w-4" />,
  },
  {
    id: 'org-owner',
    label: 'Org Owner',
    hint: 'Create & manage org',
    icon: <Crown className="h-4 w-4" />,
  },
];

type PreviewTabId = 'divisions' | 'calendar' | 'tasks' | 'drive';

const PREVIEW_TABS: { id: PreviewTabId; label: string; icon: React.ReactNode }[] = [
  { id: 'divisions', label: 'Divisions', icon: <Layers className="h-3.5 w-3.5" /> },
  { id: 'calendar', label: 'Calendar', icon: <Calendar className="h-3.5 w-3.5" /> },
  { id: 'tasks', label: 'Task Board', icon: <CheckSquare className="h-3.5 w-3.5" /> },
  { id: 'drive', label: 'Shared Drive', icon: <FileText className="h-3.5 w-3.5" /> },
];

const DEMO_CALENDAR_DAYS = [
  { day: 29, muted: true },
  { day: 30, muted: true },
  { day: 1, tag: 'event', label: 'Kickoff' },
  { day: 2 },
  { day: 3 },
  { day: 4, tag: 'task', label: 'Deck due' },
  { day: 5 },
  { day: 6 },
  { day: 7, tag: 'event', label: 'Summit' },
  { day: 8, tag: 'event', label: 'Summit' },
  { day: 9 },
  { day: 10 },
  { day: 11, tag: 'task', label: 'Budget' },
  { day: 12 },
  { day: 13 },
  { day: 14, today: true, tag: 'event', label: 'Townhall' },
  { day: 15 },
  { day: 16, tag: 'task', label: 'Poster' },
  { day: 17 },
  { day: 18 },
  { day: 19 },
  { day: 20, tag: 'event', label: 'Workshop' },
  { day: 21 },
  { day: 22 },
  { day: 23, tag: 'task', label: 'Recap' },
  { day: 24 },
  { day: 25 },
  { day: 26 },
];

const DEMO_TASKS = [
  {
    title: 'Finalize venue stage layout',
    context: 'Annual Summit · Logistics',
    pic: 'Nadia',
    initials: 'NR',
    priority: 'High',
    status: 'In Progress',
    due: 'Jan 14',
    accent: 'text-[#fbbf24]',
  },
  {
    title: 'Publish sponsor proposal PDF',
    context: 'External Relations · Media',
    pic: 'Rafi',
    initials: 'RA',
    priority: 'Medium',
    status: 'In Review',
    due: 'Jan 16',
    accent: 'text-[#c4b5fd]',
  },
  {
    title: 'Collect division access codes',
    context: 'Core Operations · Admin',
    pic: 'Siti',
    initials: 'SA',
    priority: 'Low',
    status: 'Done',
    due: 'Jan 11',
    accent: 'text-[#5eead4]',
  },
  {
    title: 'Confirm keynote soundcheck slot',
    context: 'Annual Summit · Program',
    pic: 'Omar',
    initials: 'OH',
    priority: 'High',
    status: 'To Do',
    due: 'Jan 19',
    accent: 'text-[#ff8fab]',
  },
];

const DEMO_FILES = [
  { name: 'Summit-2027-Rundown.pdf', folder: 'Annual Summit', size: '2.4 MB', updated: '2h ago' },
  { name: 'Org-Budget-Sheet.xlsx', folder: 'Core Finance', size: '840 KB', updated: 'Yesterday' },
  { name: 'Brand-Kit-Poster.png', folder: 'Creative Media', size: '5.1 MB', updated: 'Jan 10' },
  { name: 'Minutes-Meeting-04.docx', folder: 'Secretariat', size: '310 KB', updated: 'Jan 8' },
];

export interface LandingPageProps {
  isAuthenticated?: boolean;
  onEnterWorkspace?: () => void;
}

export function LandingPage({
  isAuthenticated = false,
  onEnterWorkspace,
}: LandingPageProps) {
  const { signInWithGoogle, authLoading, authError } = useFirebase();
  const { language, dict } = useLanguage();
  const isId = language === 'id';
  const [previewTab, setPreviewTab] = useState<PreviewTabId>('divisions');
  const [demoCode, setDemoCode] = useState('ORBY-2027');
  const [demoUnlocked, setDemoUnlocked] = useState(false);

  const roleOptions = ROLE_OPTIONS.map((role) => {
    if (!isId) return role;
    if (role.id === 'member') return { ...role, label: 'Anggota', hint: 'Gabung org & divisi' };
    if (role.id === 'division-coordinator') return { ...role, label: 'Ketua Divisi', hint: 'Pimpin tim divisi' };
    if (role.id === 'core-officer') return { ...role, label: 'Pengurus Inti', hint: 'Ketua, Sek, Bendahara' };
    return { ...role, label: 'Pemilik Org', hint: 'Buat & kelola org' };
  });

  const previewTabs = PREVIEW_TABS.map((tab) => {
    if (!isId) return tab;
    if (tab.id === 'divisions') return { ...tab, label: 'Divisi' };
    if (tab.id === 'calendar') return { ...tab, label: 'Kalender' };
    if (tab.id === 'tasks') return { ...tab, label: 'Papan Tugas' };
    return { ...tab, label: 'Drive Bersama' };
  });

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handlePrimaryAction = () => {
    if (isAuthenticated && onEnterWorkspace) {
      onEnterWorkspace();
      return;
    }
    scrollToSection('access');
  };

  const handleDemoUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (demoCode.trim().length >= 4) {
      setDemoUnlocked(true);
    }
  };

  return (
    <div className="min-h-screen bg-[#060410] text-[#f5f3ff] antialiased selection:bg-[#7c3aed]/45 selection:text-white">
      {/* Subtle architectural grid wash at the top of the page (Resend / Framer feel) */}
      <div
        aria-hidden="true"
        className="orbyte-grid-backdrop pointer-events-none fixed inset-x-0 top-0 h-[560px] z-0"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed left-1/2 top-0 -translate-x-1/2 h-[480px] w-[1080px] max-w-[140vw] z-0"
        style={{
          background:
            'radial-gradient(ellipse 55% 65% at 50% 10%, rgba(109,40,217,0.28) 0%, rgba(76,29,149,0.12) 48%, transparent 78%)',
          willChange: 'transform',
        }}
      />

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#060410]/88 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-5 sm:px-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#orbit"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-2.5 text-lg font-display font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <OrbyteMark className="h-7 w-7 border-[#fff2e0]/60 shadow-none" />
            <span>Orbyte</span>
          </a>

          {/* Zone 2: 4 concise single-line text links */}
          <nav
            aria-label={isId ? 'Utama' : 'Primary'}
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#b4add1]"
          >
            <button
              type="button"
              onClick={() => scrollToSection('orbit')}
              className="hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Orbit
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('workspace')}
              className="hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isId ? 'Ruang Kerja' : 'Workspace'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('capabilities')}
              className="hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isId ? 'Kapabilitas' : 'Capabilities'}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('architecture')}
              className="hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isId ? 'Arsitektur' : 'Architecture'}
            </button>
          </nav>

          {/* Zone 3: Language switcher + 1 primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <LanguageSwitcher compact align="right" variant="dark" />
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#f8f4ff] px-4 py-2 text-xs font-semibold text-[#120d26] hover:bg-[#ffd447] transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{isAuthenticated ? dict.landing.openWorkspace : dict.landing.signIn}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* 1. Hero Section — Cosmic Orbital Centerpiece */}
        <section
          id="orbit"
          className="mx-auto max-w-[1280px] px-4 pt-11 pb-14 sm:px-8 sm:pt-20 sm:pb-24"
        >
          <div className="orbyte-reveal mx-auto max-w-3xl text-center space-y-5 sm:space-y-6">
            <p className="text-xs sm:text-[13px] font-medium text-[#b9b2d4] tracking-[0.02em]">
              {isId
                ? 'Ruang Kerja Orbyte · Divisi · Acara · Rapat AI'
                : 'Orbyte Workspace · Divisions · Events · AI Meetings'}
              <span className="whitespace-nowrap"> · ID / EN</span>
            </p>

            <h1
              className="font-display font-semibold tracking-[-0.035em] leading-[1.06] text-white"
              style={{
                fontSize: 'clamp(2.15rem, 5.4vw, 4.4rem)',
                textWrap: 'balance',
              }}
            >
              {isId
                ? 'Setiap organisasi, berputar selaras.'
                : 'Every organization, orbiting in sync.'}
            </h1>

            <p className="mx-auto max-w-2xl text-[15px] sm:text-[17px] leading-[1.6] text-[#b4add1]">
              {isId
                ? 'Satu platform terpadu yang menyatukan divisi berkode akses, kepanitiaan acara, kalender bulanan, tugas terarah, drive dokumen, dan Orbyte AI Meeting Intelligence—untuk transkripsi, ringkasan terstruktur, hingga infografik rapat dalam Bahasa Indonesia & English.'
                : 'One unified workspace uniting code-gated divisions, event committees, monthly calendars, accountable tasks, shared documents, and Orbyte AI Meeting Intelligence—for transcription, structured summaries, and infographics in English & Bahasa Indonesia.'}
            </p>

            <div className="flex flex-col items-center justify-center gap-3 pt-2 sm:flex-row">
              <button
                type="button"
                onClick={handlePrimaryAction}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#ffd447] px-6 py-2.5 text-sm font-semibold text-[#171226] shadow-[0_10px_34px_-10px_rgba(255,212,71,0.55)] hover:bg-[#ffe073] transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>
                  {isAuthenticated
                    ? isId ? 'Kembali ke Beranda' : 'Return to Dashboard'
                    : isId ? 'Lanjutkan dengan Google' : 'Continue with Google'}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('workspace')}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.04] px-5 py-2.5 text-sm font-medium text-[#e4dff7] hover:bg-white/[0.09] transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isId ? 'Jelajahi ruang kerja' : 'Explore workspace'}
              </button>
            </div>
          </div>

          {/* Animated Celestial Orbital Artwork Stage */}
          <div className="mt-12 sm:mt-14">
            <OrbitalHeroVisual />
          </div>

          {/* Clean Unboxed Summary Metadata Line */}
          <div className="mt-12 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-white/[0.08] pt-8 text-xs text-[#9c95ba]">
            <span>{isId ? 'Verifikasi Masuk Google' : 'Google Sign-In verification'}</span>
            <span aria-hidden="true">·</span>
            <span>{isId ? 'Orbyte AI Meeting Intelligence' : 'Orbyte AI Meeting Intelligence'}</span>
            <span aria-hidden="true">·</span>
            <span>{isId ? 'Kode divisi & pilih kepanitiaan mandiri' : 'Division codes & self-join committees'}</span>
            <span aria-hidden="true">·</span>
            <span>{isId ? 'Kalender & drive dokumen terintegrasi' : 'Integrated calendar & document drive'}</span>
            <span aria-hidden="true">·</span>
            <span>{isId ? 'Dwibahasa ID / EN' : 'Bilingual ID / EN'}</span>
          </div>
        </section>

        {/* 2. Interactive Workspace Showcase (Notion / Raycast / Framer feel) */}
        <section
          id="workspace"
          className="cv-auto-section mx-auto max-w-[1160px] px-4 py-12 sm:px-8 sm:py-24"
        >
          <div className="mx-auto max-w-2xl text-center space-y-3 mb-10">
            <p className="text-xs font-medium text-[#a78bfa]">
              {isId ? '01. Di Dalam Orbyte' : '01. Inside Orbyte'}
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-white">
              {isId
                ? 'Ganti tampilan tanpa kehilangan konteks.'
                : 'Switch views without losing context.'}
            </h2>
            <p className="text-sm sm:text-base text-[#b4add1] leading-relaxed">
              {isId
                ? 'Setiap modul berbagi daftar anggota, izin, dan tenggat organisasi yang sama secara langsung. Pilih tampilan di bawah untuk melihat bagaimana tim berkoordinasi.'
                : 'Every module shares the same live organization roster, permissions, and deadlines. Select a view below to inspect how teams coordinate day to day.'}
            </p>
          </div>

          <div className="overflow-hidden rounded-[22px] border border-white/[0.1] bg-[#0b0818]/92 shadow-[0_36px_110px_-35px_rgba(88,28,135,0.48)]">
            {/* Window Bar with functional tabs */}
            <div className="flex flex-col gap-3 border-b border-white/[0.08] bg-white/[0.02] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="flex items-center gap-2 text-xs text-[#9e96bf]">
                <OrbyteMark className="h-5 w-5 border-white/30 shadow-none" />
                <span className="font-medium text-[#e9e5f8]">
                  {isId ? 'Pratinjau Ruang Kerja Orbyte' : 'Orbyte Workspace Preview'}
                </span>
              </div>

              <div
                role="tablist"
                aria-label={isId ? 'Pratinjau modul ruang kerja' : 'Preview workspace modules'}
                className="flex items-center gap-1 overflow-x-auto rounded-lg border border-white/[0.08] bg-black/30 p-1"
              >
                {previewTabs.map((tab) => {
                  const active = previewTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setPreviewTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'bg-white/[0.13] text-white'
                          : 'text-[#9e96bf] hover:text-white'
                      }`}
                    >
                      <span aria-hidden="true">{tab.icon}</span>
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dynamic Preview Panel */}
            <div className="p-4 sm:p-8 min-h-[290px] sm:min-h-[330px] flex flex-col justify-center">
              {previewTab === 'divisions' ? (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-center">
                  <div className="lg:col-span-6 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-medium text-[#c4b5fd]">
                      {demoUnlocked ? (
                        <LockOpen className="h-4 w-4 text-[#5eead4]" aria-hidden="true" />
                      ) : (
                        <Lock className="h-4 w-4 text-[#ffd447]" aria-hidden="true" />
                      )}
                      <span>
                        {demoUnlocked
                          ? isId ? 'Anggota Divisi Terverifikasi' : 'Verified Division Member'
                          : isId ? 'Ruang Kerja Divisi Terkunci' : 'Locked Division Workspace'}
                      </span>
                    </div>
                    <h3 className="font-display text-2xl font-semibold text-white">
                      {isId ? 'Media Kreatif & Desain' : 'Creative Media & Design'}
                    </h3>
                    <p className="text-sm leading-relaxed text-[#b4add1]">
                      {isId
                        ? 'Divisi diisolasi pada level aturan basis data. Anggota memasukkan kode verifikasi divisi sekali untuk membuka daftar anggota, catatan rapat, dan berkas internal.'
                        : 'Divisions are isolated at the database rule level. Members enter their division verification code once to unlock internal rosters, meeting notes, and assigned files.'}
                    </p>
                    <form onSubmit={handleDemoUnlock} className="flex flex-wrap items-center gap-2.5 pt-1">
                      <div className="relative flex-1 min-w-0 sm:min-w-[180px] max-w-xs">
                        <KeyRound
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8c84ad]"
                          aria-hidden="true"
                        />
                        <input
                          type="text"
                          value={demoCode}
                          onChange={(e) => {
                            setDemoCode(e.target.value.toUpperCase());
                            setDemoUnlocked(false);
                          }}
                          aria-label={isId ? 'Contoh kode akses divisi' : 'Sample division access code'}
                          placeholder={isId ? 'Masukkan kode' : 'Enter code'}
                          className="w-full rounded-lg border border-white/[0.14] bg-white/[0.04] py-2 pl-9 pr-3 font-mono text-xs text-white placeholder-[#7d759c] focus:border-[#ffd447] focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        className="rounded-lg bg-[#f8f4ff] px-4 py-2 text-xs font-semibold text-[#130e26] hover:bg-[#ffd447] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {demoUnlocked
                          ? isId ? 'Terbuka' : 'Unlocked'
                          : isId ? 'Coba Buka' : 'Try Unlock'}
                      </button>
                    </form>
                  </div>

                  <div className="lg:col-span-6 space-y-2.5">
                    {[
                      {
                        name: isId ? 'Daftar Anggota Divisi' : 'Division Roster',
                        meta: isId ? '9 anggota terverifikasi · Ketua: Rafi A.' : '9 verified members · Lead: Rafi A.',
                        visible: demoUnlocked,
                      },
                      {
                        name: isId ? 'Brief Kampanye & Catatan' : 'Campaign Brief & Notes',
                        meta: isId ? 'Diperbarui 3 jam lalu · Privat untuk divisi' : 'Updated 3 hours ago · Private to division',
                        visible: demoUnlocked,
                      },
                      {
                        name: isId ? 'Unggahan Aset Merek' : 'Brand Asset Uploads',
                        meta: isId ? '14 berkas tersinkron di drive bersama' : '14 files synced in shared drive',
                        visible: demoUnlocked,
                      },
                    ].map((row) => (
                      <div
                        key={row.name}
                        className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3.5 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-white truncate">{row.name}</div>
                          <div className="text-xs text-[#9e96bf] truncate mt-0.5">
                            {row.visible
                              ? row.meta
                              : isId ? 'Terbatas — perlu kode verifikasi' : 'Restricted — verification code required'}
                          </div>
                        </div>
                        {row.visible ? (
                          <Check className="h-4 w-4 shrink-0 text-[#5eead4]" aria-hidden="true" />
                        ) : (
                          <Lock className="h-4 w-4 shrink-0 text-[#ffd447]/80" aria-hidden="true" />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {previewTab === 'calendar' ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-semibold text-white">
                        {isId ? 'Januari 2027' : 'January 2027'}
                      </h3>
                      <p className="text-xs text-[#9e96bf]">
                        {isId
                          ? 'Acara dan tenggat tugas diberi kode warna dalam satu kisi bulanan'
                          : 'Events and task deadlines color-coded in one monthly grid'}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-[#b4add1]">
                      <span>{isId ? 'Acara' : 'Event'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{isId ? 'Tenggat tugas' : 'Task deadline'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{isId ? 'Hari ini' : 'Today'}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-7 gap-1.5 sm:gap-2 text-center">
                    {(isId ? ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']).map((d) => (
                      <div key={d} className="pb-1 font-mono text-[11px] text-[#8f87b0]">
                        {d}
                      </div>
                    ))}
                    {DEMO_CALENDAR_DAYS.map((cell, idx) => (
                      <div
                        key={idx}
                        className={`min-h-[48px] sm:min-h-[58px] rounded-lg border p-1.5 sm:p-2 text-left transition-colors ${
                          cell.today
                            ? 'border-[#ffd447]/70 bg-[#ffd447]/12'
                            : cell.tag === 'event'
                            ? 'border-[#a78bfa]/35 bg-[#6d28d9]/18'
                            : cell.tag === 'task'
                            ? 'border-[#5eead4]/30 bg-[#0d9488]/14'
                            : 'border-white/[0.06] bg-white/[0.02]'
                        }`}
                      >
                        <div
                          className={`font-mono text-[11px] tabular-nums ${
                            cell.muted
                              ? 'text-[#5b5476]'
                              : cell.today
                              ? 'font-bold text-[#ffd447]'
                              : 'text-[#ddd7f2]'
                          }`}
                        >
                          {cell.day}
                        </div>
                        {cell.label ? (
                          <div
                            className={`mt-1 hidden truncate text-[10px] font-medium sm:block ${
                              cell.tag === 'event' ? 'text-[#e9d5ff]' : 'text-[#99f6e4]'
                            }`}
                          >
                            {cell.label}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {previewTab === 'tasks' ? (
                <div className="space-y-2 overflow-x-auto">
                  <div className="min-w-[540px] divide-y divide-white/[0.07]">
                    <div className="grid grid-cols-12 pb-2.5 text-[11px] font-mono text-[#8f87b0]">
                      <div className="col-span-5">{isId ? 'Tugas & Konteks' : 'Task & Context'}</div>
                      <div className="col-span-2">PIC</div>
                      <div className="col-span-2">{isId ? 'Prioritas' : 'Priority'}</div>
                      <div className="col-span-2">Status</div>
                      <div className="col-span-1 text-right">{isId ? 'Tenggat' : 'Due'}</div>
                    </div>
                    {DEMO_TASKS.map((task) => (
                      <div
                        key={task.title}
                        className="grid grid-cols-12 items-center py-3 text-xs hover:bg-white/[0.02] transition-colors"
                      >
                        <div className="col-span-5 pr-3">
                          <div className="font-medium text-white">{task.title}</div>
                          <div className="text-[11px] text-[#8f87b0] mt-0.5">{task.context}</div>
                        </div>
                        <div className="col-span-2 flex items-center gap-2 text-[#d6d0ed]">
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.12] bg-white/[0.05] font-mono text-[10px] font-bold">
                            {task.initials}
                          </span>
                          <span>{task.pic}</span>
                        </div>
                        <div className="col-span-2 text-[#c4b5fd]">{task.priority}</div>
                        <div className={`col-span-2 font-medium ${task.accent}`}>{task.status}</div>
                        <div className="col-span-1 text-right font-mono tabular-nums text-[#b4add1]">
                          {task.due}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {previewTab === 'drive' ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-semibold text-white">
                        {isId ? 'Drive Organisasi Bersama' : 'Shared Organization Drive'}
                      </h3>
                      <p className="text-xs text-[#9e96bf]">
                        {isId
                          ? 'Unggahan langsung yang terhubung ke acara dan program—tanpa folder eksternal tercecer'
                          : 'Direct uploads linked to events and programs—no scattered external folders'}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5eead4]">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      {isId ? 'Unggahan terautentikasi' : 'Authenticated uploads'}
                    </span>
                  </div>
                  <div className="divide-y divide-white/[0.07] rounded-xl border border-white/[0.08] bg-white/[0.02]">
                    {DEMO_FILES.map((file) => (
                      <div
                        key={file.name}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <FileText className="h-4 w-4 shrink-0 text-[#a78bfa]" aria-hidden="true" />
                          <div className="min-w-0">
                            <div className="truncate font-medium text-white">{file.name}</div>
                            <div className="text-[11px] text-[#8f87b0]">{file.folder}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-[#a6a0c2]">
                          <span>{file.size}</span>
                          <span aria-hidden="true">·</span>
                          <span>{file.updated}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </section>

        {/* 3. Asymmetric Bento Grid — Core Capabilities (Framer / Resend / Novu feel) */}
        <section
          id="capabilities"
          className="cv-auto-section mx-auto max-w-[1160px] px-4 py-12 sm:px-8 sm:py-20"
        >
          <div className="max-w-xl space-y-2.5 mb-10">
            <p className="text-xs font-medium text-[#ffd447]">
              {isId ? '02. Kapabilitas Inti' : '02. Core Capabilities'}
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-white">
              {isId
                ? 'Terstruktur seperti sistem operasi, sederhana seperti buku catatan.'
                : 'Structured like an operating system, simple like a notebook.'}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Bento 1 (7 cols): Code-Gated Divisions */}
            <article className="lg:col-span-7 flex flex-col justify-between gap-5 sm:gap-8 rounded-[18px] sm:rounded-[22px] border border-[#a78bfa]/26 bg-gradient-to-br from-[#231942]/80 via-[#120d26]/92 to-[#0b0818] p-5 sm:p-8 overflow-hidden">
              <div className="space-y-3 max-w-lg">
                <p className="text-xs sm:text-[13px] font-medium text-[#c4b5fd]">
                  {isId ? 'Divisi Privat' : 'Private Divisions'}
                </p>
                <h3 className="font-display text-2xl sm:text-[28px] font-semibold leading-tight tracking-[-0.02em] text-white">
                  {isId
                    ? 'Jaga setiap ruang tim dengan kode verifikasi asli.'
                    : 'Keep every team space gated by a real verification code.'}
                </h3>
                <p className="text-sm sm:text-[15px] leading-relaxed text-[#c6bfdf]">
                  {isId
                    ? 'Pemilik membuat divisi kustom dengan kode akses privat. Hanya anggota divisi terverifikasi yang dapat membaca catatan tim, melihat daftar anggota, dan berkolaborasi.'
                    : 'Owners create custom divisions with private access codes. Only verified division members can read team notes, check rosters, and collaborate inside.'}
                </p>
              </div>
              {/* Custom Concentric SVG Diagram */}
              <div className="relative h-40 w-full rounded-xl border border-white/[0.06] bg-gradient-to-br from-[#171133] via-[#0b0818] to-[#080614] overflow-hidden flex items-center justify-center">
                <svg viewBox="0 0 420 160" className="h-full w-full" fill="none" aria-hidden="true">
                  <g transform="translate(210 80)">
                    <ellipse rx="165" ry="52" stroke="rgba(167,139,250,0.28)" strokeWidth="1" strokeDasharray="4 6" />
                    <ellipse rx="112" ry="36" stroke="rgba(255,212,71,0.34)" strokeWidth="1" />
                    <circle r="24" fill="#1e1542" stroke="#ffd447" strokeWidth="1.2" />
                    <circle r="4" fill="#c4b5fd">
                      <animateMotion
                        dur="14s"
                        repeatCount="indefinite"
                        path="M 165,0 A 165,52 0 1,1 -165,0 A 165,52 0 1,1 165,0"
                      />
                    </circle>
                    <circle r="4" fill="#ffd447">
                      <animateMotion
                        dur="10s"
                        repeatCount="indefinite"
                        calcMode="linear"
                        keyPoints="1;0"
                        keyTimes="0;1"
                        path="M 112,0 A 112,36 0 1,1 -112,0 A 112,36 0 1,1 112,0"
                      />
                    </circle>
                  </g>
                </svg>
                <Lock className="absolute h-5 w-5 text-[#ffd447]" aria-hidden="true" />
              </div>
            </article>

            {/* Bento 2 (5 cols): Color-Coded Monthly Calendar */}
            <article className="lg:col-span-5 flex flex-col justify-between gap-5 sm:gap-8 rounded-[18px] sm:rounded-[22px] border border-[#f0abfc]/24 bg-gradient-to-br from-[#2d163c]/72 via-[#160d24]/92 to-[#0b0818] p-5 sm:p-8">
              <div className="space-y-3">
                <p className="text-xs sm:text-[13px] font-medium text-[#f5d0fe]">
                  {isId ? 'Ritme Jadwal' : 'Schedule Cadence'}
                </p>
                <h3 className="font-display text-2xl sm:text-[26px] font-semibold leading-tight tracking-[-0.02em] text-white">
                  {isId
                    ? 'Acara bulanan dan tenggat tugas dalam sekali lihat.'
                    : 'Monthly events and task deadlines at a glance.'}
                </h3>
                <p className="text-sm sm:text-[15px] leading-relaxed text-[#c6bfdf]">
                  {isId
                    ? 'Beralih mulus antara tampilan Hari, Minggu, dan Bulan dengan penanda jadwal berwarna yang difilter menurut divisi atau prioritas.'
                    : 'Switch seamlessly between Day, Week, and Month views with colored schedule spans filtered by division or priority.'}
                </p>
              </div>
              <div className="grid grid-cols-7 gap-1.5 rounded-xl border border-white/[0.06] bg-black/25 p-3">
                {Array.from({ length: 21 }).map((_, idx) => {
                  const isPink = idx === 4 || idx === 5 || idx === 17;
                  const isMint = idx === 9 || idx === 14;
                  const isGold = idx === 11;
                  return (
                    <span
                      key={idx}
                      className={`h-7 rounded-md border ${
                        isGold
                          ? 'border-[#ffd447]/65 bg-[#ffd447]/22'
                          : isPink
                          ? 'border-[#ff8fab]/45 bg-[#ff6b9a]/22'
                          : isMint
                          ? 'border-[#5eead4]/40 bg-[#55b9a8]/20'
                          : 'border-white/[0.05] bg-white/[0.03]'
                      }`}
                    />
                  );
                })}
              </div>
            </article>

            {/* Bento 3 (5 cols): Shared File Drive */}
            <article className="lg:col-span-5 flex flex-col justify-between gap-5 sm:gap-8 rounded-[18px] sm:rounded-[22px] border border-[#5eead4]/24 bg-gradient-to-br from-[#103033]/72 via-[#0c1a24]/92 to-[#0b0818] p-5 sm:p-8">
              <div className="space-y-3">
                <p className="text-xs sm:text-[13px] font-medium text-[#99f6e4]">
                  {isId ? 'Drive Terintegrasi' : 'Integrated Drive'}
                </p>
                <h3 className="font-display text-2xl sm:text-[26px] font-semibold leading-tight tracking-[-0.02em] text-white">
                  {isId
                    ? 'Gantikan tautan cloud tercecer dengan satu arsip.'
                    : 'Replace scattered cloud links with one archive.'}
                </h3>
                <p className="text-sm sm:text-[15px] leading-relaxed text-[#c1d9d7]">
                  {isId
                    ? 'Unggah proposal, poster, presentasi, dan spreadsheet yang langsung terhubung ke program dan acara organisasi Anda.'
                    : 'Upload proposals, posters, decks, and spreadsheets tied directly to your organization programs and events.'}
                </p>
              </div>
              <div className="space-y-2 font-mono text-[11px] text-[#b4add1]">
                {['Proposal-Rev3.pdf', 'Stage-Blueprint.png', 'Sponsor-List.xlsx'].map((name, i) => (
                  <div
                    key={name}
                    className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2"
                    style={{ marginLeft: `${i * 10}px` }}
                  >
                    <span className="truncate text-[#e6e1f7]">{name}</span>
                    <span className="text-[#5eead4] shrink-0">{isId ? 'Tersinkron' : 'Synced'}</span>
                  </div>
                ))}
              </div>
            </article>

            {/* Bento 4 (7 cols): Single-PIC Accountability & Multi-Role */}
            <article className="lg:col-span-7 flex flex-col justify-between gap-5 sm:gap-8 rounded-[18px] sm:rounded-[22px] border border-[#60a5fa]/24 bg-gradient-to-br from-[#132245]/76 via-[#10132a]/92 to-[#0b0818] p-5 sm:p-8">
              <div className="space-y-3 max-w-lg">
                <p className="text-xs sm:text-[13px] font-medium text-[#93c5fd]">
                  {isId ? 'Penyelarasan Peran' : 'Role Alignment'}
                </p>
                <h3 className="font-display text-2xl sm:text-[28px] font-semibold leading-tight tracking-[-0.02em] text-white">
                  {isId
                    ? 'Kepemilikan jelas dari Pemilik Org hingga setiap Anggota.'
                    : 'Clear ownership from Org Owner to every Member.'}
                </h3>
                <p className="text-sm sm:text-[15px] leading-relaxed text-[#c4cce4]">
                  {isId
                    ? 'Pilih peran onboarding Anda saat masuk. Setiap tugas menetapkan satu penanggung jawab utama agar koordinasi antar panitia tetap rapi.'
                    : 'Select your onboarding role when signing in. Every task enforces one primary person in charge so handoffs never drift between committees.'}
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {roleOptions.map((role) => (
                  <div
                    key={role.id}
                    className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5 space-y-2"
                  >
                    <span className="text-[#ffd447]" aria-hidden="true">
                      {role.icon}
                    </span>
                    <div>
                      <div className="text-xs font-semibold text-white">{role.label}</div>
                      <div className="text-[11px] text-[#9b93bd] mt-0.5 leading-snug">{role.hint}</div>
                    </div>
                  </div>
                ))}
              </div>
            </article>

            {/* Bento 5 (12 cols): Orbyte AI Meeting Intelligence */}
            <article className="lg:col-span-12 flex flex-col gap-5 sm:gap-6 rounded-[18px] sm:rounded-[22px] border border-[#9b7bff]/32 bg-gradient-to-br from-[#231946]/85 via-[#131832]/92 to-[#0b1020] p-5 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-3 max-w-2xl">
                <p className="text-xs sm:text-[13px] font-medium text-[#43e6d1]">
                  {isId ? 'Orbyte AI Meeting Intelligence' : 'Orbyte AI Meeting Intelligence'}
                </p>
                <h3 className="font-display text-2xl sm:text-[30px] font-semibold leading-tight tracking-[-0.02em] text-white">
                  {isId
                    ? 'Rekam sekali. Pahami lebih cepat. Dokumentasi lebih cerdas.'
                    : 'Record once. Understand faster. Document smarter.'}
                </h3>
                <p className="text-sm sm:text-[15px] leading-relaxed text-[#c6c1e2]">
                  {isId
                    ? 'Rekam rapat langsung atau unggah audio/video dengan persetujuan peserta, ubah menjadi transkrip berstempel waktu dan pembicara (ID/EN), buat ringkasan terstruktur tanpa mengarang keputusan, lalu ubah menjadi infografik Cosmic Orbit yang siap diekspor ke PNG & PDF.'
                    : 'Record live meetings or upload audio/video with participant consent, generate timestamped speaker transcripts (ID/EN), build strictly grounded structured summaries, and export Cosmic Orbit infographics as high-resolution PNG & PDF.'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:w-[460px] shrink-0">
                {(isId
                  ? [
                      { label: 'Rekam & Unggah', desc: 'Audio / video aman' },
                      { label: 'Transkrip AI', desc: 'ID, EN & campuran' },
                      { label: 'Ringkasan Rapat', desc: 'PIC & tenggat jelas' },
                      { label: 'Infografik', desc: 'Ekspor PNG & PDF' },
                    ]
                  : [
                      { label: 'Record & Upload', desc: 'Secure audio / video' },
                      { label: 'AI Transcript', desc: 'EN, ID & mixed' },
                      { label: 'Smart Summary', desc: 'Grounded action items' },
                      { label: 'Infographics', desc: 'PNG & PDF export' },
                    ]
                ).map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-white/[0.1] bg-white/[0.04] p-3 space-y-1"
                  >
                    <div className="text-xs font-semibold text-white">{item.label}</div>
                    <div className="text-[11px] text-[#a6a0c2] leading-snug">{item.desc}</div>
                  </div>
                ))}
              </div>
            </article>
          </div>
        </section>

        {/* 4. Architecture & Reliability Strip (Cockroach Labs / DigitalOcean restraint) */}
        <section
          id="architecture"
          className="cv-auto-section mx-auto max-w-[1160px] px-4 py-10 sm:px-8 sm:py-20"
        >
          <div className="border-y border-white/[0.09] py-12 grid grid-cols-1 gap-8 md:grid-cols-3 md:divide-x md:divide-white/[0.08]">
            <div className="space-y-2 md:pr-8">
              <h3 className="font-display text-lg font-semibold text-white">
                {isId ? 'Masuk Google Terverifikasi' : 'Verified Google Sign-In'}
              </h3>
              <p className="text-sm leading-relaxed text-[#b4add1]">
                {isId
                  ? 'Tanpa kata sandi grup bersama. Setiap unggahan berkas, rekaman rapat, dan permintaan AI diverifikasi lewat token autentikasi resmi.'
                  : 'No shared group passwords. Every file upload, meeting recording, and AI request is verified with a signed authentication token.'}
              </p>
            </div>
            <div className="space-y-2 md:px-8">
              <h3 className="font-display text-lg font-semibold text-white">
                {isId ? 'Keamanan Divisi & Privasi Rapat' : 'Division Rules & Meeting Privacy'}
              </h3>
              <p className="text-sm leading-relaxed text-[#b4add1]">
                {isId
                  ? 'Aturan Firestore mengisolasi catatan divisi privat, kode akses, dan visibilitas arsip rapat (privat, pengurus, atau seluruh organisasi).'
                  : 'Firestore rules isolate private division notes, access codes, and meeting archive visibility (private, officers, or full organization).'}
              </p>
            </div>
            <div className="space-y-2 md:pl-8">
              <h3 className="font-display text-lg font-semibold text-white">
                {isId ? 'Dwibahasa & Responsif Penuh' : 'Bilingual & Fully Responsive'}
              </h3>
              <p className="text-sm leading-relaxed text-[#b4add1]">
                {isId
                  ? 'Beralih instan antara Bahasa Indonesia dan English tanpa muat ulang halaman, nyaman di desktop maupun ponsel saat acara berlangsung.'
                  : 'Switch instantly between Bahasa Indonesia and English without reloading, tailored for both desktop planning and live mobile event check-ins.'}
              </p>
            </div>
          </div>
        </section>

        {/* 5. Integrated Access / Sign-In Block */}
        <section
          id="access"
          className="cv-auto-section mx-auto max-w-[1000px] px-4 pt-8 pb-20 sm:px-8 sm:pt-14 sm:pb-32"
        >
          <div className="relative overflow-hidden rounded-[22px] sm:rounded-[26px] border border-white/[0.12] bg-gradient-to-b from-[#171133]/92 via-[#0d0920]/96 to-[#080514] p-5 sm:p-11 shadow-[0_32px_100px_-30px_rgba(109,40,217,0.5)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-64 w-[520px] rounded-full"
              style={{ background: 'radial-gradient(ellipse at center, rgba(124,58,237,0.3) 0%, rgba(124,58,237,0.08) 45%, transparent 72%)' }}
            />

            <div className="relative mx-auto max-w-xl text-center space-y-6">
              <div className="space-y-2.5">
                <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-white">
                  {isAuthenticated
                    ? isId ? 'Orbit Anda sudah siap.' : 'Your orbit is ready.'
                    : isId ? 'Masuki orbit Anda.' : 'Enter your orbit.'}
                </h2>
                <p className="text-sm sm:text-base text-[#b9b2d4]">
                  {isAuthenticated
                    ? isId
                      ? 'Anda sudah masuk ke Orbyte. Kembali langsung ke ruang kerja organisasi aktif Anda.'
                      : 'You are already signed in to Orbyte. Jump straight back to your active organization workspace.'
                    : isId
                    ? 'Masuk sekali dengan akun Google Anda. Bergabung ke organisasi sebagai Anggota dengan kode undangan, atau buat ruang kerja baru sebagai Pemilik.'
                    : 'Sign in once with your Google account. Join an existing organization as a Member with an invite code, or create a new workspace as Owner.'}
                </p>
              </div>

              {!isAuthenticated ? (
                <>
                  {authError ? (
                    <div
                      role="alert"
                      className="rounded-xl border border-[#ff6b9a]/70 bg-[#4a2030]/75 px-4 py-2.5 text-xs text-[#ffb3cb]"
                    >
                      {authError}
                    </div>
                  ) : null}

                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={() => void signInWithGoogle()}
                    className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2.5 rounded-xl bg-[#ffd447] px-8 py-3 text-sm font-semibold text-[#171226] shadow-[0_12px_36px_-10px_rgba(255,212,71,0.5)] hover:bg-[#ffe073] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#171226"
                        d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.44-1.64 4.22-5.51 4.22-3.32 0-6.03-2.75-6.03-6.15s2.71-6.15 6.03-6.15c1.89 0 3.16.81 3.88 1.5l2.64-2.54C16.99 3.12 14.8 2.15 12.17 2.15 6.72 2.15 2.3 6.57 2.3 12s4.42 9.85 9.87 9.85c5.7 0 9.48-4 9.48-9.64 0-.65-.07-1.15-.3-1.11z"
                      />
                    </svg>
                    <span>
                      {authLoading
                        ? isId ? 'Sedang masuk...' : 'Signing in...'
                        : isId ? 'Lanjutkan dengan Google' : 'Continue with Google'}
                    </span>
                  </button>

                  <p className="flex items-start justify-center gap-2 text-xs text-[#9e96bf] max-w-md mx-auto leading-relaxed">
                    <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-[#5eead4]" aria-hidden="true" />
                    <span>
                      {isId
                        ? 'Tidak perlu memilih peran saat login. Tampilan & hak akses otomatis menyesuaikan peran resmi Anda di organisasi, divisi, atau kepanitiaan.'
                        : 'No role picker needed at sign-in. Your views and permissions adapt automatically to your verified organization, division, or committee role.'}
                    </span>
                  </p>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onEnterWorkspace}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#ffd447] px-8 py-3 text-sm font-semibold text-[#171226] hover:bg-[#ffe073] transition-colors cursor-pointer"
                >
                  <span>{isId ? 'Buka Beranda' : 'Open Dashboard'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 border-t border-white/[0.08] py-8">
        <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-4 px-5 text-xs text-[#8f87b0] sm:flex-row sm:px-8">
          <div className="flex items-center gap-2.5 text-[#d6d0ed] font-display font-semibold">
            <OrbyteMark className="h-5 w-5 border-white/30 shadow-none" />
            <span>Orbyte</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-6">
            <button type="button" onClick={() => scrollToSection('orbit')} className="hover:text-white cursor-pointer">
              Orbit
            </button>
            <button type="button" onClick={() => scrollToSection('workspace')} className="hover:text-white cursor-pointer">
              {isId ? 'Ruang Kerja' : 'Workspace'}
            </button>
            <button type="button" onClick={() => scrollToSection('capabilities')} className="hover:text-white cursor-pointer">
              {isId ? 'Kapabilitas' : 'Capabilities'}
            </button>
            <button type="button" onClick={() => scrollToSection('architecture')} className="hover:text-white cursor-pointer">
              {isId ? 'Arsitektur' : 'Architecture'}
            </button>
          </div>
          <span>© 2026 Orbyte</span>
        </div>
      </footer>
    </div>
  );
}
