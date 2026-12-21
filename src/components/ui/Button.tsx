import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'outline' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--brand-primary)] text-[var(--brand-primary-text)] border-2 border-[var(--border-strong)] shadow-[var(--shadow-button)] hover:bg-[var(--brand-primary-hover)] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none',
  secondary:
    'bg-[var(--bg-surface)] text-[var(--text-primary)] border-2 border-[var(--border-strong)] shadow-[var(--shadow-button)] hover:bg-[var(--bg-surface-muted)] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none',
  accent:
    'bg-[var(--brand-accent-yellow)] text-[#25232b] border-2 border-[#25232b] shadow-[2px_2px_0px_0px_#25232b] hover:bg-[#ffdc6a] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none',
  outline:
    'bg-transparent text-[var(--text-primary)] border border-[var(--border-default)] hover:bg-[var(--bg-surface-muted)] hover:border-[var(--border-strong)]',
  ghost:
    'bg-transparent text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[34px] px-3 py-1.5 text-xs rounded-[8px] gap-1.5',
  md: 'min-h-[40px] px-4 py-2 text-sm rounded-[8px] gap-2',
  lg: 'min-h-[46px] px-5 py-2.5 text-sm rounded-[14px] gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  type = 'button',
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center font-medium whitespace-nowrap shrink-0 cursor-pointer transition-[transform,box-shadow,background-color,color,border-color] duration-150 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none disabled:transform-none ${variantClasses[variant]} ${sizeClasses[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
