import React from 'react';

export type CardVariant = 'default' | 'muted' | 'strong' | 'hero' | 'yellow' | 'pink' | 'mint';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

/*
 * Balanced Maximalism guidance (PRD Section 9):
 * Use at most 1–2 high-emphasis colored cards (hero / yellow / pink / mint) per content group.
 * Keep primary data tables and forms on `default` neutral surfaces.
 */
const variantStyles: Record<CardVariant, string> = {
  default:
    'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-default)]',
  muted:
    'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border border-[var(--border-subtle)]',
  strong:
    'bg-[var(--bg-surface)] text-[var(--text-primary)] border-2 border-[var(--border-strong)] shadow-[var(--shadow-card)]',
  hero:
    'bg-[var(--bg-hero)] text-[var(--bg-hero-foreground)] border-2 border-[var(--border-strong)] shadow-[var(--shadow-card)]',
  yellow:
    'bg-[#ffd447] text-[#25232b] border-2 border-[#25232b] shadow-[3px_3px_0px_0px_#25232b] dark:shadow-[3px_3px_0px_0px_#0d0c11]',
  pink:
    'bg-[#ff6b9a] text-[#25232b] border-2 border-[#25232b] shadow-[3px_3px_0px_0px_#25232b] dark:shadow-[3px_3px_0px_0px_#0d0c11]',
  mint:
    'bg-[#55b9a8] text-[#25232b] border-2 border-[#25232b] shadow-[3px_3px_0px_0px_#25232b] dark:shadow-[3px_3px_0px_0px_#0d0c11]',
};

const paddingStyles: Record<NonNullable<CardProps['padding']>, string> = {
  none: '',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-6 md:p-8',
};

export function Card({
  variant = 'default',
  padding = 'md',
  className = '',
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={`rounded-[14px] overflow-hidden ${variantStyles[variant]} ${paddingStyles[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
