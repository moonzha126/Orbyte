import React, { useRef, useState } from 'react';
import { Calendar, FileText, Layers, CheckSquare, Orbit } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export type OrbitFocusId = 'all' | 'divisions' | 'events' | 'documents' | 'tasks';

interface OrbitLayerInfo {
  id: OrbitFocusId;
  label: string;
  summary: string;
  accent: string;
  icon: React.ReactNode;
}

export const ORBIT_ARTWORK_SRC =
  '/assets/aistudio/d8c34b9e-5280-4dc7-83dc-00c6296b68d6_454a9783.jpeg';

const ORBIT_LAYERS: OrbitLayerInfo[] = [
  {
    id: 'all',
    label: 'All Orbits',
    summary: 'Every division, event, schedule, and file connected around one organization core.',
    accent: '#ffd447',
    icon: <Orbit className="h-3.5 w-3.5" />,
  },
  {
    id: 'divisions',
    label: 'Divisions',
    summary: 'Code-gated rooms so only verified division members can read notes and rosters.',
    accent: '#a78bfa',
    icon: <Layers className="h-3.5 w-3.5" />,
  },
  {
    id: 'events',
    label: 'Events',
    summary: 'Plan org programs and multi-day events on a color-coded monthly calendar.',
    accent: '#ff8fab',
    icon: <Calendar className="h-3.5 w-3.5" />,
  },
  {
    id: 'documents',
    label: 'Documents',
    summary: 'Centralized shared drive with token-verified uploads and clean previews.',
    accent: '#5eead4',
    icon: <FileText className="h-3.5 w-3.5" />,
  },
  {
    id: 'tasks',
    label: 'Tasks',
    summary: 'One clear PIC per deliverable, synced live across every member device.',
    accent: '#fb923c',
    icon: <CheckSquare className="h-3.5 w-3.5" />,
  },
];

const COSMIC_EMBERS = [
  { left: '16%', top: '26%', size: 4, color: '#fb923c', delay: '0s', duration: '6.5s' },
  { left: '82%', top: '24%', size: 3.5, color: '#fef08a', delay: '1.1s', duration: '7.4s' },
  { left: '24%', top: '72%', size: 3, color: '#c4b5fd', delay: '2.2s', duration: '8.2s' },
  { left: '78%', top: '68%', size: 4.5, color: '#fb923c', delay: '0.6s', duration: '6.8s' },
  { left: '34%', top: '18%', size: 3, color: '#e2e8f0', delay: '1.8s', duration: '7.8s' },
  { left: '67%', top: '80%', size: 3.5, color: '#5eead4', delay: '2.9s', duration: '8.6s' },
  { left: '12%', top: '52%', size: 2.5, color: '#ffffff', delay: '1.5s', duration: '9.1s' },
  { left: '89%', top: '48%', size: 3, color: '#ff8fab', delay: '0.4s', duration: '7.2s' },
];

