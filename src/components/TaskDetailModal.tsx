import React, { useEffect } from 'react';
import { Calendar, FolderKanban, Info, User, X } from 'lucide-react';
import { Button } from './ui/Button';
import { PriorityBadge, TaskStatusBadge } from './ui/Badge';
import { formatShortDate } from '../data/mockData';
import type { TaskItem } from '../types/campus';

export interface TaskDetailModalProps {
  task: TaskItem | null;
  onClose: () => void;
}

export function TaskDetailModal({ task, onClose }: TaskDetailModalProps) {
  useEffect(() => {
    if (!task) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [task, onClose]);

  if (!task) return null;

  const contextLabel =
    task.contextType === 'event'
      ? 'Event'
      : task.contextType === 'program'
      ? 'Program'
      : 'Organization';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-detail-title"
    >
      <button
        type="button"
        aria-label="Close task detail"
        onClick={onClose}
        className="absolute inset-0 bg-[#191720]/65 backdrop-blur-xs cursor-pointer"
      />

      <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-[22px] border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-card)]">
        <div className="retro-checker-bar h-2 w-full" aria-hidden="true" />

        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-5">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <TaskStatusBadge status={task.status} />
              <PriorityBadge priority={task.priority} />
            </div>
            <h2
              id="task-detail-title"
              className="font-display text-xl font-bold leading-snug text-[var(--text-primary)]"
            >
              {task.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-default)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 px-6 py-5">
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            {task.description}
          </p>

          <dl className="grid grid-cols-1 gap-4 border-y border-[var(--border-subtle)] py-4 sm:grid-cols-2">
            <div className="space-y-1">
              <dt className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--text-muted)]">
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                Primary PIC
              </dt>
              <dd className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] border border-[#25232b] bg-[#ffd447] font-mono text-[10px] font-bold text-[#25232b]">
                  {task.picInitials}
                </span>
                <span>{task.picName}</span>
              </dd>
            </div>

            <div className="space-y-1">
              <dt className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--text-muted)]">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                Due Date
              </dt>
              <dd className="font-mono text-sm font-medium tabular-nums text-[var(--text-primary)]">
                {formatShortDate(task.dueDate)}
              </dd>
            </div>

            <div className="space-y-1 sm:col-span-2">
              <dt className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--text-muted)]">
                <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                Parent Context ({contextLabel})
              </dt>
              <dd className="text-sm font-medium text-[var(--text-primary)]">
                {task.contextName}{' '}
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  · {task.divisionName}
                </span>
              </dd>
            </div>
          </dl>

          <div className="flex items-start gap-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            <span>
              Prototype preview only. Editing tasks and saving status changes will be connected in the backend phase.
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] px-6 py-4">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
