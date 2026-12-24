import React, { useEffect, useRef } from 'react';

interface TrailPoint {
  x: number;
  y: number;
  age: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

const SPARK_COLORS = ['#c4b5fd', '#93c5fd', '#818cf8', '#a5f3fc', '#d8b4fe'];

/**
 * Custom blue-purple Liquid Glass lightning-meteor cursor.
 * - Activates only on fine pointer (mouse/trackpad) devices.
 * - Respects prefers-reduced-motion.
 * - Pure requestAnimationFrame + Canvas ribbon trail + GPU-composited SVG bolt head (zero React re-renders per frame).
 */
export function LiquidMeteorCursor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const headRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!finePointer.matches || reducedMotion.matches) {
      return;
    }

    const canvas = canvasRef.current;
    const head = headRef.current;
    if (!canvas || !head) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const docEl = document.documentElement;
    docEl.classList.add('orbyte-meteor-cursor-active');

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    let targetX = width / 2;
    let targetY = height / 2;
    let curX = targetX;
    let curY = targetY;
    let lastEmitX = curX;
    let lastEmitY = curY;
    let visible = false;
    let hovering = false;
    let pressing = false;
    let scale = 1;
    let targetScale = 1;

    const trail: TrailPoint[] = [];
    const sparks: Spark[] = [];
    let rafId: number | null = null;
    let lastTime = performance.now();

    const spawnSparks = (x: number, y: number, count: number, speedScale: number) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (28 + Math.random() * 72) * speedScale;
        const maxLife = 0.28 + Math.random() * 0.26;
        sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 1.4 + Math.random() * 2.2,
          life: maxLife,
          maxLife,
          color: SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)],
        });
      }
      if (sparks.length > 48) {
        sparks.splice(0, sparks.length - 48);
      }
    };

    let lastTarget: EventTarget | null = null;
    let lastHoverResult = false;
    let dirtyRect: { minX: number; minY: number; maxX: number; maxY: number } | null = null;

    const expandDirty = (x: number, y: number, pad: number) => {
      if (!dirtyRect) {
        dirtyRect = { minX: x - pad, minY: y - pad, maxX: x + pad, maxY: y + pad };
      } else {
        if (x - pad < dirtyRect.minX) dirtyRect.minX = x - pad;
        if (y - pad < dirtyRect.minY) dirtyRect.minY = y - pad;
        if (x + pad > dirtyRect.maxX) dirtyRect.maxX = x + pad;
        if (y + pad > dirtyRect.maxY) dirtyRect.maxY = y + pad;
      }
    };

    const isInteractive = (el: EventTarget | null): boolean => {
      if (el === lastTarget) return lastHoverResult;
      lastTarget = el;
      if (!(el instanceof Element)) {
        lastHoverResult = false;
        return false;
      }
      lastHoverResult = Boolean(
        el.closest(
          'a, button, [role="button"], [role="tab"], [role="option"], [role="menuitem"], select, summary, .cursor-pointer',
        ),
      );
      return lastHoverResult;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      targetX = e.clientX;
      targetY = e.clientY;
      if (!visible) {
        curX = targetX;
        curY = targetY;
        lastEmitX = targetX;
        lastEmitY = targetY;
        visible = true;
        head.style.opacity = '1';
      }
      hovering = isInteractive(e.target);
      targetScale = pressing ? 0.88 : hovering ? 1.18 : 1;

      const dist = Math.hypot(targetX - lastEmitX, targetY - lastEmitY);
      if (dist > 3) {
        trail.push({ x: targetX, y: targetY, age: 0 });
        if (trail.length > 18) trail.shift();

        if (dist > 14 && Math.random() < 0.65) {
          spawnSparks(targetX + 4, targetY + 4, 1, 0.55);
        }
        lastEmitX = targetX;
        lastEmitY = targetY;
      }

      if (rafId === null) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      pressing = true;
      targetScale = 0.86;
      spawnSparks(e.clientX + 2, e.clientY + 2, 7, 1.15);
      if (rafId === null) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const onPointerUp = () => {
      pressing = false;
      targetScale = hovering ? 1.18 : 1;
      if (rafId === null) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const onPointerLeave = () => {
      visible = false;
      head.style.opacity = '0';
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // Crisp, near-instant follow interpolation for the lightning head
      const follow = 1 - Math.exp(-46 * dt);
      curX += (targetX - curX) * follow;
      curY += (targetY - curY) * follow;

      const sFollow = 1 - Math.exp(-30 * dt);
      scale += (targetScale - scale) * sFollow;

      // Align exact bolt tip (3px, 3px inside the 34x34 SVG) to pointer coordinate
      head.style.transform = `translate3d(${(curX - 3).toFixed(2)}px, ${(curY - 3).toFixed(2)}px, 0) scale(${scale.toFixed(3)})`;
      if (head.dataset.hover !== (hovering ? 'true' : 'false')) {
        head.dataset.hover = hovering ? 'true' : 'false';
      }

      if (dirtyRect) {
        const cx = Math.max(0, Math.floor(dirtyRect.minX));
        const cy = Math.max(0, Math.floor(dirtyRect.minY));
        const cw = Math.min(width - cx, Math.ceil(dirtyRect.maxX - cx));
        const ch = Math.min(height - cy, Math.ceil(dirtyRect.maxY - cy));
        if (cw > 0 && ch > 0) ctx.clearRect(cx, cy, cw, ch);
        dirtyRect = null;
      }

      // Update & draw tapered Liquid Glass blue-purple meteor tail
      for (let i = trail.length - 1; i >= 0; i--) {
        trail[i].age += dt;
        if (trail[i].age > 0.28) {
          trail.splice(i, 1);
        }
      }

      if (trail.length > 1) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        for (let i = 1; i < trail.length; i++) {
          const prev = trail[i - 1];
          const curr = trail[i];
          const t = i / (trail.length - 1);
          const lifeAlpha = Math.max(0, 1 - curr.age / 0.28);
          const alpha = t * lifeAlpha;
          if (alpha <= 0.01) continue;

          expandDirty(prev.x + 2, prev.y + 2, 14);
          expandDirty(curr.x + 2, curr.y + 2, 14);

          // Outer violet-blue glowing aura ribbon
          ctx.beginPath();
          ctx.moveTo(prev.x + 2, prev.y + 2);
          ctx.lineTo(curr.x + 2, curr.y + 2);
          ctx.strokeStyle = `rgba(112, 92, 246, ${(alpha * 0.42).toFixed(3)})`;
          ctx.lineWidth = Math.max(1, t * 11 * lifeAlpha);
          ctx.stroke();

          // Inner translucent liquid-glass blue-cyan sheen core
          ctx.beginPath();
          ctx.moveTo(prev.x + 1.5, prev.y + 1.5);
          ctx.lineTo(curr.x + 1.5, curr.y + 1.5);
          ctx.strokeStyle = `rgba(165, 216, 255, ${(alpha * 0.78).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.6, t * 4.5 * lifeAlpha);
          ctx.stroke();

          // Specular white lightning filament
          if (t > 0.55) {
            ctx.beginPath();
            ctx.moveTo(prev.x + 1, prev.y + 1);
            ctx.lineTo(curr.x + 1, curr.y + 1);
            ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.85).toFixed(3)})`;
            ctx.lineWidth = Math.max(0.5, t * 1.8 * lifeAlpha);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Update & draw subtle blue-purple crystal meteor sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life -= dt;
        if (sp.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= 0.92;
        sp.vy *= 0.92;

        const alpha = Math.max(0, sp.life / sp.maxLife);
        const radius = sp.size * (0.45 + alpha * 0.55);
        expandDirty(sp.x, sp.y, radius * 2.8 + 4);

        // Lightweight concentric soft halo (avoids costly per-frame canvas shadowBlur)
        ctx.globalAlpha = alpha * 0.28;
        ctx.fillStyle = '#7c3aed';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, radius * 2.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = alpha * 0.92;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      const needsMore =
        trail.length > 0 ||
        sparks.length > 0 ||
        Math.hypot(targetX - curX, targetY - curY) > 0.25 ||
        Math.abs(targetScale - scale) > 0.005;

      if (needsMore) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      docEl.classList.remove('orbyte-meteor-cursor-active');
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('mouseleave', onPointerLeave);
    };
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[9998] hidden [@media(hover:hover)_and_(pointer:fine)]:block">
      <canvas ref={canvasRef} className="fixed inset-0 h-full w-full pointer-events-none" />
      <div
        ref={headRef}
        style={{
          opacity: 0,
          transformOrigin: '3px 3px',
          transition: 'opacity 180ms ease',
        }}
        className="fixed left-0 top-0 pointer-events-none will-change-transform"
      >
        {/* Liquid Glass blue-purple lightning meteor bolt shard pointing to (3,3) */}
        <svg
          width="34"
          height="34"
          viewBox="0 0 34 34"
          fill="none"
          className="[filter:drop-shadow(0_3px_8px_rgba(92,70,218,0.58))_drop-shadow(0_0_12px_rgba(103,212,240,0.48))]"
        >
          <defs>
            <linearGradient id="meteorGlassBody" x1="2" y1="2" x2="26" y2="28" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f0f9ff" stopOpacity="0.96" />
              <stop offset="32%" stopColor="#93c5fd" stopOpacity="0.88" />
              <stop offset="68%" stopColor="#7c5cf6" stopOpacity="0.86" />
              <stop offset="100%" stopColor="#c084fc" stopOpacity="0.82" />
            </linearGradient>
            <linearGradient id="meteorGlassEdge" x1="2" y1="2" x2="28" y2="28" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.98" />
              <stop offset="48%" stopColor="#a5f3fc" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.9" />
            </linearGradient>
            <linearGradient id="meteorGlassFacet" x1="4" y1="3" x2="18" y2="21" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.05" />
            </linearGradient>
          </defs>

          {/* Main crystalline lightning-meteor pointer silhouette */}
          <path
            d="M3 3L21.5 11.2L14.2 14.3L24.5 23.2L16.2 21.8L22.2 31L10.2 18.6L14.4 16.4L6.8 14.4L3 3Z"
            fill="url(#meteorGlassBody)"
            stroke="url(#meteorGlassEdge)"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />

          {/* Liquid glass specular inner refraction ridge */}
          <path
            d="M4.6 4.8L17.8 10.9L12.1 13.5L7.6 12.6L4.6 4.8Z"
            fill="url(#meteorGlassFacet)"
          />

          {/* Sharp glowing tip star glint */}
          <circle cx="3.8" cy="3.8" r="1.45" fill="#ffffff" />
        </svg>
      </div>
    </div>
  );
}
