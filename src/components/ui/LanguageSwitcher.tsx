import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { useLanguage, type AppLanguage } from '../../context/LanguageContext';

function FlagIcon({ code }: { code: AppLanguage }) {
  if (code === 'id') {
    return (
      <svg
        viewBox="0 0 24 16"
        className="h-3.5 w-5 shrink-0 rounded-[3px] ring-1 ring-black/10 dark:ring-white/15"
        aria-hidden="true"
      >
        <rect x="0" y="0" width="24" height="8" fill="#DC2626" />
        <rect x="0" y="8" width="24" height="8" fill="#FFFFFF" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 16"
      className="h-3.5 w-5 shrink-0 rounded-[3px] ring-1 ring-black/10 dark:ring-white/15"
      aria-hidden="true"
    >
      <rect x="0" y="0" width="24" height="16" fill="#1E3A8A" />
      <path d="M0 0 L24 16 M24 0 L0 16" stroke="#FFFFFF" strokeWidth="3.2" />
      <path d="M0 0 L24 16 M24 0 L0 16" stroke="#DC2626" strokeWidth="1.6" />
      <path d="M12 0 V16 M0 8 H24" stroke="#FFFFFF" strokeWidth="4.6" />
      <path d="M12 0 V16 M0 8 H24" stroke="#DC2626" strokeWidth="2.6" />
    </svg>
  );
}

export interface LanguageSwitcherProps {
  compact?: boolean;
  align?: 'left' | 'right';
  fullWidth?: boolean;
  variant?: 'default' | 'dark';
  direction?: 'auto' | 'down' | 'up';
}

interface MenuCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
}

const ESTIMATED_MENU_HEIGHT = 152;
const VIEWPORT_MARGIN = 8;

