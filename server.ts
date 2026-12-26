import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import multer from 'multer';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

import {
  SAFE_ID_RE,
  createAiRateLimiter,
  evaluateFileDeleteAccess,
  evaluateFileReadAccess,
  evaluateMediaDeleteAccess,
  evaluateMediaReadAccess,
  firestoreGetAsUser,
  getFirestoreStringField,
  parseOrgMembershipDoc,
  readPositiveIntEnv,
  type AiEndpointKind,
  type FirestoreRestConfig,
  type OrgMembershipInfo,
} from './serverSecurity.ts';

dotenv.config();
dotenv.config({ path: '.env.local' });

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

interface StoredFileRecord {
  id: string;
  orgId: string;
  documentId?: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  fileType: string;
  sizeBytes: number;
  uploaderUid: string;
  uploaderEmail: string;
  createdAt: string;
}

interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
  idToken?: string;
}

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_MEDIA_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB
const MAX_AI_INLINE_BYTES = 18 * 1024 * 1024; // 18 MB inline Gemini payload ceiling
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const INDEX_PATH = path.resolve(UPLOADS_DIR, '.index.json');
const MEDIA_INDEX_PATH = path.resolve(UPLOADS_DIR, '.meetings-media.json');
const ORG_ID_RE = SAFE_ID_RE;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_JSON_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB binary limit for base64 fallback

const aiRateLimiter = createAiRateLimiter({
  transcribePerHour: readPositiveIntEnv(process.env.AI_TRANSCRIBE_MAX_PER_HOUR, 10),
  summarizePerHour: readPositiveIntEnv(process.env.AI_SUMMARIZE_MAX_PER_HOUR, 20),
  infographicPerHour: readPositiveIntEnv(process.env.AI_INFOGRAPHIC_MAX_PER_HOUR, 20),
  burstPerMinute: readPositiveIntEnv(process.env.AI_BURST_MAX_PER_MINUTE, 5),
});

interface StoredMediaRecord {
  id: string;
  orgId: string;
  meetingId?: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  mediaKind: 'audio' | 'video';
  sizeBytes: number;
  uploaderUid: string;
  uploaderEmail: string;
  createdAt: string;
}

const ALLOWED_MEDIA_EXTENSIONS: Record<string, { kind: 'audio' | 'video'; defaultMime: string; mimes: string[] }> = {
  '.mp3': { kind: 'audio', defaultMime: 'audio/mp3', mimes: ['audio/mpeg', 'audio/mp3', 'audio/x-mp3', 'application/octet-stream'] },
  '.wav': { kind: 'audio', defaultMime: 'audio/wav', mimes: ['audio/wav', 'audio/x-wav', 'audio/wave', 'application/octet-stream'] },
  '.m4a': { kind: 'audio', defaultMime: 'audio/mp4', mimes: ['audio/mp4', 'audio/x-m4a', 'audio/m4a', 'video/mp4', 'application/octet-stream'] },
  '.aac': { kind: 'audio', defaultMime: 'audio/aac', mimes: ['audio/aac', 'audio/x-aac', 'application/octet-stream'] },
  '.ogg': { kind: 'audio', defaultMime: 'audio/ogg', mimes: ['audio/ogg', 'application/ogg', 'application/octet-stream'] },
  '.oga': { kind: 'audio', defaultMime: 'audio/ogg', mimes: ['audio/ogg', 'application/ogg', 'application/octet-stream'] },
  '.opus': { kind: 'audio', defaultMime: 'audio/ogg', mimes: ['audio/opus', 'audio/ogg', 'audio/webm', 'application/octet-stream'] },
  '.flac': { kind: 'audio', defaultMime: 'audio/flac', mimes: ['audio/flac', 'audio/x-flac', 'application/octet-stream'] },
  '.webm': { kind: 'audio', defaultMime: 'audio/webm', mimes: ['audio/webm', 'video/webm', 'application/octet-stream'] },
  '.mp4': { kind: 'video', defaultMime: 'video/mp4', mimes: ['video/mp4', 'audio/mp4', 'application/octet-stream'] },
  '.mov': { kind: 'video', defaultMime: 'video/quicktime', mimes: ['video/quicktime', 'video/mp4', 'application/octet-stream'] },
  '.mkv': { kind: 'video', defaultMime: 'video/x-matroska', mimes: ['video/x-matroska', 'video/webm', 'application/octet-stream'] },
};

function getGeminiApiKey(): string {
  const direct = process.env.GEMINI_API_KEY || process.env.Gemini_API_KEY;
  if (typeof direct === 'string' && direct.trim().length > 0) {
    return direct.trim();
  }
  for (const [key, value] of Object.entries(process.env)) {
    if (key.toLowerCase() === 'gemini_api_key' && typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }
  return '';
}

// Module-scope Gemini client cache (reused across requests; supports GEMINI_API_KEY casing variants).
let cachedApiKey = '';
let cachedAi: GoogleGenAI | null = null;
let cachedAudioAi: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!cachedAi || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAi;
}

// Audio transcription (gemini-3.5-transcribe) requires v1beta on @google/genai.
function getAudioAiClient(): GoogleGenAI {
  getAiClient();
  return cachedAudioAi!;
}

const ALLOWED_EXTENSIONS: Record<string, { label: string; mimes: string[]; previewable: boolean }> = {
  '.pdf': { label: 'PDF', mimes: ['application/pdf', 'application/x-pdf'], previewable: true },
  '.doc': { label: 'DOC', mimes: ['application/msword', 'application/x-msword', 'application/x-ole-storage', 'application/octet-stream'], previewable: false },
  '.docx': {
    label: 'DOCX',
    mimes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/zip',
      'application/x-zip-compressed',
      'application/octet-stream',
    ],
    previewable: false,
  },
  '.xls': { label: 'XLS', mimes: ['application/vnd.ms-excel', 'application/x-ole-storage', 'application/octet-stream'], previewable: false },
  '.xlsx': {
    label: 'XLSX',
    mimes: [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/zip',
      'application/x-zip-compressed',
      'application/octet-stream',
    ],
    previewable: false,
  },
  '.ppt': { label: 'PPT', mimes: ['application/vnd.ms-powerpoint', 'application/x-ole-storage', 'application/octet-stream'], previewable: false },
  '.pptx': {
    label: 'PPTX',
    mimes: [
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/zip',
      'application/x-zip-compressed',
      'application/octet-stream',
    ],
    previewable: false,
  },
  '.csv': { label: 'CSV', mimes: ['text/csv', 'application/csv', 'application/vnd.ms-excel', 'text/plain'], previewable: true },
  '.txt': { label: 'TXT', mimes: ['text/plain'], previewable: true },
  '.md': { label: 'MD', mimes: ['text/markdown', 'text/x-markdown', 'text/plain'], previewable: true },
  '.png': { label: 'PNG', mimes: ['image/png', 'image/x-png'], previewable: true },
  '.jpg': { label: 'JPG', mimes: ['image/jpeg', 'image/pjpeg'], previewable: true },
  '.jpeg': { label: 'JPG', mimes: ['image/jpeg', 'image/pjpeg'], previewable: true },
  '.webp': { label: 'WEBP', mimes: ['image/webp'], previewable: true },
  '.gif': { label: 'GIF', mimes: ['image/gif'], previewable: true },
  '.zip': { label: 'ZIP', mimes: ['application/zip', 'application/x-zip-compressed', 'application/x-compressed', 'multipart/x-zip', 'application/octet-stream'], previewable: false },
};

