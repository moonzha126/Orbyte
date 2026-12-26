export interface AiRateLimitConfig {
  transcribePerHour: number;
  summarizePerHour: number;
  infographicPerHour: number;
  burstPerMinute: number;
}

export type AiEndpointKind = 'transcribe' | 'summarize' | 'infographic';

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
  reason?: string;
}

export interface OrgMembershipInfo {
  isMember: boolean;
  role: string;
  isOwner: boolean;
  isCoreOfficer: boolean;
}

const CORE_OFFICER_ROLES = new Set([
  'Organization Owner',
  'Vice Chair',
  'Secretary',
  'Treasurer',
]);

export const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function readPositiveIntEnv(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 10000) return fallback;
  return parsed;
}

export function createAiRateLimiter(config: AiRateLimitConfig) {
  const buckets = new Map<string, number[]>();
  const ONE_MINUTE_MS = 60 * 1000;
  const ONE_HOUR_MS = 60 * 60 * 1000;

  function prune(key: string, windowMs: number, now: number): number[] {
    const existing = buckets.get(key) ?? [];
    const kept = existing.filter((ts) => now - ts < windowMs);
    if (kept.length > 0) {
      buckets.set(key, kept);
    } else {
      buckets.delete(key);
    }
    return kept;
  }

  function limitFor(kind: AiEndpointKind): number {
    if (kind === 'transcribe') return config.transcribePerHour;
    if (kind === 'summarize') return config.summarizePerHour;
    return config.infographicPerHour;
  }

  return {
    check(uid: string, kind: AiEndpointKind, now: number = Date.now()): RateLimitDecision {
      const burstKey = `burst:${uid}`;
      const endpointKey = `${kind}:${uid}`;
      const burstHits = prune(burstKey, ONE_MINUTE_MS, now);
      if (burstHits.length >= config.burstPerMinute) {
        const retryMs = Math.max(1000, ONE_MINUTE_MS - (now - burstHits[0]));
        return {
          allowed: false,
          retryAfterSeconds: Math.ceil(retryMs / 1000),
          reason: 'Too many AI requests in a short period. Please wait a moment and try again.',
        };
      }

      const hourlyLimit = limitFor(kind);
      const endpointHits = prune(endpointKey, ONE_HOUR_MS, now);
      if (endpointHits.length >= hourlyLimit) {
        const retryMs = Math.max(1000, ONE_HOUR_MS - (now - endpointHits[0]));
        return {
          allowed: false,
          retryAfterSeconds: Math.ceil(retryMs / 1000),
          reason: `Hourly AI ${kind} limit (${hourlyLimit}/hour) reached. Please try again later.`,
        };
      }

      burstHits.push(now);
      endpointHits.push(now);
      buckets.set(burstKey, burstHits);
      buckets.set(endpointKey, endpointHits);

      // Opportunistic sweep to prevent unbounded map growth across long-lived processes
      if (buckets.size > 5000) {
        for (const k of buckets.keys()) {
          prune(k, k.startsWith('burst:') ? ONE_MINUTE_MS : ONE_HOUR_MS, now);
        }
      }

      return { allowed: true, retryAfterSeconds: 0 };
    },
  };
}

export interface ResourceAccessInput {
  callerUid: string;
  recordOrgId: string;
  requestedOrgId?: string;
  uploaderUid: string;
  membership: OrgMembershipInfo;
  isPlatformAdmin: boolean;
  hasBoundDoc: boolean;
  boundDocReadableByRules: boolean;
  boundDocFileIdMatches?: boolean;
}

export function evaluateFileReadAccess(input: ResourceAccessInput): { allowed: boolean; status: number; error?: string } {
  if (input.requestedOrgId && input.requestedOrgId !== input.recordOrgId) {
    return { allowed: false, status: 403, error: 'File does not belong to the requested organization.' };
  }
  if (input.isPlatformAdmin) {
    return { allowed: true, status: 200 };
  }
  if (!input.membership.isMember) {
    return { allowed: false, status: 403, error: 'You are not a member of the organization that owns this file.' };
  }
  if (input.hasBoundDoc) {
    if (!input.boundDocReadableByRules || input.boundDocFileIdMatches === false) {
      return { allowed: false, status: 403, error: 'You do not have permission to access this file.' };
    }
    return { allowed: true, status: 200 };
  }
  // Fail closed for unbound/legacy uploads: only uploader or Organization Owner may read.
  if (input.callerUid === input.uploaderUid || input.membership.isOwner) {
    return { allowed: true, status: 200 };
  }
  return { allowed: false, status: 403, error: 'File access could not be verified for your role.' };
}

