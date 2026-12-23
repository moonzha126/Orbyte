import React, { useEffect, useState } from 'react';

export function isValidAvatarUrl(raw: string | null | undefined): raw is string {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export interface UserAvatarProps {
  src?: string | null;
  name: string;
  initials: string;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'pink' | 'violet' | 'mint' | 'yellow';
  className?: string;
}

const sizeClasses = {
  sm: 'h-8 w-8 rounded-[8px] border text-xs',
  md: 'h-10 w-10 rounded-[10px] border text-sm',
  lg: 'h-14 w-14 rounded-[14px] border-2 text-xl',
};

const toneClasses = {
  pink: 'bg-[#ff6b9a] text-[#25232b]',
  violet: 'bg-[#523b82] text-[#fffdf8]',
  mint: 'bg-[#55b9a8] text-[#25232b]',
  yellow: 'bg-[#ffd447] text-[#25232b]',
};

export function UserAvatar({
  src,
  name,
  initials,
  size = 'sm',
  tone = 'pink',
  className = '',
}: UserAvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const safeSrc = isValidAvatarUrl(src) ? src.trim() : null;
  const showImage = Boolean(safeSrc && !failed);
  const safeInitials = (initials || name || 'U').trim().slice(0, 2).toUpperCase();

  if (showImage && safeSrc) {
    return (
      <img
        src={safeSrc}
        alt={name || 'User avatar'}
        referrerPolicy="no-referrer"
        decoding="async"
        onLoad={(e) => {
          if (e.currentTarget.naturalWidth === 0) {
            setFailed(true);
          }
        }}
        onError={() => setFailed(true)}
        className={`shrink-0 border-[#25232b] object-cover bg-[#f8f4e8] dark:border-[#fff2e0] ${sizeClasses[size]} ${className}`}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={name || 'User avatar'}
      className={`flex shrink-0 items-center justify-center border-[#25232b] font-display font-bold select-none dark:border-[#fff2e0] ${sizeClasses[size]} ${toneClasses[tone]} ${className}`}
    >
      {safeInitials}
    </div>
  );
}