function loadFirebaseConfig(): { projectId: string | null; databaseId: string } {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return { projectId: null, databaseId: '(default)' };
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    const projectId =
      parsed.projectId && parsed.projectId !== 'remixed-project-id' ? parsed.projectId : null;
    const databaseId =
      process.env.FIREBASE_DATABASE_ID?.trim() ||
      (parsed.firestoreDatabaseId && parsed.firestoreDatabaseId !== 'remixed-firestore-database-id'
        ? parsed.firestoreDatabaseId
        : '(default)');
    return { projectId, databaseId };
  } catch {
    return { projectId: null, databaseId: '(default)' };
  }
}

const loadedFirebaseConfig = loadFirebaseConfig();
const firebaseProjectId = loadedFirebaseConfig.projectId;
const firestoreRestConfig: FirestoreRestConfig | null = firebaseProjectId
  ? { projectId: firebaseProjectId, databaseId: loadedFirebaseConfig.databaseId }
  : null;
const adminApp = getApps().length
  ? getApp()
  : initializeApp(firebaseProjectId ? { projectId: firebaseProjectId } : undefined);
const adminAuth = getAuth(adminApp);

async function fetchCallerMembership(idToken: string, orgId: string, uid: string): Promise<OrgMembershipInfo> {
  if (!firestoreRestConfig || !ORG_ID_RE.test(orgId) || !ORG_ID_RE.test(uid)) {
    return { isMember: false, role: '', isOwner: false, isCoreOfficer: false };
  }
  try {
    const { status, doc } = await firestoreGetAsUser(
      firestoreRestConfig,
      idToken,
      `organizations/${orgId}/members/${uid}`,
    );
    if (status !== 200 || !doc) {
      return { isMember: false, role: '', isOwner: false, isCoreOfficer: false };
    }
    return parseOrgMembershipDoc(doc);
  } catch (err) {
    console.warn(`[authz] membership lookup failed: ${err instanceof Error ? err.message : 'unknown'}`);
    return { isMember: false, role: '', isOwner: false, isCoreOfficer: false };
  }
}

async function fetchCallerIsPlatformAdmin(idToken: string, uid: string): Promise<boolean> {
  if (!firestoreRestConfig || !ORG_ID_RE.test(uid)) return false;
  try {
    const { status, doc } = await firestoreGetAsUser(firestoreRestConfig, idToken, `admins/${uid}`);
    return status === 200 && Boolean(doc);
  } catch {
    return false;
  }
}

function enforceAiRateLimit(res: Response, uid: string, kind: AiEndpointKind): boolean {
  const decision = aiRateLimiter.check(uid, kind);
  if (!decision.allowed) {
    res.setHeader('Retry-After', String(decision.retryAfterSeconds));
    res.status(429).json({ error: decision.reason || 'Rate limit exceeded. Please try again later.' });
    return false;
  }
  return true;
}

function ensureUploadsDir(): void {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function readIndex(): Map<string, StoredFileRecord> {
  ensureUploadsDir();
  if (!fs.existsSync(INDEX_PATH)) {
    return new Map();
  }
  try {
    const raw = fs.readFileSync(INDEX_PATH, 'utf8');
    const items = JSON.parse(raw) as StoredFileRecord[];
    const map = new Map<string, StoredFileRecord>();
    if (Array.isArray(items)) {
      for (const item of items) {
        if (item && typeof item.id === 'string' && UUID_RE.test(item.id)) {
          map.set(item.id, item);
        }
      }
    }
    return map;
  } catch {
    return new Map();
  }
}

function writeIndex(map: Map<string, StoredFileRecord>): void {
  ensureUploadsDir();
  const tmpPath = path.resolve(UPLOADS_DIR, `.index.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(Array.from(map.values()), null, 2), 'utf8');
  fs.renameSync(tmpPath, INDEX_PATH);
}

function readMediaIndex(): Map<string, StoredMediaRecord> {
  ensureUploadsDir();
  if (!fs.existsSync(MEDIA_INDEX_PATH)) {
    return new Map();
  }
  try {
    const raw = fs.readFileSync(MEDIA_INDEX_PATH, 'utf8');
    const items = JSON.parse(raw) as StoredMediaRecord[];
    const map = new Map<string, StoredMediaRecord>();
    if (Array.isArray(items)) {
      for (const item of items) {
        if (item && typeof item.id === 'string' && UUID_RE.test(item.id)) {
          map.set(item.id, item);
        }
      }
    }
    return map;
  } catch {
    return new Map();
  }
}

function writeMediaIndex(map: Map<string, StoredMediaRecord>): void {
  ensureUploadsDir();
  const tmpPath = path.resolve(UPLOADS_DIR, `.meetings-media.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(Array.from(map.values()), null, 2), 'utf8');
  fs.renameSync(tmpPath, MEDIA_INDEX_PATH);
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function sanitizeOriginalFilename(name: string): string {
  const base = path.basename(name).replace(/[\r\n\t\0"]/g, '_').trim();
  if (!base) return 'document';
  return base.length > 200 ? base.slice(0, 200) : base;
}

function resolveSafeUploadPath(storedName: string): string | null {
  const safeBase = path.basename(storedName);
  if (safeBase !== storedName) return null;
  const resolved = path.resolve(UPLOADS_DIR, safeBase);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) return null;
  return resolved;
}

function drainAndRespond(req: Request, res: Response, status: number, payload: Record<string, unknown>): void {
  // Drain unread request bodies before responding so HTTP/2 proxies do not reset the stream as "Failed to fetch".
  if (!req.readableEnded) {
    req.resume();
  }
  res.status(status).json(payload);
}

async function requireFirebaseUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    drainAndRespond(req, res, 401, { error: 'Authentication required. Please sign in with Google.' });
    return;
  }
  const idToken = header.slice('Bearer '.length).trim();
  if (!idToken) {
    drainAndRespond(req, res, 401, { error: 'Missing authentication token.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email_verified) {
      drainAndRespond(req, res, 403, { error: 'A verified Google email account is required.' });
      return;
    }
    req.user = decoded;
    req.idToken = idToken;
    next();
  } catch (err) {
    const code = (err as { code?: string })?.code || 'unknown';
    console.warn(`[auth] verifyIdToken failed (code=${code})`);
    drainAndRespond(req, res, 401, { error: 'Invalid or expired sign-in session. Please sign in again.' });
  }
}

ensureUploadsDir();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

const mediaStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureUploadsDir();
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(sanitizeOriginalFilename(file.originalname || 'recording')).toLowerCase();
    const safeExt = ALLOWED_MEDIA_EXTENSIONS[ext] ? ext : '.bin';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const mediaUpload = multer({
  storage: mediaStorage,
  limits: {
    fileSize: MAX_MEDIA_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(sanitizeOriginalFilename(file.originalname || '')).toLowerCase();
    const spec = ALLOWED_MEDIA_EXTENSIONS[ext];
    if (!spec) {
      cb(new Error(`Unsupported media format (${ext || 'unknown'}). Allowed: MP3, WAV, M4A, AAC, OGG, OPUS, FLAC, WEBM, MP4, MOV, MKV.`));
      return;
    }
    const normalizedMime = (file.mimetype || 'application/octet-stream').toLowerCase().split(';')[0].trim();
    if (!spec.mimes.includes(normalizedMime) && normalizedMime !== 'application/octet-stream') {
      cb(new Error(`Media content type (${normalizedMime}) does not match extension (${ext}).`));
      return;
    }
    cb(null, true);
  },
});

const app = express();
app.disable('x-powered-by');

app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const defaultJsonParser = express.json({ limit: '4mb' });
app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.path === '/api/files/upload-json' || req.path === '/api/meetings/media/upload') {
    next();
    return;
  }
  defaultJsonParser(req, res, next);
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'campusos-file-vault' });
});

