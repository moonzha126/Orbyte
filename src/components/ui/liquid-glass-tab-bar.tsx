import React, { useState, useRef, useEffect, useCallback } from 'react';

export interface LiquidGlassTabItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

export interface LiquidGlassTabBarProps {
  items?: LiquidGlassTabItem[];
  value?: string;
  onChange?: (id: string) => void;
  highlightId?: string;
  className?: string;
  variant?: 'auto' | 'light' | 'dark';
}

/* Default pure SVG icons (zero external dependencies) */
const HomeIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" fill="currentColor" aria-hidden="true">
    <path d="M11.18 3.22a1.3 1.3 0 0 1 1.64 0l7.4 6.18c.49.41.78 1.02.78 1.66v7.44A2.5 2.5 0 0 1 18.5 21h-3.75a1 1 0 0 1-1-1v-4.25a1.75 1.75 0 0 0-3.5 0V20a1 1 0 0 1-1 1H5.5A2.5 2.5 0 0 1 3 18.5v-7.44c0-.64.29-1.25.78-1.66l7.4-6.18Z" />
  </svg>
);

const ExploreIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" fill="currentColor" aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 2.75a9.25 9.25 0 1 0 0 18.5 9.25 9.25 0 0 0 0-18.5Zm3.85 5.4L13.85 13.85 8.15 15.85 10.15 10.15 15.85 8.15ZM12 10.9a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z"
    />
  </svg>
);

const InboxIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" fill="currentColor" aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M6 4H18A3 3 0 0 1 21 7V17A3 3 0 0 1 18 20H6A3 3 0 0 1 3 17V7A3 3 0 0 1 6 4ZM5.2 6.7V12.6H9.4A2.6 2.6 0 0 0 14.6 12.6H18.8V6.7A0.5 0.5 0 0 0 18.3 6.2H5.7A0.5 0.5 0 0 0 5.2 6.7Z"
    />
  </svg>
);

const SavedIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" fill="currentColor" aria-hidden="true">
    <path d="M6.75 3.5h10.5A2.25 2.25 0 0 1 19.5 5.75v14.32a.85.85 0 0 1-1.36.68L12 16.15l-6.14 4.6a.85.85 0 0 1-1.36-.68V5.75A2.25 2.25 0 0 1 6.75 3.5Z" />
  </svg>
);

const ProfileIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" fill="currentColor" aria-hidden="true">
    <circle cx="12" cy="7.75" r="4" />
    <path d="M4.25 19.25c0-3.38 3.47-5.75 7.75-5.75s7.75 2.37 7.75 5.75c0 .83-.67 1.5-1.5 1.5H5.75c-.83 0-1.5-.67-1.5-1.5Z" />
  </svg>
);

const DEFAULT_ITEMS: LiquidGlassTabItem[] = [
  { id: 'home', label: 'Home', icon: <HomeIcon /> },
  { id: 'explore', label: 'Explore', icon: <ExploreIcon /> },
  { id: 'inbox', label: 'Inbox', icon: <InboxIcon /> },
  { id: 'saved', label: 'Saved', icon: <SavedIcon /> },
  { id: 'profile', label: 'Profile', icon: <ProfileIcon /> },
];

function rubberBandClamp(val: number, min: number, max: number, overscroll = 14): number {
  if (val < min) {
    const excess = min - val;
    return min - overscroll * (1 - Math.exp(-excess / 42));
  }
  if (val > max) {
    const excess = val - max;
    return max + overscroll * (1 - Math.exp(-excess / 42));
  }
  return val;
}

