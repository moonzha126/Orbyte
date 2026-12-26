import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FolderKanban,
  Link2,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { Button } from './ui/Button';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { Badge, PriorityBadge, TaskStatusBadge } from './ui/Badge';
import { Input, Select, Textarea } from './ui/Input';
import { useLanguage } from '../context/LanguageContext';
import { getTaskAssigneeUid, isTaskOverdue } from '../lib/dateAndRelations';
import type {
  OrganizationMember,
  ProgramMilestone,
  TaskAttachment,
  TaskItem,
  TaskPriority,
  TaskStatus,
} from '../types/campus';

export interface TaskUpdatePayload {
  status?: TaskStatus;
  priority?: TaskPriority;
  description?: string;
  startDate?: string;
  dueDate?: string;
  milestoneId?: string;
  attachments?: TaskAttachment[];
  submissionEvidence?: string;
  markSubmitted?: boolean;
  picUid?: string;
  picName?: string;
  picInitials?: string;
  reviewerUid?: string;
  reviewerName?: string;
  reviewFeedback?: string;
  markReviewed?: boolean;
}

export interface TaskDetailModalProps {
  task: TaskItem | null;
  canManage?: boolean;
  canEditScoped?: boolean;
  currentUid?: string;
  currentUserName?: string;
  members?: OrganizationMember[];
  milestones?: ProgramMilestone[];
  onUpdateTask?: (taskId: string, updates: TaskUpdatePayload) => Promise<void>;
  onDeleteTask?: (taskId: string) => Promise<void>;
  onClose: () => void;
}