async function saveValidatedUpload(
  res: Response,
  user: DecodedIdToken,
  idToken: string,
  rawOrgId: string,
  originalName: string,
  rawMimeType: string,
  buffer: Buffer,
  rawDocId?: string,
): Promise<void> {
  if (!ORG_ID_RE.test(rawOrgId)) {
    res.status(400).json({ error: 'Invalid organization ID.' });
    return;
  }
  const membership = await fetchCallerMembership(idToken, rawOrgId, user.uid);
  if (!membership.isMember) {
    const isAdmin = await fetchCallerIsPlatformAdmin(idToken, user.uid);
    if (!isAdmin) {
      res.status(403).json({ error: 'You must be an active member of this organization to upload files.' });
      return;
    }
  }
  if (!buffer || buffer.length <= 0) {
    res.status(400).json({ error: 'Please select a non-empty file to upload.' });
    return;
  }
  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    res.status(413).json({ error: 'File exceeds the 25 MB upload limit.' });
    return;
  }

  const cleanName = sanitizeOriginalFilename(originalName || 'file');
  const ext = path.extname(cleanName).toLowerCase();
  const spec = ALLOWED_EXTENSIONS[ext];
  if (!spec) {
    res.status(400).json({
      error: `Unsupported file type (${ext || 'unknown'}). Allowed types: PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, CSV, TXT, MD, PNG, JPG, WEBP, GIF, ZIP.`,
    });
    return;
  }

  const normalizedMime = (rawMimeType || 'application/octet-stream').toLowerCase().split(';')[0].trim();
  if (!spec.mimes.includes(normalizedMime) && normalizedMime !== 'application/octet-stream') {
    res.status(400).json({ error: `File content type (${normalizedMime}) does not match extension (${ext}).` });
    return;
  }

  const fileId = crypto.randomUUID();
  const storedName = `${fileId}${ext}`;
  const targetPath = resolveSafeUploadPath(storedName);
  if (!targetPath) {
    res.status(400).json({ error: 'Invalid storage path.' });
    return;
  }

  await fs.promises.writeFile(targetPath, buffer);

  const safeDocId = rawDocId && ORG_ID_RE.test(rawDocId) ? rawDocId : undefined;
  const record: StoredFileRecord = {
    id: fileId,
    orgId: rawOrgId,
    ...(safeDocId ? { documentId: safeDocId } : {}),
    originalName: cleanName,
    storedName,
    mimeType: spec.mimes[0],
    fileType: spec.label,
    sizeBytes: buffer.length,
    uploaderUid: user.uid,
    uploaderEmail: (user.email || '').toLowerCase(),
    createdAt: new Date().toISOString(),
  };

  const index = readIndex();
  index.set(fileId, record);
  writeIndex(index);

  res.status(201).json({
    fileId: record.id,
    originalName: record.originalName,
    mimeType: record.mimeType,
    fileType: record.fileType,
    sizeBytes: record.sizeBytes,
    fileSize: formatFileSize(record.sizeBytes),
    previewable: spec.previewable,
  });
}

app.post(
  '/api/files/upload',
  requireFirebaseUser,
  (req: Request, res: Response, next: NextFunction) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          drainAndRespond(req, res, 413, { error: 'File exceeds the 25 MB upload limit.' });
          return;
        }
        drainAndRespond(req, res, 400, { error: 'Invalid file upload request.' });
        return;
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res: Response) => {
    const user = req.user;
    const idToken = req.idToken;
    if (!user || !idToken) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const rawOrgId = typeof req.body?.orgId === 'string' ? req.body.orgId.trim() : '';
    const rawDocId = typeof req.body?.docId === 'string' ? req.body.docId.trim() : undefined;
    const file = req.file;
    if (!file || !file.buffer || file.size <= 0) {
      res.status(400).json({ error: 'Please select a non-empty file to upload.' });
      return;
    }
    await saveValidatedUpload(res, user, idToken, rawOrgId, file.originalname || 'file', file.mimetype || '', file.buffer, rawDocId);
  },
);

app.post(
  '/api/files/upload-json',
  requireFirebaseUser,
  express.json({ limit: '22mb' }),
  async (req: AuthenticatedRequest, res: Response) => {
    const user = req.user;
    const idToken = req.idToken;
    if (!user || !idToken) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const rawOrgId = typeof req.body?.orgId === 'string' ? req.body.orgId.trim() : '';
    const rawDocId = typeof req.body?.docId === 'string' ? req.body.docId.trim() : undefined;
    const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : '';
    const contentBase64 = typeof req.body?.contentBase64 === 'string' ? req.body.contentBase64 : '';
    if (!fileName || !contentBase64) {
      res.status(400).json({ error: 'Missing file name or file payload.' });
      return;
    }
    let buffer: Buffer;
    try {
      buffer = Buffer.from(contentBase64, 'base64');
    } catch {
      res.status(400).json({ error: 'Invalid base64 file encoding.' });
      return;
    }
    if (buffer.length > MAX_JSON_UPLOAD_BYTES) {
      res.status(413).json({ error: 'File exceeds the 15 MB fallback upload limit.' });
      return;
    }
    await saveValidatedUpload(res, user, idToken, rawOrgId, fileName, mimeType, buffer, rawDocId);
  },
);

app.post('/api/files/:id/bind', requireFirebaseUser, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  const idToken = req.idToken;
  if (!user || !idToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const fileId = String(req.params.id || '').trim();
  const orgId = typeof req.body?.orgId === 'string' ? req.body.orgId.trim() : '';
  const docId = typeof req.body?.docId === 'string' ? req.body.docId.trim() : '';
  if (!UUID_RE.test(fileId) || !ORG_ID_RE.test(orgId) || !ORG_ID_RE.test(docId)) {
    res.status(400).json({ error: 'Valid fileId, orgId, and docId are required.' });
    return;
  }
  const index = readIndex();
  const record = index.get(fileId);
  if (!record || record.orgId !== orgId) {
    res.status(404).json({ error: 'File record not found for this organization.' });
    return;
  }
  if (record.uploaderUid !== user.uid) {
    res.status(403).json({ error: 'Only the uploader can bind a document to this file.' });
    return;
  }
  if (!firestoreRestConfig) {
    res.status(503).json({ error: 'Firestore verification is not configured.' });
    return;
  }
  const { status, doc } = await firestoreGetAsUser(
    firestoreRestConfig,
    idToken,
    `organizations/${orgId}/documents/${docId}`,
  );
  if (status !== 200 || !doc || getFirestoreStringField(doc, 'fileId') !== fileId) {
    res.status(403).json({ error: 'Document metadata verification failed.' });
    return;
  }
  record.documentId = docId;
  index.set(fileId, record);
  writeIndex(index);
  res.json({ ok: true, fileId, docId });
});

