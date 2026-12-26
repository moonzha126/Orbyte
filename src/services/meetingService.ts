import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import { getLocalDateIso } from '../lib/dateAndRelations';
import {
  isCoreOfficerRole,
  type InfographicFormat,
  type MeetingAiStatus,
  type MeetingCategory,
  type MeetingInfographic,
  type MeetingLanguage,
  type MeetingMediaKind,
  type MeetingRecord,
  type MeetingStatus,
  type MeetingSummary,
  type MeetingVisibility,
  type OrganizationRole,
  type TranscriptSegment,
} from '../types/campus';

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function assertSafeId(value: string, label: string): void {
  if (!SAFE_ID_RE.test(value)) {
    throw new Error(`Invalid ${label}.`);
  }
}

function makeMeetingId(): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `mtg-${random}`;
}

function tsToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string' && value.length > 0) return value;
  return new Date().toISOString();
}

function mapMeetingDoc(raw: Record<string, unknown>, fallbackOrgId: string): MeetingRecord {
  const segmentsRaw = Array.isArray(raw.transcriptSegments) ? raw.transcriptSegments : [];
  const transcriptSegments: TranscriptSegment[] = segmentsRaw
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((s, idx) => ({
      id: typeof s.id === 'string' && s.id ? s.id : `seg-${idx + 1}`,
      timestamp: typeof s.timestamp === 'string' ? s.timestamp : '00:00',
      speaker: typeof s.speaker === 'string' ? s.speaker : 'Speaker',
      text: typeof s.text === 'string' ? s.text : '',
    }));

  return {
    id: String(raw.id || ''),
    organizationId: String(raw.organizationId || fallbackOrgId),
    title: String(raw.title || 'Untitled Meeting'),
    category: (raw.category as MeetingCategory) || 'Org Meeting',
    meetingDate: String(raw.meetingDate || getLocalDateIso()),
    language: (raw.language as MeetingLanguage) || 'id',
    visibility: (raw.visibility as MeetingVisibility) || 'All Members',
    consentConfirmed: Boolean(raw.consentConfirmed),
    consentConfirmedAt: typeof raw.consentConfirmedAt === 'string' ? raw.consentConfirmedAt : undefined,
    participantsNote: typeof raw.participantsNote === 'string' ? raw.participantsNote : undefined,
    linkedProgramId: typeof raw.linkedProgramId === 'string' && raw.linkedProgramId ? raw.linkedProgramId : undefined,
    linkedProgramName: typeof raw.linkedProgramName === 'string' && raw.linkedProgramName ? raw.linkedProgramName : undefined,
    linkedEventId: typeof raw.linkedEventId === 'string' && raw.linkedEventId ? raw.linkedEventId : undefined,
    linkedEventName: typeof raw.linkedEventName === 'string' && raw.linkedEventName ? raw.linkedEventName : undefined,
    mediaFileId: typeof raw.mediaFileId === 'string' && raw.mediaFileId ? raw.mediaFileId : undefined,
    mediaName: typeof raw.mediaName === 'string' && raw.mediaName ? raw.mediaName : undefined,
    mediaMimeType: typeof raw.mediaMimeType === 'string' && raw.mediaMimeType ? raw.mediaMimeType : undefined,
    mediaKind: (raw.mediaKind as MeetingMediaKind) || 'none',
    mediaSizeBytes: typeof raw.mediaSizeBytes === 'number' ? raw.mediaSizeBytes : 0,
    durationSeconds: typeof raw.durationSeconds === 'number' ? raw.durationSeconds : 0,
    status: (raw.status as MeetingStatus) || 'draft',
    statusMessage: typeof raw.statusMessage === 'string' ? raw.statusMessage : undefined,
    transcriptionModel: typeof raw.transcriptionModel === 'string' ? raw.transcriptionModel : undefined,
    summaryModel: typeof raw.summaryModel === 'string' ? raw.summaryModel : undefined,
    transcriptSegments,
    transcriptEdited: Boolean(raw.transcriptEdited),
    summary: raw.summary && typeof raw.summary === 'object' ? (raw.summary as MeetingSummary) : undefined,
    infographic:
      raw.infographic && typeof raw.infographic === 'object'
        ? (raw.infographic as MeetingInfographic)
        : undefined,
    createdBy: String(raw.createdBy || ''),
    createdByName: String(raw.createdByName || 'Member'),
    createdAt: tsToIso(raw.createdAt),
    updatedAt: tsToIso(raw.updatedAt),
  };
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export async function listMeetings(
  orgId: string,
  currentUid: string,
  role: OrganizationRole,
): Promise<MeetingRecord[]> {
  assertSafeId(orgId, 'organization ID');
  const colRef = collection(db, 'organizations', orgId, 'meetings');
  const path = `organizations/${orgId}/meetings`;

  try {
    const byId = new Map<string, MeetingRecord>();

    // Match Firestore security rules allow-list constraints for EVERY role so Private (Host Only)
    // meetings are never queried unscoped and never trigger permission-denied.
    const queries = [
      getDocs(query(colRef, where('visibility', '==', 'All Members'))),
      getDocs(query(colRef, where('createdBy', '==', currentUid))),
    ];
    if (isCoreOfficerRole(role)) {
      queries.push(getDocs(query(colRef, where('visibility', '==', 'Coordinators & Core'))));
    }
    const snaps = await Promise.all(queries);
    for (const snap of snaps) {
      snap.forEach((d) => {
        const rec = mapMeetingDoc(d.data() as Record<string, unknown>, orgId);
        if (rec.id) byId.set(rec.id, rec);
      });
    }

    return Array.from(byId.values()).sort((a, b) => {
      const dateCmp = b.meetingDate.localeCompare(a.meetingDate);
      if (dateCmp !== 0) return dateCmp;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export interface CreateMeetingInput {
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
  transcriptSegments?: TranscriptSegment[];
  createdBy: string;
  createdByName: string;
}

export async function createMeetingRecord(input: CreateMeetingInput): Promise<MeetingRecord> {
  assertSafeId(input.organizationId, 'organization ID');
  const id = makeMeetingId();
  const ref = doc(db, 'organizations', input.organizationId, 'meetings', id);
  const path = `organizations/${input.organizationId}/meetings/${id}`;

  const payload = stripUndefined({
    id,
    organizationId: input.organizationId,
    title: input.title.trim().slice(0, 160),
    category: input.category,
    meetingDate: input.meetingDate.trim().slice(0, 20),
    language: input.language,
    visibility: input.visibility,
    consentConfirmed: Boolean(input.consentConfirmed),
    consentConfirmedAt: input.consentConfirmedAt?.slice(0, 40),
    participantsNote: input.participantsNote?.trim().slice(0, 300) || undefined,
    linkedProgramId: input.linkedProgramId?.trim().slice(0, 128) || undefined,
    linkedProgramName: input.linkedProgramName?.trim().slice(0, 140) || undefined,
    linkedEventId: input.linkedEventId?.trim().slice(0, 128) || undefined,
    linkedEventName: input.linkedEventName?.trim().slice(0, 140) || undefined,
    mediaFileId: input.mediaFileId?.trim().slice(0, 128) || undefined,
    mediaName: input.mediaName?.trim().slice(0, 240) || undefined,
    mediaMimeType: input.mediaMimeType?.trim().slice(0, 120) || undefined,
    mediaKind: input.mediaKind,
    mediaSizeBytes: Math.max(0, Math.round(input.mediaSizeBytes || 0)),
    durationSeconds: Math.max(0, Math.round(input.durationSeconds || 0)),
    status: input.status,
    statusMessage: input.statusMessage?.trim().slice(0, 500) || undefined,
    transcriptSegments: (input.transcriptSegments || []).slice(0, 300),
    transcriptEdited: false,
    createdBy: input.createdBy,
    createdByName: input.createdByName.trim().slice(0, 120) || 'Member',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  const nowIso = new Date().toISOString();
  return mapMeetingDoc({ ...payload, createdAt: nowIso, updatedAt: nowIso }, input.organizationId);
}

export async function updateMeetingRecord(
  orgId: string,
  meetingId: string,
  patch: Partial<
    Pick<
      MeetingRecord,
      | 'title'
      | 'category'
      | 'meetingDate'
      | 'language'
      | 'visibility'
      | 'consentConfirmed'
      | 'consentConfirmedAt'
      | 'participantsNote'
      | 'linkedProgramId'
      | 'linkedProgramName'
      | 'linkedEventId'
      | 'linkedEventName'
      | 'mediaFileId'
      | 'mediaName'
      | 'mediaMimeType'
      | 'mediaKind'
      | 'mediaSizeBytes'
      | 'durationSeconds'
      | 'status'
      | 'statusMessage'
      | 'transcriptionModel'
      | 'summaryModel'
      | 'transcriptSegments'
      | 'transcriptEdited'
      | 'summary'
      | 'infographic'
    >
  >,
): Promise<void> {
  assertSafeId(orgId, 'organization ID');
  assertSafeId(meetingId, 'meeting ID');
  const ref = doc(db, 'organizations', orgId, 'meetings', meetingId);
  const path = `organizations/${orgId}/meetings/${meetingId}`;

  const cleanPatch = stripUndefined({
    ...patch,
    title: patch.title !== undefined ? patch.title.trim().slice(0, 160) : undefined,
    statusMessage: patch.statusMessage !== undefined ? patch.statusMessage.trim().slice(0, 500) : undefined,
    transcriptSegments: patch.transcriptSegments ? patch.transcriptSegments.slice(0, 300) : undefined,
    updatedAt: serverTimestamp(),
  });

  try {
    await updateDoc(ref, cleanPatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMeetingRecord(
  orgId: string,
  meetingId: string,
  mediaFileId?: string,
  idToken?: string | null,
): Promise<void> {
  assertSafeId(orgId, 'organization ID');
  assertSafeId(meetingId, 'meeting ID');
  const ref = doc(db, 'organizations', orgId, 'meetings', meetingId);
  const path = `organizations/${orgId}/meetings/${meetingId}`;

  try {
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }

  if (mediaFileId && idToken) {
    try {
      await fetch(
        `/api/meetings/media/${encodeURIComponent(mediaFileId)}?orgId=${encodeURIComponent(orgId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${idToken}` },
        },
      );
    } catch {
      // Best-effort cleanup of stored media after Firestore doc deletion.
    }
  }
}

// ==================== Authenticated Backend API Calls ====================

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}.`);
  }
  return data;
}

export async function fetchMeetingAiStatus(idToken: string): Promise<MeetingAiStatus> {
  const res = await fetch('/api/meetings/status', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  return parseJsonResponse<MeetingAiStatus>(res);
}

export interface UploadedMeetingMedia {
  fileId: string;
  originalName: string;
  mimeType: string;
  mediaKind: 'audio' | 'video';
  sizeBytes: number;
  fileSize: string;
  inlineAiSupported: boolean;
}

export async function uploadMeetingMedia(
  orgId: string,
  file: File,
  idToken: string,
): Promise<UploadedMeetingMedia> {
  const formData = new FormData();
  formData.append('orgId', orgId);
  formData.append('file', file, file.name);

  const res = await fetch('/api/meetings/media/upload', {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken}` },
    body: formData,
  });
  return parseJsonResponse<UploadedMeetingMedia>(res);
}

export async function bindMeetingMedia(
  orgId: string,
  fileId: string,
  meetingId: string,
  idToken: string,
): Promise<void> {
  const res = await fetch(`/api/meetings/media/${encodeURIComponent(fileId)}/bind`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ orgId, meetingId }),
  });
  await parseJsonResponse<{ ok: boolean }>(res);
}

