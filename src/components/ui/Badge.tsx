import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  Eye,
  Minus,
} from 'lucide-react';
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
  switch (status) {
    case 'todo':
      return (
        <Badge tone="neutral" icon={<Circle className="h-3 w-3" />}>
          To Do
        </Badge>
      );
    case 'in_progress':
      return (
        <Badge tone="yellow" icon={<Clock className="h-3 w-3" />}>
          In Progress
        </Badge>
      );
    case 'in_review':
      return (
        <Badge tone="violet" icon={<Eye className="h-3 w-3" />}>
          In Review
        </Badge>
      );
    case 'done':
      return (
        <Badge tone="mint" icon={<CheckCircle2 className="h-3 w-3" />}>
          Done
        </Badge>
      );
  }
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  switch (priority) {
    case 'high':
      return (
        <Badge tone="pink" icon={<AlertTriangle className="h-3 w-3" />}>
          High
        </Badge>
      );
    case 'medium':
      return (
        <Badge tone="yellow" icon={<ArrowRight className="h-3 w-3" />}>
          Medium
        </Badge>
      );
    case 'low':
      return (
        <Badge tone="neutral" icon={<Minus className="h-3 w-3" />}>
          Low
        </Badge>
      );
  }
}

export function ProgramStatusBadge({ status }: { status: ProgramStatus }) {
  switch (status) {
    case 'active':
      return (
        <Badge tone="violet" icon={<CheckCircle2 className="h-3 w-3" />}>
          Active
        </Badge>
      );
    case 'planning':
      return (
        <Badge tone="amber" icon={<Clock className="h-3 w-3" />}>
          Planning
        </Badge>
      );
    case 'completed':
      return (
        <Badge tone="mint" icon={<CheckCircle2 className="h-3 w-3" />}>
          Completed
        </Badge>
      );
  }
}

export function EventStatusBadge({ status }: { status: EventStatus }) {
  switch (status) {
    case 'preparation':
      return (
        <Badge tone="amber" icon={<Clock className="h-3 w-3" />}>
          In Preparation
        </Badge>
      );
    case 'upcoming':
      return (
        <Badge tone="blue" icon={<Circle className="h-3 w-3" />}>
          Upcoming
        </Badge>
      );
    case 'live':
      return (
        <Badge tone="pink" icon={<AlertTriangle className="h-3 w-3" />}>
          Ongoing
        </Badge>
      );
    case 'completed':
      return (
        <Badge tone="mint" icon={<CheckCircle2 className="h-3 w-3" />}>
          Completed
        </Badge>
      );
  }
}