app.get('/api/files/:id', requireFirebaseUser, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  const idToken = req.idToken;
  if (!user || !idToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const fileId = String(req.params.id || '').trim();
  if (!UUID_RE.test(fileId)) {
    res.status(400).json({ error: 'Invalid file ID.' });
    return;
  }

  const index = readIndex();
  const record = index.get(fileId);
  if (!record) {
    res.status(404).json({ error: 'File not found in active storage. It may have been deleted or cleared after a server restart.' });
    return;
  }

  const reqOrgId = typeof req.query.orgId === 'string' ? req.query.orgId.trim() : '';
  const reqDocId = typeof req.query.docId === 'string' ? req.query.docId.trim() : '';
  const effectiveDocId =
    (record.documentId && ORG_ID_RE.test(record.documentId) ? record.documentId : '') ||
    (reqDocId && ORG_ID_RE.test(reqDocId) ? reqDocId : '');

  const [membership, isPlatformAdmin] = await Promise.all([
    fetchCallerMembership(idToken, record.orgId, user.uid),
    fetchCallerIsPlatformAdmin(idToken, user.uid),
  ]);

  let boundDocReadableByRules = false;
  let boundDocFileIdMatches = true;
  if (effectiveDocId && firestoreRestConfig && !isPlatformAdmin && membership.isMember) {
    const docCheck = await firestoreGetAsUser(
      firestoreRestConfig,
      idToken,
      `organizations/${record.orgId}/documents/${effectiveDocId}`,
    );
    boundDocReadableByRules = docCheck.status === 200 && Boolean(docCheck.doc);
    if (boundDocReadableByRules) {
      boundDocFileIdMatches = getFirestoreStringField(docCheck.doc, 'fileId') === fileId;
    }
  }

  const decision = evaluateFileReadAccess({
    callerUid: user.uid,
    recordOrgId: record.orgId,
    requestedOrgId: reqOrgId || undefined,
    uploaderUid: record.uploaderUid,
    membership,
    isPlatformAdmin,
    hasBoundDoc: Boolean(effectiveDocId),
    boundDocReadableByRules,
    boundDocFileIdMatches,
  });

  if (!decision.allowed) {
    res.status(decision.status).json({ error: decision.error || 'Access denied.' });
    return;
  }

  const filePath = resolveSafeUploadPath(record.storedName);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Stored file payload is unavailable.' });
    return;
  }

  const ext = path.extname(record.storedName).toLowerCase();
  const spec = ALLOWED_EXTENSIONS[ext];
  const wantsPreview = req.query.mode === 'preview' && Boolean(spec?.previewable);
  const safeName = sanitizeOriginalFilename(record.originalName);
  const encodedName = encodeURIComponent(safeName);

  res.setHeader('Content-Type', record.mimeType || 'application/octet-stream');
  res.setHeader('Content-Length', String(record.sizeBytes));
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    `${wantsPreview ? 'inline' : 'attachment'}; filename="${safeName}"; filename*=UTF-8''${encodedName}`,
  );

  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to read stored file.' });
    } else {
      res.end();
    }
  });
  stream.pipe(res);
});

app.delete('/api/files/:id', requireFirebaseUser, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  const idToken = req.idToken;
  if (!user || !idToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const fileId = String(req.params.id || '').trim();
  if (!UUID_RE.test(fileId)) {
    res.status(400).json({ error: 'Invalid file ID.' });
    return;
  }

  const index = readIndex();
  const record = index.get(fileId);
  if (!record) {
    res.status(200).json({ ok: true, deleted: false });
    return;
  }

  const reqOrgId = typeof req.query.orgId === 'string' ? req.query.orgId.trim() : '';
  const [membership, isPlatformAdmin] = await Promise.all([
    fetchCallerMembership(idToken, record.orgId, user.uid),
    fetchCallerIsPlatformAdmin(idToken, user.uid),
  ]);

  const decision = evaluateFileDeleteAccess({
    callerUid: user.uid,
    recordOrgId: record.orgId,
    requestedOrgId: reqOrgId || undefined,
    uploaderUid: record.uploaderUid,
    membership,
    isPlatformAdmin,
  });

  if (!decision.allowed) {
    res.status(decision.status).json({ error: decision.error || 'Access denied.' });
    return;
  }

  const filePath = resolveSafeUploadPath(record.storedName);
  if (filePath && fs.existsSync(filePath)) {
    try {
      await fs.promises.unlink(filePath);
    } catch {
      res.status(500).json({ error: 'Unable to delete file from storage.' });
      return;
    }
  }

  index.delete(fileId);
  writeIndex(index);
  res.json({ ok: true, deleted: true });
});

// ==================== ORBYTE AI MEETING INTELLIGENCE ====================

function handleGeminiError(res: Response, err: unknown, actionLabel: string): void {
  const errObj = err as { status?: number; code?: number | string; message?: string };
  const rawMessage = err instanceof Error ? err.message : String(errObj?.message || 'Unknown error');
  const status = typeof errObj?.status === 'number' ? errObj.status : 500;
  console.warn(`[meetings-ai] ${actionLabel} failed (status=${status}): ${rawMessage}`);

  if (!getGeminiApiKey()) {
    res.status(503).json({
      error: 'Server AI service is not configured yet. Add GEMINI_API_KEY in Settings > Secrets to enable AI transcription, summaries, and infographics.',
    });
    return;
  }
  if (status === 401 || status === 403 || /api key|permission|unauth/i.test(rawMessage)) {
    res.status(403).json({
      error: `AI authentication failed while trying to ${actionLabel}. Please verify GEMINI_API_KEY in Settings > Secrets.`,
    });
    return;
  }
  if (status === 429 || /quota|rate limit|resource_exhausted/i.test(rawMessage)) {
    res.status(429).json({
      error: `AI rate limit or quota reached while trying to ${actionLabel}. Please wait a moment and try again.`,
    });
    return;
  }
  const safeStatus = status >= 400 && status < 600 ? status : 500;
  res.status(safeStatus).json({
    error: `Failed to ${actionLabel}: ${rawMessage.slice(0, 260)}`,
  });
}

