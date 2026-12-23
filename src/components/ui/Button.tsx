import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-[#5271dc] to-[#7088eb] dark:from-[#8966ff] dark:to-[#6d4cf2] text-white dark:text-[#f1f4ff] border border-white/35 dark:border-[#9b7bff]/50 shadow-[0_8px_22px_-8px_rgba(82,113,220,0.52),inset_0_1px_0_rgba(255,255,255,0.45)] dark:shadow-[0_10px_24px_-10px_rgba(155,123,255,0.55),inset_0_1px_0_rgba(241,244,255,0.28)] hover:brightness-105 dark:hover:brightness-110 active:translate-y-[0.5px] active:brightness-95',
  secondary:
    'bg-white/65 dark:bg-[#19243c] text-[var(--text-primary)] border border-white/80 dark:border-[#293550] backdrop-blur-xl shadow-[0_6px_18px_-10px_rgba(64,78,120,0.22),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[inset_0_1px_0_rgba(241,244,255,0.08)] hover:bg-white/82 dark:hover:bg-[#202d48] dark:hover:border-[#45b8ff]/45 active:translate-y-[0.5px]',
  accent:
    'bg-gradient-to-r from-[#5a79e6] via-[#6e86ee] to-[#8692f2] dark:from-[#9b7bff] dark:via-[#7e63f6] dark:to-[#45b8ff] text-white dark:text-[#0b1020] dark:font-semibold border border-white/40 dark:border-[#f1f4ff]/30 shadow-[0_10px_26px_-8px_rgba(90,121,230,0.55),inset_0_1px_0_rgba(255,255,255,0.52)] dark:shadow-[0_10px_26px_-10px_rgba(155,123,255,0.55),inset_0_1px_0_rgba(255,255,255,0.35)] hover:brightness-105 dark:hover:brightness-110 active:translate-y-[0.5px] active:brightness-95',
  outline:
    'bg-white/35 dark:bg-[#131b30]/80 backdrop-blur-md text-[var(--text-primary)] border border-[var(--border-default)] hover:bg-white/65 dark:hover:bg-[#202d48] hover:border-[var(--border-strong)] dark:hover:border-[#45b8ff]/45',
  ghost:
    'bg-transparent text-[var(--text-secondary)] border border-transparent hover:bg-white/50 dark:hover:bg-[#202d48]/75 hover:text-[var(--text-primary)]',
  danger:
    'bg-gradient-to-r from-[#e24c6d] to-[#c93456] dark:from-[#ff718a] dark:to-[#e04c6d] text-white dark:text-[#0b1020] dark:font-semibold border border-white/30 dark:border-[#ff718a]/40 shadow-[0_8px_22px_-8px_rgba(226,76,109,0.5),inset_0_1px_0_rgba(255,255,255,0.35)] hover:brightness-105 dark:hover:brightness-110 active:translate-y-[0.5px] active:brightness-95',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[34px] px-3 py-1.5 text-xs rounded-[12px] gap-1.5',
  md: 'min-h-[40px] px-4 py-2 text-sm rounded-[12px] gap-2',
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
      className={`inline-flex items-center justify-center font-medium whitespace-nowrap shrink-0 cursor-pointer transition-[transform,box-shadow,background-color,color,border-color,filter] duration-150 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none disabled:transform-none ${variantClasses[variant]} ${sizeClasses[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
