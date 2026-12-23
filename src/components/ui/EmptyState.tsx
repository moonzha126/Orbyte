import React from 'react';
import { Button } from './Button';

export interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-[18px] border border-dashed border-[var(--border-default)] bg-[var(--bg-surface-muted)]/50 px-6 py-12 text-center">
      {/* Subtle orbital decoration (most visible in Cosmic Dark Mode) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 240 120"
        className="pointer-events-none absolute top-2 left-1/2 h-[120px] w-[240px] -translate-x-1/2 opacity-0 dark:opacity-100"
        fill="none"
      >
        <ellipse cx="120" cy="48" rx="92" ry="30" transform="rotate(-8 120 48)" stroke="#9b7bff" strokeOpacity="0.22" strokeWidth="1" />
        <ellipse cx="120" cy="48" rx="58" ry="18" transform="rotate(11 120 48)" stroke="#45b8ff" strokeOpacity="0.20" strokeWidth="1" strokeDasharray="3 4" />
        <circle cx="206" cy="36" r="2.5" fill="#43e6d1" fillOpacity="0.7" />
        <circle cx="62" cy="54" r="2" fill="#ffbd69" fillOpacity="0.65" />
      </svg>

      <div className="relative z-10 mb-3 flex h-12 w-12 items-center justify-center rounded-[14px] border border-[var(--border-default)] bg-[var(--bg-surface)] dark:bg-[#19243c] dark:border-[#9b7bff]/35 text-[var(--text-secondary)] dark:text-[#9b7bff]">
        {icon}
      </div>
      <h3 className="relative z-10 font-display text-base font-semibold text-[var(--text-primary)]">
        {title}
      </h3>
      <p className="relative z-10 mt-1 max-w-md text-sm text-[var(--text-muted)]">{description}</p>
      {actionLabel && onAction ? (
        <Button variant="secondary" size="sm" className="relative z-10 mt-4" onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}
