import React from 'react';

export interface ProgressBarProps {
  value: number;
  max: number;
  label?: string;
  tone?: 'violet' | 'mint' | 'yellow' | 'pink';
  showCount?: boolean;
}

const barTones: Record<NonNullable<ProgressBarProps['tone']>, string> = {
  violet: 'bg-[var(--brand-primary)]',
  mint: 'bg-[#55b9a8]',
  yellow: 'bg-[#ffd447]',
  pink: 'bg-[#ff6b9a]',
};

export function ProgressBar({
  value,
  max,
  label,
  tone = 'mint',
  showCount = true,
}: ProgressBarProps) {
  const safeMax = Math.max(1, max);
  const percentage = Math.max(0, Math.min(100, Math.round((value / safeMax) * 100)));

  return (
    <div className="flex flex-col gap-1.5">
      {label || showCount ? (
        <div className="flex items-center justify-between gap-2 text-xs">
          {label ? <span className="font-medium text-[var(--text-primary)] truncate">{label}</span> : <span />}
          {showCount ? (
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)] whitespace-nowrap shrink-0">
              {value}/{max} ({percentage}%)
            </span>
          ) : null}
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={label ?? 'Progress'}
        className="h-2.5 w-full overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)]"
      >
        <div
          className={`h-full transition-[width] duration-200 ${barTones[tone]}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