function parseTranscriptTextToSegments(
  rawText: string,
): Array<{ id: string; timestamp: string; speaker: string; text: string }> {
  const cleaned = rawText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const lines = cleaned.split('\n').map((l) => l.trim()).filter(Boolean);
  const segments: Array<{ id: string; timestamp: string; speaker: string; text: string }> = [];

  // Match lines like: [00:12] Speaker 1: Hello world  OR  00:12 - Speaker 1: Hello world
  const lineRe = /^\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s*(?:[-–—]\s*)?(?:([^:]{1,40}):\s*)?(.+)$/;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^```/.test(line)) continue;
    const match = line.match(lineRe);
    if (match) {
      const timestamp = match[1].length === 4 ? `0${match[1]}` : match[1];
      const speaker = (match[2] || '').trim() || 'Speaker';
      const text = (match[3] || '').trim();
      if (text) {
        segments.push({ id: `seg-${i + 1}`, timestamp, speaker, text });
      }
      continue;
    }

    // Fallback: speaker: text without timestamp
    const spkMatch = line.match(/^([A-Za-z][A-Za-z0-9\s._-]{0,32}):\s+(.+)$/);
    if (spkMatch && !/^https?$/i.test(spkMatch[1])) {
      segments.push({
        id: `seg-${i + 1}`,
        timestamp: segments.length > 0 ? segments[segments.length - 1].timestamp : '00:00',
        speaker: spkMatch[1].trim(),
        text: spkMatch[2].trim(),
      });
    } else if (segments.length > 0 && line.length < 280) {
      segments[segments.length - 1].text += ` ${line}`;
    } else {
      segments.push({
        id: `seg-${i + 1}`,
        timestamp: segments.length === 0 ? '00:00' : `~${segments.length}`,
        speaker: 'Unattributed',
        text: line,
      });
    }
  }

  return segments.slice(0, 300);
}

app.get('/api/meetings/status', requireFirebaseUser, (_req: AuthenticatedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    aiConfigured: getGeminiApiKey().length > 0,
    maxUploadMb: Math.round(MAX_MEDIA_SIZE_BYTES / (1024 * 1024)),
    maxInlineTranscribeMb: Math.round(MAX_AI_INLINE_BYTES / (1024 * 1024)),
    transcriptionModel: 'gemini-3.5-transcribe',
    videoTranscriptionModel: 'gemini-helium',
    summaryModel: 'gemini-helium',
  });
});

app.post(
  '/api/meetings/media/upload',
  requireFirebaseUser,
  (req: Request, res: Response, next: NextFunction) => {
    mediaUpload.single('file')(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          drainAndRespond(req, res, 413, { error: 'Media file exceeds the 100 MB upload limit.' });
          return;
        }
        const msg = err instanceof Error ? err.message : 'Invalid media upload request.';
        drainAndRespond(req, res, 400, { error: msg });
        return;
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res: Response) => {
    const user = req.user;
    const idToken = req.idToken;
    const file = req.file;
    if (!user || !idToken) {
      if (file?.path && fs.existsSync(file.path)) fs.unlinkSync(file.path);
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const rawOrgId = typeof req.body?.orgId === 'string' ? req.body.orgId.trim() : '';
    if (!ORG_ID_RE.test(rawOrgId)) {
      if (file?.path && fs.existsSync(file.path)) fs.unlinkSync(file.path);
      res.status(400).json({ error: 'Invalid organization ID.' });
      return;
    }
    const membership = await fetchCallerMembership(idToken, rawOrgId, user.uid);
    if (!membership.isMember) {
      const isAdmin = await fetchCallerIsPlatformAdmin(idToken, user.uid);
      if (!isAdmin) {
        if (file?.path && fs.existsSync(file.path)) fs.unlinkSync(file.path);
        res.status(403).json({ error: 'You must be an active member of this organization to upload recordings.' });
        return;
      }
    }
    if (!file || !file.path || file.size <= 0) {
      if (file?.path && fs.existsSync(file.path)) fs.unlinkSync(file.path);
      res.status(400).json({ error: 'Please select a non-empty audio or video file.' });
      return;
    }

    const cleanName = sanitizeOriginalFilename(file.originalname || 'recording');
    const ext = path.extname(cleanName).toLowerCase();
    const spec = ALLOWED_MEDIA_EXTENSIONS[ext];
    if (!spec) {
      if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
      res.status(400).json({ error: `Unsupported media extension (${ext || 'unknown'}).` });
      return;
    }

    const storedBase = path.basename(file.filename);
    const fileId = storedBase.replace(/\.[^.]+$/, '');
    const normalizedMime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
    const mediaKind: 'audio' | 'video' =
      ext === '.webm' && normalizedMime.startsWith('video/') ? 'video' : spec.kind;
    const effectiveMime =
      ext === '.webm' && normalizedMime.startsWith('video/')
        ? 'video/webm'
        : normalizedMime && normalizedMime !== 'application/octet-stream'
          ? normalizedMime
          : spec.defaultMime;

    const record: StoredMediaRecord = {
      id: fileId,
      orgId: rawOrgId,
      originalName: cleanName,
      storedName: storedBase,
      mimeType: effectiveMime,
      mediaKind,
      sizeBytes: file.size,
      uploaderUid: user.uid,
      uploaderEmail: (user.email || '').toLowerCase(),
      createdAt: new Date().toISOString(),
    };

    const index = readMediaIndex();
    index.set(fileId, record);
    writeMediaIndex(index);

    res.status(201).json({
      fileId: record.id,
      originalName: record.originalName,
      mimeType: record.mimeType,
      mediaKind: record.mediaKind,
      sizeBytes: record.sizeBytes,
      fileSize: formatFileSize(record.sizeBytes),
      inlineAiSupported: record.sizeBytes <= MAX_AI_INLINE_BYTES,
    });
  },
);

app.post('/api/meetings/media/:id/bind', requireFirebaseUser, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  const idToken = req.idToken;
  if (!user || !idToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const fileId = String(req.params.id || '').trim();
  const orgId = typeof req.body?.orgId === 'string' ? req.body.orgId.trim() : '';
  const meetingId = typeof req.body?.meetingId === 'string' ? req.body.meetingId.trim() : '';
  if (!UUID_RE.test(fileId) || !ORG_ID_RE.test(orgId) || !ORG_ID_RE.test(meetingId)) {
    res.status(400).json({ error: 'Valid fileId, orgId, and meetingId are required.' });
    return;
  }
  const index = readMediaIndex();
  const record = index.get(fileId);
  if (!record || record.orgId !== orgId) {
    res.status(404).json({ error: 'Recording record not found for this organization.' });
    return;
  }
  if (record.uploaderUid !== user.uid) {
    res.status(403).json({ error: 'Only the recording uploader can bind it to a meeting.' });
    return;
  }
  if (!firestoreRestConfig) {
    res.status(503).json({ error: 'Firestore verification is not configured.' });
    return;
  }
  const { status, doc } = await firestoreGetAsUser(
    firestoreRestConfig,
    idToken,
    `organizations/${orgId}/meetings/${meetingId}`,
  );
  if (status !== 200 || !doc || getFirestoreStringField(doc, 'mediaFileId') !== fileId) {
    res.status(403).json({ error: 'Meeting metadata verification failed.' });
    return;
  }
  record.meetingId = meetingId;
  index.set(fileId, record);
  writeMediaIndex(index);
  res.json({ ok: true, fileId, meetingId });
});

app.get('/api/meetings/media/:id', requireFirebaseUser, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  const idToken = req.idToken;
  if (!user || !idToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const fileId = String(req.params.id || '').trim();
  if (!UUID_RE.test(fileId)) {
    res.status(400).json({ error: 'Invalid media ID.' });
    return;
  }

  const index = readMediaIndex();
  const record = index.get(fileId);
  if (!record) {
    res.status(404).json({ error: 'Recording not found in active storage. It may have been removed or cleared after a server restart.' });
    return;
  }

  const reqOrgId = typeof req.query.orgId === 'string' ? req.query.orgId.trim() : '';
  const reqMeetingId = typeof req.query.meetingId === 'string' ? req.query.meetingId.trim() : '';
  const effectiveMeetingId =
    (record.meetingId && ORG_ID_RE.test(record.meetingId) ? record.meetingId : '') ||
    (reqMeetingId && ORG_ID_RE.test(reqMeetingId) ? reqMeetingId : '');

  const [membership, isPlatformAdmin] = await Promise.all([
    fetchCallerMembership(idToken, record.orgId, user.uid),
    fetchCallerIsPlatformAdmin(idToken, user.uid),
  ]);

  let boundDocReadableByRules = false;
  let boundDocFileIdMatches = true;
  if (effectiveMeetingId && firestoreRestConfig && !isPlatformAdmin && membership.isMember) {
    const mtgCheck = await firestoreGetAsUser(
      firestoreRestConfig,
      idToken,
      `organizations/${record.orgId}/meetings/${effectiveMeetingId}`,
    );
    boundDocReadableByRules = mtgCheck.status === 200 && Boolean(mtgCheck.doc);
    if (boundDocReadableByRules) {
      boundDocFileIdMatches = getFirestoreStringField(mtgCheck.doc, 'mediaFileId') === fileId;
    }
  }

  const decision = evaluateMediaReadAccess({
    callerUid: user.uid,
    recordOrgId: record.orgId,
    requestedOrgId: reqOrgId || undefined,
    uploaderUid: record.uploaderUid,
    membership,
    isPlatformAdmin,
    hasBoundDoc: Boolean(effectiveMeetingId),
    boundDocReadableByRules,
    boundDocFileIdMatches,
  });

  if (!decision.allowed) {
    res.status(decision.status).json({ error: decision.error || 'Access denied.' });
    return;
  }

  const filePath = resolveSafeUploadPath(record.storedName);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Stored recording file is unavailable.' });
    return;
  }

  const stat = fs.statSync(filePath);
  const total = stat.size;
  const range = req.headers.range;
  const safeName = sanitizeOriginalFilename(record.originalName);

  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  res.setHeader('Content-Type', record.mimeType || 'application/octet-stream');

  if (range) {
    const match = range.match(/bytes=(\d*)-(\d*)/);
    if (!match) {
      res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
      return;
    }
    const start = match[1] ? Number.parseInt(match[1], 10) : 0;
    const end = match[2] ? Math.min(Number.parseInt(match[2], 10), total - 1) : total - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
      res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
      return;
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
    res.setHeader('Content-Length', String(end - start + 1));
    const stream = fs.createReadStream(filePath, { start, end });
    stream.on('error', () => res.end());
    stream.pipe(res);
    return;
  }

  res.setHeader('Content-Length', String(total));
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to stream recording.' });
    } else {
      res.end();
    }
  });
  stream.pipe(res);
});

app.delete('/api/meetings/media/:id', requireFirebaseUser, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  const idToken = req.idToken;
  if (!user || !idToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const fileId = String(req.params.id || '').trim();
  if (!UUID_RE.test(fileId)) {
    res.status(400).json({ error: 'Invalid media ID.' });
    return;
  }
  const index = readMediaIndex();
  const record = index.get(fileId);
  if (!record) {
    res.json({ ok: true, deleted: false });
    return;
  }

  const reqOrgId = typeof req.query.orgId === 'string' ? req.query.orgId.trim() : '';
  const [membership, isPlatformAdmin] = await Promise.all([
    fetchCallerMembership(idToken, record.orgId, user.uid),
    fetchCallerIsPlatformAdmin(idToken, user.uid),
  ]);

  let meetingVisibility: string | null = null;
  if (record.meetingId && ORG_ID_RE.test(record.meetingId) && firestoreRestConfig && membership.isMember && record.uploaderUid !== user.uid && !isPlatformAdmin) {
    const mtgCheck = await firestoreGetAsUser(
      firestoreRestConfig,
      idToken,
      `organizations/${record.orgId}/meetings/${record.meetingId}`,
    );
    if (mtgCheck.status === 200 && mtgCheck.doc) {
      meetingVisibility = getFirestoreStringField(mtgCheck.doc, 'visibility');
    }
  }

  const decision = evaluateMediaDeleteAccess({
    callerUid: user.uid,
    recordOrgId: record.orgId,
    requestedOrgId: reqOrgId || undefined,
    uploaderUid: record.uploaderUid,
    membership,
    isPlatformAdmin,
    meetingVisibility,
  });

  if (!decision.allowed) {
    res.status(decision.status).json({ error: decision.error || 'Access denied.' });
    return;
  }
  const filePath = resolveSafeUploadPath(record.storedName);
  if (filePath && fs.existsSync(filePath)) {
    try {
      await fs.promises.unlink(filePath);
    } catch {
      res.status(500).json({ error: 'Unable to delete recording from storage.' });
      return;
    }
  }
  index.delete(fileId);
  writeMediaIndex(index);
  res.json({ ok: true, deleted: true });
});

app.post('/api/meetings/transcribe', requireFirebaseUser, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  const idToken = req.idToken;
  if (!user || !idToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!getGeminiApiKey()) {
    res.status(503).json({
      error: 'AI transcription is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const fileId = typeof req.body?.fileId === 'string' ? req.body.fileId.trim() : '';
  const orgId = typeof req.body?.orgId === 'string' ? req.body.orgId.trim() : '';
  const meetingId = typeof req.body?.meetingId === 'string' ? req.body.meetingId.trim() : '';
  const language = req.body?.language === 'en' ? 'en' : req.body?.language === 'mixed' ? 'mixed' : 'id';
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';

  if (!UUID_RE.test(fileId) || !ORG_ID_RE.test(orgId)) {
    res.status(400).json({ error: 'Valid fileId and orgId are required for transcription.' });
    return;
  }

  const [membership, isPlatformAdmin] = await Promise.all([
    fetchCallerMembership(idToken, orgId, user.uid),
    fetchCallerIsPlatformAdmin(idToken, user.uid),
  ]);
  if (!membership.isMember && !isPlatformAdmin) {
    res.status(403).json({ error: 'You are not a member of this organization.' });
    return;
  }

  if (!enforceAiRateLimit(res, user.uid, 'transcribe')) return;

  const index = readMediaIndex();
  const record = index.get(fileId);
  if (!record || record.orgId !== orgId) {
    res.status(404).json({ error: 'Recording file not found for this organization.' });
    return;
  }

  const effectiveMeetingId =
    (record.meetingId && ORG_ID_RE.test(record.meetingId) ? record.meetingId : '') ||
    (meetingId && ORG_ID_RE.test(meetingId) ? meetingId : '');

  let boundDocReadableByRules = false;
  let boundDocFileIdMatches = true;
  if (effectiveMeetingId && firestoreRestConfig && !isPlatformAdmin && membership.isMember) {
    const mtgCheck = await firestoreGetAsUser(
      firestoreRestConfig,
      idToken,
      `organizations/${orgId}/meetings/${effectiveMeetingId}`,
    );
    boundDocReadableByRules = mtgCheck.status === 200 && Boolean(mtgCheck.doc);
    if (boundDocReadableByRules) {
      boundDocFileIdMatches = getFirestoreStringField(mtgCheck.doc, 'mediaFileId') === fileId;
    }
  }

  const readDecision = evaluateMediaReadAccess({
    callerUid: user.uid,
    recordOrgId: record.orgId,
    requestedOrgId: orgId,
    uploaderUid: record.uploaderUid,
    membership,
    isPlatformAdmin,
    hasBoundDoc: Boolean(effectiveMeetingId),
    boundDocReadableByRules,
    boundDocFileIdMatches,
  });
  if (!readDecision.allowed) {
    res.status(readDecision.status).json({ error: readDecision.error || 'Not authorized to transcribe this recording.' });
    return;
  }

  const filePath = resolveSafeUploadPath(record.storedName);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Stored recording payload is unavailable on the server.' });
    return;
  }

  if (record.sizeBytes > MAX_AI_INLINE_BYTES) {
    res.status(413).json({
      error: `Recording is ${formatFileSize(record.sizeBytes)}, which exceeds the ${Math.round(MAX_AI_INLINE_BYTES / (1024 * 1024))} MB direct AI transcription limit. Please upload a shorter/compressed audio file or paste a transcript manually in the Transcript Viewer.`,
    });
    return;
  }

  const langLabel =
    language === 'en'
      ? 'English'
      : language === 'mixed'
        ? 'Bahasa Indonesia and English (keep each phrase in its original spoken language)'
        : 'Bahasa Indonesia';

  const promptText = [
    `Transcribe this ${record.mediaKind} recording${title ? ` titled "${title}"` : ''} verbatim.`,
    `Primary language: ${langLabel}.`,
    'Rules:',
    '- Format EVERY utterance on its own line strictly as: [MM:SS] Speaker Label: exact spoken text',
    '- Distinguish different speakers using neutral labels like Speaker 1, Speaker 2 when audibly distinguishable. If you cannot distinguish speakers, use Speaker 1. NEVER invent real names unless someone explicitly states their name in the recording.',
    '- Include accurate approximate timestamps starting at [00:00].',
    '- Do NOT summarize, embellish, translate, or fabricate anything that is not clearly spoken.',
    '- If there is silence or unintelligible speech, write [inaudible] rather than guessing.',
  ].join('\n');

  try {
    const base64Data = fs.readFileSync(filePath).toString('base64');
    const isVideo = record.mediaKind === 'video';
    const rawMime = record.mimeType || (isVideo ? 'video/mp4' : 'audio/webm');

    let interaction;
    if (isVideo) {
      interaction = await getAiClient().interactions.create({
        model: 'gemini-helium',
        input: [
          { type: 'video', data: base64Data, mime_type: rawMime },
          { type: 'text', text: promptText },
        ],
        store: false,
      });
    } else {
      interaction = await getAudioAiClient().interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          { type: 'audio', data: base64Data, mime_type: rawMime },
          { type: 'text', text: promptText },
        ],
        store: false,
      });
    }

    const rawText = String(interaction.output_text || '').trim();
    if (!rawText) {
      res.status(422).json({
        error: 'The AI returned an empty transcript. Ensure the recording has clear spoken audio and try again.',
      });
      return;
    }

    const segments = parseTranscriptTextToSegments(rawText);
    res.json({
      modelUsed: isVideo ? 'gemini-helium' : 'gemini-3.5-transcribe',
      rawText,
      segments,
      segmentCount: segments.length,
    });
  } catch (err) {
    handleGeminiError(res, err, 'transcribe recording');
  }
});

app.post('/api/meetings/summarize', requireFirebaseUser, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  const idToken = req.idToken;
  if (!user || !idToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!getGeminiApiKey()) {
    res.status(503).json({
      error: 'AI summarization is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const orgId = typeof req.body?.orgId === 'string' ? req.body.orgId.trim() : '';
  const meetingId = typeof req.body?.meetingId === 'string' ? req.body.meetingId.trim() : '';
  if (!ORG_ID_RE.test(orgId)) {
    res.status(400).json({ error: 'Valid orgId is required for AI summarization.' });
    return;
  }
  const [membership, isPlatformAdmin] = await Promise.all([
    fetchCallerMembership(idToken, orgId, user.uid),
    fetchCallerIsPlatformAdmin(idToken, user.uid),
  ]);
  if (!membership.isMember && !isPlatformAdmin) {
    res.status(403).json({ error: 'You are not a member of this organization.' });
    return;
  }
  if (meetingId && ORG_ID_RE.test(meetingId) && firestoreRestConfig && !isPlatformAdmin) {
    const mtgCheck = await firestoreGetAsUser(firestoreRestConfig, idToken, `organizations/${orgId}/meetings/${meetingId}`);
    if (mtgCheck.status !== 200 || !mtgCheck.doc) {
      res.status(403).json({ error: 'You do not have permission to summarize this meeting.' });
      return;
    }
  }
  if (!enforceAiRateLimit(res, user.uid, 'summarize')) return;

  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 160) : 'Meeting';
  const category = typeof req.body?.category === 'string' ? req.body.category.trim().slice(0, 80) : 'Org Meeting';
  const language = req.body?.language === 'en' ? 'en' : req.body?.language === 'mixed' ? 'mixed' : 'id';
  const rawSegments = Array.isArray(req.body?.segments) ? req.body.segments : [];

  const transcriptLines: string[] = [];
  for (const seg of rawSegments.slice(0, 300)) {
    if (!seg || typeof seg !== 'object') continue;
    const text = typeof seg.text === 'string' ? seg.text.trim() : '';
    if (!text) continue;
    const ts = typeof seg.timestamp === 'string' ? seg.timestamp.trim().slice(0, 16) : '';
    const spk = typeof seg.speaker === 'string' ? seg.speaker.trim().slice(0, 48) : 'Speaker';
    transcriptLines.push(`${ts ? `[${ts}] ` : ''}${spk}: ${text}`);
  }

  const transcriptBody = transcriptLines.join('\n').slice(0, 100000);
  if (transcriptBody.length < 20) {
    res.status(400).json({ error: 'Transcript is too short to summarize. Add or generate a transcript first.' });
    return;
  }

  const outputLang =
    language === 'en'
      ? 'English'
      : language === 'mixed'
        ? 'Bahasa Indonesia (matching dominant terminology from the transcript)'
        : 'Bahasa Indonesia';

  const summarySchema = {
    type: 'object',
    properties: {
      executiveSummary: { type: 'string' },
      keyPoints: { type: 'array', items: { type: 'string' } },
      importantTopics: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            topic: { type: 'string' },
            detail: { type: 'string' },
          },
          required: ['topic', 'detail'],
        },
      },
      decisions: { type: 'array', items: { type: 'string' } },
      actionItems: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            task: { type: 'string' },
            pic: { type: 'string' },
            deadline: { type: 'string' },
          },
          required: ['task', 'pic', 'deadline'],
        },
      },
      importantQuestions: { type: 'array', items: { type: 'string' } },
      followUpRecommendations: { type: 'array', items: { type: 'string' } },
      numericalHighlights: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            label: { type: 'string' },
            value: { type: 'number' },
            unit: { type: 'string' },
            context: { type: 'string' },
          },
          required: ['label', 'value', 'unit', 'context'],
        },
      },
    },
    required: [
      'executiveSummary',
      'keyPoints',
      'importantTopics',
      'decisions',
      'actionItems',
      'importantQuestions',
      'followUpRecommendations',
      'numericalHighlights',
    ],
  };

  try {
    const interaction = await getAiClient().interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: [
        'You are Orbyte Meeting Intelligence, a precise organizational documentation analyst.',
        `Write all output in ${outputLang}.`,
        'STRICT GROUNDING RULES (ZERO HALLUCINATION):',
        '- Derive every single point strictly from the provided transcript.',
        '- NEVER invent, guess, or fabricate decisions, speakers, PICs (person in charge), dates, deadlines, or numbers.',
        '- For actionItems: if no PIC is explicitly named, set pic to "Not specified". If no deadline is explicitly mentioned, set deadline to "Not specified". If no action items exist, return an empty array [].',
        '- For decisions: return [] if no clear decision/agreement was made.',
        '- For numericalHighlights: extract ONLY explicit quantitative figures mentioned in the transcript (budgets, counts, percentages, targets, durations). If none exist, return [].',
        '- Keep followUpRecommendations strictly practical next steps grounded in open topics from the transcript, clearly framed as recommendations.',
      ].join('\n'),
      input: [
        `Meeting Title: ${title}`,
        `Category: ${category}`,
        '',
        'TRANSCRIPT:',
        transcriptBody,
      ].join('\n'),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: summarySchema,
      },
    });

    const outputText = String(interaction.output_text || '').trim();
    const parsed = JSON.parse(outputText) as Record<string, unknown>;
    res.json({
      modelUsed: 'gemini-helium',
      summary: parsed,
    });
  } catch (err) {
    handleGeminiError(res, err, 'generate meeting summary');
  }
});

app.post('/api/meetings/infographic', requireFirebaseUser, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  const idToken = req.idToken;
  if (!user || !idToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!getGeminiApiKey()) {
    res.status(503).json({
      error: 'AI infographic generation is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const orgId = typeof req.body?.orgId === 'string' ? req.body.orgId.trim() : '';
  const meetingId = typeof req.body?.meetingId === 'string' ? req.body.meetingId.trim() : '';
  if (!ORG_ID_RE.test(orgId)) {
    res.status(400).json({ error: 'Valid orgId is required for AI infographic generation.' });
    return;
  }
  const [membership, isPlatformAdmin] = await Promise.all([
    fetchCallerMembership(idToken, orgId, user.uid),
    fetchCallerIsPlatformAdmin(idToken, user.uid),
  ]);
  if (!membership.isMember && !isPlatformAdmin) {
    res.status(403).json({ error: 'You are not a member of this organization.' });
    return;
  }
  if (meetingId && ORG_ID_RE.test(meetingId) && firestoreRestConfig && !isPlatformAdmin) {
    const mtgCheck = await firestoreGetAsUser(firestoreRestConfig, idToken, `organizations/${orgId}/meetings/${meetingId}`);
    if (mtgCheck.status !== 200 || !mtgCheck.doc) {
      res.status(403).json({ error: 'You do not have permission to generate an infographic for this meeting.' });
      return;
    }
  }
  if (!enforceAiRateLimit(res, user.uid, 'infographic')) return;

  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : 'Meeting Overview';
  const language = req.body?.language === 'en' ? 'en' : req.body?.language === 'mixed' ? 'mixed' : 'id';
  const allowedFormats = ['mind_map', 'key_points', 'flow_diagram', 'timeline', 'decision_tree', 'stats'] as const;
  const rawFormat = typeof req.body?.format === 'string' ? req.body.format : 'key_points';
  const format = (allowedFormats as readonly string[]).includes(rawFormat) ? rawFormat : 'key_points';
  const summary = req.body?.summary;

  if (!summary || typeof summary !== 'object') {
    res.status(400).json({ error: 'A meeting summary is required before generating an infographic.' });
    return;
  }
  if (JSON.stringify(summary).length > 35000) {
    res.status(413).json({ error: 'Meeting summary payload exceeds the allowed size limit.' });
    return;
  }

  const outputLang = language === 'en' ? 'English' : 'Bahasa Indonesia';

  const infographicSchema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      subtitle: { type: 'string' },
      centerLabel: { type: 'string' },
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            label: { type: 'string' },
            detail: { type: 'string' },
            tag: { type: 'string' },
            children: { type: 'array', items: { type: 'string' } },
          },
          required: ['label', 'detail', 'tag', 'children'],
        },
      },
      stats: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            label: { type: 'string' },
            value: { type: 'number' },
            unit: { type: 'string' },
          },
          required: ['label', 'value', 'unit'],
        },
      },
    },
    required: ['title', 'subtitle', 'centerLabel', 'items', 'stats'],
  };

  const formatGuide: Record<string, string> = {
    mind_map: 'Create 4 to 6 main branches in "items", each with a concise label (max 4 words), short detail, category tag, and 2 to 3 concise sub-points in "children".',
    key_points: 'Create 4 to 6 high-impact takeaway cards in "items" (concise label max 5 words, clear 1-sentence detail, short tag like Decision/Action/Insight/Topic, empty children).',
    flow_diagram: 'Create 4 to 6 sequential discussion/process stages in "items" ordered logically from opening to next steps (concise label, short detail, tag "Stage 1" etc., up to 2 sub-notes in children).',
    timeline: 'Create 4 to 6 chronological milestones/deadlines/stages in "items". Put actual mentioned date/deadline/phase in "tag" (never invent dates — use "Phase 1", "Phase 2" if no dates were stated).',
    decision_tree: 'Create 3 to 5 root decision/question nodes in "items". Put the decision/question in "label", reasoning/context in "detail", status tag ("Decided" / "Open" / "Next Step"), and 2 concrete outcomes/branches in "children".',
    stats: 'Populate "stats" ONLY with verified numeric figures from summary.numericalHighlights (if none exist, keep stats empty [] and summarize key count breakdowns strictly from the summary object such as counts of topics, decisions, action items, open questions). Also put 3 to 4 brief context notes in "items".',
  };

  try {
    const interaction = await getAiClient().interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: [
        'You design structured Cosmic Orbit infographic blueprints strictly from verified meeting summaries.',
        `Write all text in ${outputLang}.`,
        'NEVER fabricate facts, numbers, deadlines, or decisions not present in the provided summary.',
        formatGuide[format] || formatGuide.key_points,
        'Keep every label punchy and readable inside visual diagram cards.',
      ].join('\n'),
      input: [
        `Format: ${format}`,
        `Meeting Title: ${title}`,
        'VERIFIED MEETING SUMMARY JSON:',
        JSON.stringify(summary).slice(0, 30000),
      ].join('\n'),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: infographicSchema,
      },
    });

    const outputText = String(interaction.output_text || '').trim();
    const parsed = JSON.parse(outputText) as Record<string, unknown>;
    res.json({
      modelUsed: 'gemini-helium',
      infographic: {
        format,
        ...parsed,
      },
    });
  } catch (err) {
    handleGeminiError(res, err, 'generate infographic blueprint');
  }
});

async function startServer(): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = (err as { status?: number })?.status || 500;
    const msg = status === 413 ? 'Upload request exceeds the server size limit.' : 'Unexpected server error.';
    if (!res.headersSent) {
      res.status(status).json({ error: msg });
    }
  });

  app.listen(PORT, HOST, () => {
    console.log(`CampusOS server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err: unknown) => {
  console.error('Failed to start CampusOS server:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});
