import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  type Query,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  appendReadNotificationId,
  MAX_READ_NOTIFICATION_IDS,
} from '../lib/dateAndRelations';
import {
  isCoreOfficerRole,
  type NavRoute,
  type NotificationAction,
  type NotificationAudienceScope,
  type NotificationCategory,
  type NotificationReadState,
  type OrganizationRole,
  type OrgNotification,
} from '../types/campus';

const SAFE_ID_RE = /^[a-zA-Z0-9_\-]+$/;

function clamp(raw: string | undefined | null, max: number): string {
  return String(raw ?? '').trim().slice(0, max);
}

function makeNotifId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `ntf_${Date.now().toString(36)}_${rand}`;
}

function tsToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export interface NotificationActor {
  uid: string;
  name: string;
  role: string;
}

let currentActor: NotificationActor | null = null;

/** Keep active actor identity synchronized so campusService mutations log accurate names/roles. */
export function setNotificationActor(actor: NotificationActor | null): void {
  currentActor = actor;
}

export interface EmitNotificationInput {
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
}

/**
 * Best-effort append-only notification write.
 * Never throws or blocks primary workspace actions if network/rules briefly hiccup.
 */
export function emitOrgNotification(orgId: string, input: EmitNotificationInput): void {
  const user = auth.currentUser;
  if (!user || !orgId || !SAFE_ID_RE.test(orgId)) return;

  const actorUid = user.uid;
  const actorName =
    clamp(
      (currentActor && currentActor.uid === actorUid ? currentActor.name : '') ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'Member',
      120,
    ) || 'Member';
  const actorRole =
    clamp(
      currentActor && currentActor.uid === actorUid ? currentActor.role : 'Organization Member',
      60,
    ) || 'Organization Member';

  const id = makeNotifId();
  const title = clamp(input.title, 160) || 'Update';
  const detail = clamp(input.detail, 240);
  const targetId = input.targetId && SAFE_ID_RE.test(input.targetId) ? clamp(input.targetId, 128) : '';

  const payload: Record<string, unknown> = {
    id,
    organizationId: orgId,
    category: input.category,
    action: input.action,
    title,
    targetRoute: input.targetRoute,
    audienceScope: input.audienceScope,
    actorUid,
    actorName,
    actorRole,
    createdAt: serverTimestamp(),
  };
  if (detail) payload.detail = detail;
  if (targetId) payload.targetId = targetId;

  if (input.audienceScope === 'division') {
    const divId = input.targetDivisionId && SAFE_ID_RE.test(input.targetDivisionId) ? input.targetDivisionId : '';
    if (!divId) return; // Never broadcast private division updates without targetDivisionId
    payload.targetDivisionId = divId;
  } else if (input.audienceScope === 'event') {
    const evtId = input.targetEventId && SAFE_ID_RE.test(input.targetEventId) ? input.targetEventId : '';
    if (!evtId) return; // Never broadcast event-committee updates without targetEventId
    payload.targetEventId = evtId;
  } else if (input.audienceScope === 'direct') {
    const cleanUids = Array.from(
      new Set((input.targetUids ?? []).filter((u) => typeof u === 'string' && SAFE_ID_RE.test(u))),
    ).slice(0, 20);
    if (cleanUids.length === 0) return;
    payload.targetUids = cleanUids;
  }

  void setDoc(doc(db, 'organizations', orgId, 'notifications', id), payload).catch((err) => {
    // Do not crash primary UI flows for secondary activity log writes.
    console.warn('Notification emit skipped:', err instanceof Error ? err.message : err);
  });
}

export interface NotificationSubscriptionScope {
  uid: string;
  role: OrganizationRole;
  /** Division IDs the user belongs to (for 'division' scoped notifications). Owners receive all provided. */
  divisionIds: string[];
  /** Event IDs whose committee the user belongs to (for 'event' scoped notifications). Core officers receive all provided. */
  eventIds: string[];
}

function mapNotificationDoc(
  id: string,
  orgId: string,
  data: Record<string, unknown>,
): OrgNotification {
  const scopeRaw = data.audienceScope;
  const audienceScope: NotificationAudienceScope =
    scopeRaw === 'core' ||
    scopeRaw === 'division' ||
    scopeRaw === 'event' ||
    scopeRaw === 'direct' ||
    scopeRaw === 'org'
      ? scopeRaw
      : 'org';
  return {
    id,
    organizationId: String(data.organizationId ?? orgId),
    category: (data.category as NotificationCategory) ?? 'organization',
    action: (data.action as NotificationAction) ?? 'updated',
    title: String(data.title ?? ''),
    detail: data.detail ? String(data.detail) : undefined,
    targetRoute: (data.targetRoute as Exclude<NavRoute, 'profile'>) ?? 'dashboard',
    targetId: data.targetId ? String(data.targetId) : undefined,
    audienceScope,
    targetDivisionId: data.targetDivisionId ? String(data.targetDivisionId) : undefined,
    targetEventId: data.targetEventId ? String(data.targetEventId) : undefined,
    targetUids: Array.isArray(data.targetUids)
      ? data.targetUids.filter((u): u is string => typeof u === 'string')
      : undefined,
    actorUid: String(data.actorUid ?? ''),
    actorName: String(data.actorName ?? 'Member'),
    actorRole: String(data.actorRole ?? 'Organization Member'),
    createdAt: tsToIso(data.createdAt),
  };
}