export function evaluateFileDeleteAccess(input: {
  callerUid: string;
  recordOrgId: string;
  requestedOrgId?: string;
  uploaderUid: string;
  membership: OrgMembershipInfo;
  isPlatformAdmin: boolean;
}): { allowed: boolean; status: number; error?: string } {
  if (input.requestedOrgId && input.requestedOrgId !== input.recordOrgId) {
    return { allowed: false, status: 403, error: 'File does not belong to the requested organization.' };
  }
  if (input.isPlatformAdmin) {
    return { allowed: true, status: 200 };
  }
  if (!input.membership.isMember) {
    return { allowed: false, status: 403, error: 'You are not a member of the organization that owns this file.' };
  }
  if (input.callerUid === input.uploaderUid || input.membership.isOwner) {
    return { allowed: true, status: 200 };
  }
  return { allowed: false, status: 403, error: 'Only the file uploader or organization owner can delete this file.' };
}

export function evaluateMediaReadAccess(input: ResourceAccessInput): { allowed: boolean; status: number; error?: string } {
  if (input.requestedOrgId && input.requestedOrgId !== input.recordOrgId) {
    return { allowed: false, status: 403, error: 'Recording does not belong to the requested organization.' };
  }
  if (input.isPlatformAdmin) {
    return { allowed: true, status: 200 };
  }
  if (!input.membership.isMember) {
    return { allowed: false, status: 403, error: 'You are not a member of the organization that owns this recording.' };
  }
  if (input.hasBoundDoc) {
    if (!input.boundDocReadableByRules || input.boundDocFileIdMatches === false) {
      return { allowed: false, status: 403, error: 'You do not have permission to access this recording.' };
    }
    return { allowed: true, status: 200 };
  }
  // Fail closed for unbound draft recordings: strictly uploader only (preserves Private (Host Only) draft privacy).
  if (input.callerUid === input.uploaderUid) {
    return { allowed: true, status: 200 };
  }
  return { allowed: false, status: 403, error: 'Recording access could not be verified.' };
}

export function evaluateMediaDeleteAccess(input: {
  callerUid: string;
  recordOrgId: string;
  requestedOrgId?: string;
  uploaderUid: string;
  membership: OrgMembershipInfo;
  isPlatformAdmin: boolean;
  meetingVisibility?: string | null;
}): { allowed: boolean; status: number; error?: string } {
  if (input.requestedOrgId && input.requestedOrgId !== input.recordOrgId) {
    return { allowed: false, status: 403, error: 'Recording does not belong to the requested organization.' };
  }
  if (input.isPlatformAdmin) {
    return { allowed: true, status: 200 };
  }
  if (!input.membership.isMember) {
    return { allowed: false, status: 403, error: 'You are not a member of the organization that owns this recording.' };
  }
  if (input.callerUid === input.uploaderUid) {
    return { allowed: true, status: 200 };
  }
  // Never allow deleting another host's Private (Host Only) or unbound draft recording.
  if (input.meetingVisibility && input.meetingVisibility !== 'Private (Host Only)' && input.membership.isCoreOfficer) {
    return { allowed: true, status: 200 };
  }
  return { allowed: false, status: 403, error: 'Only the recording host or authorized administrator can delete this recording.' };
}

export interface FirestoreRestDoc {
  name?: string;
  fields?: Record<string, { stringValue?: string; integerValue?: string; booleanValue?: boolean }>;
}

export function getFirestoreStringField(doc: FirestoreRestDoc | null, key: string): string {
  const val = doc?.fields?.[key]?.stringValue;
  return typeof val === 'string' ? val : '';
}

export interface FirestoreRestConfig {
  projectId: string;
  databaseId: string;
}

export async function firestoreGetAsUser(
  config: FirestoreRestConfig,
  idToken: string,
  documentPath: string,
): Promise<{ status: number; doc: FirestoreRestDoc | null }> {
  const encodedPath = documentPath
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(config.projectId)}/databases/${encodeURIComponent(config.databaseId)}/documents/${encodedPath}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/json',
    },
  });
  if (res.status === 200) {
    const doc = (await res.json()) as FirestoreRestDoc;
    return { status: 200, doc };
  }
  return { status: res.status, doc: null };
}

export function parseOrgMembershipDoc(doc: FirestoreRestDoc | null): OrgMembershipInfo {
  if (!doc) {
    return { isMember: false, role: '', isOwner: false, isCoreOfficer: false };
  }
  const role = getFirestoreStringField(doc, 'organizationRole');
  return {
    isMember: true,
    role,
    isOwner: role === 'Organization Owner',
    isCoreOfficer: CORE_OFFICER_ROLES.has(role),
  };
}
