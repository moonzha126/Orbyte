import React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import type { ThemePreference } from '../../types/campus';

const THEME_OPTIONS: { id: ThemePreference; label: string; icon: React.ReactNode }[] = [
  { id: 'light', label: 'Light', icon: <Sun className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'dark', label: 'Dark', icon: <Moon className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'system', label: 'System', icon: <Monitor className="h-3.5 w-3.5" aria-hidden="true" /> },
];

export interface ThemeSwitcherProps {
  compact?: boolean;
}

export function ThemeSwitcher({ compact = false }: ThemeSwitcherProps) {
  const { preference, setPreference } = useTheme();

  return (
    <div
      role="radiogroup"
      aria-label="Theme preference"
      className="inline-flex items-center gap-0.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] p-0.5 shrink-0"
    >
      {THEME_OPTIONS.map((option) => {
        const isActive = preference === option.id;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={isActive}
            aria-label={`${option.label} theme`}
            title={`${option.label} theme`}
            onClick={() => setPreference(option.id)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-[6px] font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ${
              compact ? 'h-8 w-8' : 'h-8 px-2.5 text-xs'
            } ${
              isActive
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] shadow-xs'
                : 'border border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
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