/**
 * Real-time scoped notification listeners aligned strictly with firestore.rules allow-list rules.
 * Merges authorized streams, deduplicates by ID, sorts newest-first, and caps at 30 items.
 */
export function subscribeOrgNotifications(
  orgId: string,
  scope: NotificationSubscriptionScope,
  onData: (items: OrgNotification[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  const path = `organizations/${orgId}/notifications`;
  const colRef = collection(db, 'organizations', orgId, 'notifications');
  const perQueryLimit = 20;

  const queries: Array<{ key: string; q: Query }> = [
    {
      key: 'org',
      q: query(colRef, where('audienceScope', '==', 'org'), orderBy('createdAt', 'desc'), limit(perQueryLimit)),
    },
    {
      key: 'direct_actor',
      q: query(
        colRef,
        where('audienceScope', '==', 'direct'),
        where('actorUid', '==', scope.uid),
        limit(perQueryLimit),
      ),
    },
    {
      key: 'direct_target',
      q: query(
        colRef,
        where('audienceScope', '==', 'direct'),
        where('targetUids', 'array-contains', scope.uid),
        limit(perQueryLimit),
      ),
    },
  ];

  if (isCoreOfficerRole(scope.role)) {
    queries.push({
      key: 'core',
      q: query(colRef, where('audienceScope', '==', 'core'), limit(perQueryLimit)),
    });
  }

  const safeDivIds = Array.from(new Set(scope.divisionIds.filter((id) => SAFE_ID_RE.test(id)))).slice(0, 12);
  for (const divId of safeDivIds) {
    queries.push({
      key: `div:${divId}`,
      q: query(
        colRef,
        where('audienceScope', '==', 'division'),
        where('targetDivisionId', '==', divId),
        limit(15),
      ),
    });
  }

  const safeEventIds = Array.from(new Set(scope.eventIds.filter((id) => SAFE_ID_RE.test(id)))).slice(0, 12);
  for (const evtId of safeEventIds) {
    queries.push({
      key: `evt:${evtId}`,
      q: query(
        colRef,
        where('audienceScope', '==', 'event'),
        where('targetEventId', '==', evtId),
        limit(15),
      ),
    });
  }

  const buckets = new Map<string, OrgNotification[]>();
  const flush = () => {
    const merged = new Map<string, OrgNotification>();
    for (const list of buckets.values()) {
      for (const item of list) {
        merged.set(item.id, item);
      }
    }
    const sorted = Array.from(merged.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 30);
    onData(sorted);
  };

  const unsubscribers = queries.map(({ key, q }) =>
    onSnapshot(
      q,
      (snap) => {
        buckets.set(
          key,
          snap.docs.map((d) => mapNotificationDoc(d.id, orgId, d.data() as Record<string, unknown>)),
        );
        flush();
      },
      (error) => {
        if (onError) {
          onError(error instanceof Error ? error.message : 'Unable to sync notifications.');
        } else if (key === 'org') {
          try {
            handleFirestoreError(error, OperationType.LIST, path);
          } catch {
            // Swallow inside async callback
          }
        }
      },
    ),
  );

  return () => {
    for (const unsub of unsubscribers) {
      unsub();
    }
  };
}

/**
 * Extracts unique teammate names referenced via @FullName or @FirstName inside a note or task description.
 * Full-name matches take precedence over first-name matches so "@Siti Nur" does not also match "Siti Rahma".
 * Case-insensitive and capped at 5 mentions so notification details remain concise.
 */
export function extractMentionedNames(text: string, candidateNames: string[]): string[] {
  const raw = String(text ?? '');
  if (!raw.includes('@') || candidateNames.length === 0) return [];

  const uniqueCandidates = Array.from(
    new Map(
      candidateNames
        .map((n) => n.trim())
        .filter(Boolean)
        .map((n) => [n.toLowerCase(), n]),
    ).values(),
  ).sort((a, b) => b.length - a.length);

  const matched: string[] = [];
  const seenKeys = new Set<string>();
  let remaining = raw;

  const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // Pass 1: explicit full-name mentions (longest first)
  for (const clean of uniqueCandidates) {
    if (matched.length >= 5) break;
    const fullPattern = `(?:^|\\s)(@${escapeRe(clean)})(?=$|[\\s,.;:!?()\\]])`;
    if (new RegExp(fullPattern, 'i').test(remaining)) {
      seenKeys.add(clean.toLowerCase());
      matched.push(clean);
      remaining = remaining.replace(new RegExp(fullPattern, 'gi'), ' ');
    }
  }

  // Pass 2: first-name mentions against the unconsumed portion of text
  for (const clean of uniqueCandidates) {
    if (matched.length >= 5) break;
    const key = clean.toLowerCase();
    if (seenKeys.has(key)) continue;
    const firstToken = clean.split(/\s+/)[0] ?? '';
    if (firstToken.length < 2) continue;
    const firstRe = new RegExp(`(?:^|\\s)(@${escapeRe(firstToken)})(?=$|[\\s,.;:!?()\\]])`, 'i');
    if (firstRe.test(remaining)) {
      seenKeys.add(key);
      matched.push(clean);
    }
  }

  return matched;
}

// ==================== Cross-Device Notification Read State ====================

function mapReadStateDoc(
  uid: string,
  orgId: string,
  data: Record<string, unknown> | undefined,
): NotificationReadState {
  if (!data) {
    return {
      uid,
      orgId,
      lastReadAt: null,
      readIds: [],
      updatedAt: new Date(0).toISOString(),
    };
  }
  const rawLastRead = data.lastReadAt;
  const lastReadAt =
    rawLastRead instanceof Timestamp
      ? rawLastRead.toDate().toISOString()
      : typeof rawLastRead === 'string' && rawLastRead
        ? rawLastRead
        : null;
  const readIds = Array.isArray(data.readIds)
    ? data.readIds.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(-MAX_READ_NOTIFICATION_IDS)
    : [];
  return {
    uid: String(data.uid ?? uid),
    orgId: String(data.orgId ?? orgId),
    lastReadAt,
    readIds,
    updatedAt: tsToIso(data.updatedAt),
  };
}

/**
 * Real-time listener for per-user, per-organization notification read state
 * stored at `users/{uid}/notificationState/{orgId}`. Syncs across devices.
 */
export function subscribeNotificationReadState(
  uid: string,
  orgId: string,
  onChange: (state: NotificationReadState) => void,
): Unsubscribe {
  if (!uid || !orgId || !SAFE_ID_RE.test(uid) || !SAFE_ID_RE.test(orgId)) {
    return () => {};
  }
  const ref = doc(db, 'users', uid, 'notificationState', orgId);
  return onSnapshot(
    ref,
    (snap) => {
      onChange(mapReadStateDoc(uid, orgId, snap.exists() ? (snap.data() as Record<string, unknown>) : undefined));
    },
    (err) => {
      console.warn('Notification read-state sync skipped:', err instanceof Error ? err.message : err);
    },
  );
}

export async function saveNotificationReadState(
  uid: string,
  orgId: string,
  patch: { lastReadAt?: Date | string | null; readIds?: string[] },
): Promise<void> {
  if (!uid || !orgId || !SAFE_ID_RE.test(uid) || !SAFE_ID_RE.test(orgId)) return;
  const ref = doc(db, 'users', uid, 'notificationState', orgId);
  const payload: Record<string, unknown> = {
    uid,
    orgId,
    updatedAt: serverTimestamp(),
  };
  if (patch.lastReadAt !== undefined) {
    if (patch.lastReadAt === null) {
      payload.lastReadAt = null;
    } else if (patch.lastReadAt instanceof Date) {
      payload.lastReadAt = Timestamp.fromDate(patch.lastReadAt);
    } else {
      const parsed = Date.parse(patch.lastReadAt);
      payload.lastReadAt = Number.isNaN(parsed)
        ? serverTimestamp()
        : Timestamp.fromMillis(parsed);
    }
  }
  if (patch.readIds !== undefined) {
    payload.readIds = patch.readIds
      .filter((id) => typeof id === 'string' && SAFE_ID_RE.test(id))
      .slice(-MAX_READ_NOTIFICATION_IDS);
  }
  await setDoc(ref, payload, { merge: true });
}

export async function markNotificationRead(
  uid: string,
  orgId: string,
  currentState: NotificationReadState | null,
  notifId: string,
): Promise<NotificationReadState> {
  const nextReadIds = appendReadNotificationId(currentState?.readIds ?? [], notifId);
  const nextState: NotificationReadState = {
    uid,
    orgId,
    lastReadAt: currentState?.lastReadAt ?? null,
    readIds: nextReadIds,
    updatedAt: new Date().toISOString(),
  };
  try {
    await saveNotificationReadState(uid, orgId, { readIds: nextReadIds });
  } catch (err) {
    console.warn('Mark notification read failed:', err instanceof Error ? err.message : err);
  }
  return nextState;
}

export async function markAllNotificationsRead(
  uid: string,
  orgId: string,
  currentState: NotificationReadState | null,
): Promise<NotificationReadState> {
  const now = new Date();
  const nextState: NotificationReadState = {
    uid,
    orgId,
    lastReadAt: now.toISOString(),
    readIds: currentState?.readIds ?? [],
    updatedAt: now.toISOString(),
  };
  try {
    await saveNotificationReadState(uid, orgId, { lastReadAt: now, readIds: nextState.readIds });
  } catch (err) {
    console.warn('Mark all notifications read failed:', err instanceof Error ? err.message : err);
  }
  return nextState;
}

