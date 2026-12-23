import React from 'react';

export const ORBYTE_LOGO_SRC = '/assets/aistudio/orbyte_wordmark_orbit_eb6e17a4.jpeg';

export function OrbyteMark({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-[10px] border-2 border-[#25232b] bg-[#f8f4e8] shadow-[2px_2px_0px_0px_#25232b] dark:border-[#fff2e0] dark:shadow-[2px_2px_0px_0px_#0d0c11] ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 36 36" className="h-[78%] w-[78%]" fill="none">
        <circle cx="18" cy="18" r="10.5" stroke="#2d2063" strokeWidth="4.2" />
        <circle cx="18" cy="18" r="4.6" fill="#ffc928" />
        <ellipse
          cx="18"
          cy="18"
          rx="15.5"
          ry="5.2"
          transform="rotate(-44 18 18)"
          stroke="#f8f4e8"
          strokeWidth="3.2"
        />
        <ellipse
          cx="18"
          cy="18"
          rx="15.5"
          ry="5.2"
          transform="rotate(-44 18 18)"
          stroke="#2d2063"
          strokeWidth="1.9"
        />
      </svg>
    </div>
  );
}

export interface BrandLogoProps {
  collapsed?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const wordmarkSizes = {
  sm: 'h-8 w-[112px]',
  md: 'h-9 w-[128px]',
  lg: 'h-12 w-[172px]',
};

export function BrandLogo({ collapsed = false, size = 'md', className = '' }: BrandLogoProps) {
  if (collapsed) {
    return <OrbyteMark className="h-9 w-9" />;
  }

  return (
    <div
      className={`inline-flex items-center justify-center overflow-hidden rounded-[10px] border border-[#25232b]/15 bg-[#f8f4e8] dark:border-[#fff2e0]/25 ${wordmarkSizes[size]} ${className}`}
    >
      <img
        src={ORBYTE_LOGO_SRC}
        alt="Orbyte"
        className="h-full w-full scale-[1.35] object-cover object-center select-none pointer-events-none"
      />
    </div>
  );
}
