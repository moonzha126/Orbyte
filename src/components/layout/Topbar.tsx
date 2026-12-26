import React from 'react';
import { ChevronRight, Menu, Search } from 'lucide-react';
import { ThemeSwitcher } from '../ui/ThemeSwitcher';
import { LanguageSwitcher } from '../ui/LanguageSwitcher';
import { NotificationBell } from '../NotificationBell';
import { useLanguage } from '../../context/LanguageContext';
import type { NavRoute, Organization, OrgNotification } from '../../types/campus';

export interface TopbarProps {
  activeRoute: NavRoute;
  activeOrganization: Organization;
  subPageLabel?: string | null;
  onOpenMobileMenu: () => void;
  onNavigateDashboard: () => void;
  onOpenSearch?: () => void;
  notifications?: OrgNotification[];
  unreadNotificationsCount?: number;
  onMarkAllNotificationsRead?: () => void;
  onSelectNotification?: (item: OrgNotification) => void;
}

export function Topbar({
  activeRoute,
  activeOrganization,
  subPageLabel,
  onOpenMobileMenu,
  onNavigateDashboard,
  onOpenSearch,
  notifications = [],
  unreadNotificationsCount = 0,
  onMarkAllNotificationsRead,
  onSelectNotification,
}: TopbarProps) {
  const { dict, language } = useLanguage();
  const isId = language === 'id';

  const routeLabels: Record<NavRoute, string> = {
    dashboard: dict.nav.dashboard,
    divisions: dict.nav.divisions,
    'my-tasks': dict.nav.myTasks,
    programs: dict.nav.programs,
    events: dict.nav.events,
    calendar: dict.nav.calendar,
    documents: dict.nav.documents,
    meetings: dict.nav.meetings,
    announcements: dict.nav.announcements,
    members: dict.nav.members,
    settings: dict.nav.settingsLong,
    profile: dict.nav.profile,
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 md:h-16 shrink-0 items-center justify-between gap-2 sm:gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-topbar)] px-3 sm:px-3.5 md:px-6 backdrop-blur-md shadow-[0_6px_24px_-18px_rgba(64,78,120,0.18)]">
      {/* Left: Mobile drawer trigger + contextual breadcrumbs */}
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label={dict.common.openMenu}
          className="flex md:hidden h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border border-white/80 dark:border-[#293550] bg-white/60 dark:bg-[#19243c] backdrop-blur-xl text-[var(--text-primary)] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-none hover:bg-white/80 dark:hover:bg-[#202d48] cursor-pointer transition-colors"
        >
          <Menu className="h-[18px] w-[18px]" />
        </button>

        <nav aria-label={dict.common.breadcrumb} className="flex min-w-0 items-center gap-2 text-sm">
          <button
            type="button"
            onClick={onNavigateDashboard}
            className="hidden sm:inline truncate font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap transition-colors"
          >
            {activeOrganization.shortName}
          </button>
          <ChevronRight
            className="hidden sm:inline h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]/75"
            aria-hidden="true"
          />
          {subPageLabel ? (
            <>
              <span className="truncate font-display text-xs sm:text-sm font-medium text-[var(--text-muted)] whitespace-nowrap hidden sm:inline">
                {routeLabels[activeRoute]}
              </span>
              <ChevronRight
                className="hidden sm:inline h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]/75"
                aria-hidden="true"
              />
              <span className="inline-flex min-w-0 items-center rounded-full border border-white/80 dark:border-[#293550] bg-white/55 dark:bg-[#131b30]/90 px-2.5 sm:px-3.5 py-1.5 backdrop-blur-md shadow-[0_6px_18px_-10px_rgba(82,113,220,0.28),inset_0_1px_0_rgba(255,255,255,0.92)] dark:shadow-[0_0_20px_-10px_rgba(155,123,255,0.35)]">
                <span className="truncate font-topbar text-[14px] sm:text-[18px] font-bold leading-none tracking-[-0.03em] bg-gradient-to-r from-[#172037] via-[#344691] to-[#5246bd] dark:from-[#f1f4ff] dark:via-[#d2c5ff] dark:to-[#9fe2ff] bg-clip-text text-transparent max-w-[120px] sm:max-w-[260px]">
                  {subPageLabel}
                </span>
              </span>
            </>
          ) : (
            <span className="inline-flex min-w-0 items-center rounded-full border border-white/80 dark:border-[#293550] bg-white/55 dark:bg-[#131b30]/90 px-2.5 sm:px-4 py-1.5 backdrop-blur-md shadow-[0_6px_18px_-10px_rgba(82,113,220,0.28),inset_0_1px_0_rgba(255,255,255,0.92)] dark:shadow-[0_0_20px_-10px_rgba(155,123,255,0.35)]">
              <span className="truncate font-topbar text-[14px] sm:text-[19px] font-bold leading-none tracking-[-0.03em] bg-gradient-to-r from-[#172037] via-[#344691] to-[#5246bd] dark:from-[#f1f4ff] dark:via-[#d2c5ff] dark:to-[#9fe2ff] bg-clip-text text-transparent whitespace-nowrap max-w-[124px] sm:max-w-none">
                {routeLabels[activeRoute]}
              </span>
            </span>
          )}
        </nav>
      </div>

      {/* Right: Quick search + Notifications + Language dropdown (desktop) + Theme switcher */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        {onOpenSearch ? (
          <>
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label={isId ? 'Pencarian cepat' : 'Quick search'}
              className="hidden sm:inline-flex h-9 items-center gap-2 rounded-full border border-white/80 dark:border-[#293550] bg-white/60 dark:bg-[#19243c]/90 px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/85 dark:hover:bg-[#202d48] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-none transition-colors cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
              <span className="hidden lg:inline">{isId ? 'Cari...' : 'Search...'}</span>
              <kbd className="rounded-md border border-[var(--border-subtle)] bg-black/[0.04] dark:bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] leading-none text-[var(--text-muted)]">
                ⌘K
              </kbd>
            </button>
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label={isId ? 'Pencarian cepat' : 'Quick search'}
              className="inline-flex sm:hidden h-9 w-9 items-center justify-center rounded-full border border-white/80 dark:border-[#293550] bg-white/60 dark:bg-[#19243c]/90 text-[var(--text-secondary)] hover:text-[var(--text-primary)] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-none transition-colors cursor-pointer"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>
          </>
        ) : null}
        {onSelectNotification && onMarkAllNotificationsRead ? (
          <NotificationBell
            notifications={notifications}
            unreadCount={unreadNotificationsCount}
            onMarkAllRead={onMarkAllNotificationsRead}
            onSelectNotification={onSelectNotification}
          />
        ) : null}
        <div className="hidden sm:block">
          <LanguageSwitcher />
        </div>
        <div className="hidden sm:block">
          <ThemeSwitcher />
        </div>
        <div className="sm:hidden">
          <ThemeSwitcher compact />
        </div>
      </div>
    </header>
  );
}
