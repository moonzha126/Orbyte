import React from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  Eye,
  FileEdit,
  Minus,
  PauseCircle,
  RotateCcw,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import type { EventStatus, ProgramStatus, TaskPriority, TaskStatus } from '../../types/campus';

/**
 * Accessibility Rule (PRD Section 9):
 * Status must NEVER be communicated by color alone — every badge pairs an explicit icon + text label.
 */

export type BadgeTone = 'neutral' | 'violet' | 'yellow' | 'mint' | 'pink' | 'amber' | 'blue';

export interface BadgeProps {
  children: React.ReactNode;
  tone?: BadgeTone;
  icon?: React.ReactNode;
  className?: string;
}

const toneClasses: Record<BadgeTone, string> = {
  neutral:
    'bg-[var(--status-todo-bg)] text-[var(--status-todo-text)] border-[var(--status-todo-border)]',
  violet:
    'bg-[var(--status-review-bg)] text-[var(--status-review-text)] border-[var(--status-review-border)]',
  yellow:
    'bg-[var(--status-progress-bg)] text-[var(--status-progress-text)] border-[var(--status-progress-border)]',
  blue:
    'bg-[var(--status-progress-bg)] text-[var(--status-progress-text)] border-[var(--status-progress-border)]',
  amber:
    'bg-[var(--status-amber-bg)] text-[var(--status-amber-text)] border-[var(--status-amber-border)]',
  mint:
    'bg-[var(--status-done-bg)] text-[var(--status-done-text)] border-[var(--status-done-border)]',
  pink:
    'bg-[var(--status-high-bg)] text-[var(--status-high-text)] border-[var(--status-high-border)]',
};

export function Badge({ children, tone = 'neutral', icon, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full backdrop-blur-md border px-2.5 py-0.5 font-mono text-[11px] font-medium leading-4 whitespace-nowrap shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-none ${toneClasses[tone]} ${className}`}
    >
      {icon ? <span className="shrink-0" aria-hidden="true">{icon}</span> : null}
      <span>{children}</span>
    </span>
  );
}

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const { translateStatus } = useLanguage();
  switch (status) {
    case 'todo':
      return (
        <Badge tone="neutral" icon={<Circle className="h-3 w-3" />}>
          {translateStatus('todo')}
        </Badge>
      );
    case 'in_progress':
      return (
        <Badge tone="yellow" icon={<Clock className="h-3 w-3" />}>
          {translateStatus('in_progress')}
        </Badge>
      );
    case 'in_review':
      return (
        <Badge tone="violet" icon={<Eye className="h-3 w-3" />}>
          {translateStatus('in_review')}
        </Badge>
      );
    case 'revision_required':
      return (
        <Badge tone="pink" icon={<RotateCcw className="h-3 w-3" />}>
          {translateStatus('revision_required')}
        </Badge>
      );
    case 'done':
      return (
        <Badge tone="mint" icon={<CheckCircle2 className="h-3 w-3" />}>
          {translateStatus('done')}
        </Badge>
      );
  }
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const { translatePriority } = useLanguage();
  switch (priority) {
    case 'high':
      return (
        <Badge tone="pink" icon={<AlertTriangle className="h-3 w-3" />}>
          {translatePriority('high')}
        </Badge>
      );
    case 'medium':
      return (
        <Badge tone="yellow" icon={<ArrowRight className="h-3 w-3" />}>
          {translatePriority('medium')}
        </Badge>
      );
    case 'low':
      return (
        <Badge tone="neutral" icon={<Minus className="h-3 w-3" />}>
          {translatePriority('low')}
        </Badge>
      );
  }
}

export function ProgramStatusBadge({ status }: { status: ProgramStatus }) {
  const { translateStatus } = useLanguage();
  switch (status) {
    case 'draft':
      return (
        <Badge tone="neutral" icon={<FileEdit className="h-3 w-3" />}>
          {translateStatus('draft')}
        </Badge>
      );
    case 'submitted':
      return (
        <Badge tone="blue" icon={<Send className="h-3 w-3" />}>
          {translateStatus('submitted')}
        </Badge>
      );
    case 'approved':
      return (
        <Badge tone="mint" icon={<ShieldCheck className="h-3 w-3" />}>
          {translateStatus('approved')}
        </Badge>
      );
    case 'rejected':
      return (
        <Badge tone="pink" icon={<XCircle className="h-3 w-3" />}>
          {translateStatus('rejected')}
        </Badge>
      );
    case 'planning':
    case 'planned':
      return (
        <Badge tone="amber" icon={<Clock className="h-3 w-3" />}>
          {translateStatus('planned')}
        </Badge>
      );
    case 'active':
    case 'in_progress':
      return (
        <Badge tone="violet" icon={<Clock className="h-3 w-3" />}>
          {translateStatus('in_progress')}
        </Badge>
      );
    case 'at_risk':
      return (
        <Badge tone="pink" icon={<AlertTriangle className="h-3 w-3" />}>
          {translateStatus('at_risk')}
        </Badge>
      );
    case 'on_hold':
      return (
        <Badge tone="amber" icon={<PauseCircle className="h-3 w-3" />}>
          {translateStatus('on_hold')}
        </Badge>
      );
    case 'completed':
      return (
        <Badge tone="mint" icon={<CheckCircle2 className="h-3 w-3" />}>
          {translateStatus('completed')}
        </Badge>
      );
    case 'evaluated':
      return (
        <Badge tone="mint" icon={<ShieldCheck className="h-3 w-3" />}>
          {translateStatus('evaluated')}
        </Badge>
      );
    case 'archived':
      return (
        <Badge tone="neutral" icon={<Archive className="h-3 w-3" />}>
          {translateStatus('archived')}
        </Badge>
      );
  }
}

export function EventStatusBadge({ status }: { status: EventStatus }) {
  const { translateStatus } = useLanguage();
  switch (status) {
    case 'preparation':
      return (
        <Badge tone="amber" icon={<Clock className="h-3 w-3" />}>
          {translateStatus('preparation')}
        </Badge>
      );
    case 'upcoming':
      return (
        <Badge tone="blue" icon={<Circle className="h-3 w-3" />}>
          {translateStatus('upcoming')}
        </Badge>
      );
    case 'live':
      return (
        <Badge tone="pink" icon={<AlertTriangle className="h-3 w-3" />}>
          {translateStatus('live')}
        </Badge>
      );
    case 'completed':
      return (
        <Badge tone="mint" icon={<CheckCircle2 className="h-3 w-3" />}>
          {translateStatus('completed')}
        </Badge>
      );
  }
}
