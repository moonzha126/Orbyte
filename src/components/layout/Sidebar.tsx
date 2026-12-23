import React, { useState, useRef, useEffect } from 'react';
import {
  Calendar,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  FileText,
  FolderKanban,
  Layers,
  LayoutDashboard,
  Megaphone,
  Orbit,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '../ui/BrandLogo';
import { UserAvatar } from '../ui/UserAvatar';
import type { NavRoute, Organization, UserProfile } from '../../types/campus';

interface NavItemConfig {
  id: NavRoute;
  label: string;
  icon: React.ReactNode;
  group: 'workspace' | 'management';
}

const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: <LayoutDashboard className="h-[18px] w-[18px]" />,
    group: 'workspace',
  },
  {
    id: 'divisions',
    label: 'Divisions',
    icon: <Layers className="h-[18px] w-[18px]" />,
    group: 'workspace',
  },
  {
    id: 'my-tasks',
    label: 'My Tasks',
    icon: <CheckSquare className="h-[18px] w-[18px]" />,
    group: 'workspace',
  },
  {
    id: 'programs',
    label: 'Programs',
    icon: <FolderKanban className="h-[18px] w-[18px]" />,
    group: 'workspace',
  },
  {
    id: 'events',
    label: 'Events',
    icon: <CalendarDays className="h-[18px] w-[18px]" />,
    group: 'workspace',
  },
  {
    id: 'calendar',
    label: 'Calendar',
    icon: <Calendar className="h-[18px] w-[18px]" />,
    group: 'workspace',
  },
  {
    id: 'documents',
    label: 'Documents',
    icon: <FileText className="h-[18px] w-[18px]" />,
    group: 'workspace',
  },
  {
    id: 'announcements',
    label: 'Announcements',
    icon: <Megaphone className="h-[18px] w-[18px]" />,
    group: 'workspace',
  },
  {
    id: 'members',
    label: 'Members',
    icon: <Users className="h-[18px] w-[18px]" />,
    group: 'management',
  },
  {
    id: 'settings',
    label: 'Org Settings',
    icon: <Settings className="h-[18px] w-[18px]" />,
    group: 'management',
  },
];

export interface SidebarProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  organizations: Organization[];
  activeOrganization: Organization;
  onSelectOrganization: (orgId: string) => void;
  onAddOrganization: () => void;
  onOpenLanding?: () => void;
  profile: UserProfile;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function BrandMark({ collapsed }: { collapsed: boolean }) {
  return <BrandLogo collapsed={collapsed} size="md" />;
}

