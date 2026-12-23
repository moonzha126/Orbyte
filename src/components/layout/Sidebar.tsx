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
  LogOut,
  Megaphone,
  MoreHorizontal,
  Orbit,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo, OrbyteMark } from '../ui/BrandLogo';
import { UserAvatar } from '../ui/UserAvatar';
import { useFirebase } from '../../context/FirebaseContext';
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
    icon: <LayoutDashboard className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'workspace',
  },
  {
    id: 'divisions',
    label: 'Divisions',
    icon: <Layers className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'workspace',
  },
  {
    id: 'my-tasks',
    label: 'My Tasks',
    icon: <CheckSquare className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'workspace',
  },
  {
    id: 'programs',
    label: 'Programs',
    icon: <FolderKanban className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'workspace',
  },
  {
    id: 'events',
    label: 'Events',
    icon: <CalendarDays className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'workspace',
  },
  {
    id: 'calendar',
    label: 'Calendar',
    icon: <Calendar className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'workspace',
  },
  {
    id: 'documents',
    label: 'Documents',
    icon: <FileText className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'workspace',
  },
  {
    id: 'announcements',
    label: 'Announcements',
    icon: <Megaphone className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'workspace',
  },
  {
    id: 'members',
    label: 'Members',
    icon: <Users className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'management',
  },
  {
    id: 'settings',
    label: 'Org Settings',
    icon: <Settings className="h-[18px] w-[18px]" strokeWidth={1.85} />,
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
      ? 'bg-[#55b9a8] text-[#111629]'
      : activeOrganization.accentTone === 'pink'
      ? 'bg-[#f28b82] text-[#111629]'
      : 'bg-[#a78bfa] text-[#111629]';

  return (
    <div ref={wrapperRef} className={`relative ${collapsed ? 'flex justify-center' : ''}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        title={collapsed ? `${activeOrganization.name} — Switch organization` : 'Switch organization'}
        className={`flex items-center gap-2.5 rounded-[12px] border border-white/12 bg-white/[0.06] text-left transition-colors hover:border-white/25 hover:bg-white/[0.11] cursor-pointer ${
          collapsed ? 'h-10 w-10 justify-center p-0' : 'w-full justify-between p-2'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] font-mono text-[10px] font-bold ${toneBg}`}
          >
            {activeOrganization.shortName.slice(0, 2).toUpperCase()}
          </div>
          {!collapsed ? (
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-white">
                {activeOrganization.name}
              </div>
              <div className="truncate font-mono text-[10px] text-[#9aa4bd]">
                {activeOrganization.currentUserRole}
              </div>
            </div>
          ) : null}
        </div>
        {!collapsed ? (
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[#9aa4bd] transition-transform duration-150 ${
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
          className={`absolute z-[70] rounded-[14px] border border-white/14 bg-[#1a2138] p-1.5 text-white shadow-[0_18px_48px_-12px_rgba(0,0,0,0.65)] ${
            collapsed ? 'left-[62px] top-0 w-60' : 'left-0 right-0 mt-1.5'
          }`}
        >
          <div className="px-2.5 py-1 font-mono text-[10px] font-bold text-[#8f9ab5]">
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
                className={`flex w-full items-center justify-between gap-2 rounded-[9px] px-2.5 py-2 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-white/[0.12] text-white'
                    : 'text-[#c2c9dc] hover:bg-white/[0.07] hover:text-white'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold">{org.name}</div>
                  <div className="truncate font-mono text-[10px] text-[#95a0ba]">
                    {org.currentUserRole} · {org.period}
                  </div>
                </div>
                {isSelected ? (
                  <span className="font-mono text-[10px] font-bold text-[#fde68a] shrink-0">
                    Active
                  </span>
                ) : null}
              </button>
            );
          })}
          <div className="mt-1 border-t border-white/10 pt-1">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onAddOrganization();
              }}
              className="flex w-full items-center gap-2 rounded-[9px] px-2.5 py-2 text-xs font-medium text-[#fde68a] hover:bg-white/[0.08] cursor-pointer"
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