export function TaskDetailModal({
  task,
  canManage = false,
  canEditScoped = false,
  currentUid,
  currentUserName,
  members = [],
  milestones = [],
  onUpdateTask,
  onDeleteTask,
  onClose,
}: TaskDetailModalProps) {
  const { dict, language, fmt, translateStatus, translatePriority, formatShortDate } = useLanguage();
  const isId = language === 'id';
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [assigneeUid, setAssigneeUid] = useState('');
  const [milestoneId, setMilestoneId] = useState('');
  const [submissionEvidence, setSubmissionEvidence] = useState('');
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [newAttLabel, setNewAttLabel] = useState('');
  const [newAttUrl, setNewAttUrl] = useState('');
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (task) {
      setStatus(task.status);
      setPriority(task.priority);
      setDescription(task.description);
      setStartDate(task.startDate ?? '');
      setDueDate(task.dueDate);
      setAssigneeUid(getTaskAssigneeUid(task));
      setMilestoneId(task.milestoneId ?? '');
      setSubmissionEvidence(task.submissionEvidence ?? '');
      setAttachments(task.attachments ? [...task.attachments] : []);
      setNewAttLabel('');
      setNewAttUrl('');
      setReviewFeedback(task.reviewFeedback ?? '');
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
  const canEditMeta = Boolean(onUpdateTask) && hasScopedWrite;
  const canEditSubmission = Boolean(onUpdateTask) && (hasScopedWrite || (!isTerminalDone && isPic));
  const canReview = Boolean(onUpdateTask) && hasScopedWrite;
  const canDelete = Boolean(onDeleteTask) && hasScopedWrite;

  const isOverdue = isTaskOverdue(task);

  const attachmentsChanged =
    JSON.stringify(attachments) !== JSON.stringify(task.attachments ?? []);
  const hasChanges =
    status !== task.status ||
    (canEditSubmission && description.trim() !== task.description.trim()) ||
    (canEditSubmission && submissionEvidence.trim() !== (task.submissionEvidence ?? '').trim()) ||
    (canEditSubmission && attachmentsChanged) ||
    (canEditMeta && priority !== task.priority) ||
    (canEditMeta && startDate !== (task.startDate ?? '')) ||
    (canEditMeta && dueDate !== task.dueDate) ||
    (canEditMeta && assigneeUid !== getTaskAssigneeUid(task)) ||
    (canEditMeta && milestoneId !== (task.milestoneId ?? '')) ||
    (canReview && reviewFeedback.trim() !== (task.reviewFeedback ?? '').trim());

  const statusOptions: { value: TaskStatus; label: string }[] = hasScopedWrite
    ? [
        { value: 'todo', label: translateStatus('todo') },
        { value: 'in_progress', label: translateStatus('in_progress') },
        { value: 'in_review', label: translateStatus('in_review') },
        { value: 'revision_required', label: translateStatus('revision_required') },
        { value: 'done', label: translateStatus('done') },
      ]
    : [
        { value: 'todo', label: translateStatus('todo') },
        { value: 'in_progress', label: translateStatus('in_progress') },
        { value: 'in_review', label: translateStatus('in_review') },
        ...(task.status === 'revision_required'
          ? [{ value: 'revision_required' as TaskStatus, label: translateStatus('revision_required') }]
          : []),
        ...(task.status === 'done'
          ? [{ value: 'done' as TaskStatus, label: translateStatus('done') }]
          : []),
      ];

  const handleAddAttachment = () => {
    const trimmedUrl = newAttUrl.trim();
    if (!trimmedUrl) return;
    if (!/^https?:\/\//i.test(trimmedUrl)) {
      setError(isId ? 'Tautan lampiran harus diawali https:// atau http://.' : 'Attachment URL must start with https:// or http://.');
      return;
    }
    if (attachments.length >= 10) {
      setError(isId ? 'Maksimal 10 lampiran per tugas.' : 'Maximum 10 attachments per task.');
      return;
    }
    setAttachments((prev) => [...prev, { label: newAttLabel.trim() || trimmedUrl, url: trimmedUrl }]);
    setNewAttLabel('');
    setNewAttUrl('');
    setError(null);
  };

  const persistUpdate = async (overrideUpdates?: TaskUpdatePayload) => {
    if (!onUpdateTask) return;
    if (canEditMeta && !dueDate && !overrideUpdates) {
      setError(dict.tasks.validDueDateError);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const updates: TaskUpdatePayload = overrideUpdates ? { ...overrideUpdates } : {};
      if (!overrideUpdates) {
        if (status !== task.status) updates.status = status;
        if (canEditSubmission && description.trim() !== task.description.trim()) {
          updates.description = description.trim();
        }
        if (canEditSubmission && submissionEvidence.trim() !== (task.submissionEvidence ?? '').trim()) {
          updates.submissionEvidence = submissionEvidence.trim();
          updates.markSubmitted = status === 'in_review' || Boolean(submissionEvidence.trim());
        }
        if (canEditSubmission && attachmentsChanged) {
          updates.attachments = attachments;
        }
        if (canEditMeta && priority !== task.priority) updates.priority = priority;
        if (canEditMeta && startDate !== (task.startDate ?? '')) updates.startDate = startDate;
        if (canEditMeta && dueDate !== task.dueDate) updates.dueDate = dueDate;
        if (canEditMeta && milestoneId !== (task.milestoneId ?? '')) updates.milestoneId = milestoneId;
        if (canEditMeta && assigneeUid && assigneeUid !== getTaskAssigneeUid(task)) {
          const picked = members.find((m) => m.id === assigneeUid);
          if (picked) {
            updates.picUid = picked.id;
            updates.picName = picked.fullName;
            updates.picInitials = picked.initials;
          }
        }
        if (canReview && reviewFeedback.trim() !== (task.reviewFeedback ?? '').trim()) {
          updates.reviewFeedback = reviewFeedback.trim();
          updates.reviewerUid = currentUid;
          updates.reviewerName = currentUserName || 'Reviewer';
          updates.markReviewed = true;
        }
      }
      await onUpdateTask(task.id, updates);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : dict.tasks.saveError);
    } finally {
      setSaving(false);
    }
  };

  const handleQuickReview = (nextStatus: 'done' | 'revision_required') => {
    if (nextStatus === 'revision_required' && !reviewFeedback.trim()) {
      setError(
        isId
          ? 'Tulis catatan revisi sebelum meminta perbaikan.'
          : 'Please enter review feedback before requesting a revision.',
      );
      return;
    }
    void persistUpdate({
      status: nextStatus,
      reviewFeedback: reviewFeedback.trim(),
      reviewerUid: currentUid,
      reviewerName: currentUserName || 'Reviewer',
      markReviewed: true,
    });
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

  const taskMilestone = milestones.find((m) => m.id === task.milestoneId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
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

      <div className="relative z-10 w-full max-w-2xl max-h-[90vh] sm:max-h-[92vh] overflow-y-auto rounded-[18px] sm:rounded-[22px] border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] dark:bg-[#131b30]/96 text-[var(--text-primary)] shadow-[var(--shadow-card)]">
        <div className="retro-checker-bar h-2 w-full" aria-hidden="true" />

        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-4 sm:px-6 sm:py-5">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <TaskStatusBadge status={task.status} />
              <PriorityBadge priority={task.priority} />
              {isOverdue ? (
                <Badge tone="pink" icon={<AlertCircle className="h-3 w-3" />}>
                  {dict.common.overdue}
                </Badge>
              ) : null}
              {taskMilestone ? (
                <Badge tone="violet">{taskMilestone.title}</Badge>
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

        <div className="space-y-4 sm:space-y-5 px-4 py-4 sm:px-6 sm:py-5">
          {canEditSubmission ? (
            <Textarea
              label={dict.tasks.taskDescription}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={dict.tasks.addDetailsPlaceholder}
              className="min-h-[78px]"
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
                {isId ? 'Jadwal' : 'Schedule'}
              </dt>
              <dd
                className={`font-mono text-sm font-medium tabular-nums ${
                  isOverdue ? 'text-[var(--status-high-text)]' : 'text-[var(--text-primary)]'
                }`}
              >
                {task.startDate ? `${formatShortDate(task.startDate)} → ` : ''}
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

          {/* Status & Meta Controls */}
          {canEditStatus ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  label={dict.common.status}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  options={statusOptions}
                />
                <Select
                  label={dict.common.priority}
                  value={priority}
                  disabled={!canEditMeta}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  options={[
                    { value: 'low', label: translatePriority('low') },
                    { value: 'medium', label: translatePriority('medium') },
                    { value: 'high', label: translatePriority('high') },
                  ]}
                />
              </div>

              {canEditMeta ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label={isId ? 'Tanggal Mulai' : 'Start Date'}
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                  <Input
                    label={dict.tasks.updateDueDate}
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                  {members.length > 0 ? (
                    <Select
                      label={isId ? 'Penanggung Jawab (PIC)' : 'Assignee / Owner'}
                      value={assigneeUid}
                      onChange={(e) => setAssigneeUid(e.target.value)}
                      options={members.map((m) => ({
                        value: m.id,
                        label: `${m.fullName} · ${m.divisionName}`,
                      }))}
                    />
                  ) : null}
                  {milestones.length > 0 ? (
                    <Select
                      label={isId ? 'Tautkan Milestone' : 'Linked Milestone'}
                      value={milestoneId}
                      onChange={(e) => setMilestoneId(e.target.value)}
                      options={[
                        { value: '', label: isId ? 'Tidak ditautkan' : 'None' },
                        ...milestones.map((m) => ({ value: m.id, label: m.title })),
                      ]}
                    />
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              {dict.tasks.doneLockedNote}
            </p>
          )}

          {/* Submission Evidence & Attachments */}
          <div className="space-y-3 rounded-[14px] border border-[var(--border-default)] bg-[var(--bg-muted)]/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                {isId ? 'Bukti Pengerjaan & Lampiran' : 'Submission Evidence & Attachments'}
              </span>
              {task.submittedAt ? (
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                  {isId ? 'Diajukan' : 'Submitted'}: {formatShortDate(task.submittedAt.slice(0, 10))}
                </span>
              ) : null}
            </div>

            {canEditSubmission ? (
              <Textarea
                label={isId ? 'Catatan / Tautan Bukti Pengumpulan' : 'Submission Note / Evidence URL'}
                value={submissionEvidence}
                onChange={(e) => setSubmissionEvidence(e.target.value)}
                placeholder={
                  isId
                    ? 'Tempel tautan hasil kerja (Google Drive, Figma, GitHub) atau ringkasan penyelesaian...'
                    : 'Paste deliverable link (Drive, Figma, GitHub) or completion summary...'
                }
                className="min-h-[68px]"
              />
            ) : (
              <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap">
                {task.submissionEvidence || (isId ? 'Belum ada bukti pengumpulan.' : 'No submission evidence yet.')}
              </p>
            )}

            {attachments.length > 0 ? (
              <ul className="space-y-1.5">
                {attachments.map((att, idx) => (
                  <li
                    key={`${att.url}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
                  >
                    <a
                      href={att.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[var(--brand-primary)] dark:text-[#ffd84d] hover:underline truncate"
                    >
                      <Link2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{att.label || att.url}</span>
                      <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
                    </a>
                    {canEditSubmission ? (
                      <button
                        type="button"
                        onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-[var(--text-muted)] hover:text-[var(--status-high-text)] cursor-pointer"
                        aria-label={isId ? 'Hapus lampiran' : 'Remove attachment'}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}

            {canEditSubmission ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end">
                <Input
                  label={isId ? 'Label Lampiran' : 'Attachment Label'}
                  value={newAttLabel}
                  onChange={(e) => setNewAttLabel(e.target.value)}
                  placeholder={isId ? 'mis. Desain Poster Final' : 'e.g. Final Poster'}
                />
                <Input
                  label={isId ? 'URL Lampiran (https://)' : 'Attachment URL (https://)'}
                  value={newAttUrl}
                  onChange={(e) => setNewAttUrl(e.target.value)}
                  placeholder="https://..."
                />
                <Button variant="secondary" size="sm" type="button" onClick={handleAddAttachment}>
                  <Plus className="h-3.5 w-3.5" />
                  {isId ? 'Tambah' : 'Add'}
                </Button>
              </div>
            ) : null}

            {!hasScopedWrite && isPic && !isTerminalDone && status !== 'in_review' ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={() =>
                  void persistUpdate({
                    status: 'in_review',
                    submissionEvidence: submissionEvidence.trim(),
                    attachments,
                    markSubmitted: true,
                  })
                }
              >
                <Send className="h-3.5 w-3.5" />
                {isId ? 'Ajukan untuk Tinjauan' : 'Submit for Review'}
              </Button>
            ) : null}
          </div>

          {/* Review Feedback Section */}
          {(canReview || task.reviewFeedback) ? (
            <div className="space-y-3 rounded-[14px] border border-[var(--status-review-border)] bg-[var(--status-review-bg)]/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--status-review-text)]">
                  {isId ? 'Tinjauan & Umpan Balik' : 'Review & Feedback'}
                </span>
                {task.reviewerName ? (
                  <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                    {task.reviewerName}
                    {task.reviewedAt ? ` · ${formatShortDate(task.reviewedAt.slice(0, 10))}` : ''}
                  </span>
                ) : null}
              </div>

              {canReview ? (
                <>
                  <Textarea
                    value={reviewFeedback}
                    onChange={(e) => setReviewFeedback(e.target.value)}
                    placeholder={
                      isId
                        ? 'Tulis umpan balik persetujuan atau detail revisi yang diperlukan...'
                        : 'Write approval feedback or specific revision instructions...'
                    }
                    className="min-h-[64px]"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={saving}
                      onClick={() => handleQuickReview('done')}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {isId ? 'Setujui (Selesai)' : 'Approve (Completed)'}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={saving}
                      onClick={() => handleQuickReview('revision_required')}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {isId ? 'Minta Revisi' : 'Request Revision'}
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap">
                  {task.reviewFeedback}
                </p>
              )}
            </div>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="rounded-[8px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-3.5 py-2 text-xs text-[var(--status-high-text)]"
            >
              {error}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-4 py-3.5 sm:px-6 sm:py-4">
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
                onClick={() => void persistUpdate()}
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
