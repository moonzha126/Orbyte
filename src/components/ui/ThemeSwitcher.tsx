import React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import type { ThemePreference } from '../../types/campus';

export interface ThemeSwitcherProps {
  compact?: boolean;
}

export function ThemeSwitcher({ compact = false }: ThemeSwitcherProps) {
  const { preference, setPreference } = useTheme();
  const { dict } = useLanguage();

  const themeOptions: { id: ThemePreference; label: string; icon: React.ReactNode }[] = [
    { id: 'light', label: dict.theme.light, icon: <Sun className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: 'dark', label: dict.theme.dark, icon: <Moon className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: 'system', label: dict.theme.system, icon: <Monitor className="h-3.5 w-3.5" aria-hidden="true" /> },
  ];

  return (
    <div
      role="radiogroup"
      aria-label={dict.theme.preference}
      className="inline-flex items-center gap-0.5 rounded-[12px] border border-white/75 dark:border-[#293550] bg-white/45 dark:bg-[#0f172a]/85 backdrop-blur-xl p-1 shadow-[inset_0_1px_2px_rgba(64,78,120,0.06)] dark:shadow-none shrink-0"
    >
      {themeOptions.map((option) => {
        const isActive = preference === option.id;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={isActive}
            aria-label={option.label}
            title={option.label}
            onClick={() => setPreference(option.id)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-[9px] font-medium whitespace-nowrap cursor-pointer transition-all duration-150 ${
              compact ? 'h-8 w-8' : 'h-8 px-2.5 text-xs'
            } ${
              isActive
                ? 'bg-white/92 dark:bg-[#9b7bff]/22 text-[#3b5bdb] dark:text-[#f1f4ff] border border-white/90 dark:border-[#9b7bff]/55 shadow-[0_4px_12px_-4px_rgba(64,78,120,0.22)] dark:shadow-[0_0_14px_-4px_rgba(155,123,255,0.45)]'
                : 'border border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/40 dark:hover:bg-[#202d48]/70'
            }`}
          >
            {option.icon}
            {!compact ? <span>{option.label}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