/**
 * Compact 3D tilted orbital ring decoration inspired by the sidebar reference,
 * harmonized with Orbyte's amber / coral / orchid prism palette.
 */
function OrbitalAccentRing() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative mx-auto my-2 hidden h-[48px] w-[48px] shrink-0 items-center justify-center [@media(min-height:760px)]:flex"
    >
      <div
        className="relative h-[42px] w-[42px] rounded-full"
        style={{
          border: '10px solid #f5a34e',
          borderRightColor: '#d95a9c',
          borderBottomColor: '#ec7e9f',
          transform: 'rotate(35deg)',
          boxShadow:
            'inset 2px 2px 5px rgba(255,255,255,0.42), 2px 6px 14px rgba(0,0,0,0.42)',
        }}
      >
        <div
          className="absolute left-0 top-0 h-[20px] w-[20px] rounded-full"
          style={{ backgroundColor: '#111629' }}
        />
      </div>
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
  const { signOutUser } = useFirebase();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(event.target as Node)) {
        setMoreOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMoreOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const workspaceItems = NAV_ITEMS.filter((item) => item.group === 'workspace');
  const managementItems = NAV_ITEMS.filter((item) => item.group === 'management');

  const renderRailItem = (item: NavItemConfig) => {
    const isActive = activeRoute === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onNavigate(item.id);
          onCloseMobile?.();
        }}
        aria-label={item.label}
        aria-current={isActive ? 'page' : undefined}
        className={`group relative ml-0 flex h-[38px] items-center rounded-r-[22px] transition-all duration-300 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fde68a] ${
          isActive
            ? 'z-30 w-[98px] justify-center bg-[#d0cfc6] text-[#172037] shadow-[4px_4px_16px_rgba(17,22,41,0.28)]'
            : 'w-[58px] justify-center text-[#aab2c6] hover:w-[66px] hover:bg-white/[0.11] hover:text-white'
        }`}
      >
        <span
          className={`transition-transform duration-300 ${isActive ? '-translate-x-[6px]' : ''}`}
          aria-hidden="true"
        >
          {item.icon}
        </span>

        {/* Crisp indicator dot on the right edge of the protruding active tab */}
        {isActive ? (
          <span
            aria-hidden="true"
            className="absolute right-[9px] top-1/2 h-[5px] w-[5px] -translate-y-1/2 rounded-full bg-white/95"
          />
        ) : null}

        {/* Floating tooltip */}
        <span
          role="tooltip"
          className={`pointer-events-none absolute top-1/2 z-[80] -translate-y-1/2 rounded-[8px] bg-[#252c42] px-3 py-1.5 text-[11px] font-medium whitespace-nowrap text-white shadow-lg transition-all duration-200 opacity-0 -translate-x-1 invisible group-hover:visible group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:visible group-focus-visible:opacity-100 ${
            isActive ? 'left-[108px]' : 'left-[74px]'
          }`}
        >
          {item.label}
        </span>
      </button>
    );
  };

  const renderExpandedItem = (item: NavItemConfig) => {
    const isActive = activeRoute === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onNavigate(item.id);
          onCloseMobile?.();
        }}
        aria-current={isActive ? 'page' : undefined}
        className={`relative flex w-full items-center gap-3 rounded-r-[18px] rounded-l-[8px] px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-all duration-200 cursor-pointer ${
          isActive
            ? 'bg-[#d0cfc6] text-[#172037] shadow-[0_4px_14px_rgba(17,22,41,0.28)] pr-7'
            : 'text-[#aab2c6] hover:bg-white/[0.1] hover:text-white'
        }`}
      >
        <span className="shrink-0" aria-hidden="true">
          {item.icon}
        </span>
        <span className="truncate">{item.label}</span>
        {isActive ? (
          <span
            aria-hidden="true"
            className="absolute right-3 top-1/2 h-[5px] w-[5px] -translate-y-1/2 rounded-full bg-white/90"
          />
        ) : null}
      </button>
    );
  };

  if (collapsed) {
    return (
      <div className="relative flex h-full w-full flex-col items-center py-5 pb-4 overflow-visible">
        {/* Compact Orbyte Mark */}
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          title="Orbyte — Dashboard"
          className="mb-4 flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] transition-transform duration-150 hover:scale-105 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fde68a]"
        >
          <OrbyteMark className="h-9 w-9 border-white/25 shadow-none" />
        </button>

        {/* Compact Org Switcher */}
        <div className="mb-5 w-full px-3">
          <OrganizationSwitcher
            organizations={organizations}
            activeOrganization={activeOrganization}
            onSelect={onSelectOrganization}
            onAddOrganization={onAddOrganization}
            collapsed
          />
        </div>

        {/* Flush-left rounded-right icon rail navigation */}
        <nav
          aria-label="Main Navigation"
          className="flex w-full flex-col items-start gap-[7px] overflow-visible"
        >
          {NAV_ITEMS.map(renderRailItem)}
        </nav>

        <div className="mt-auto flex w-full flex-col items-center gap-3 pt-3">
          <OrbitalAccentRing />

          {/* Profile Rounded-Square Avatar */}
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            title={`${profile.fullName} — Profile & Preferences`}
            aria-label="Open profile and preferences"
            className={`relative rounded-[11px] p-[2px] transition-transform duration-150 hover:scale-105 cursor-pointer ${
              activeRoute === 'profile'
                ? 'ring-2 ring-[#fde68a]'
                : 'ring-2 ring-white/85'
            }`}
          >
            <UserAvatar
              src={profile.photoURL}
              name={profile.fullName}
              initials={profile.initials}
              size="sm"
              tone="pink"
            />
          </button>

          {/* Bottom actions: Sign Out & More menu (Expand / Landing Page) */}
          <div className="relative flex items-center justify-center gap-3 text-[#9ca6bc]" ref={moreRef}>
            <button
              type="button"
              onClick={() => void signOutUser()}
              title="Sign Out"
              aria-label="Sign Out"
              className="flex h-7 w-7 items-center justify-center rounded-[7px] hover:bg-white/[0.1] hover:text-white transition-colors cursor-pointer"
            >
              <LogOut className="h-[15px] w-[15px]" />
            </button>
            <button
              type="button"
              onClick={() => setMoreOpen((prev) => !prev)}
              title="More options"
              aria-label="More options"
              aria-expanded={moreOpen}
              className="flex h-7 w-7 items-center justify-center rounded-[7px] hover:bg-white/[0.1] hover:text-white transition-colors cursor-pointer"
            >
              <MoreHorizontal className="h-[15px] w-[15px]" />
            </button>

            {moreOpen ? (
              <div
                role="menu"
                className="absolute bottom-9 left-[52px] z-[80] w-48 rounded-[12px] border border-white/14 bg-[#1a2138] p-1.5 text-white shadow-[0_18px_48px_-12px_rgba(0,0,0,0.65)]"
              >
                {onToggleCollapse ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreOpen(false);
                      onToggleCollapse();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-xs font-medium text-[#d5dceb] hover:bg-white/[0.1] hover:text-white cursor-pointer"
                  >
                    <PanelLeftOpen className="h-3.5 w-3.5 shrink-0" />
                    <span>Expand sidebar</span>
                  </button>
                ) : null}
                {onOpenLanding ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreOpen(false);
                      onOpenLanding();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-xs font-medium text-[#d5dceb] hover:bg-white/[0.1] hover:text-white cursor-pointer"
                  >
                    <Orbit className="h-3.5 w-3.5 shrink-0 text-[#fde68a]" />
                    <span>Landing Page</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreOpen(false);
                    onNavigate('settings');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-xs font-medium text-[#d5dceb] hover:bg-white/[0.1] hover:text-white cursor-pointer"
                >
                  <Settings className="h-3.5 w-3.5 shrink-0" />
                  <span>Org Settings</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col text-white">
      {/* Brand header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/[0.08] px-4">
        <button
          type="button"
          onClick={() => {
            onNavigate('dashboard');
            onCloseMobile?.();
          }}
          className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fde68a] rounded-[8px]"
        >
          <BrandLogo size="md" />
        </button>

        {showCloseButton ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="flex h-9 w-9 items-center justify-center rounded-[9px] border border-white/14 text-white hover:bg-white/[0.1] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        ) : onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse to icon rail"
            title="Collapse to icon rail"
            className="hidden md:flex h-8 w-8 items-center justify-center rounded-[8px] text-[#9aa4bd] hover:bg-white/[0.1] hover:text-white cursor-pointer"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Organization Switcher */}
      <div className="px-3 pt-4 pb-2">
        <OrganizationSwitcher
          organizations={organizations}
          activeOrganization={activeOrganization}
          onSelect={onSelectOrganization}
          onAddOrganization={onAddOrganization}
          collapsed={false}
        />
      </div>

      {/* Navigation lists */}
      <nav aria-label="Main Navigation" className="flex-1 overflow-y-auto overflow-x-visible px-2.5 pr-4 py-3 space-y-5">
        <div className="space-y-1">
          <div className="px-3 pb-1 font-mono text-[10px] font-bold text-[#7c87a3]">
            Workspace
          </div>
          {workspaceItems.map(renderExpandedItem)}
        </div>

        <div className="space-y-1 border-t border-white/[0.08] pt-4">
          <div className="px-3 pb-1 font-mono text-[10px] font-bold text-[#7c87a3]">
            Management
          </div>
          {managementItems.map(renderExpandedItem)}
        </div>
      </nav>

      {/* Landing page shortcut, Profile & Sign Out footer */}
      <div className="shrink-0 border-t border-white/[0.08] p-3 space-y-2">
        {onOpenLanding ? (
          <button
            type="button"
            onClick={() => {
              onOpenLanding();
              onCloseMobile?.();
            }}
            className="flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-xs font-medium text-[#c2c9dc] hover:bg-white/[0.09] hover:text-white transition-colors cursor-pointer"
          >
            <Orbit className="h-4 w-4 shrink-0 text-[#fde68a]" aria-hidden="true" />
            <span className="truncate">Landing Page</span>
          </button>
        ) : null}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onNavigate('profile');
              onCloseMobile?.();
            }}
            className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-[10px] border p-2 text-left transition-colors cursor-pointer ${
              activeRoute === 'profile'
                ? 'border-white/25 bg-white/[0.12] text-white'
                : 'border-transparent hover:bg-white/[0.08]'
            }`}
          >
            <UserAvatar
              src={profile.photoURL}
              name={profile.fullName}
              initials={profile.initials}
              size="sm"
              tone="pink"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-white">
                {profile.fullName}
              </div>
              <div className="truncate font-mono text-[10px] text-[#9aa4bd]">
                Profile &amp; Theme
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => void signOutUser()}
            title="Sign Out"
            aria-label="Sign Out"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[#9aa4bd] hover:bg-white/[0.1] hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function Sidebar(props: SidebarProps) {
  return (
    <>
      {/* Desktop & Tablet sticky deep-navy sidebar (overflow-visible so active tab protrudes!) */}
      <aside
        className={`hidden md:flex sticky top-0 z-40 h-screen shrink-0 flex-col bg-[#111629] shadow-[6px_0_28px_-14px_rgba(17,22,41,0.55)] transition-[width] duration-250 overflow-visible ${
          props.collapsed ? 'w-[86px] min-w-[86px]' : 'w-[256px] min-w-[256px]'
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
        <div
          className="fixed inset-0 z-50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <button
            type="button"
            aria-label="Close navigation backdrop"
            onClick={props.onCloseMobile}
            className="absolute inset-0 bg-[#0a0d18]/65 backdrop-blur-xs cursor-pointer"
          />
          <aside className="relative z-10 flex h-full w-[280px] max-w-[84vw] flex-col bg-[#111629] shadow-2xl">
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
