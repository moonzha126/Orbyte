import React from 'react';
import { ChevronRight, Menu } from 'lucide-react';
import { ThemeSwitcher } from '../ui/ThemeSwitcher';
import type { NavRoute, Organization } from '../../types/campus';

const ROUTE_LABELS: Record<NavRoute, string> = {
  dashboard: 'Dashboard',
  divisions: 'Divisions',
  'my-tasks': 'My Tasks',
  programs: 'Programs',
  events: 'Events',
  calendar: 'Calendar',
  documents: 'Documents',
  announcements: 'Announcements',
  members: 'Members',
  settings: 'Organization Settings',
  profile: 'Profile & Preferences',
};

export interface TopbarProps {
  activeRoute: NavRoute;
  activeOrganization: Organization;
  subPageLabel?: string | null;
  onOpenMobileMenu: () => void;
  onNavigateDashboard: () => void;
}

export function Topbar({
  activeRoute,
  activeOrganization,
  subPageLabel,
  onOpenMobileMenu,
  onNavigateDashboard,
}: TopbarProps) {
  return (
    <header className="sticky top-0 z-30 flex h-14 md:h-16 shrink-0 items-center justify-between gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-topbar)] px-4 md:px-6 backdrop-blur-xl shadow-[0_6px_24px_-18px_rgba(64,78,120,0.18)]">
      {/* Left: Mobile drawer trigger + contextual breadcrumbs */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="flex md:hidden h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-white/80 dark:border-[#293550] bg-white/60 dark:bg-[#19243c] backdrop-blur-xl text-[var(--text-primary)] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-none hover:bg-white/80 dark:hover:bg-[#202d48] cursor-pointer transition-colors"
        >
          <Menu className="h-5 w-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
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
              <span className="truncate font-display text-sm font-medium text-[var(--text-muted)] whitespace-nowrap">
                {ROUTE_LABELS[activeRoute]}
              </span>
              <ChevronRight
                className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]/75"
                aria-hidden="true"
              />
              <span className="inline-flex min-w-0 items-center rounded-full border border-white/80 dark:border-[#293550] bg-white/55 dark:bg-[#131b30]/90 px-3.5 py-1.5 backdrop-blur-md shadow-[0_6px_18px_-10px_rgba(82,113,220,0.28),inset_0_1px_0_rgba(255,255,255,0.92)] dark:shadow-[0_0_20px_-10px_rgba(155,123,255,0.35)]">
                <span className="truncate font-topbar text-[16px] sm:text-[18px] font-bold leading-none tracking-[-0.03em] bg-gradient-to-r from-[#172037] via-[#344691] to-[#5246bd] dark:from-[#f1f4ff] dark:via-[#d2c5ff] dark:to-[#9fe2ff] bg-clip-text text-transparent max-w-[165px] sm:max-w-[270px]">
                  {subPageLabel}
                </span>
              </span>
            </>
          ) : (
            <span className="inline-flex min-w-0 items-center rounded-full border border-white/80 dark:border-[#293550] bg-white/55 dark:bg-[#131b30]/90 px-3.5 sm:px-4 py-1.5 backdrop-blur-md shadow-[0_6px_18px_-10px_rgba(82,113,220,0.28),inset_0_1px_0_rgba(255,255,255,0.92)] dark:shadow-[0_0_20px_-10px_rgba(155,123,255,0.35)]">
              <span className="truncate font-topbar text-[16px] sm:text-[19px] font-bold leading-none tracking-[-0.03em] bg-gradient-to-r from-[#172037] via-[#344691] to-[#5246bd] dark:from-[#f1f4ff] dark:via-[#d2c5ff] dark:to-[#9fe2ff] bg-clip-text text-transparent whitespace-nowrap">
                {ROUTE_LABELS[activeRoute]}
              </span>
            </span>
          )}
        </nav>
      </div>

      {/* Right: Single-line theme switcher */}
      <div className="flex items-center gap-3 shrink-0">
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
