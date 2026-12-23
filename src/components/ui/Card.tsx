import React from 'react';

export type CardVariant =
  | 'default'
  | 'muted'
  | 'strong'
  | 'hero'
  | 'yellow'
  | 'pink'
  | 'mint'
  | 'violet'
  | 'blue';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

/*
 * Finance Bento-inspired card system harmonized with Orbyte & Prism Orbit Rings:
 * - Refined hairline borders & soft diffused elevation (no harsh thick offset blocks)
 * - Soft luminous mineral/prism tonal washes via theme-aware CSS variables
 * - Generous 20px rounded corners for clean bento modularity
 */
const variantStyles: Record<CardVariant, string> = {
  default:
    'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-default)] shadow-[var(--shadow-card)]',
  muted:
    'bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border border-[var(--border-subtle)]',
  strong:
    'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] shadow-[var(--shadow-card)]',
  hero:
    'bg-[var(--bg-hero)] text-[var(--bg-hero-foreground)] border border-[var(--bento-hero-border)] shadow-[var(--shadow-card)]',
  yellow:
    'bg-[image:var(--bento-yellow-bg)] text-[#25232b] border border-[var(--bento-yellow-border)] shadow-[0_12px_28px_-14px_rgba(202,138,4,0.28)] dark:shadow-[0_14px_34px_-16px_rgba(253,230,138,0.26)]',
  violet:
    'bg-[image:var(--bento-violet-bg)] text-[var(--text-primary)] border border-[var(--bento-violet-border)] shadow-[var(--shadow-card-sm)]',
  blue:
    'bg-[image:var(--bento-blue-bg)] text-[var(--text-primary)] border border-[var(--bento-blue-border)] shadow-[var(--shadow-card-sm)]',
  mint:
    'bg-[image:var(--bento-mint-bg)] text-[var(--text-primary)] border border-[var(--bento-mint-border)] shadow-[var(--shadow-card-sm)]',
  pink:
    'bg-[image:var(--bento-pink-bg)] text-[var(--text-primary)] border border-[var(--bento-pink-border)] shadow-[var(--shadow-card-sm)]',
};

const paddingStyles: Record<NonNullable<CardProps['padding']>, string> = {
  none: '',
  sm: 'p-4 sm:p-5',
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
      className={`rounded-[20px] overflow-hidden transition-[border-color,box-shadow,transform] duration-200 ${variantStyles[variant]} ${paddingStyles[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
