import React, { useMemo, useState } from 'react';
import {
  AudioLines,
  Calendar,
  CalendarDays,
  FileText,
  LayoutDashboard,
} from 'lucide-react';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { LiquidGlassTabBar, type LiquidGlassTabItem } from '../ui/liquid-glass-tab-bar';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import type { NavRoute, Organization, OrgNotification, UserProfile } from '../../types/campus';

export interface AppShellProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  organizations: Organization[];
  activeOrganization: Organization;
  onSelectOrganization: (orgId: string) => void;
  onAddOrganization: () => void;
  onOpenLanding?: () => void;
  onOpenSearch?: () => void;
  notifications?: OrgNotification[];
  unreadNotificationsCount?: number;
  onMarkAllNotificationsRead?: () => void;
  onSelectNotification?: (item: OrgNotification) => void;
  profile: UserProfile;
  subPageLabel?: string | null;
  children: React.ReactNode;
}

export function AppShell({
  activeRoute,
  onNavigate,
  organizations,
  activeOrganization,
  onSelectOrganization,
  onAddOrganization,
  onOpenLanding,
  onOpenSearch,
  notifications,
  unreadNotificationsCount,
  onMarkAllNotificationsRead,
  onSelectNotification,
  profile,
  subPageLabel,
  children,
}: AppShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { resolvedTheme } = useTheme();
  const { language } = useLanguage();
  const isId = language === 'id';

  const mobileTabItems = useMemo<LiquidGlassTabItem[]>(
    () => [
      {
        id: 'meetings',
        label: isId ? 'Rapat AI' : 'Meet AI',
        icon: <AudioLines className="h-[18px] w-[18px]" />,
      },
      {
        id: 'events',
        label: isId ? 'Acara' : 'Events',
        icon: <CalendarDays className="h-[18px] w-[18px]" />,
      },
      {
        id: 'dashboard',
        label: isId ? 'Beranda' : 'Home',
        icon: <LayoutDashboard className="h-[18px] w-[18px]" />,
      },
      {
        id: 'calendar',
        label: isId ? 'Kalender' : 'Calendar',
        icon: <Calendar className="h-[18px] w-[18px]" />,
      },
      {
        id: 'documents',
        label: isId ? 'Berkas' : 'Docs',
        icon: <FileText className="h-[18px] w-[18px]" />,
      },
    ],
    [isId],
  );

  const mobileTabValue = mobileTabItems.some((item) => item.id === activeRoute)
    ? activeRoute
    : 'dashboard';

  return (
    <div className="flex min-h-screen w-full bg-transparent text-[var(--text-primary)]">
      <Sidebar
        activeRoute={activeRoute}
        onNavigate={onNavigate}
        organizations={organizations}
        activeOrganization={activeOrganization}
        onSelectOrganization={onSelectOrganization}
        onAddOrganization={onAddOrganization}
        onOpenLanding={onOpenLanding}
        profile={profile}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <Topbar
          activeRoute={activeRoute}
          activeOrganization={activeOrganization}
          subPageLabel={subPageLabel}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNavigateDashboard={() => onNavigate('dashboard')}
          onOpenSearch={onOpenSearch}
          notifications={notifications}
          unreadNotificationsCount={unreadNotificationsCount}
          onMarkAllNotificationsRead={onMarkAllNotificationsRead}
          onSelectNotification={onSelectNotification}
        />

        <main className="flex-1 min-w-0">{children}</main>
      </div>

      {/* Mobile floating Liquid Glass bottom navigation (integrating attached component) */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-3.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-1 md:hidden pointer-events-none">
        <LiquidGlassTabBar
          items={mobileTabItems}
          value={mobileTabValue}
          highlightId="dashboard"
          onChange={(id) => onNavigate(id as NavRoute)}
          variant={resolvedTheme === 'dark' ? 'dark' : 'light'}
          className="pointer-events-auto"
        />
      </div>
    </div>
  );
}