function OrganizationSwitcher({
  organizations,
  activeOrganization,
  onSelect,
  onAddOrganization,
  collapsed,
}: {
  organizations: Organization[];
  activeOrganization: Organization;
  onSelect: (id: string) => void;
  onAddOrganization: () => void;
  collapsed: boolean;
}) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const toneBg =
    activeOrganization.accentTone === 'mint'
      ? 'bg-[#55b9a8] text-[#25232b]'
      : activeOrganization.accentTone === 'pink'
      ? 'bg-[#ff6b9a] text-[#25232b]'
      : 'bg-[#523b82] text-[#fffdf8]';

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        title={collapsed ? activeOrganization.name : 'Switch organization'}
        className={`flex w-full items-center gap-2.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-2 text-left transition-colors hover:border-[var(--border-strong)] cursor-pointer ${
          collapsed ? 'justify-center' : 'justify-between'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border border-[#25232b] font-mono text-[10px] font-bold ${toneBg}`}
          >
            {activeOrganization.shortName.slice(0, 2)}
          </div>
          {!collapsed ? (
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {activeOrganization.name}
              </div>
              <div className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                {activeOrganization.currentUserRole}
              </div>
            </div>
          ) : null}
        </div>
        {!collapsed ? (
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        ) : null}
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label="Select organization"
          className={`absolute z-50 mt-1.5 rounded-[12px] border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-card)] ${
            collapsed ? 'left-0 w-60' : 'left-0 right-0'
          }`}
        >
          <div className="px-2 py-1 font-mono text-[10px] font-bold text-[var(--text-muted)]">
            Organizations
          </div>
          {organizations.map((org) => {
            const isSelected = org.id === activeOrganization.id;
            return (
              <button
                key={org.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onSelect(org.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-2 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]/60'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold">{org.name}</div>
                  <div className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                    {org.currentUserRole} · {org.period}
                  </div>
                </div>
                {isSelected ? (
                  <span className="font-mono text-[10px] font-bold text-[var(--brand-primary)] shrink-0">
                    Active
                  </span>
                ) : null}
              </button>
            );
          })}
          <div className="mt-1 border-t border-[var(--border-subtle)] pt-1">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onAddOrganization();
              }}
              className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-xs font-medium text-[var(--brand-primary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Create or join org
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SidebarContent({
  activeRoute,
  onNavigate,
  organizations,
  activeOrganization,
  onSelectOrganization,
  onAddOrganization,
  onOpenLanding,
  profile,
  collapsed,
  onToggleCollapse,
  showCloseButton,
  onCloseMobile,
}: {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  organizations: Organization[];
  activeOrganization: Organization;
  onSelectOrganization: (orgId: string) => void;
  onAddOrganization: () => void;
  onOpenLanding?: () => void;
  profile: UserProfile;
  collapsed: boolean;
  onToggleCollapse?: () => void;
  showCloseButton?: boolean;
  onCloseMobile?: () => void;
}) {
  const workspaceItems = NAV_ITEMS.filter((item) => item.group === 'workspace');
  const managementItems = NAV_ITEMS.filter((item) => item.group === 'management');

  const renderNavItem = (item: NavItemConfig) => {
    const isActive = activeRoute === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onNavigate(item.id);
          onCloseMobile?.();
        }}
        title={collapsed ? item.label : undefined}
        aria-current={isActive ? 'page' : undefined}
        className={`flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
          collapsed ? 'justify-center px-2' : ''
        } ${
          isActive
            ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-text)] border border-[var(--border-strong)] shadow-[2px_2px_0px_0px_#25232b] dark:shadow-[2px_2px_0px_0px_#0d0c11]'
            : 'border border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
        }`}
      >
        <span className="shrink-0" aria-hidden="true">
          {item.icon}
        </span>
        {!collapsed ? <span className="truncate">{item.label}</span> : null}
      </button>
    );
  };

  return (
    <div className="flex h-full flex-col">
      {/* Brand header */}
      <div
        className={`flex h-16 shrink-0 items-center border-b border-[var(--border-subtle)] px-4 ${
          collapsed ? 'justify-center' : 'justify-between'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            onNavigate('dashboard');
            onCloseMobile?.();
          }}
          className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] rounded-[8px]"
        >
          <BrandMark collapsed={collapsed} />
        </button>

        {showCloseButton ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        ) : onToggleCollapse && !collapsed ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="hidden md:flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Expand button when collapsed */}
      {collapsed && onToggleCollapse && !showCloseButton ? (
        <div className="flex justify-center pt-3">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-default)] text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Organization Switcher */}
      <div className="px-3 pt-4 pb-2">
        <OrganizationSwitcher
          organizations={organizations}
          activeOrganization={activeOrganization}
          onSelect={onSelectOrganization}
          onAddOrganization={onAddOrganization}
          collapsed={collapsed}
        />
      </div>

      {/* Navigation lists */}
      <nav aria-label="Main Navigation" className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        <div className="space-y-1">
          {!collapsed ? (
            <div className="px-3 pb-1 font-mono text-[10px] font-bold text-[var(--text-muted)]">
              Workspace
            </div>
          ) : null}
          {workspaceItems.map(renderNavItem)}
        </div>

        <div className="space-y-1 border-t border-[var(--border-subtle)] pt-4">
          {!collapsed ? (
            <div className="px-3 pb-1 font-mono text-[10px] font-bold text-[var(--text-muted)]">
              Management
            </div>
          ) : null}
          {managementItems.map(renderNavItem)}
        </div>
      </nav>

      {/* Landing page shortcut & Profile footer */}
      <div className="shrink-0 border-t border-[var(--border-subtle)] p-3 space-y-1.5">
        {onOpenLanding ? (
          <button
            type="button"
            onClick={() => {
              onOpenLanding();
              onCloseMobile?.();
            }}
            title={collapsed ? 'Landing Page' : undefined}
            className={`flex w-full items-center gap-3 rounded-[10px] border border-transparent px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer ${
              collapsed ? 'justify-center px-2' : ''
            }`}
          >
            <Orbit className="h-[16px] w-[16px] shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
            {!collapsed ? <span className="truncate">Landing Page</span> : null}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => {
            onNavigate('profile');
            onCloseMobile?.();
          }}
          title={collapsed ? `${profile.fullName} — Profile & Preferences` : undefined}
          className={`flex w-full items-center gap-2.5 rounded-[10px] border p-2 text-left transition-colors cursor-pointer ${
            collapsed ? 'justify-center' : ''
          } ${
            activeRoute === 'profile'
              ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
              : 'border-transparent hover:bg-[var(--bg-surface-muted)]'
          }`}
        >
          <UserAvatar
            src={profile.photoURL}
            name={profile.fullName}
            initials={profile.initials}
            size="sm"
            tone="pink"
          />
          {!collapsed ? (
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {profile.fullName}
              </div>
              <div className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                Profile &amp; Theme
              </div>
            </div>
          ) : null}
          {!collapsed ? (
            <UserCircle className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          ) : null}
        </button>
      </div>
    </div>
  );
}

export function Sidebar(props: SidebarProps) {
  return (
    <>
      {/* Desktop & Tablet persistent sidebar */}
      <aside
        className={`hidden md:flex shrink-0 flex-col border-r border-[var(--border-default)] bg-[var(--bg-sidebar)] transition-[width] duration-200 ${
          props.collapsed ? 'w-[76px]' : 'w-[252px]'
        }`}
      >
        <SidebarContent
          activeRoute={props.activeRoute}
          onNavigate={props.onNavigate}
          organizations={props.organizations}
          activeOrganization={props.activeOrganization}
          onSelectOrganization={props.onSelectOrganization}
          onAddOrganization={props.onAddOrganization}
          onOpenLanding={props.onOpenLanding}
          profile={props.profile}
          collapsed={props.collapsed}
          onToggleCollapse={props.onToggleCollapse}
        />
      </aside>

      {/* Mobile slide-over drawer */}
      {props.mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button
            type="button"
            aria-label="Close navigation backdrop"
            onClick={props.onCloseMobile}
            className="absolute inset-0 bg-[#191720]/60 backdrop-blur-xs cursor-pointer"
          />
          <aside className="relative z-10 flex h-full w-[280px] max-w-[84vw] flex-col border-r-2 border-[var(--border-strong)] bg-[var(--bg-sidebar)] shadow-2xl">
            <SidebarContent
              activeRoute={props.activeRoute}
              onNavigate={props.onNavigate}
              organizations={props.organizations}
              activeOrganization={props.activeOrganization}
              onSelectOrganization={props.onSelectOrganization}
              onAddOrganization={props.onAddOrganization}
              onOpenLanding={props.onOpenLanding}
              profile={props.profile}
              collapsed={false}
              showCloseButton
              onCloseMobile={props.onCloseMobile}
            />
          </aside>
        </div>
      ) : null}
    </>
  );
}
