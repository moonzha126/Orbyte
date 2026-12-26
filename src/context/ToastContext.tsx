import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useLanguage } from './LanguageContext';

export type ToastTone = 'success' | 'info' | 'warning' | 'error';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  title: string;
  description?: string;
  tone?: ToastTone;
  durationMs?: number;
  action?: ToastAction;
}

interface ToastItem extends Required<Pick<ToastOptions, 'title' | 'tone'>> {
  id: string;
  description?: string;
  action?: ToastAction;
}

interface ToastContextValue {
  showToast: (options: ToastOptions) => void;
  dismissToast: (id: string) => void;
  toast: {
    success: (title: string, description?: string, action?: ToastAction) => void;
    info: (title: string, description?: string, action?: ToastAction) => void;
    warning: (title: string, description?: string, action?: ToastAction) => void;
    error: (title: string, description?: string, action?: ToastAction) => void;
  };
}

const ToastContext = createContext<ToastContextValue | null>(null);

const MAX_VISIBLE_TOASTS = 4;

const TONE_STYLES: Record<
  ToastTone,
  {
    container: string;
    accent: string;
    icon: React.ReactNode;
  }
> = {
  success: {
    container:
      'border-[#43e6d1]/50 bg-white/95 dark:bg-[#132036]/95 text-[#142033] dark:text-[#eef8f7] shadow-[0_18px_40px_-14px_rgba(20,120,112,0.34)] dark:shadow-[0_18px_42px_-12px_rgba(0,0,0,0.72)]',
    accent: 'bg-gradient-to-r from-[#2ec4b6] to-[#43e6d1]',
    icon: <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#0f9cb0] dark:text-[#43e6d1]" aria-hidden="true" />,
  },
  info: {
    container:
      'border-[#9b7bff]/45 bg-white/95 dark:bg-[#161e38]/95 text-[#162038] dark:text-[#f1f4ff] shadow-[0_18px_40px_-14px_rgba(82,113,220,0.34)] dark:shadow-[0_18px_42px_-12px_rgba(0,0,0,0.72)]',
    accent: 'bg-gradient-to-r from-[#5a79e6] via-[#9b7bff] to-[#45b8ff]',
    icon: <Info className="h-4.5 w-4.5 shrink-0 text-[#5271dc] dark:text-[#8cd4ff]" aria-hidden="true" />,
  },
  warning: {
    container:
      'border-[#ffd84d]/65 bg-[#fffdf2]/96 dark:bg-[#231e12]/96 text-[#2d2105] dark:text-[#fff3cc] shadow-[0_18px_40px_-14px_rgba(217,130,24,0.32)] dark:shadow-[0_18px_42px_-12px_rgba(0,0,0,0.72)]',
    accent: 'bg-gradient-to-r from-[#ffd84d] to-[#ffbd59]',
    icon: <AlertTriangle className="h-4.5 w-4.5 shrink-0 text-[#b4690e] dark:text-[#ffd84d]" aria-hidden="true" />,
  },
  error: {
    container:
      'border-[#ff718a]/55 bg-white/96 dark:bg-[#261626]/96 text-[#341122] dark:text-[#ffe4ea] shadow-[0_18px_40px_-14px_rgba(194,37,92,0.32)] dark:shadow-[0_18px_42px_-12px_rgba(0,0,0,0.72)]',
    accent: 'bg-gradient-to-r from-[#e64980] to-[#ff718a]',
    icon: <XCircle className="h-4.5 w-4.5 shrink-0 text-[#c2255c] dark:text-[#ff718a]" aria-hidden="true" />,
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { language } = useLanguage();
  const isId = language === 'id';
  const [items, setItems] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());
  const counterRef = useRef(0);

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    ({ title, description, tone = 'info', durationMs, action }: ToastOptions) => {
      counterRef.current += 1;
      const id = `toast-${Date.now()}-${counterRef.current}`;
      const effectiveDuration = durationMs ?? (tone === 'error' || tone === 'warning' ? 5800 : 4000);

      setItems((prev) => {
        const next: ToastItem[] = [...prev, { id, title, description, tone, action }];
        if (next.length > MAX_VISIBLE_TOASTS) {
          const dropped = next.shift();
          if (dropped) {
            const oldTimer = timersRef.current.get(dropped.id);
            if (oldTimer !== undefined) {
              window.clearTimeout(oldTimer);
              timersRef.current.delete(dropped.id);
            }
          }
        }
        return next;
      });

      const timer = window.setTimeout(() => {
        dismissToast(id);
      }, effectiveDuration);
      timersRef.current.set(id, timer);
    },
    [dismissToast],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const toast = useMemo(
    () => ({
      success: (title: string, description?: string, action?: ToastAction) =>
        showToast({ title, description, tone: 'success', action }),
      info: (title: string, description?: string, action?: ToastAction) =>
        showToast({ title, description, tone: 'info', action }),
      warning: (title: string, description?: string, action?: ToastAction) =>
        showToast({ title, description, tone: 'warning', action }),
      error: (title: string, description?: string, action?: ToastAction) =>
        showToast({ title, description, tone: 'error', action }),
    }),
    [showToast],
  );

  const value = useMemo<ToastContextValue>(
    () => ({ showToast, dismissToast, toast }),
    [showToast, dismissToast, toast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Mobile: top-center below header (avoids bottom Liquid Glass bar). Desktop: bottom-right. */}
      <div
        aria-live="polite"
        aria-relevant="additions text"
        className="pointer-events-none fixed inset-x-3 top-16 z-[85] flex flex-col gap-2 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:top-auto sm:w-full sm:max-w-[360px]"
      >
        {items.map((item) => {
          const style = TONE_STYLES[item.tone];
          return (
            <div
              key={item.id}
              role={item.tone === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto relative overflow-hidden rounded-[16px] border backdrop-blur-md transition-all duration-200 ${style.container}`}
            >
              <div className={`h-[3px] w-full ${style.accent}`} aria-hidden="true" />
              <div className="flex items-start gap-2.5 px-3.5 py-3">
                <div className="mt-0.5">{style.icon}</div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="font-display text-[13px] font-bold leading-snug">
                    {item.title}
                  </div>
                  {item.description ? (
                    <p className="text-[11.5px] leading-relaxed opacity-80 line-clamp-2 break-words">
                      {item.description}
                    </p>
                  ) : null}
                  {item.action ? (
                    <button
                      type="button"
                      onClick={() => {
                        item.action?.onClick();
                        dismissToast(item.id);
                      }}
                      className="mt-1 inline-flex items-center rounded-md bg-black/[0.06] dark:bg-white/[0.12] px-2 py-0.5 font-mono text-[10.5px] font-semibold hover:bg-black/[0.12] dark:hover:bg-white/[0.2] transition-colors cursor-pointer"
                    >
                      {item.action.label}
                    </button>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(item.id)}
                  aria-label={isId ? 'Tutup notifikasi' : 'Dismiss notification'}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md opacity-60 hover:opacity-100 hover:bg-black/[0.06] dark:hover:bg-white/[0.1] transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
