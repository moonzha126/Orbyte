/**
 * CampusOS TypeScript Domain Models
 * Backed by Firebase Firestore + Authenticated Express File Vault.
 */

export type ThemePreference = 'light' | 'dark' | 'system';

export type NavRoute =
  | 'dashboard'
  | 'divisions'
  | 'my-tasks'
  | 'programs'
  | 'events'
  | 'calendar'
  | 'documents'
  | 'meetings'
  | 'announcements'
  | 'members'
  | 'settings'
  | 'profile';

/** Organization-level roles */
export type OrganizationRole =
  | 'Organization Owner'
  | 'Vice Chair'
  | 'Secretary'
  | 'Treasurer'
  | 'Division Coordinator'
  | 'Organization Member';

/** Division-level roles */
export type DivisionRole = 'Division Coordinator' | 'Division Member';

export type AccentTone = 'violet' | 'pink' | 'mint' | 'yellow';

/** Event-level roles — strictly separate from Organization Roles */
export type EventRole =
  | 'Event Leader'
  | 'Event Division Coordinator'
  | 'Committee Member';

export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';
export type ProgramStatus = 'planning' | 'active' | 'completed';
export type EventStatus = 'upcoming' | 'preparation' | 'live' | 'completed';
export type TaskContextType = 'organization' | 'program' | 'event';
export type DocumentCategory =
  | 'Proposal'
  | 'Meeting Minutes'
  | 'Administrative Letter'
  | 'Guidelines'
  | 'Event Asset'
  | 'Archive';
export type DocumentVisibility =
  | 'All Members'
  | 'Coordinators & Core'
  | 'Committee Only';

export const CORE_OFFICER_ROLES: OrganizationRole[] = [
  'Organization Owner',
  'Vice Chair',
  'Secretary',
  'Treasurer',
];

export const MANAGER_ROLES: OrganizationRole[] = [
  'Organization Owner',
  'Vice Chair',
  'Secretary',
  'Treasurer',
];

export function isCoreOfficerRole(role: OrganizationRole | undefined | null): boolean {
  return Boolean(role && CORE_OFFICER_ROLES.includes(role));
}

export function isOrgOwnerRole(role: OrganizationRole | undefined | null): boolean {
  return role === 'Organization Owner';
}

export function isManagerRole(role: OrganizationRole | undefined | null): boolean {
  return isCoreOfficerRole(role);
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  studentId: string;
  faculty: string;
  initials: string;
  photoURL?: string;
  roleSummary: string;
}

export interface UserMembership {
  orgId: string;
  orgName: string;
  shortName: string;
  role: OrganizationRole;
  period: string;
  accentTone: 'violet' | 'pink' | 'mint';
  joinedAt: string;
}

export interface Organization {
  id: string;
  name: string;
  shortName: string;
  type: string;
  period: string;
  description: string;
  ownerUid: string;
  inviteCode: string;
  contactEmail?: string;
  currentUserRole: OrganizationRole;
  memberCount: number;
  divisionCount: number;
  accentTone: 'violet' | 'pink' | 'mint';
}

export interface Division {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  coordinatorUid?: string;
  coordinatorName: string;
  accentTone: AccentTone;
  memberCount: number;
  completedTasks: number;
  totalTasks: number;
  archivedAt?: string;
  createdBy: string;
  isCurrentUserMember: boolean;
  currentUserDivisionRole: DivisionRole | null;
}

export interface DivisionMember {
  uid: string;
  organizationId: string;
  divisionId: string;
  fullName: string;
  initials: string;
  divisionRole: DivisionRole;
  joinedAt: string;
}

export interface DivisionNote {
  id: string;
  organizationId: string;
  divisionId: string;
  title: string;
  content: string;
  resourceUrl?: string;
  pinned: boolean;
  authorUid: string;
  authorName: string;
  authorInitials: string;
  authorRole: string;
  createdAt: string;
  updatedAt: string;
}

export interface DivisionPrivateConfig {
  divisionId: string;
  organizationId: string;
  joinCode: string;
  active: boolean;
  updatedBy: string;
}

