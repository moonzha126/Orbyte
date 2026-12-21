import React from 'react';

export interface PageContainerProps {
  title: string;
  description?: string;
  meta?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}

export function PageContainer({
  title,
  description,
  meta,
  action,
  children,
}: PageContainerProps) {
  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-6 px-4 py-6 pb-28 md:px-6 md:py-8 md:pb-12">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1">
          {meta ? (
            <p className="font-mono text-xs text-[var(--text-muted)]">{meta}</p>
          ) : null}
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] md:text-3xl">
            {title}
          </h1>
          {description ? (
            <p className="max-w-2xl text-sm text-[var(--text-secondary)]">
              {description}
            </p>
          ) : null}
        </div>
        {action ? <div className="flex items-center gap-2 shrink-0">{action}</div> : null}
      </div>

      {children}
    </div>
  );
}
