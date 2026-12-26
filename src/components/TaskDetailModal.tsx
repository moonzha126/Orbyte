import React, { useEffect, useState } from 'react';
import { AlertCircle, Calendar, FolderKanban, Trash2, User, X } from 'lucide-react';
import { Button } from './ui/Button';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { Badge, PriorityBadge, TaskStatusBadge } from './ui/Badge';
import { Input, Select, Textarea } from './ui/Input';
import { useLanguage } from '../context/LanguageContext';
import { getTaskAssigneeUid, isTaskOverdue } from '../lib/dateAndRelations';
import type { TaskItem, TaskPriority, TaskStatus } from '../types/campus';

export interface TaskUpdatePayload {
  status?: TaskStatus;
  priority?: TaskPriority;
  description?: string;
  dueDate?: string;
}

export interface TaskDetailModalProps {
  task: TaskItem | null;
  canManage?: boolean;
  canEditScoped?: boolean;
  currentUid?: string;
  onUpdateTask?: (taskId: string, updates: TaskUpdatePayload) => Promise<void>;
  onDeleteTask?: (taskId: string) => Promise<void>;
  onClose: () => void;
}

export function TaskDetailModal({
  task,
  canManage = false,
  canEditScoped = false,
  currentUid,
  onUpdateTask,
  onDeleteTask,
  onClose,
}: TaskDetailModalProps) {
  const { dict, fmt, translateStatus, translatePriority, formatShortDate } = useLanguage();
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (task) {
      setStatus(task.status);
      setPriority(task.priority);
      setDescription(task.description);
      setDueDate(task.dueDate);
      setConfirmDeleteOpen(false);
      setError(null);
    }
  }, [task]);

  useEffect(() => {
    if (!task) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmDeleteOpen && !saving) onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [task, onClose, confirmDeleteOpen, saving]);

  if (!task) return null;

  const isPic = Boolean(currentUid) && getTaskAssigneeUid(task) === currentUid;
  const isTerminalDone = task.status === 'done';
  const hasScopedWrite = canManage || canEditScoped;
  const canEditStatus = Boolean(onUpdateTask) && (hasScopedWrite || (!isTerminalDone && isPic));
  const canEditDetails = Boolean(onUpdateTask) && (hasScopedWrite || (!isTerminalDone && isPic));
  const canDelete = Boolean(onDeleteTask) && hasScopedWrite;

  const isOverdue = isTaskOverdue(task);

  const hasChanges =
    status !== task.status ||
    (canEditDetails && priority !== task.priority) ||
    (canEditDetails && description.trim() !== task.description.trim()) ||
    (canEditDetails && dueDate !== task.dueDate);

  const handleSave = async () => {
    if (!onUpdateTask || !hasChanges) return;
    if (canEditDetails && !dueDate) {
      setError(dict.tasks.validDueDateError);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const updates: TaskUpdatePayload = {};
      if (status !== task.status) updates.status = status;
      if (canEditDetails && priority !== task.priority) updates.priority = priority;
      if (canEditDetails && description.trim() !== task.description.trim()) {
        updates.description = description.trim();
      }
      if (canEditDetails && dueDate !== task.dueDate) updates.dueDate = dueDate;
      await onUpdateTask(task.id, updates);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : dict.tasks.saveError);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!onDeleteTask) return;
    setSaving(true);
    setError(null);
    try {
      await onDeleteTask(task.id);
      setConfirmDeleteOpen(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : dict.tasks.deleteError);
    } finally {
      setSaving(false);
    }
  };

  const contextLabel =
    task.contextType === 'event'
      ? dict.common.event
      : task.contextType === 'program'
      ? dict.common.program
      : dict.common.organization;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-detail-title"
    >
      <button
        type="button"
        aria-label={dict.common.close}
        onClick={onClose}
        className="absolute inset-0 bg-[#191720]/65 dark:bg-[#0b1020]/78 backdrop-blur-xs cursor-pointer"
      />

      <div className="relative z-10 w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-[22px] border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] dark:bg-[#131b30]/96 text-[var(--text-primary)] shadow-[var(--shadow-card)]">
        <div className="retro-checker-bar h-2 w-full" aria-hidden="true" />

        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-5">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <TaskStatusBadge status={task.status} />
              <PriorityBadge priority={task.priority} />
              {isOverdue ? (
                <Badge tone="pink" icon={<AlertCircle className="h-3 w-3" />}>
                  {dict.common.overdue}
                </Badge>
              ) : null}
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
            aria-label={dict.common.close}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-default)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 px-6 py-5">
          {canEditDetails ? (
            <Textarea
              label={dict.tasks.taskDescription}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={dict.tasks.addDetailsPlaceholder}
              className="min-h-[82px]"
            />
          ) : (
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {task.description || dict.tasks.noDescription}
            </p>
          )}

          <dl className="grid grid-cols-1 gap-4 border-y border-[var(--border-subtle)] py-4 sm:grid-cols-2">
            <div className="space-y-1">
              <dt className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--text-muted)]">
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                {dict.tasks.primaryPic}
              </dt>
              <dd className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] border border-[#25232b] bg-[#ffd447] font-mono text-[10px] font-bold text-[#25232b] dark:border-[#ffe44d]/65 dark:bg-[#ffe44d]/20 dark:text-[#ffef66]">
                  {task.picInitials}
                </span>
                <span>{task.picName}</span>
              </dd>
            </div>

            <div className="space-y-1">
              <dt className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--text-muted)]">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                {dict.common.dueDate}
              </dt>
              <dd
                className={`font-mono text-sm font-medium tabular-nums ${
                  isOverdue ? 'text-[var(--status-high-text)]' : 'text-[var(--text-primary)]'
                }`}
              >
                {formatShortDate(task.dueDate)}
              </dd>
            </div>

            <div className="space-y-1 sm:col-span-2">
              <dt className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--text-muted)]">
                <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                {fmt(dict.tasks.parentContext, { context: contextLabel })}
              </dt>
              <dd className="text-sm font-medium text-[var(--text-primary)]">
                {task.contextName}{' '}
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  · {task.divisionName}
                </span>
              </dd>
            </div>
          </dl>

          {canEditStatus ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  label={dict.common.status}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  options={[
                    { value: 'todo', label: translateStatus('todo') },
                    { value: 'in_progress', label: translateStatus('in_progress') },
                    { value: 'in_review', label: translateStatus('in_review') },
                    { value: 'done', label: translateStatus('done') },
                  ]}
                />
                <Select
                  label={dict.common.priority}
                  value={priority}
                  disabled={!canEditDetails}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  options={[
                    { value: 'low', label: translatePriority('low') },
                    { value: 'medium', label: translatePriority('medium') },
                    { value: 'high', label: translatePriority('high') },
                  ]}
                />
              </div>
              {canEditDetails ? (
                <Input
                  label={dict.tasks.updateDueDate}
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              {dict.tasks.doneLockedNote}
            </p>
          )}

          {error ? (
            <div
              role="alert"
              className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3.5 py-2 text-xs text-[var(--status-high-text)]"
            >
              {error}
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-6 py-4">
          <div>
            {canDelete ? (
              <Button variant="ghost" size="sm" disabled={saving} onClick={() => setConfirmDeleteOpen(true)}>
                <Trash2 className="h-3.5 w-3.5 text-[var(--status-high-text)]" />
                <span className="text-[var(--status-high-text)]">{dict.common.delete}</span>
              </Button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              {dict.common.close}
            </Button>
            {canEditStatus ? (
              <Button
                variant="primary"
                size="sm"
                disabled={saving || !hasChanges}
                onClick={() => void handleSave()}
              >
                {saving ? dict.common.saving : dict.common.saveChanges}
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={dict.tasks.deleteTaskTitle}
        description={fmt(dict.tasks.deleteTaskDesc, { title: task.title })}
        confirmLabel={dict.tasks.deleteTaskBtn}
        tone="danger"
        busy={saving}
        error={error}
        onConfirm={() => void handleDelete()}
        onCancel={() => {
          if (!saving) setConfirmDeleteOpen(false);
        }}
      />
    </div>
  );
}