export function LanguageSwitcher({
  compact = false,
  align = 'right',
  fullWidth = false,
  variant = 'default',
  direction = 'auto',
}: LanguageSwitcherProps) {
  const { language, setLanguage, dict } = useLanguage();
  const [open, setOpen] = useState(false);
  const [menuCoords, setMenuCoords] = useState<MenuCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const isDarkSurface = variant === 'dark';

  const options: Array<{ code: AppLanguage; label: string; shortCode: string }> = [
    { code: 'id', label: dict.language.indonesian, shortCode: dict.language.idCode },
    { code: 'en', label: dict.language.english, shortCode: dict.language.enCode },
  ];

  const current = options.find((opt) => opt.code === language) || options[1];

  const computeCoords = useCallback((): MenuCoords | null => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return null;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const desiredWidth = fullWidth ? Math.max(rect.width, 208) : 216;
    const width = Math.min(desiredWidth, Math.max(168, vw - VIEWPORT_MARGIN * 2));

    let left = align === 'left' ? rect.left : rect.right - width;
    if (left + width > vw - VIEWPORT_MARGIN) {
      left = vw - VIEWPORT_MARGIN - width;
    }
    if (left < VIEWPORT_MARGIN) {
      left = VIEWPORT_MARGIN;
    }

    const spaceBelow = vh - rect.bottom - VIEWPORT_MARGIN;
    const spaceAbove = rect.top - VIEWPORT_MARGIN;
    const openUp =
      direction === 'up' ||
      (direction === 'auto' && spaceBelow < ESTIMATED_MENU_HEIGHT && spaceAbove > spaceBelow);

    if (openUp) {
      return {
        bottom: Math.max(VIEWPORT_MARGIN, vh - rect.top + 8),
        left,
        width,
      };
    }

    return {
      top: Math.min(vh - VIEWPORT_MARGIN - 40, rect.bottom + 8),
      left,
      width,
    };
  }, [align, direction, fullWidth]);

  useEffect(() => {
    if (!open) return;
    setMenuCoords(computeCoords());

    const handleOutside = (e: PointerEvent | MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleReposition = () => {
      const next = computeCoords();
      if (next) setMenuCoords(next);
    };

    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, computeCoords]);

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setMenuCoords(computeCoords());
      }
      return next;
    });
  };

  const handleSelect = (code: AppLanguage) => {
    setLanguage(code);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const menuElement =
    open && menuCoords && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={dict.language.selectLabel}
            style={{
              position: 'fixed',
              top: menuCoords.top,
              bottom: menuCoords.bottom,
              left: menuCoords.left,
              width: menuCoords.width,
              zIndex: 9999,
            }}
            className={`rounded-[14px] border p-1.5 backdrop-blur-xl ${
              isDarkSurface
                ? 'border-white/15 bg-[#120d26]/97 shadow-[0_18px_44px_-12px_rgba(2,6,23,0.9)]'
                : 'border-white/90 dark:border-[#293550] bg-white/97 dark:bg-[#131b30]/98 shadow-[0_18px_40px_-14px_rgba(32,45,84,0.28)] dark:shadow-[0_18px_44px_-12px_rgba(2,6,23,0.88)]'
            }`}
          >
            <div
              className={`px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em] ${
                isDarkSurface ? 'text-[#a6a0c2]' : 'text-[var(--text-muted)]'
              }`}
            >
              {dict.language.label}
            </div>
            {options.map((opt) => {
              const active = language === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => handleSelect(opt.code)}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-[10px] px-2.5 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                    isDarkSurface
                      ? active
                        ? 'bg-[#9b7bff]/28 text-white'
                        : 'text-[#d3cce8] hover:bg-white/[0.1] hover:text-white'
                      : active
                      ? 'bg-[#5271dc]/14 text-[#2d4bb8] dark:bg-[#9b7bff]/22 dark:text-[#f1f4ff]'
                      : 'text-[var(--text-secondary)] hover:bg-[#5271dc]/[0.07] dark:hover:bg-[#202d48] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <FlagIcon code={opt.code} />
                    <span className="truncate font-semibold">{opt.label}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 shrink-0">
                    <span
                      className={`font-mono text-[10px] font-semibold ${
                        isDarkSurface ? 'text-[#b9b2d4]' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {opt.shortCode}
                    </span>
                    {active ? (
                      <Check
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isDarkSurface ? 'text-[#ffd447]' : 'text-[var(--brand-primary)]'
                        }`}
                      />
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>,
          document.body,
        )
      : null;

  return (
    <div className={`relative ${fullWidth ? 'w-full' : 'inline-block shrink-0'}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={dict.language.label}
        title={dict.language.label}
        onClick={handleToggle}
        className={`inline-flex items-center justify-between gap-2 rounded-[12px] border backdrop-blur-xl transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9b7bff] ${
          isDarkSurface
            ? 'border-white/20 bg-white/[0.08] text-[#f8f4ff] hover:bg-white/[0.15] hover:border-white/30'
            : 'border-white/75 dark:border-[#293550] bg-white/50 dark:bg-[#0f172a]/85 text-[var(--text-primary)] shadow-[inset_0_1px_2px_rgba(64,78,120,0.06)] dark:shadow-none hover:bg-white/78 dark:hover:bg-[#19243c]'
        } ${
          fullWidth ? 'w-full h-10 px-3.5 text-sm' : compact ? 'h-9 px-2.5 text-xs' : 'h-10 px-2.5 text-xs'
        }`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          {!compact ? (
            <Globe
              className={`h-3.5 w-3.5 shrink-0 ${isDarkSurface ? 'text-[#ffd447]' : 'text-[var(--brand-primary)]'}`}
              aria-hidden="true"
            />
          ) : null}
          <FlagIcon code={current.code} />
          <span className="font-semibold whitespace-nowrap">
            {fullWidth ? current.label : current.shortCode}
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
            isDarkSurface ? 'text-[#c4b5fd]' : 'text-[var(--text-muted)]'
          } ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      {menuElement}
    </div>
  );
}