export interface Program {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  period: string;
  picUid?: string;
  picName: string;
  divisionId?: string;
  kpiTarget?: number;
  kpiCurrent?: number;
  archivedAt?: string;
  status: ProgramStatus;
  createdBy: string;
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

export interface EventCommitteeMember {
  uid: string;
  organizationId: string;
  eventId: string;
  divisionId: string;
  divisionName: string;
  fullName: string;
  initials: string;
  eventRole: EventRole;
  joinedAt: string;
}

export interface CampusEvent {
  id: string;
  organizationId: string;
  programId: string | null;
  programName: string | null;
  name: string;
  description: string;
  date: string;
  endDate?: string;
  location: string;
  status: EventStatus;
  eventLeaderName: string;
  eventLeaderUid: string;
  currentUserEventRole: EventRole | null;
  currentUserCommitteeDivisionId?: string | null;
  currentUserCommitteeDivisionName?: string | null;
  committeeCount: number;
  completedTasks: number;
  totalTasks: number;
  archivedAt?: string;
  createdBy: string;
  eventDivisions: EventDivision[];
  committeeMembers: EventMember[];
}

export interface TaskItem {
  id: string;
  organizationId: string;
  title: string;
  description: string;
  picUid: string;
  picName: string;
  picInitials: string;
  assigneeUid?: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string;
  contextType: TaskContextType;
  contextName: string;
  divisionName: string;
  divisionId?: string;
  programId?: string;
  eventId?: string;
  createdBy: string;
  isAssignedToCurrentUser: boolean;
}

export interface DocumentItem {
  id: string;
  organizationId: string;
  title: string;
  description?: string;
  folder: string;
  category: DocumentCategory;
  contextType: TaskContextType;
  contextName: string;
  divisionId?: string;
  programId?: string;
  eventId?: string;
  fileId: string;
  originalName: string;
  mimeType: string;
  fileType: string;
  sizeBytes: number;
  fileSize: string;
  uploadedByUid: string;
  uploadedBy: string;
  updatedByUid?: string;
  version?: number;
  archivedAt?: string;
  updatedAt: string;
  visibility: DocumentVisibility;
}

export interface AnnouncementItem {
  id: string;
  organizationId: string;
  title: string;
  summary: string;
  authorUid: string;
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

export interface OrganizationBundle {
  organization: Organization;
  divisions: Division[];
  programs: Program[];
  events: CampusEvent[];
  tasks: TaskItem[];
  documents: DocumentItem[];
  announcements: AnnouncementItem[];
  members: OrganizationMember[];
}

// ==================== AI Meeting Intelligence Types ====================

export type MeetingCategory =
  | 'Org Meeting'
  | 'Division Sync'
  | 'Event Committee'
  | 'Class / Lecture'
  | 'Workshop'
  | 'Other';

export type MeetingLanguage = 'id' | 'en' | 'mixed';

export type MeetingVisibility =
  | 'All Members'
  | 'Coordinators & Core'
  | 'Private (Host Only)';

export type MeetingMediaKind = 'audio' | 'video' | 'none';

export type MeetingStatus =
  | 'draft'
  | 'uploading'
  | 'transcribing'
  | 'summarizing'
  | 'ready'
  | 'error';

export type InfographicFormat =
  | 'mind_map'
  | 'key_points'
  | 'flow_diagram'
  | 'timeline'
  | 'decision_tree'
  | 'stats';

export interface TranscriptSegment {
  id: string;
  timestamp: string;
  speaker: string;
  text: string;
}

export interface MeetingTopic {
  topic: string;
  detail: string;
}

export interface MeetingActionItem {
  task: string;
  pic: string;
  deadline: string;
}

export interface MeetingNumericalHighlight {
  label: string;
  value: number;
  unit: string;
  context: string;
}

export interface MeetingSummary {
  executiveSummary: string;
  keyPoints: string[];
  importantTopics: MeetingTopic[];
  decisions: string[];
  actionItems: MeetingActionItem[];
  importantQuestions: string[];
  followUpRecommendations: string[];
  numericalHighlights: MeetingNumericalHighlight[];
}

export interface InfographicItem {
  label: string;
  detail: string;
  tag: string;
  children: string[];
}

export interface InfographicStat {
  label: string;
  value: number;
  unit: string;
}

export interface MeetingInfographic {
  format: InfographicFormat;
  title: string;
  subtitle: string;
  centerLabel: string;
  items: InfographicItem[];
  stats: InfographicStat[];
}

export interface MeetingRecord {
  id: string;
  organizationId: string;
  title: string;
  category: MeetingCategory;
  meetingDate: string;
  language: MeetingLanguage;
  visibility: MeetingVisibility;
  consentConfirmed: boolean;
  consentConfirmedAt?: string;
  participantsNote?: string;
  linkedProgramId?: string;
  linkedProgramName?: string;
  linkedEventId?: string;
  linkedEventName?: string;
  mediaFileId?: string;
  mediaName?: string;
  mediaMimeType?: string;
  mediaKind: MeetingMediaKind;
  mediaSizeBytes: number;
  durationSeconds: number;
  status: MeetingStatus;
  statusMessage?: string;
  transcriptionModel?: string;
  summaryModel?: string;
  transcriptSegments: TranscriptSegment[];
  transcriptEdited: boolean;
  summary?: MeetingSummary;
  infographic?: MeetingInfographic;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface MeetingAiStatus {
  aiConfigured: boolean;
  maxUploadMb: number;
  maxInlineTranscribeMb: number;
  transcriptionModel: string;
  videoTranscriptionModel: string;
  summaryModel: string;
}

// ==================== Real-Time Organization Notifications ====================

export type NotificationCategory =
  | 'organization'
  | 'program'
  | 'event'
  | 'task'
  | 'division'
  | 'announcement'
  | 'meeting'
  | 'member';

export type NotificationAction =
  | 'created'
  | 'updated'
  | 'deleted'
  | 'status_changed'
  | 'joined'
  | 'left';

export type NotificationAudienceScope =
  | 'org'
  | 'core'
  | 'division'
  | 'event'
  | 'direct';

export interface OrgNotification {
  id: string;
  organizationId: string;
  category: NotificationCategory;
  action: NotificationAction;
  title: string;
  detail?: string;
  targetRoute: Exclude<NavRoute, 'profile'>;
  targetId?: string;
  audienceScope: NotificationAudienceScope;
  targetDivisionId?: string;
  targetEventId?: string;
  targetUids?: string[];
  actorUid: string;
  actorName: string;
  actorRole: string;
  createdAt: string;
}

export interface NotificationReadState {
  uid: string;
  orgId: string;
  lastReadAt: string | null;
  readIds: string[];
  updatedAt: string;
}

