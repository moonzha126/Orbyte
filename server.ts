import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import multer from 'multer';
import dotenv from 'dotenv';

dotenv.config();

interface FirebaseAppletConfig {
  projectId?: string;
}

interface StoredFileRecord {
  id: string;
  orgId: string;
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
}

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
const BOOTSTRAP_ADMIN_EMAIL = (process.env.BOOTSTRAP_ADMIN_EMAIL || 'moon.zha126@gmail.com').toLowerCase();
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const INDEX_PATH = path.resolve(UPLOADS_DIR, '.index.json');
const ORG_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_JSON_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB binary limit for base64 fallback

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

function loadFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
      return parsed.projectId;
    }
    return null;
  } catch {
    return null;
  }
}

const firebaseProjectId = loadFirebaseProjectId();
const adminApp = getApps().length
  ? getApp()
  : initializeApp(firebaseProjectId ? { projectId: firebaseProjectId } : undefined);
const adminAuth = getAuth(adminApp);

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

const app = express();
app.disable('x-powered-by');

app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const defaultJsonParser = express.json({ limit: '1mb' });
app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.path === '/api/files/upload-json') {
    next();
    return;
  }
  defaultJsonParser(req, res, next);
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'campusos-file-vault' });
});

function saveValidatedUpload(
  res: Response,
  user: DecodedIdToken,
  rawOrgId: string,
  originalName: string,
  rawMimeType: string,
  buffer: Buffer,
): void {
  if (!ORG_ID_RE.test(rawOrgId)) {
    res.status(400).json({ error: 'Invalid organization ID.' });
    return;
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

  fs.writeFileSync(targetPath, buffer);

  const record: StoredFileRecord = {
    id: fileId,
    orgId: rawOrgId,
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
  (req: AuthenticatedRequest, res: Response) => {
    const user = req.user;
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const rawOrgId = typeof req.body?.orgId === 'string' ? req.body.orgId.trim() : '';
    const file = req.file;
    if (!file || !file.buffer || file.size <= 0) {
      res.status(400).json({ error: 'Please select a non-empty file to upload.' });
      return;
    }
    saveValidatedUpload(res, user, rawOrgId, file.originalname || 'file', file.mimetype || '', file.buffer);
  },
);

app.post(
  '/api/files/upload-json',
  requireFirebaseUser,
  express.json({ limit: '22mb' }),
  (req: AuthenticatedRequest, res: Response) => {
    const user = req.user;
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const rawOrgId = typeof req.body?.orgId === 'string' ? req.body.orgId.trim() : '';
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
    saveValidatedUpload(res, user, rawOrgId, fileName, mimeType, buffer);
  },
);

app.get('/api/files/:id', requireFirebaseUser, (req: AuthenticatedRequest, res: Response) => {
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

app.delete('/api/files/:id', requireFirebaseUser, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user;
  if (!user) {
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

  const isUploader = record.uploaderUid === user.uid;
  const isAdmin = Boolean(user.email_verified && (user.email || '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL);
  if (!isUploader && !isAdmin) {
    res.status(403).json({ error: 'Only the file uploader or workspace admin can delete this file.' });
    return;
  }

  const filePath = resolveSafeUploadPath(record.storedName);
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      res.status(500).json({ error: 'Unable to delete file from storage.' });
      return;
    }
  }

  index.delete(fileId);
  writeIndex(index);
  res.json({ ok: true, deleted: true });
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
