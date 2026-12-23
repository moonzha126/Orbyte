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
    <header className="sticky top-0 z-30 flex h-14 md:h-16 shrink-0 items-center justify-between gap-4 border-b border-[var(--border-default)] bg-[var(--bg-canvas)]/92 px-4 md:px-6 backdrop-blur-md">
      {/* Left: Mobile drawer trigger + contextual breadcrumbs */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="flex md:hidden h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
          <button
            type="button"
            onClick={onNavigateDashboard}
            className="hidden sm:inline truncate font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
          >
            {activeOrganization.shortName}
          </button>
          <ChevronRight
            className="hidden sm:inline h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <span
            className={`truncate font-display font-semibold whitespace-nowrap ${
              subPageLabel
                ? 'text-[var(--text-muted)]'
                : 'text-[var(--text-primary)]'
            }`}
          >
            {ROUTE_LABELS[activeRoute]}
          </span>
          {subPageLabel ? (
            <>
              <ChevronRight
                className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <span className="truncate font-display font-semibold text-[var(--text-primary)] max-w-[160px] sm:max-w-[260px]">
                {subPageLabel}
              </span>
            </>
          ) : null}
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