export function LiquidGlassTabBar({
  items = DEFAULT_ITEMS,
  value: controlledValue,
  onChange,
  highlightId,
  className = '',
  variant = 'auto',
}: LiquidGlassTabBarProps) {
  const [internalId, setInternalId] = useState(items[0]?.id ?? 'home');
  const activeId = controlledValue !== undefined ? controlledValue : internalId;
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === activeId)
  );

  const barRef = useRef<HTMLDivElement>(null);
  const baseLayerRef = useRef<HTMLDivElement>(null);
  const lensRef = useRef<HTMLDivElement>(null);
  const restFillRef = useRef<HTMLDivElement>(null);
  const glassShellRef = useRef<HTMLDivElement>(null);
  const accentLayerRef = useRef<HTMLDivElement>(null);

  const gestureRef = useRef({
    downX: 0,
    downTime: 0,
    didDrag: false,
    startCenterX: 0,
  });

  const physicsRef = useRef({
    x: 0,
    vx: 0,
    targetX: 0,
    lift: 0,
    vLift: 0,
    targetLift: 0,
    dragging: false,
    initialized: false,
    barWidth: 0,
    barHeight: 62,
    padding: 5,
    slotWidth: 0,
    reducedMotion: false,
  });

  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      physicsRef.current.reducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches;
    }
  }, []);

  const getTabCenter = useCallback((index: number, slotW: number, pad: number) => {
    return pad + (index + 0.5) * slotW;
  }, []);

  const measureGeometry = useCallback(() => {
    const bar = barRef.current;
    if (!bar) return null;

    const rect = bar.getBoundingClientRect();
    const padding = 5;
    const barWidth = rect.width;
    const barHeight = rect.height || 62;
    const innerWidth = Math.max(0, barWidth - padding * 2);
    const slotWidth = innerWidth / Math.max(1, items.length);

    return { barWidth, barHeight, padding, slotWidth };
  }, [items.length]);

  const applyDOM = useCallback((centerX: number, vx: number, lift: number) => {
    const p = physicsRef.current;
    const lens = lensRef.current;
    const baseLayer = baseLayerRef.current;
    const restFill = restFillRef.current;
    const glassShell = glassShellRef.current;
    const accentLayer = accentLayerRef.current;

    if (!p.slotWidth || !p.barWidth || !lens) return;

    const W = p.barWidth;
    const H = p.barHeight;
    const clampedLift = Math.max(0, Math.min(1.18, lift));
    const visualLift = Math.max(0, Math.min(1, lift));

    const restW = p.slotWidth;
    const restH = H - 8;

    const liftedW = p.slotWidth + 20;
    const liftedH = H + 14;

    const speed = p.reducedMotion ? 0 : Math.abs(vx);
    const velNorm = Math.min(1, speed / 1150);
    const velStretchX = 1 + velNorm * 0.24 * visualLift;
    const velSquashY = 1 - velNorm * 0.12 * visualLift;

    const w = (restW + (liftedW - restW) * clampedLift) * velStretchX;
    const h = Math.max(restH, (restH + (liftedH - restH) * clampedLift) * velSquashY);

    const bx = centerX - w / 2;
    const by = H / 2 - h / 2;

    lens.style.opacity = '1';
    lens.style.width = `${w.toFixed(2)}px`;
    lens.style.height = `${h.toFixed(2)}px`;
    lens.style.transform = `translate3d(${bx.toFixed(2)}px, ${by.toFixed(2)}px, 0)`;

    if (restFill) {
      restFill.style.opacity = `${Math.max(0, 1 - visualLift * 1.9).toFixed(3)}`;
    }
    if (glassShell) {
      glassShell.style.opacity = `${Math.min(1, visualLift * 1.25).toFixed(3)}`;
    }

    if (accentLayer) {
      const mag = p.reducedMotion ? 1 : 1 + 0.14 * visualLift;
      const tx = w / 2 - centerX * mag;
      const ty = h / 2 - (H / 2) * mag;
      accentLayer.style.width = `${W.toFixed(2)}px`;
      accentLayer.style.height = `${H.toFixed(2)}px`;
      accentLayer.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(
        2
      )}px, 0) scale(${mag.toFixed(4)})`;
    }

    if (baseLayer) {
      const r = Math.max(0, Math.min(w, h) / 2 - 0.05);
      const x1 = bx + r;
      const x2 = Math.max(x1, bx + w - r);
      const y1 = by;
      const y2 = by + h;

      baseLayer.style.clipPath = `path(evenodd, "M -120 -120 H ${(
        W + 120
      ).toFixed(1)} V ${(H + 120).toFixed(1)} H -120 Z M ${x1.toFixed(
        2
      )} ${y1.toFixed(2)} H ${x2.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(
        2
      )} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} H ${x1.toFixed(
        2
      )} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${x1.toFixed(
        2
      )} ${y1.toFixed(2)} Z")`;
    }
  }, []);

  const startLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastTimeRef.current = performance.now();

    const step = (now: number) => {
      const prev = lastTimeRef.current ?? now;
      const dt = Math.min(0.032, Math.max(0.001, (now - prev) / 1000));
      lastTimeRef.current = now;

      const p = physicsRef.current;

      const posStiffness = p.dragging ? 540 : 280;
      const posDamping = p.dragging ? 31 : 20.5;

      const ax = (p.targetX - p.x) * posStiffness - p.vx * posDamping;
      p.vx += ax * dt;
      p.x += p.vx * dt;

      const liftStiffness = p.targetLift > p.lift ? 420 : 280;
      const liftDamping = p.targetLift > p.lift ? 23 : 22;

      const aLift = (p.targetLift - p.lift) * liftStiffness - p.vLift * liftDamping;
      p.vLift += aLift * dt;
      p.lift += p.vLift * dt;
      if (p.lift < 0) p.lift = 0;

      applyDOM(p.x, p.vx, p.lift);

      const settled =
        !p.dragging &&
        Math.abs(p.targetX - p.x) < 0.06 &&
        Math.abs(p.vx) < 0.35 &&
        Math.abs(p.targetLift - p.lift) < 0.002 &&
        Math.abs(p.vLift) < 0.015;

      if (settled) {
        p.x = p.targetX;
        p.vx = 0;
        p.lift = p.targetLift;
        p.vLift = 0;
        applyDOM(p.x, 0, p.lift);
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  }, [applyDOM]);

  useEffect(() => {
    const syncLayout = () => {
      const geo = measureGeometry();
      if (!geo || !geo.slotWidth) return;

      const p = physicsRef.current;
      p.barWidth = geo.barWidth;
      p.barHeight = geo.barHeight;
      p.padding = geo.padding;
      p.slotWidth = geo.slotWidth;

      const centerX = getTabCenter(activeIndex, geo.slotWidth, geo.padding);

      if (!p.initialized) {
        p.x = centerX;
        p.targetX = centerX;
        p.initialized = true;
        applyDOM(centerX, 0, p.lift);
      } else if (!p.dragging) {
        p.targetX = centerX;
        startLoop();
      }
    };

    syncLayout();
    const ro = new ResizeObserver(syncLayout);
    if (barRef.current) ro.observe(barRef.current);
    return () => ro.disconnect();
  }, [activeIndex, applyDOM, getTabCenter, measureGeometry, startLoop]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
    };
  }, []);

  const findNearestIndex = (x: number, slotW: number, pad: number) => {
    const rawIdx = Math.round((x - pad) / Math.max(1, slotW) - 0.5);
    return Math.max(0, Math.min(items.length - 1, rawIdx));
  };

  const commitTab = (index: number, withFlight = false) => {
    const clamped = Math.max(0, Math.min(items.length - 1, index));
    const targetItem = items[clamped];
    if (!targetItem) return;

    const p = physicsRef.current;
    p.targetX = getTabCenter(clamped, p.slotWidth, p.padding);

    if (withFlight) {
      p.targetLift = 1;
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
      settleTimerRef.current = window.setTimeout(() => {
        if (!physicsRef.current.dragging) {
          physicsRef.current.targetLift = 0;
          startLoop();
        }
      }, 210);
    }

    if (controlledValue === undefined) setInternalId(targetItem.id);
    onChange?.(targetItem.id);
    startLoop();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const bar = barRef.current;
    if (!bar) return;
    bar.setPointerCapture(e.pointerId);

    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }

    const geo = measureGeometry();
    const p = physicsRef.current;
    if (geo) {
      p.barWidth = geo.barWidth;
      p.barHeight = geo.barHeight;
      p.padding = geo.padding;
      p.slotWidth = geo.slotWidth;
    }

    const rect = bar.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const touchedIdx = findNearestIndex(localX, p.slotWidth, p.padding);
    const exactCenter = getTabCenter(touchedIdx, p.slotWidth, p.padding);

    p.dragging = true;
    p.targetLift = 1;
    p.targetX = exactCenter;

    gestureRef.current = {
      downX: e.clientX,
      downTime: performance.now(),
      didDrag: false,
      startCenterX: exactCenter,
    };

    startLoop();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physicsRef.current;
    if (!p.dragging) return;

    const deltaX = e.clientX - gestureRef.current.downX;
    if (!gestureRef.current.didDrag) {
      if (Math.abs(deltaX) <= 3) return;
      gestureRef.current.didDrag = true;
    }

    const minX = getTabCenter(0, p.slotWidth, p.padding);
    const maxX = getTabCenter(items.length - 1, p.slotWidth, p.padding);

    const nextX = gestureRef.current.startCenterX + deltaX;
    p.targetX = rubberBandClamp(nextX, minX, maxX, 14);
    startLoop();
  };

  const handlePointerUp = () => {
    const p = physicsRef.current;
    if (!p.dragging) return;
    p.dragging = false;

    const elapsed = performance.now() - gestureRef.current.downTime;
    const isQuickTap = !gestureRef.current.didDrag && elapsed < 240;

    const projectedX = gestureRef.current.didDrag
      ? p.targetX + p.vx * 0.03
      : p.targetX;
    const targetIdx = findNearestIndex(projectedX, p.slotWidth, p.padding);

    if (isQuickTap) {
      commitTab(targetIdx, true);
    } else {
      p.targetLift = 0;
      commitTab(targetIdx, false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      commitTab((activeIndex + 1) % items.length, true);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      commitTab((activeIndex - 1 + items.length) % items.length, true);
    } else if (e.key === 'Home') {
      e.preventDefault();
      commitTab(0, true);
    } else if (e.key === 'End') {
      e.preventDefault();
      commitTab(items.length - 1, true);
    }
  };

  const isDarkVariant = variant === 'dark';

  return (
    <div className={`relative inline-flex w-full max-w-[450px] select-none ${className}`}>
      <div
        ref={barRef}
        role="tablist"
        aria-label="Mobile Navigation"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onContextMenu={(e) => e.preventDefault()}
        className="relative flex h-[62px] w-full cursor-grab touch-none items-center rounded-full px-[5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] active:cursor-grabbing"
      >
        {/* Translucent Liquid Glass surface paired with Light/Dark specular rims */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 overflow-hidden rounded-full border backdrop-blur-2xl transition-colors ${
            isDarkVariant
              ? 'border-white/18 bg-[#121830]/76 shadow-[0_18px_40px_-10px_rgba(2,6,20,0.72),inset_0_1px_0_rgba(255,255,255,0.22)]'
              : 'border-white/85 bg-white/68 dark:border-white/16 dark:bg-[#121830]/76 shadow-[0_18px_40px_-12px_rgba(64,78,120,0.28),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[0_18px_40px_-10px_rgba(2,6,20,0.72)]'
          }`}
        >
          {/* Symmetric specular rim */}
          <div
            className="absolute inset-0 rounded-full opacity-45"
            style={{
              padding: '1.5px',
              background:
                'linear-gradient(180deg, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.18) 50%, rgba(255,255,255,0.55) 100%)',
              WebkitMask:
                'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
              WebkitMaskComposite: 'xor',
              maskComposite: 'exclude',
            }}
          />
        </div>

        {/* Layer 1: Base tabs clipped by the active lens silhouette */}
        <div
          ref={baseLayerRef}
          className="pointer-events-none absolute inset-0 z-10 flex items-center px-[5px]"
        >
          <div
            className="grid h-full w-full items-center"
            style={{
              gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
            }}
          >
            {items.map((item, idx) => {
              const isHighlighted = Boolean(highlightId && item.id === highlightId);
              return (
                <div
                  key={item.id}
                  role="tab"
                  aria-selected={idx === activeIndex}
                  className={`relative flex h-full flex-col items-center justify-center gap-[3px] ${
                    isHighlighted
                      ? 'text-white'
                      : isDarkVariant
                      ? 'text-[#c3cde8]'
                      : 'text-[#42506d] dark:text-[#c3cde8]'
                  }`}
                >
                  {isHighlighted ? (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-[3px] inset-y-[5px] rounded-full bg-gradient-to-br from-[#5271dc] via-[#6b86ee] to-[#7dd3e8] border border-white/65 shadow-[0_8px_20px_-4px_rgba(82,113,220,0.62),inset_0_1.5px_1.5px_rgba(255,255,255,0.78),inset_0_-1.5px_2px_rgba(52,80,196,0.35)]"
                    >
                      <span className="absolute inset-x-2 top-[2px] h-[38%] rounded-full bg-gradient-to-b from-white/55 to-transparent" />
                    </span>
                  ) : null}
                  <span className="relative z-10 flex items-center justify-center">{item.icon}</span>
                  <span className="relative z-10 text-[10px] leading-[12px] font-semibold tracking-[-0.01em] whitespace-nowrap">
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Layer 2: Physics-driven Liquid Glass lens */}
        <div
          ref={lensRef}
          aria-hidden="true"
          style={{ opacity: 0 }}
          className="pointer-events-none absolute top-0 left-0 z-20 overflow-hidden rounded-full will-change-transform"
        >
          {/* Resting fill */}
          <div
            ref={restFillRef}
            className={`absolute inset-0 rounded-full ${
              highlightId && activeId === highlightId
                ? 'bg-gradient-to-br from-[#5271dc]/20 via-[#6c86f0]/18 to-[#67d4e6]/24'
                : isDarkVariant
                ? 'bg-[#82a0ff]/24'
                : 'bg-white/88 dark:bg-[#82a0ff]/24'
            }`}
            style={{
              boxShadow:
                highlightId && activeId === highlightId
                  ? '0 8px 20px -6px rgba(82, 113, 220, 0.45), inset 0 1.5px 2px rgba(255, 255, 255, 0.7)'
                  : 'inset 0 1px 1px rgba(255, 255, 255, 0.4)',
            }}
          />

          {/* Magnified active accent layer centered inside the lens */}
          <div
            ref={accentLayerRef}
            style={{ transformOrigin: '0 0' }}
            className="absolute top-0 left-0 flex items-center px-[5px] will-change-transform"
          >
            <div
              className="grid h-full w-full items-center"
              style={{
                gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
              }}
            >
              {items.map((item) => {
                const isHighlighted = Boolean(highlightId && item.id === highlightId);
                return (
                  <div
                    key={item.id}
                    className={`relative flex h-full flex-col items-center justify-center gap-[3px] ${
                      isHighlighted
                        ? 'text-white [filter:drop-shadow(0_1px_4px_rgba(32,52,148,0.38))]'
                        : isDarkVariant
                        ? 'text-[#93c5fd]'
                        : 'text-[#3b5bdb] dark:text-[#93c5fd]'
                    }`}
                  >
                    {isHighlighted ? (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-[3px] inset-y-[5px] rounded-full bg-gradient-to-br from-[#5271dc] via-[#6b86ee] to-[#67d4e6] border border-white/75 shadow-[0_8px_22px_-4px_rgba(82,113,220,0.68),inset_0_1.5px_2px_rgba(255,255,255,0.85),inset_0_-1.5px_2.5px_rgba(50,74,186,0.35)]"
                      >
                        <span className="absolute inset-x-2 top-[2px] h-[38%] rounded-full bg-gradient-to-b from-white/60 to-transparent" />
                      </span>
                    ) : null}
                    <span className="relative z-10 flex items-center justify-center">{item.icon}</span>
                    <span className="relative z-10 text-[10px] leading-[12px] font-bold tracking-[-0.01em] whitespace-nowrap">
                      {item.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Optical glass shell during drag/tap flight */}
          <div
            ref={glassShellRef}
            className="absolute inset-0 rounded-full opacity-0"
            style={{
              backdropFilter: 'saturate(1.7) contrast(1.05) brightness(1.04)',
              WebkitBackdropFilter: 'saturate(1.7) contrast(1.05) brightness(1.04)',
              background:
                'radial-gradient(ellipse at 50% 50%, rgba(255,255,255,0.03) 45%, rgba(255,255,255,0.14) 86%, rgba(255,255,255,0.28) 100%)',
              boxShadow: [
                '0 8px 20px rgba(0, 0, 0, 0.18)',
                '0 0 0 1px rgba(82, 59, 130, 0.18)',
                'inset 0 1.5px 2px rgba(255, 255, 255, 0.92)',
                'inset 0 -1.5px 2px rgba(255, 255, 255, 0.72)',
              ].join(', '),
            }}
          >
            {/* Symmetric chromatic dispersion edge using CampusOS Pink & Mint hints */}
            <div
              className="absolute inset-0 rounded-full opacity-60"
              style={{
                padding: '2px',
                background:
                  'linear-gradient(90deg, rgba(85,185,168,0.55) 0%, transparent 18%, transparent 82%, rgba(255,107,154,0.48) 100%)',
                WebkitMask:
                  'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
                WebkitMaskComposite: 'xor',
                maskComposite: 'exclude',
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export const Component = LiquidGlassTabBar;
export default LiquidGlassTabBar;