export function OrbitalHeroVisual() {
  const { language } = useLanguage();
  const isId = language === 'id';
  const stageRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, px: 50, py: 50 });
  const [activeOrbit, setActiveOrbit] = useState<OrbitFocusId>('all');
  const [imageError, setImageError] = useState(false);

  const layers: OrbitLayerInfo[] = isId
    ? [
        {
          id: 'all',
          label: 'Semua Orbit',
          summary: 'Setiap divisi, acara, jadwal, dan berkas terhubung dalam satu inti organisasi.',
          accent: '#ffd447',
          icon: <Orbit className="h-3.5 w-3.5" />,
        },
        {
          id: 'divisions',
          label: 'Divisi',
          summary: 'Ruang berkode akses sehingga hanya anggota terverifikasi yang dapat membaca catatan dan daftar anggota.',
          accent: '#a78bfa',
          icon: <Layers className="h-3.5 w-3.5" />,
        },
        {
          id: 'events',
          label: 'Acara',
          summary: 'Rencanakan program organisasi dan acara multi-hari di kalender bulanan berkode warna.',
          accent: '#ff8fab',
          icon: <Calendar className="h-3.5 w-3.5" />,
        },
        {
          id: 'documents',
          label: 'Dokumen',
          summary: 'Drive bersama terpusat dengan unggahan terverifikasi token dan pratinjau bersih.',
          accent: '#5eead4',
          icon: <FileText className="h-3.5 w-3.5" />,
        },
        {
          id: 'tasks',
          label: 'Tugas',
          summary: 'Satu penanggung jawab jelas per tugas, tersinkronisasi langsung di setiap perangkat anggota.',
          accent: '#fb923c',
          icon: <CheckSquare className="h-3.5 w-3.5" />,
        },
      ]
    : ORBIT_LAYERS;

  const currentLayer = layers.find((item) => item.id === activeOrbit) ?? layers[0];

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - y) * 7,
      ry: (x - 0.5) * 9,
      px: Math.round(x * 100),
      py: Math.round(y * 100),
    });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 0, ry: 0, px: 50, py: 50 });
  };

  const ringOpacity = (ring: OrbitFocusId) => {
    if (activeOrbit === 'all') return 0.72;
    return activeOrbit === ring ? 1 : 0.18;
  };

  return (
    <div className="w-full space-y-5">
      {/* Interactive Orbital Stage */}
      <div
        ref={stageRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="relative mx-auto w-full max-w-[1040px] aspect-[16/10] sm:aspect-[16/9] overflow-hidden rounded-[24px] select-none"
        style={{ perspective: '1400px', contain: 'layout paint' }}
      >
        {/* Deep ambient aura using smooth radial falloff (avoids expensive 86px live blur during scroll) */}
        <div
          aria-hidden="true"
          className="orbyte-aura-glow pointer-events-none absolute left-1/2 top-1/2 h-[88%] w-[88%] rounded-full transition-colors duration-500"
          style={{
            background:
              activeOrbit === 'documents'
                ? 'radial-gradient(circle, rgba(94,234,212,0.22) 0%, rgba(79,70,229,0.16) 40%, transparent 72%)'
                : activeOrbit === 'events'
                ? 'radial-gradient(circle, rgba(255,143,171,0.24) 0%, rgba(91,33,182,0.18) 40%, transparent 72%)'
                : activeOrbit === 'tasks'
                ? 'radial-gradient(circle, rgba(251,146,60,0.24) 0%, rgba(67,56,202,0.18) 40%, transparent 72%)'
                : 'radial-gradient(circle, rgba(124,58,237,0.28) 0%, rgba(49,46,129,0.22) 42%, transparent 74%)',
          }}
        />

        {/* Cursor-tracked specular nebula glow (Reflect / Raycast feel) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(460px circle at ${tilt.px}% ${tilt.py}%, rgba(255,212,71,0.11), rgba(139,92,246,0.08) 42%, transparent 72%)`,
          }}
        />

        {/* 3D Tilted Artwork + Synchronized Precision Gyroscope Overlay */}
        <div
          className="relative h-full w-full transition-transform duration-300 ease-out"
          style={{
            transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
            transformStyle: 'preserve-3d',
          }}
        >
          {/* User's Celestial Orbital Artwork with Seamless Cosmic Edge Feathering */}
          {!imageError ? (
            <div className="orbyte-radial-mask absolute inset-0 flex items-center justify-center overflow-hidden">
              <img
                src={ORBIT_ARTWORK_SRC}
                alt={
                  isId
                    ? 'Cincin orbit langit Orbyte yang mengelilingi bintang pusat bercahaya'
                    : 'Orbyte celestial orbital rings surrounding a glowing central star'
                }
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                className="orbyte-artwork-motion h-full w-full object-cover object-center opacity-95"
              />
              {/* Measured atmospheric color harmonizer so artwork blends into #060410 */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 70% 68% at 50% 50%, rgba(18,12,52,0.06) 32%, rgba(6,4,16,0.58) 76%, #060410 100%)',
                }}
              />
            </div>
          ) : (
            <div
              className="orbyte-radial-mask absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 46% 52%, rgba(255,212,71,0.34), rgba(82,59,130,0.68) 38%, rgba(6,4,16,0.95) 82%)',
              }}
            />
          )}

          {/* Counter-Rotating SVG Astrolabe Rings — Synchronized with the Central Star */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1000 562"
            className="pointer-events-none absolute inset-0 h-full w-full"
            fill="none"
          >
            <defs>
              <linearGradient id="orbGradViolet" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0.95" />
                <stop offset="50%" stopColor="#818cf8" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#e9d5ff" stopOpacity="0.88" />
              </linearGradient>
              <linearGradient id="orbGradGold" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#ffd447" stopOpacity="0.9" />
                <stop offset="50%" stopColor="#fb923c" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#fef08a" stopOpacity="0.95" />
              </linearGradient>
              <linearGradient id="orbGradMint" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#5eead4" stopOpacity="0.85" />
                <stop offset="55%" stopColor="#93c5fd" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#a7f3d0" stopOpacity="0.9" />
              </linearGradient>
              <linearGradient id="orbGradRose" x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#ff8fab" stopOpacity="0.9" />
                <stop offset="50%" stopColor="#c084fc" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#fde047" stopOpacity="0.85" />
              </linearGradient>
              <filter id="orbyteNodeGlow" x="-80%" y="-80%" width="260%" height="260%">
                <feGaussianBlur stdDeviation="3.2" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Divisions Orbit Ring */}
            <g
              transform="translate(468 286) rotate(-22)"
              style={{ opacity: ringOpacity('divisions'), transition: 'opacity 300ms ease' }}
            >
              <ellipse
                rx="325"
                ry="112"
                stroke="url(#orbGradViolet)"
                strokeWidth={activeOrbit === 'divisions' ? 2.2 : 1.15}
                strokeDasharray="6 10"
              />
              <circle r={activeOrbit === 'divisions' ? 5.5 : 4} fill="#ddd6fe" filter="url(#orbyteNodeGlow)">
                <animateMotion dur="24s" repeatCount="indefinite" path="M 325,0 A 325,112 0 1,1 -325,0 A 325,112 0 1,1 325,0" />
              </circle>
            </g>

            {/* Events Orbit Ring */}
            <g
              transform="translate(468 286) rotate(18)"
              style={{ opacity: ringOpacity('events'), transition: 'opacity 300ms ease' }}
            >
              <ellipse
                rx="288"
                ry="94"
                stroke="url(#orbGradRose)"
                strokeWidth={activeOrbit === 'events' ? 2.2 : 1.1}
              />
              <circle r={activeOrbit === 'events' ? 5.5 : 3.8} fill="#ff8fab" filter="url(#orbyteNodeGlow)">
                <animateMotion dur="19s" repeatCount="indefinite" calcMode="linear" keyPoints="1;0" keyTimes="0;1" path="M 288,0 A 288,94 0 1,1 -288,0 A 288,94 0 1,1 288,0" />
              </circle>
            </g>

            {/* Documents Orbit Ring */}
            <g
              transform="translate(468 286) rotate(-6)"
              style={{ opacity: ringOpacity('documents'), transition: 'opacity 300ms ease' }}
            >
              <ellipse
                rx="388"
                ry="138"
                stroke="url(#orbGradMint)"
                strokeWidth={activeOrbit === 'documents' ? 2.2 : 0.95}
                strokeDasharray="2 9"
              />
              <circle r={activeOrbit === 'documents' ? 5.5 : 3.6} fill="#5eead4" filter="url(#orbyteNodeGlow)">
                <animateMotion dur="31s" repeatCount="indefinite" path="M 388,0 A 388,138 0 1,1 -388,0 A 388,138 0 1,1 388,0" />
              </circle>
            </g>

            {/* Tasks Orbit Ring */}
            <g
              transform="translate(468 286) rotate(56)"
              style={{ opacity: ringOpacity('tasks'), transition: 'opacity 300ms ease' }}
            >
              <ellipse
                rx="212"
                ry="78"
                stroke="url(#orbGradGold)"
                strokeWidth={activeOrbit === 'tasks' ? 2.2 : 1.15}
              />
              <circle r={activeOrbit === 'tasks' ? 5.5 : 4} fill="#ffd447" filter="url(#orbyteNodeGlow)">
                <animateMotion dur="15s" repeatCount="indefinite" path="M 212,0 A 212,78 0 1,1 -212,0 A 212,78 0 1,1 212,0" />
              </circle>
            </g>

            {/* Outer Subtle Compass Arcs Rotating Slowly */}
            <g transform="translate(468 286)">
              <g className="orbyte-orbit-cw-slow">
                <circle r="245" stroke="rgba(255,255,255,0.12)" strokeWidth="0.8" strokeDasharray="1 18" />
              </g>
              <g className="orbyte-orbit-ccw-medium">
                <circle r="172" stroke="rgba(255,212,71,0.16)" strokeWidth="0.8" strokeDasharray="28 62" />
              </g>
            </g>
          </svg>

          {/* Pulsing Central Compass Star Flare aligned over artwork's bright gold core */}
          <div
            aria-hidden="true"
            className="orbyte-star-flare pointer-events-none absolute"
            style={{ left: '46.8%', top: '50.8%', width: '160px', height: '160px' }}
          >
            <div
              className="h-full w-full rounded-full blur-[22px]"
              style={{
                background:
                  'radial-gradient(circle, rgba(255,244,189,0.72) 0%, rgba(255,146,60,0.28) 38%, transparent 72%)',
              }}
            />
          </div>

          {/* Crisp Drifting Celestial Embers */}
          {COSMIC_EMBERS.map((ember, idx) => (
            <span
              key={idx}
              aria-hidden="true"
              className="orbyte-ember pointer-events-none absolute rounded-full"
              style={{
                left: ember.left,
                top: ember.top,
                width: `${ember.size}px`,
                height: `${ember.size}px`,
                backgroundColor: ember.color,
                boxShadow: `0 0 ${ember.size * 3}px ${ember.color}`,
                animationDelay: ember.delay,
                animationDuration: ember.duration,
              }}
            />
          ))}
        </div>

        {/* Hairline framing vignette edge */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[24px] ring-1 ring-inset ring-white/[0.08]"
        />
      </div>

      {/* Interactive Orbit Selector — Functional Segmented Control + Live Readout */}
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-3 text-center">
        <div
          role="tablist"
          aria-label={isId ? 'Sorot orbit ruang kerja Orbyte' : 'Highlight an Orbyte workspace orbit'}
          className="flex flex-wrap items-center justify-center gap-1 rounded-xl border border-white/[0.1] bg-white/[0.04] p-1 backdrop-blur-md"
        >
          {layers.map((layer) => {
            const selected = activeOrbit === layer.id;
            return (
              <button
                key={layer.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveOrbit(layer.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-all duration-150 ${
                  selected
                    ? 'bg-white/[0.14] text-white shadow-[0_1px_0_rgba(255,255,255,0.18)_inset]'
                    : 'text-[#a6a0c2] hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <span style={selected ? { color: layer.accent } : undefined} aria-hidden="true">
                  {layer.icon}
                </span>
                <span>{layer.label}</span>
              </button>
            );
          })}
        </div>

        <p className="min-h-[1.5rem] text-xs sm:text-sm text-[#b9b2d4] transition-opacity duration-200 max-w-xl">
          {currentLayer.summary}
        </p>
      </div>
    </div>
  );
}