export async function fetchMeetingMediaBlobUrl(
  orgId: string,
  fileId: string,
  idToken: string,
  meetingId?: string,
): Promise<string> {
  const qs = new URLSearchParams({ orgId });
  if (meetingId) qs.set('meetingId', meetingId);
  const res = await fetch(`/api/meetings/media/${encodeURIComponent(fileId)}?${qs.toString()}`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!res.ok) {
    const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errPayload.error || 'Could not load recording playback.');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function requestMeetingTranscription(
  params: {
    orgId: string;
    meetingId?: string;
    fileId: string;
    language: MeetingLanguage;
    title: string;
  },
  idToken: string,
): Promise<{
  modelUsed: string;
  rawText: string;
  segments: TranscriptSegment[];
  segmentCount: number;
}> {
  const res = await fetch('/api/meetings/transcribe', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });
  return parseJsonResponse(res);
}

export async function requestMeetingSummary(
  params: {
    orgId: string;
    meetingId?: string;
    title: string;
    category: MeetingCategory;
    language: MeetingLanguage;
    segments: TranscriptSegment[];
  },
  idToken: string,
): Promise<{
  modelUsed: string;
  summary: MeetingSummary;
}> {
  const res = await fetch('/api/meetings/summarize', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });
  return parseJsonResponse(res);
}

export async function requestMeetingInfographic(
  params: {
    orgId: string;
    meetingId?: string;
    title: string;
    format: InfographicFormat;
    language: MeetingLanguage;
    summary: MeetingSummary;
  },
  idToken: string,
): Promise<{
  modelUsed: string;
  infographic: MeetingInfographic;
}> {
  const res = await fetch('/api/meetings/infographic', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });
  return parseJsonResponse(res);
}
