/**
 * CampusOS TypeScript Domain Models
 * Mirrors initial conceptual entities from CampusOS Product Development Blueprint v1.0 (Section 10).
 * Note: Final ERD, foreign-key constraints, and RLS policies will be formalized in the backend phase.
 */

export type ThemePreference = 'light' | 'dark' | 'system';

export type NavRoute =
  | 'dashboard'
  | 'my-tasks'
  | 'programs'
  | 'events'
  | 'calendar'
  | 'documents'
  | 'announcements'
  | 'members'
  | 'settings'
  | 'profile';

/** Organization-level roles (PRD Section 3) */
export type OrganizationRole =
  | 'Organization Owner'
  | 'Vice Chair'
  | 'Secretary'
  | 'Treasurer'
  | 'Division Coordinator'
  | 'Organization Member';

/** Event-level roles — strictly separate from Organization Roles (PRD Section 3) */
export type EventRole =
  | 'Event Leader'
  | 'Event Division Coordinator'
  | 'Committee Member';

export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';
export type ProgramStatus = 'planning' | 'active' | 'completed';
export type EventStatus = 'upcoming' | 'preparation' | 'live' | 'completed';
export type TaskContextType = 'organization' | 'program' | 'event';

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  studentId: string;
  faculty: string;
  initials: string;
  roleSummary: string;
}

export interface Organization {
  id: string;
  name: string;
  shortName: string;
  type: string;
  period: string;
  description: string;
  currentUserRole: OrganizationRole;
  memberCount: number;
  divisionCount: number;
  accentTone: 'violet' | 'pink' | 'mint';
}

export interface Division {
  id: string;
  organizationId: string;
  name: string;
  coordinatorName: string;
  memberCount: number;
  completedTasks: number;
  totalTasks: number;
}

export interface Program {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  period: string;
  picName: string;
  status: ProgramStatus;
  linkedEventCount: number;
  completedTasks: number;
  totalTasks: number;
}

export interface EventDivision {
  id: string;
  name: string;
  coordinatorName: string;
  memberCount: number;
  completedTasks: number;
  totalTasks: number;
}

export interface EventMember {
  id: string;
  fullName: string;
  initials: string;
  eventRole: EventRole;
  orgRole: OrganizationRole;
  eventDivision: string;
}

export interface CampusEvent {
  id: string;
  organizationId: string;
  programId: string | null; // Nullable for standalone events (PRD Section 7)
  programName: string | null;
  name: string;
  description: string;
  date: string;
  endDate?: string;
  location: string;
  status: EventStatus;
  eventLeaderName: string;
  currentUserEventRole: EventRole | null; // Evaluated separately from org role
  committeeCount: number;
  completedTasks: number;
  totalTasks: number;
  eventDivisions: EventDivision[];
  committeeMembers: EventMember[];
}

export interface TaskItem {
  id: string;
  organizationId: string;
  title: string;
  description: string;
  picName: string; // Single primary PIC per MVP business rule (PRD Section 7)
  picInitials: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string;
  contextType: TaskContextType;
  contextName: string;
  divisionName: string;
  isAssignedToCurrentUser: boolean;
}

export interface DocumentItem {
  id: string;
  organizationId: string;
  title: string;
  category: 'Proposal' | 'Meeting Minutes' | 'Administrative Letter' | 'Guidelines' | 'Archive';
  contextType: 'organization' | 'event';
  contextName: string;
  uploadedBy: string;
  updatedAt: string;
  fileType: 'PDF' | 'DOCX' | 'XLSX' | 'PPTX';
  fileSize: string;
  visibility: 'All Members' | 'Coordinators & Core' | 'Committee Only';
}

export interface AnnouncementItem {
  id: string;
  organizationId: string;
  title: string;
  summary: string;
  authorName: string;
  authorRole: OrganizationRole;
  publishedAt: string;
  pinned?: boolean;
  audience: string;
}

export interface OrganizationMember {
  id: string;
  organizationId: string;
  fullName: string;
  initials: string;
  email: string;
  organizationRole: OrganizationRole;
  divisionName: string;
  activeEventRole?: string;
  joinedAt: string;
  status: 'Active' | 'Invited';
}
