import React from 'react';

export interface ProgressBarProps {
  value: number;
  max: number;
  label?: string;
  tone?: 'violet' | 'mint' | 'yellow' | 'pink';
  showCount?: boolean;
}

const barTones: Record<NonNullable<ProgressBarProps['tone']>, string> = {
  violet: 'bg-gradient-to-r from-[#7c6ef0] to-[#a78bfa] dark:from-[#9b7bff] dark:to-[#45b8ff]',
  mint: 'bg-gradient-to-r from-[#3fb8c9] to-[#67e8f9] dark:from-[#43e6d1] dark:to-[#45b8ff]',
  yellow: 'bg-gradient-to-r from-[#5271dc] to-[#86a4f7] dark:from-[#ffbd69] dark:to-[#ffd99b]',
  pink: 'bg-gradient-to-r from-[#9e7ef5] to-[#d8b4fe] dark:from-[#ff718a] dark:to-[#9b7bff]',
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
        className="h-2.5 w-full overflow-hidden rounded-full border border-white/75 dark:border-[#293550] bg-white/55 dark:bg-[#0f172a] shadow-[inset_0_1px_2px_rgba(64,78,120,0.10)] dark:shadow-none"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ease-out shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] ${barTones[tone]}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
