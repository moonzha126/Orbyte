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

export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'revision_required' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';
export type ProgramStatus =
  | 'planning'
  | 'active'
  | 'completed'
  | 'draft'
  | 'submitted'
  | 'approved'
  | 'rejected'
  | 'planned'
  | 'in_progress'
  | 'at_risk'
  | 'on_hold'
  | 'evaluated'
  | 'archived';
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
  | 'Division'
  | 'Committee Only'
  | 'Private';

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
  background?: string;
  period: string;
  startDate?: string;
  endDate?: string;
  picUid?: string;
  picName: string;
  divisionId?: string;
  // Planning fields
  objectives?: string;
  targetBeneficiaries?: string;
  expectedOutput?: string;
  expectedOutcome?: string;
  successIndicators?: string;
  baselineSummary?: string;
  targetSummary?: string;
  measurementMethods?: string;
  estimatedBudget?: number;
  realizedBudget?: number;
  risksAndMitigation?: string;
  // Approval / lifecycle metadata
  rejectionReason?: string;
  submittedAt?: string;
  approvedByUid?: string;
  approvedAt?: string;
  // Legacy KPI counters preserved for dual-read backward compatibility
  kpiTarget?: number;
  kpiCurrent?: number;
  archivedAt?: string;
  updatedAt?: string;
  status: ProgramStatus;
  createdBy: string;
  linkedEventCount: number;
  completedTasks: number;
  totalTasks: number;
}

export interface ProgramTeamMember {
  uid: string;
  programId: string;
  organizationId: string;
  fullName: string;
  initials: string;
  role: string;
  responsibility: string;
  assignedByUid: string;
  joinedAt: string;
  updatedAt: string;
}

export type MilestoneStatus = 'not_started' | 'in_progress' | 'completed' | 'at_risk';

export interface ProgramMilestone {
  id: string;
  programId: string;
  organizationId: string;
  title: string;
  description: string;
  targetDate: string;
  ownerUid?: string;
  ownerName: string;
  criteria: string;
  taskIds: string[];
  weight: number;
  status: MilestoneStatus;
  completedAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type KpiCategory = 'output' | 'outcome' | 'impact';
export type KpiType = 'quantitative' | 'qualitative';

export interface ProgramKpi {
  id: string;
  programId: string;
  organizationId: string;
  name: string;
  category: KpiCategory;
  kpiType: KpiType;
  baseline?: number;
  target?: number;
  actual?: number;
  unit?: string;
  qualitativeTarget?: string;
  qualitativeActual?: string;
  measurementMethod: string;
  evidence: string;
  ownerUid?: string;
  ownerName: string;
  reportingDate: string;
  updatedByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProgramStatusHistoryEntry {
  id: string;
  programId: string;
  organizationId: string;
  fromStatus: string;
  toStatus: string;
  reason?: string;
  actorUid: string;
  actorName: string;
  createdAt: string;
}

export type BudgetItemStatus = 'planned' | 'approved' | 'spent';

export interface ProgramBudgetItem {
  id: string;
  programId: string;
  organizationId: string;
  title: string;
  category: string;
  plannedAmount: number;
  realizedAmount: number;
  status: BudgetItemStatus;
  note: string;
  updatedByUid: string;
  createdAt: string;
  updatedAt: string;
}

export type EvaluationStatus = 'draft' | 'submitted' | 'finalized';

export interface ProgramEvaluation {
  programId: string;
  organizationId: string;
  objectiveAchievement: string;
  outputAchievement: string;
  outcomeAssessment: string;
  budgetPlanned: number;
  budgetRealized: number;
  timelinePerformance: string;
  obstacles: string;
  lessonsLearned: string;
  recommendations: string;
  status: EvaluationStatus;
  reviewNote?: string;
  submittedByUid?: string;
  submittedByName?: string;
  submittedAt?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  updatedAt: string;
}

export interface ProgramWorkspaceBundle {
  team: ProgramTeamMember[];
  milestones: ProgramMilestone[];
  kpis: ProgramKpi[];
  statusHistory: ProgramStatusHistoryEntry[];
  budgetItems: ProgramBudgetItem[];
  evaluation: ProgramEvaluation | null;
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

export interface TaskAttachment {
  label: string;
  url: string;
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
  startDate?: string;
  dueDate: string;
  contextType: TaskContextType;
  contextName: string;
  divisionName: string;
  divisionId?: string;
  programId?: string;
  eventId?: string;
  milestoneId?: string;
  attachments?: TaskAttachment[];
  submissionEvidence?: string;
  submittedAt?: string;
  reviewerUid?: string;
  reviewerName?: string;
  reviewFeedback?: string;
  reviewedAt?: string;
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
  status: 'Active' | 'Inactive' | 'Invited';
}

export type RoleHistoryScope =
  | 'organization'
  | 'division'
  | 'program'
  | 'event'
  | 'membership_status'
  | 'ownership';

export interface RoleHistoryEntry {
  id: string;
  organizationId: string;
  targetUid: string;
  targetName: string;
  scope: RoleHistoryScope;
  scopeId?: string;
  scopeName?: string;
  previousRole: string;
  newRole: string;
  note?: string;
  actorUid: string;
  actorName: string;
  createdAt: string;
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
  roleHistory?: RoleHistoryEntry[];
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

