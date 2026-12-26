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
 * Liquid Glass Card System:
 * - Translucent frosted glass layers with backdrop blur & specular edge highlights
 * - Soft ambient layered shadows with delicate 3D perspective lift on hover
 * - Subtle lavender, powder blue, pale cyan, and opalescent pearl tint variants
 */
const variantStyles: Record<CardVariant, string> = {
  default:
    'liquid-glass-surface liquid-glass-float bg-[image:var(--bento-default-bg)] text-[var(--text-primary)] border border-[var(--border-default)] shadow-[var(--shadow-card)]',
  muted:
    'liquid-glass-surface bg-[var(--bg-surface-muted)] text-[var(--text-primary)] border border-[var(--border-subtle)] shadow-[var(--shadow-card-sm)]',
  strong:
    'liquid-glass-surface liquid-glass-float bg-[image:var(--bento-default-bg)] text-[var(--text-primary)] border border-[var(--border-strong)] shadow-[var(--shadow-card)]',
  hero:
    'liquid-glass-surface liquid-glass-float bg-[var(--bg-hero)] text-[var(--bg-hero-foreground)] border border-[var(--bento-hero-border)] shadow-[0_24px_56px_-22px_rgba(44,58,128,0.34),inset_0_1px_0_rgba(255,255,255,0.42)]',
  yellow:
    'liquid-glass-surface liquid-glass-float bg-[image:var(--bento-yellow-bg)] text-[#1a2136] dark:text-[var(--text-primary)] border border-[var(--bento-yellow-border)] shadow-[0_18px_38px_-18px_rgba(92,118,196,0.28),inset_0_1px_0_rgba(255,255,255,0.98)] dark:shadow-[var(--shadow-card)]',
  violet:
    'liquid-glass-surface liquid-glass-float bg-[image:var(--bento-violet-bg)] text-[var(--text-primary)] border border-[var(--bento-violet-border)] shadow-[var(--shadow-card)]',
  blue:
    'liquid-glass-surface liquid-glass-float bg-[image:var(--bento-blue-bg)] text-[var(--text-primary)] border border-[var(--bento-blue-border)] shadow-[var(--shadow-card)]',
  mint:
    'liquid-glass-surface liquid-glass-float bg-[image:var(--bento-mint-bg)] text-[var(--text-primary)] border border-[var(--bento-mint-border)] shadow-[var(--shadow-card)]',
  pink:
    'liquid-glass-surface liquid-glass-float bg-[image:var(--bento-pink-bg)] text-[var(--text-primary)] border border-[var(--bento-pink-border)] shadow-[var(--shadow-card)]',
};

const paddingStyles: Record<NonNullable<CardProps['padding']>, string> = {
  none: '',
  sm: 'p-3.5 sm:p-5',
  md: 'p-4 sm:p-5 md:p-6',
  lg: 'p-4 sm:p-6 md:p-8',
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
      className={`rounded-[18px] sm:rounded-[22px] overflow-hidden touch-manipulation ${variantStyles[variant]} ${paddingStyles[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
