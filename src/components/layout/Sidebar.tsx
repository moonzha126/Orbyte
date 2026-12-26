import React, { useState, useRef, useEffect } from 'react';
import {
  AudioLines,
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
import { LanguageSwitcher } from '../ui/LanguageSwitcher';
import { UserAvatar } from '../ui/UserAvatar';
import { useFirebase } from '../../context/FirebaseContext';
import { useLanguage } from '../../context/LanguageContext';
import type { NavRoute, Organization, UserProfile } from '../../types/campus';

interface NavItemConfig {
  id: NavRoute;
  labelKey:
    | 'dashboard'
    | 'divisions'
    | 'myTasks'
    | 'programs'
    | 'events'
    | 'calendar'
    | 'documents'
    | 'meetings'
    | 'announcements'
    | 'members'
    | 'settings';
  icon: React.ReactNode;
  group: 'workspace' | 'management';
}

const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'dashboard',
    labelKey: 'dashboard',
    icon: <LayoutDashboard className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'workspace',
  },
  {
    id: 'divisions',
    labelKey: 'divisions',
    icon: <Layers className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'workspace',
  },
  {
    id: 'my-tasks',
    labelKey: 'myTasks',
    icon: <CheckSquare className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'workspace',
  },
  {
    id: 'programs',
    labelKey: 'programs',
    icon: <FolderKanban className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'workspace',
  },
  {
    id: 'events',
    labelKey: 'events',
    icon: <CalendarDays className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'workspace',
  },
  {
    id: 'calendar',
    labelKey: 'calendar',
    icon: <Calendar className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'workspace',
  },
  {
    id: 'documents',
    labelKey: 'documents',
    icon: <FileText className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'workspace',
  },
  {
    id: 'meetings',
    labelKey: 'meetings',
    icon: <AudioLines className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'workspace',
  },
  {
    id: 'announcements',
    labelKey: 'announcements',
    icon: <Megaphone className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'workspace',
  },
  {
    id: 'members',
    labelKey: 'members',
    icon: <Users className="h-[18px] w-[18px]" strokeWidth={1.85} />,
    group: 'management',
  },
  {
    id: 'settings',
    labelKey: 'settings',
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
  const { dict, translateRole } = useLanguage();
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
      ? 'bg-gradient-to-br from-[#67e8f9] to-[#3fb8c9] text-[#112031]'
      : activeOrganization.accentTone === 'pink'
      ? 'bg-gradient-to-br from-[#d8b4fe] to-[#a78bfa] text-[#1d1638]'
      : 'bg-gradient-to-br from-[#93c5fd] to-[#5271dc] text-white';

  return (
    <div ref={wrapperRef} className={`relative ${collapsed ? 'flex justify-center' : ''}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        title={collapsed ? `${activeOrganization.name} — ${dict.nav.switchOrg}` : dict.nav.switchOrg}
        className={`flex items-center gap-2.5 rounded-[12px] border border-white/85 dark:border-white/14 bg-white/58 dark:bg-white/[0.06] backdrop-blur-xl text-left shadow-[0_6px_18px_-10px_rgba(64,78,120,0.20),inset_0_1px_0_rgba(255,255,255,0.92)] dark:shadow-none transition-colors hover:bg-white/82 dark:hover:bg-white/[0.12] hover:border-white dark:hover:border-white/25 cursor-pointer ${
          collapsed ? 'h-10 w-10 justify-center p-0' : 'w-full justify-between p-2'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] font-mono text-[10px] font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] ${toneBg}`}
          >
            {activeOrganization.shortName.slice(0, 2).toUpperCase()}
          </div>
          {!collapsed ? (
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-[#1a2136] dark:text-white">
                {activeOrganization.name}
              </div>
              <div className="truncate font-mono text-[10px] text-[#5e6c8a] dark:text-[#b2c0de]">
                {translateRole(activeOrganization.currentUserRole)}
              </div>
            </div>
          ) : null}
        </div>
        {!collapsed ? (
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[#5e6c8a] dark:text-[#b2c0de] transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        ) : null}
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label={dict.nav.switchOrg}
          className={`absolute z-[70] rounded-[16px] border border-white/90 dark:border-[#293550] bg-white/88 dark:bg-[#19243c]/95 backdrop-blur-2xl p-1.5 text-[#1a2136] dark:text-[#f1f4ff] shadow-[0_22px_50px_-14px_rgba(64,78,120,0.30),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[0_18px_48px_-12px_rgba(3,7,18,0.80)] ${
            collapsed ? 'left-[62px] top-0 w-60' : 'left-0 right-0 mt-1.5'
          }`}
        >
          <div className="px-2.5 py-1 font-mono text-[10px] font-bold text-[#606d88] dark:text-[#a8b6d4]">
            {dict.nav.activeOrgs}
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
                className={`flex w-full items-center justify-between gap-2 rounded-[10px] px-2.5 py-2 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#5271dc]/12 dark:bg-white/[0.12] text-[#28429e] dark:text-white'
                    : 'text-[#3f4b66] dark:text-[#c2c9dc] hover:bg-[#5271dc]/[0.07] dark:hover:bg-white/[0.07] hover:text-[#1a2136] dark:hover:text-white'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold">{org.name}</div>
                  <div className="truncate font-mono text-[10px] text-[#606d88] dark:text-[#95a0ba]">
                    {translateRole(org.currentUserRole)} · {org.period}
                  </div>
                </div>
                {isSelected ? (
                  <span className="font-mono text-[10px] font-bold text-[#5271dc] dark:text-[#93c5fd] shrink-0">
                    {dict.status.active}
                  </span>
                ) : null}
              </button>
            );
          })}
          <div className="mt-1 border-t border-[#d8e0ef] dark:border-white/10 pt-1">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onAddOrganization();
              }}
              className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-xs font-medium text-[#4260ca] dark:text-[#93c5fd] hover:bg-[#5271dc]/[0.08] dark:hover:bg-white/[0.08] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {dict.nav.addOrg}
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
        className="relative h-[42px] w-[42px] rounded-full opacity-90"
        style={{
          border: '10px solid #a7b8f8',
          borderRightColor: '#c4b5fd',
          borderBottomColor: '#7de2f0',
          transform: 'rotate(35deg)',
          boxShadow:
            'inset 2px 2px 6px rgba(255,255,255,0.72), 2px 8px 18px rgba(82,113,220,0.28)',
        }}
      >
        <div
          className="absolute left-0 top-0 h-[20px] w-[20px] rounded-full bg-[#eef2fa] dark:bg-[#10182b]"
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
  const { dict } = useLanguage();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const lensRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [scrubPreviewId, setScrubPreviewId] = useState<NavRoute | null>(null);

  const physicsRef = useRef({
    y: 0,
    vy: 0,
    h: 38,
    vh: 0,
    targetY: 0,
    targetH: 38,
    lift: 0,
    vLift: 0,
    targetLift: 0,
    initialized: false,
    pointerActive: false,
    dragging: false,
    downY: 0,
    startOffsetY: 0,
    reducedMotion: false,
  });
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      physicsRef.current.reducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches;
    }
  }, []);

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

  const getItemMetrics = (route: NavRoute) => {
    const nav = navRef.current;
    const btn = itemRefs.current[route];
    if (!nav || !btn) return null;
    const navRect = nav.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    return {
      top: btnRect.top - navRect.top + nav.scrollTop,
      height: btnRect.height,
    };
  };

  const applyLensDOM = (y: number, h: number, vy: number, lift: number) => {
    const lens = lensRef.current;
    if (!lens) return;
    const p = physicsRef.current;
    const speed = p.reducedMotion ? 0 : Math.abs(vy);
    const velNorm = Math.min(1, speed / 950);
    const vLift = Math.max(0, Math.min(1, lift));

    const stretchY = 1 + velNorm * 0.10 * (0.4 + vLift * 0.6);
    const squashX = 1 - velNorm * 0.03 * (0.4 + vLift * 0.6);
    const renderH = h * stretchY;
    const renderY = y - (renderH - h) / 2;

    lens.style.opacity = '1';
    lens.style.height = `${renderH.toFixed(2)}px`;
    lens.style.transform = `translate3d(0, ${renderY.toFixed(2)}px, 0) scaleX(${squashX.toFixed(4)})`;
    lens.dataset.moving = velNorm > 0.05 || vLift > 0.12 ? 'true' : 'false';
  };

  const startPhysicsLoop = () => {
    if (rafRef.current !== null) return;
    lastTimeRef.current = performance.now();

    const tick = (now: number) => {
      const prev = lastTimeRef.current ?? now;
      const dt = Math.min(0.032, Math.max(0.001, (now - prev) / 1000));
      lastTimeRef.current = now;

      const p = physicsRef.current;
      // Crisp, calm Liquid Glass spring (snappy response without twitchiness)
      const stiffness = p.dragging ? 420 : 320;
      const damping = p.dragging ? 34 : 30;

      const ay = (p.targetY - p.y) * stiffness - p.vy * damping;
      p.vy += ay * dt;
      p.y += p.vy * dt;

      const ah = (p.targetH - p.h) * 260 - p.vh * 26;
      p.vh += ah * dt;
      p.h += p.vh * dt;

      const aLift = (p.targetLift - p.lift) * 260 - p.vLift * 24;
      p.vLift += aLift * dt;
      p.lift = Math.max(0, p.lift + p.vLift * dt);

      applyLensDOM(p.y, p.h, p.vy, p.lift);

      const settled =
        !p.dragging &&
        Math.abs(p.targetY - p.y) < 0.08 &&
        Math.abs(p.vy) < 0.5 &&
        Math.abs(p.targetH - p.h) < 0.1 &&
        Math.abs(p.targetLift - p.lift) < 0.005;

      if (settled) {
        p.y = p.targetY;
        p.vy = 0;
        p.h = p.targetH;
        p.vh = 0;
        p.lift = p.targetLift;
        p.vLift = 0;
        applyLensDOM(p.y, p.h, 0, p.lift);
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  const prevCollapsedRef = useRef(collapsed);

  useEffect(() => {
    const modeChanged = prevCollapsedRef.current !== collapsed;
    prevCollapsedRef.current = collapsed;

    const syncLens = () => {
      const m = getItemMetrics(activeRoute);
      if (!m) {
        if (lensRef.current) lensRef.current.style.opacity = '0';
        return;
      }
      const p = physicsRef.current;
      p.targetY = m.top;
      p.targetH = m.height;
      if (!p.initialized || modeChanged || p.reducedMotion) {
        p.y = m.top;
        p.h = m.height;
        p.vy = 0;
        p.vh = 0;
        p.lift = 0;
        p.targetLift = 0;
        p.initialized = true;
        applyLensDOM(p.y, p.h, 0, 0);
      } else if (!p.dragging) {
        p.targetLift = 0.85;
        if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = window.setTimeout(() => {
          physicsRef.current.targetLift = 0;
          startPhysicsLoop();
        }, 180);
        startPhysicsLoop();
      }
    };

    const rafInit = requestAnimationFrame(syncLens);
    const nav = navRef.current;
    const ro = nav ? new ResizeObserver(syncLens) : null;
    if (nav && ro) ro.observe(nav);
    return () => {
      cancelAnimationFrame(rafInit);
      ro?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRoute, collapsed]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    };
  }, []);

  const findNearestNavRoute = (centerY: number): NavRoute | null => {
    let best: { id: NavRoute; dist: number } | null = null;
    for (const item of NAV_ITEMS) {
      const m = getItemMetrics(item.id);
      if (!m) continue;
      const dist = Math.abs(m.top + m.height / 2 - centerY);
      if (!best || dist < best.dist) {
        best = { id: item.id, dist };
      }
    }
    return best?.id ?? null;
  };

  // Deliberate vertical drag-to-scrub with generous 12px dead-zone so taps never feel oversensitive
  const handleNavPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const p = physicsRef.current;
    p.pointerActive = true;
    p.dragging = false;
    p.downY = e.clientY;
    p.startOffsetY = p.y;
    suppressClickRef.current = false;
  };

  const handleNavPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const p = physicsRef.current;
    if (!p.pointerActive) return;
    const deltaY = e.clientY - p.downY;

    if (!p.dragging) {
      // Generous 12px threshold prevents accidental drag on normal clicks/taps
      if (Math.abs(deltaY) < 12) return;
      p.dragging = true;
      suppressClickRef.current = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
      p.targetLift = 1;
    }

    const first = getItemMetrics(NAV_ITEMS[0].id);
    const last = getItemMetrics(NAV_ITEMS[NAV_ITEMS.length - 1].id);
    if (!first || !last) return;

    const minY = first.top;
    const maxY = last.top;
    const rawY = p.startOffsetY + deltaY;
    // Soft rubber-band resistance past ends
    const clampedY =
      rawY < minY
        ? minY - 10 * (1 - Math.exp(-(minY - rawY) / 36))
        : rawY > maxY
        ? maxY + 10 * (1 - Math.exp(-(rawY - maxY) / 36))
        : rawY;

    p.targetY = clampedY;
    const nearest = findNearestNavRoute(clampedY + p.h / 2);
    if (nearest) setScrubPreviewId(nearest);
    startPhysicsLoop();
  };

  const handleNavPointerUp = () => {
    const p = physicsRef.current;
    if (!p.pointerActive) return;
    p.pointerActive = false;

    if (!p.dragging) return;
    p.dragging = false;
    p.targetLift = 0;

    const targetId = findNearestNavRoute(p.targetY + p.h / 2) ?? activeRoute;
    setScrubPreviewId(null);

    const m = getItemMetrics(targetId);
    if (m) {
      p.targetY = m.top;
      p.targetH = m.height;
    }
    startPhysicsLoop();

    if (targetId !== activeRoute) {
      onNavigate(targetId);
      onCloseMobile?.();
    }
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 60);
  };

  const workspaceItems = NAV_ITEMS.filter((item) => item.group === 'workspace');
  const managementItems = NAV_ITEMS.filter((item) => item.group === 'management');
  const effectiveActiveRoute = scrubPreviewId ?? activeRoute;

  const renderRailItem = (item: NavItemConfig) => {
    const isActive = effectiveActiveRoute === item.id;
    const label = dict.nav[item.labelKey];
    return (
      <button
        key={item.id}
        ref={(el) => {
          itemRefs.current[item.id] = el;
        }}
        type="button"
        onClick={() => {
          if (suppressClickRef.current) return;
          onNavigate(item.id);
          onCloseMobile?.();
        }}
        aria-label={label}
        aria-current={activeRoute === item.id ? 'page' : undefined}
        className={`group relative z-20 ml-0 flex h-[38px] items-center rounded-r-[22px] transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9b7bff] ${
          isActive
            ? 'w-[98px] justify-center text-[#3b5bdb] dark:text-[#fff275] dark:drop-shadow-[0_0_12px_rgba(255,228,77,0.92)]'
            : 'w-[58px] justify-center text-[#52607e] dark:text-[#ced9f2] hover:bg-white/50 dark:hover:bg-[#202d48]/80 hover:text-[#1a2136] dark:hover:text-[#f1f4ff]'
        }`}
      >
        <span
          className={`transition-transform duration-300 ${isActive ? '-translate-x-[6px] scale-[1.06]' : ''}`}
          aria-hidden="true"
        >
          {item.icon}
        </span>

        {/* Floating tooltip */}
        <span
          role="tooltip"
          className={`pointer-events-none absolute top-1/2 z-[80] -translate-y-1/2 rounded-[10px] border border-white/80 dark:border-[#293550] bg-white/92 dark:bg-[#19243c]/96 backdrop-blur-xl px-3 py-1.5 text-[11px] font-medium whitespace-nowrap text-[#1a2136] dark:text-[#f1f4ff] shadow-[0_10px_28px_-8px_rgba(64,78,120,0.28)] dark:shadow-[0_12px_30px_-8px_rgba(3,7,18,0.85)] transition-all duration-200 opacity-0 -translate-x-1 invisible group-hover:visible group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:visible group-focus-visible:opacity-100 ${
            isActive ? 'left-[108px]' : 'left-[74px]'
          }`}
        >
          {label}
        </span>
      </button>
    );
  };

  const renderExpandedItem = (item: NavItemConfig) => {
    const isActive = effectiveActiveRoute === item.id;
    const label = dict.nav[item.labelKey];
    return (
      <button
        key={item.id}
        ref={(el) => {
          itemRefs.current[item.id] = el;
        }}
        type="button"
        onClick={() => {
          if (suppressClickRef.current) return;
          onNavigate(item.id);
          onCloseMobile?.();
        }}
        aria-current={activeRoute === item.id ? 'page' : undefined}
        className={`relative z-20 flex w-full items-center gap-3 rounded-r-[18px] rounded-l-[10px] px-3.5 py-2.5 text-sm whitespace-nowrap transition-colors duration-200 cursor-pointer ${
          isActive
            ? 'font-semibold text-[#3b5bdb] dark:text-[#fff275] dark:drop-shadow-[0_0_12px_rgba(255,228,77,0.92)] pr-7'
            : 'font-medium text-[#4b5875] dark:text-[#ced9f2] hover:bg-white/45 dark:hover:bg-[#202d48]/75 hover:text-[#1a2136] dark:hover:text-[#f1f4ff]'
        }`}
      >
        <span className={`shrink-0 transition-transform duration-200 ${isActive ? 'scale-[1.06]' : ''}`} aria-hidden="true">
          {item.icon}
        </span>
        <span className="truncate">{label}</span>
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
          title={`Orbyte — ${dict.nav.dashboard}`}
          className="mb-4 flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] transition-transform duration-150 hover:scale-105 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6d89e8]"
        >
          <OrbyteMark className="h-9 w-9" />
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

        {/* Flush-left rounded-right icon rail navigation with calm gliding Liquid Glass lens */}
        <nav
          ref={navRef}
          aria-label={dict.common.mainNav}
          onPointerDown={handleNavPointerDown}
          onPointerMove={handleNavPointerMove}
          onPointerUp={handleNavPointerUp}
          onPointerCancel={handleNavPointerUp}
          className="relative flex w-full flex-col items-start gap-[7px] overflow-visible touch-pan-y select-none"
        >
          {/* Floating Liquid Glass protruding lens */}
          <div
            ref={lensRef}
            aria-hidden="true"
            style={{ opacity: 0, transformOrigin: 'left center' }}
            className="pointer-events-none absolute left-0 top-0 z-10 w-[98px] rounded-r-[22px] bg-white/95 dark:bg-gradient-to-r dark:from-[#1f2945]/95 dark:via-[#262348]/90 dark:to-[#1a2845]/92 border-y border-r border-white/95 dark:border-[#ffe44d]/70 backdrop-blur-xl shadow-[6px_6px_22px_rgba(64,78,120,0.18),inset_0_1px_0_rgba(255,255,255,1)] dark:shadow-[8px_0_26px_-6px_rgba(255,189,105,0.28),inset_0_1px_0_rgba(255,226,138,0.26)] will-change-transform data-[moving=true]:shadow-[8px_10px_28px_rgba(82,113,220,0.32),inset_0_1.5px_2px_rgba(255,255,255,1),0_0_0_1px_rgba(147,197,253,0.45)] dark:data-[moving=true]:shadow-[10px_0_32px_-4px_rgba(255,189,105,0.42),0_0_0_1px_rgba(255,212,102,0.58)]"
          >
            {/* Subtle blue-violet chromatic dispersion sheen while gliding */}
            <span
              className="pointer-events-none absolute inset-0 rounded-r-[22px] opacity-65"
              style={{
                background:
                  'linear-gradient(135deg, rgba(165,243,252,0.22) 0%, transparent 45%, rgba(196,181,253,0.22) 100%)',
              }}
            />
            <span className="cosmic-beacon absolute right-[9px] top-1/2 h-[6px] w-[6px] -translate-y-1/2 rounded-full bg-[#5271dc] dark:bg-[#ffe28a] dark:shadow-[0_0_12px_2px_rgba(255,210,96,0.88)]" />
          </div>
          {NAV_ITEMS.map(renderRailItem)}
        </nav>

        <div className="mt-auto flex w-full flex-col items-center gap-3 pt-3">
          <OrbitalAccentRing />

          {/* Profile Rounded-Square Avatar */}
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            title={`${profile.fullName} — ${dict.nav.profile}`}
            aria-label={dict.nav.profile}
            className={`relative rounded-[12px] p-[2px] transition-transform duration-150 hover:scale-105 cursor-pointer ${
              activeRoute === 'profile'
                ? 'ring-2 ring-[#5271dc] dark:ring-[#93c5fd]'
                : 'ring-2 ring-white/95 dark:ring-white/80'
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
          <div className="relative flex items-center justify-center gap-3 text-[#5b6987] dark:text-[#9ca6bc]" ref={moreRef}>
            <button
              type="button"
              onClick={() => void signOutUser()}
              title={dict.common.signOut}
              aria-label={dict.common.signOut}
              className="flex h-7 w-7 items-center justify-center rounded-[8px] hover:bg-white/70 dark:hover:bg-white/[0.1] hover:text-[#1a2136] dark:hover:text-white transition-colors cursor-pointer"
            >
              <LogOut className="h-[15px] w-[15px]" />
            </button>
            <button
              type="button"
              onClick={() => setMoreOpen((prev) => !prev)}
              title={dict.common.moreOptions}
              aria-label={dict.common.moreOptions}
              aria-expanded={moreOpen}
              className="flex h-7 w-7 items-center justify-center rounded-[8px] hover:bg-white/70 dark:hover:bg-white/[0.1] hover:text-[#1a2136] dark:hover:text-white transition-colors cursor-pointer"
            >
              <MoreHorizontal className="h-[15px] w-[15px]" />
            </button>

            {moreOpen ? (
              <div
                role="menu"
                className="absolute bottom-9 left-[52px] z-[80] w-48 rounded-[14px] border border-white/90 dark:border-[#293550] bg-white/88 dark:bg-[#19243c]/96 backdrop-blur-2xl p-1.5 text-[#1a2136] dark:text-[#f1f4ff] shadow-[0_22px_50px_-14px_rgba(64,78,120,0.30),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[0_18px_48px_-12px_rgba(3,7,18,0.82)]"
              >
                {onToggleCollapse ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreOpen(false);
                      onToggleCollapse();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-xs font-medium text-[#3f4b66] dark:text-[#d5dceb] hover:bg-[#5271dc]/[0.08] dark:hover:bg-white/[0.1] hover:text-[#1a2136] dark:hover:text-white cursor-pointer"
                  >
                    <PanelLeftOpen className="h-3.5 w-3.5 shrink-0" />
                    <span>{dict.common.expandSidebar}</span>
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
                    className="flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-xs font-medium text-[#3f4b66] dark:text-[#d5dceb] hover:bg-[#5271dc]/[0.08] dark:hover:bg-white/[0.1] hover:text-[#1a2136] dark:hover:text-white cursor-pointer"
                  >
                    <Orbit className="h-3.5 w-3.5 shrink-0 text-[#5271dc] dark:text-[#93c5fd]" />
                    <span>{dict.nav.landingPage}</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreOpen(false);
                    onNavigate('settings');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-xs font-medium text-[#3f4b66] dark:text-[#d5dceb] hover:bg-[#5271dc]/[0.08] dark:hover:bg-white/[0.1] hover:text-[#1a2136] dark:hover:text-white cursor-pointer"
                >
                  <Settings className="h-3.5 w-3.5 shrink-0" />
                  <span>{dict.nav.settings}</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col text-[#1a2136] dark:text-white">
      {/* Brand header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/75 dark:border-white/[0.08] px-4">
        <button
          type="button"
          onClick={() => {
            onNavigate('dashboard');
            onCloseMobile?.();
          }}
          className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6d89e8] rounded-[10px]"
        >
          <BrandLogo size="md" />
        </button>

        {showCloseButton ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={dict.common.closeMenu}
            className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-white/80 dark:border-white/14 bg-white/55 dark:bg-transparent text-[#1a2136] dark:text-white hover:bg-white/80 dark:hover:bg-white/[0.1] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        ) : onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={dict.common.collapseSidebar}
            title={dict.common.collapseSidebar}
            className="hidden md:flex h-8 w-8 items-center justify-center rounded-[9px] text-[#5e6c8a] dark:text-[#b2c0de] hover:bg-white/70 dark:hover:bg-white/[0.1] hover:text-[#1a2136] dark:hover:text-white cursor-pointer"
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

      {/* Navigation lists with shared calm gliding Liquid Glass lens */}
      <nav
        ref={navRef}
        aria-label={dict.common.mainNav}
        onPointerDown={handleNavPointerDown}
        onPointerMove={handleNavPointerMove}
        onPointerUp={handleNavPointerUp}
        onPointerCancel={handleNavPointerUp}
        className="relative flex-1 overflow-y-auto overflow-x-visible px-2.5 pr-4 py-3 space-y-5 touch-pan-y select-none"
      >
        {/* Floating Liquid Glass active bar */}
        <div
          ref={lensRef}
          aria-hidden="true"
          style={{ opacity: 0, transformOrigin: 'center center' }}
          className="pointer-events-none absolute left-2.5 right-4 top-0 z-10 rounded-r-[18px] rounded-l-[10px] bg-white/92 dark:bg-gradient-to-r dark:from-[#1f2945]/95 dark:via-[#262348]/90 dark:to-[#1a2845]/92 border border-white/95 dark:border-[#ffe44d]/70 backdrop-blur-xl shadow-[0_8px_22px_-8px_rgba(64,78,120,0.22),inset_0_1px_0_rgba(255,255,255,1)] dark:shadow-[0_8px_26px_-8px_rgba(255,189,105,0.28),inset_0_1px_0_rgba(255,226,138,0.26)] will-change-transform data-[moving=true]:shadow-[0_12px_28px_-8px_rgba(82,113,220,0.34),inset_0_1.5px_2px_rgba(255,255,255,1),0_0_0_1px_rgba(147,197,253,0.45)] dark:data-[moving=true]:shadow-[0_12px_32px_-6px_rgba(255,189,105,0.42),0_0_0_1px_rgba(255,212,102,0.58)]"
        >
          <span
            className="pointer-events-none absolute inset-0 rounded-r-[18px] rounded-l-[10px] opacity-65"
            style={{
              background:
                'linear-gradient(135deg, rgba(165,243,252,0.22) 0%, transparent 45%, rgba(196,181,253,0.22) 100%)',
            }}
          />
          <span className="cosmic-beacon absolute right-3 top-1/2 h-[6px] w-[6px] -translate-y-1/2 rounded-full bg-[#5271dc] dark:bg-[#ffe28a] dark:shadow-[0_0_12px_2px_rgba(255,210,96,0.88)]" />
        </div>

        <div className="space-y-1">
          <div className="px-3 pb-1 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#6e7b97] dark:text-[#a8b6d4]">
            {dict.nav.workspace}
          </div>
          {workspaceItems.map(renderExpandedItem)}
        </div>

        <div className="space-y-1 border-t border-white/70 dark:border-[#293550] pt-4">
          <div className="px-3 pb-1 font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-[#6e7b97] dark:text-[#a8b6d4]">
            {dict.nav.management}
          </div>
          {managementItems.map(renderExpandedItem)}
        </div>
      </nav>

      {/* Landing page shortcut, Profile & Sign Out footer */}
      <div className="shrink-0 border-t border-white/75 dark:border-white/[0.08] p-3 space-y-2">
        {onOpenLanding ? (
          <button
            type="button"
            onClick={() => {
              onOpenLanding();
              onCloseMobile?.();
            }}
            className="flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-xs font-medium text-[#4b5875] dark:text-[#c2c9dc] hover:bg-white/60 dark:hover:bg-white/[0.09] hover:text-[#1a2136] dark:hover:text-white transition-colors cursor-pointer"
          >
            <Orbit className="h-4 w-4 shrink-0 text-[#5271dc] dark:text-[#93c5fd]" aria-hidden="true" />
            <span className="truncate">{dict.nav.landingPage}</span>
          </button>
        ) : null}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onNavigate('profile');
              onCloseMobile?.();
            }}
            className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-[12px] border p-2 text-left transition-colors cursor-pointer ${
              activeRoute === 'profile'
                ? 'border-white/90 dark:border-white/25 bg-white/80 dark:bg-white/[0.12] text-[#1a2136] dark:text-white shadow-[0_6px_16px_-10px_rgba(64,78,120,0.22)]'
                : 'border-transparent hover:bg-white/60 dark:hover:bg-white/[0.08]'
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
              <div className="truncate text-xs font-semibold text-[#1a2136] dark:text-white">
                {profile.fullName}
              </div>
              <div className="truncate font-mono text-[10px] text-[#5e6c8a] dark:text-[#b2c0de]">
                {dict.nav.profileTheme}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => void signOutUser()}
            title={dict.common.signOut}
            aria-label={dict.common.signOut}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[#5e6c8a] dark:text-[#b2c0de] hover:bg-white/70 dark:hover:bg-white/[0.1] hover:text-[#1a2136] dark:hover:text-white transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function Sidebar(props: SidebarProps) {
  const { dict, language } = useLanguage();
  const isId = language === 'id';
  return (
    <>
      {/* Desktop & Tablet sticky frosted Liquid Glass sidebar (overflow-visible so active tab protrudes!) */}
      <aside
        className={`hidden md:flex sticky top-0 z-40 h-screen shrink-0 flex-col bg-white/62 dark:bg-[#10182b]/95 backdrop-blur-xl border-r border-white/80 dark:border-[#293550] shadow-[10px_0_34px_-16px_rgba(64,78,120,0.20)] dark:shadow-[8px_0_32px_-16px_rgba(3,7,18,0.82)] transition-[width] duration-200 overflow-visible ${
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
          aria-label={dict.common.mainNav}
        >
          <button
            type="button"
            aria-label={dict.common.closeMenu}
            onClick={props.onCloseMobile}
            className="absolute inset-0 bg-[#1a223f]/35 dark:bg-[#0b1020]/75 backdrop-blur-xs cursor-pointer"
          />
          <aside className="relative z-10 flex h-full w-[280px] max-w-[84vw] flex-col bg-white/84 dark:bg-[#10182b]/96 backdrop-blur-xl border-r border-white/85 dark:border-[#293550] shadow-2xl">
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
            <div className="shrink-0 border-t border-[var(--border-subtle)] bg-white/50 dark:bg-[#0d1424]/70 px-4 py-3 flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
                {isId ? 'Bahasa' : 'Language'}
              </span>
              <LanguageSwitcher direction="up" />
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}
