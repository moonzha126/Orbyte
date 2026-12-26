import React, { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Button } from './Button';
import { useLanguage } from '../../context/LanguageContext';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'default';
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Reusable accessible in-app confirmation modal styled for both
 * Orbyte Liquid Glass Light Mode and Cosmic Orbit Dark Mode.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = 'danger',
  busy = false,
  error = null,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { dict } = useLanguage();
  const effectiveConfirmLabel = confirmLabel ?? dict.confirm.defaultConfirm;
  const effectiveCancelLabel = cancelLabel ?? dict.confirm.defaultCancel;
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const isDanger = tone === 'danger';
  const isWarning = tone === 'warning';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-description"
    >
      <button
        type="button"
        aria-label={effectiveCancelLabel}
        disabled={busy}
        onClick={onCancel}
        className="absolute inset-0 bg-[#191720]/65 dark:bg-[#0b1020]/80 backdrop-blur-xs cursor-pointer disabled:cursor-default"
      />

      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-[22px] border border-[var(--border-default)] bg-[var(--bg-surface-solid)]/96 dark:border-[#293550] dark:bg-[#131b30]/96 text-[var(--text-primary)] shadow-[var(--shadow-card)] backdrop-blur-md">
        <div
          className={`h-1.5 w-full ${
            isDanger
              ? 'bg-gradient-to-r from-[#ff718a] via-[#f26b76] to-[#ffbd69]'
              : isWarning
              ? 'bg-gradient-to-r from-[#ffbd69] to-[#f5a34e]'
              : 'bg-gradient-to-r from-[#9b7bff] via-[#45b8ff] to-[#43e6d1]'
          }`}
          aria-hidden="true"
        />

        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border ${
                isDanger
                  ? 'border-[var(--status-high-border)] bg-[var(--status-high-bg)] text-[var(--status-high-text)]'
                  : isWarning
                  ? 'border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-surface-muted)] text-[var(--brand-primary)]'
              }`}
            >
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <h2
                id="confirm-dialog-title"
                className="font-display text-lg font-bold leading-snug text-[var(--text-primary)]"
              >
                {title}
              </h2>
              <p
                id="confirm-dialog-description"
                className="text-sm leading-relaxed text-[var(--text-secondary)]"
              >
                {description}
              </p>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              aria-label={effectiveCancelLabel}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {error ? (
            <div
              role="alert"
              className="rounded-[10px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3.5 py-2.5 text-xs text-[var(--status-high-text)]"
            >
              {error}
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={onCancel}
            >
              {effectiveCancelLabel}
            </Button>
            <Button
              type="button"
              variant={isDanger ? 'danger' : 'primary'}
              size="sm"
              disabled={busy}
              onClick={onConfirm}
            >
              {busy ? dict.common.processing : effectiveConfirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
