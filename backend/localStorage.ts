import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Pool } from 'pg';
import { localSessionToken } from './localAuthRoutes';
import { resolveLocalSession } from './localAuth';
import { logger } from './logger';
import { isStrictGlbBinary, optimizeUploadedImageBuffer, type SupportedUploadImageExt } from './imageOptimizer';

const MAX_ABS_FILE_BYTES = 10 * 1024 * 1024;
const MAX_GLB_FILE_BYTES = 50 * 1024 * 1024;
const CHAT_ATTACHMENT_MAX_BYTES = 1024 * 1024; // Strict 1 MB limit for chat images
const MIN_CHUNK_BYTES = 16 * 1024;
const MAX_CHUNK_BYTES = 256 * 1024;
const MAX_TOTAL_CHUNKS = 512;
const MAX_OPEN_SESSIONS_PER_USER = 12;
const CHUNK_SESSION_TTL_MS = 30 * 60 * 1000;

const SAFE_UID_RE = /^[a-zA-Z0-9_-]{1,100}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_MEDIA_FILE_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|glb)$/i;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

type UploadCategory = 'catalog' | 'exhibition' | 'chat-attachment' | 'sculpture-glb';

interface ChunkUploadMeta {
  uploadId: string;
  ownerUid: string;
  category?: UploadCategory;
  totalSize: number;
  chunkSize: number;
  totalChunks: number;
  totalSha256: string | null;
  createdAt: number;
  updatedAt: number;
}

function imageType(buffer: Buffer): string | null {
  if (buffer.length >= 12 && buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (buffer.length >= 12 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

function isValidGlbBinary(buffer: Buffer): boolean {
  return isStrictGlbBinary(buffer);
}

function resolveWithin(baseDir: string, ...segments: string[]): string {
  const resolvedBase = path.resolve(baseDir);
  const target = path.resolve(resolvedBase, ...segments);
  if (target !== resolvedBase && !target.startsWith(resolvedBase + path.sep)) {
    throw new Error('Path confinement violation');
  }
  return target;
}

function getActorMaxBytes(actor: any, category: UploadCategory = 'catalog'): number {
  if (category === 'chat-attachment') return CHAT_ATTACHMENT_MAX_BYTES;
  if (category === 'sculpture-glb') return MAX_GLB_FILE_BYTES;
  if (actor.role === 'admin') return MAX_ABS_FILE_BYTES;
  const configured = Number(actor.max_image_size_mb || 2.5) * 1024 * 1024;
  if (!Number.isFinite(configured) || configured <= 0) return Math.round(2.5 * 1024 * 1024);
  return Math.min(MAX_ABS_FILE_BYTES, Math.max(256 * 1024, Math.round(configured)));
}

function expectedChunkBytes(meta: ChunkUploadMeta, index: number): number {
  if (index < meta.totalChunks - 1) return meta.chunkSize;
  const remainder = meta.totalSize - index * meta.chunkSize;
  return remainder > 0 ? remainder : 0;
}

function safeTimingEqualHex(a: string, b: string): boolean {
  if (!SHA256_HEX_RE.test(a) || !SHA256_HEX_RE.test(b)) return false;
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

async function readSessionMeta(tmpRoot: string, actorUid: string, uploadId: string): Promise<{ sessionDir: string; meta: ChunkUploadMeta } | null> {
  if (!SAFE_UID_RE.test(actorUid) || !UUID_RE.test(uploadId)) return null;
  const sessionDir = resolveWithin(tmpRoot, actorUid, uploadId);
  const metaPath = resolveWithin(sessionDir, 'meta.json');
  try {
    const raw = await fs.readFile(metaPath, 'utf-8');
    const parsed = JSON.parse(raw) as ChunkUploadMeta;
    if (
      !parsed ||
      parsed.ownerUid !== actorUid ||
      parsed.uploadId !== uploadId ||
      !Number.isSafeInteger(parsed.totalSize) ||
      !Number.isSafeInteger(parsed.chunkSize) ||
      !Number.isSafeInteger(parsed.totalChunks) ||
      parsed.totalSize <= 0 ||
      parsed.totalChunks <= 0 ||
      parsed.totalChunks > MAX_TOTAL_CHUNKS
    ) {
      return null;
    }
    if (Date.now() - parsed.updatedAt > CHUNK_SESSION_TTL_MS) {
      await fs.rm(sessionDir, { recursive: true, force: true }).catch(() => {});
      return null;
    }
    return { sessionDir, meta: parsed };
  } catch (err: any) {
    if (err?.code !== 'ENOENT') {
      logger.warn('storage.meta_read_failed', 'Failed to read chunk upload session metadata', err, { uploadId });
    }
    return null;
  }
}

async function cleanupExpiredUserSessions(userTmpDir: string): Promise<number> {
  let activeCount = 0;
  try {
    const entries = await fs.readdir(userTmpDir, { withFileTypes: true });
    const now = Date.now();
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const dir = resolveWithin(userTmpDir, entry.name);
      try {
        const metaRaw = await fs.readFile(resolveWithin(dir, 'meta.json'), 'utf-8');
        const meta = JSON.parse(metaRaw) as Partial<ChunkUploadMeta>;
        if (!meta.updatedAt || now - meta.updatedAt > CHUNK_SESSION_TTL_MS) {
          await fs.rm(dir, { recursive: true, force: true }).catch((rmErr) => logger.warn('storage.cleanup_rm_failed', 'Failed removing expired upload session dir', rmErr));
        } else {
          activeCount++;
        }
      } catch (err: any) {
        if (err?.code !== 'ENOENT') {
          logger.warn('storage.cleanup_meta_failed', 'Invalid upload session metadata during cleanup', err);
        }
        const stat = await fs.stat(dir).catch(() => null);
        if (!stat || now - stat.mtimeMs > CHUNK_SESSION_TTL_MS) {
          await fs.rm(dir, { recursive: true, force: true }).catch((rmErr) => logger.warn('storage.cleanup_rm_failed', 'Failed removing stale upload dir', rmErr));
        } else {
          activeCount++;
        }
      }
    }
  } catch (err: any) {
    if (err?.code !== 'ENOENT') {
      logger.warn('storage.cleanup_scan_failed', 'Failed scanning temp upload sessions', err);
    }
  }
  return activeCount;
}

export function localStorageRouter(pool: Pool, dataDirectory: string) {
  const root = path.resolve(dataDirectory, 'uploads');
  const tmpRoot = path.resolve(dataDirectory, 'uploads-tmp');
  const router = express.Router();
  const completingUploads = new Set<string>();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_ABS_FILE_BYTES, files: 1 } });

  // Authentication, role, suspension, and membership expiration enforcement
  router.use(async (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.status(401).json({ error: 'Authentication required.' });
      if (!['admin', 'seller', 'visitor'].includes(actor.role) || !SAFE_UID_RE.test(actor.uid)) {
        return res.status(403).json({ error: 'Upload not permitted.' });
      }
      if (actor.is_suspended) {
        return res.status(403).json({ error: 'حساب کاربری شما مسدود شده است.' });
      }
      if (actor.role === 'seller' && actor.membership_expires_at && Number(actor.membership_expires_at) < Date.now()) {
        return res.status(403).json({ error: 'اعتبار عضویت غرفه به پایان رسیده است.' });
      }
      res.locals.actor = actor;
      next();
    } catch (err) {
      logger.error('storage.auth_failed', 'Failed to resolve upload session actor', err);
      return res.status(503).json({ error: 'Authentication service unavailable.' });
    }
  });

  // Require X-Requested-With header on chunked mutation endpoints as anti-CSRF defense alongside SameSite cookie + Origin check
  function requireXhrHeader(req: express.Request, res: express.Response, next: express.NextFunction) {
    if (req.get('x-requested-with') !== 'XMLHttpRequest') {
      return res.status(403).json({ error: 'Invalid upload request header.' });
    }
    return next();
  }

  // 1) Initialize resumable chunked upload session
  router.post('/init', requireXhrHeader, async (req, res) => {
    const actor = res.locals.actor;
    const { totalSize, chunkSize, totalChunks, totalSha256, category: rawCategory } = req.body || {};
    const category: UploadCategory =
      rawCategory === 'chat-attachment'
        ? 'chat-attachment'
        : rawCategory === 'sculpture-glb'
          ? 'sculpture-glb'
          : rawCategory === 'exhibition'
            ? 'exhibition'
            : 'catalog';

    if (actor.role === 'visitor' && category !== 'chat-attachment') {
      return res.status(403).json({ error: 'Upload not permitted for customer catalog.' });
    }
    if (category === 'sculpture-glb' && actor.role === 'seller' && !actor.sculpture_ar_enabled) {
      return res.status(403).json({ error: 'امکان بارگذاری مدل سه‌بعدی مجسمه (GLB) توسط مدیریت برای شما فعال نشده است.' });
    }

    const maxAllowedBytes = getActorMaxBytes(actor, category);

    if (!Number.isSafeInteger(totalSize) || totalSize <= 0 || totalSize > maxAllowedBytes) {
      return res.status(400).json({
        error:
          category === 'chat-attachment'
            ? 'حجم تصویر در چت نباید بیشتر از ۱ مگابایت باشد.'
            : category === 'sculpture-glb'
              ? 'حجم فایل GLB نباید بیشتر از ۵۰ مگابایت باشد.'
              : 'Image exceeds your account size limit or is invalid.',
      });
    }
    if (!Number.isSafeInteger(totalChunks) || totalChunks <= 0 || totalChunks > MAX_TOTAL_CHUNKS) {
      return res.status(400).json({ error: 'Invalid chunk count.' });
    }
    const validChunkSize =
      Number.isSafeInteger(chunkSize) &&
      chunkSize <= MAX_CHUNK_BYTES &&
      (chunkSize >= MIN_CHUNK_BYTES || (totalChunks === 1 && chunkSize === totalSize));
    if (!validChunkSize) {
      return res.status(400).json({ error: 'Invalid chunk size.' });
    }
    if (Math.ceil(totalSize / chunkSize) !== totalChunks) {
      return res.status(400).json({ error: 'Chunk count does not match total file size.' });
    }
    let normalizedTotalSha256: string | null = null;
    if (totalSha256 !== undefined && totalSha256 !== null && totalSha256 !== '') {
      if (typeof totalSha256 !== 'string' || !SHA256_HEX_RE.test(totalSha256.trim().toLowerCase())) {
        return res.status(400).json({ error: 'Invalid file checksum format.' });
      }
      normalizedTotalSha256 = totalSha256.trim().toLowerCase();
    }

    const userTmpDir = resolveWithin(tmpRoot, actor.uid);
    const activeCount = await cleanupExpiredUserSessions(userTmpDir);
    if (activeCount >= MAX_OPEN_SESSIONS_PER_USER) {
      return res.status(429).json({ error: 'تعداد نشست‌های آپلود همزمان بیش از حد مجاز است. لطفاً چند لحظه بعد تلاش کنید.' });
    }

    const uploadId = crypto.randomUUID();
    const sessionDir = resolveWithin(userTmpDir, uploadId);
    const now = Date.now();
    const meta: ChunkUploadMeta = {
      uploadId,
      ownerUid: actor.uid,
      category,
      totalSize,
      chunkSize,
      totalChunks,
      totalSha256: normalizedTotalSha256,
      createdAt: now,
      updatedAt: now,
    };

    try {
      await fs.mkdir(sessionDir, { recursive: true, mode: 0o700 });
      await fs.writeFile(resolveWithin(sessionDir, 'meta.json'), JSON.stringify(meta), { flag: 'wx', mode: 0o600 });
      return res.status(201).json({ uploadId, chunkSize, totalChunks });
    } catch (err) {
      logger.error('storage.init_failed', 'Could not initialize chunked upload session', err, { category });
      await fs.rm(sessionDir, { recursive: true, force: true }).catch(() => {});
      return res.status(503).json({ error: 'Could not initialize upload session.' });
    }
  });

  // 2) Query received valid chunks for seamless resume after connection drop
  router.get('/status/:uploadId', async (req, res) => {
    const actor = res.locals.actor;
    const session = await readSessionMeta(tmpRoot, actor.uid, req.params.uploadId);
    if (!session) return res.status(404).json({ error: 'Upload session not found or expired.' });

    const { sessionDir, meta } = session;
    const receivedChunks: number[] = [];
    for (let idx = 0; idx < meta.totalChunks; idx++) {
      const partPath = resolveWithin(sessionDir, `${idx}.part`);
      try {
        const stat = await fs.stat(partPath);
        if (stat.isFile() && stat.size === expectedChunkBytes(meta, idx)) {
          receivedChunks.push(idx);
        }
      } catch (err: any) {
        if (err?.code !== 'ENOENT') {
          logger.warn('storage.status_stat_failed', 'Unexpected error reading upload chunk status', err, {
            uploadId: meta.uploadId,
            chunkIdx: idx,
          });
        }
      }
    }
    return res.json({
      uploadId: meta.uploadId,
      totalChunks: meta.totalChunks,
      totalSize: meta.totalSize,
      receivedChunks,
    });
  });

  // 3) Upload an individual binary chunk with atomic rename & optional SHA-256 verification
  router.put(
    '/chunk/:uploadId/:index',
    requireXhrHeader,
    express.raw({ type: 'application/octet-stream', limit: '300kb' }),
    async (req, res) => {
      const actor = res.locals.actor;
      const { uploadId, index } = req.params;
      if (!/^\d{1,3}$/.test(index)) {
        return res.status(400).json({ error: 'Invalid chunk index.' });
      }
      const chunkIdx = Number.parseInt(index, 10);
      const session = await readSessionMeta(tmpRoot, actor.uid, uploadId);
      if (!session) return res.status(404).json({ error: 'Upload session not found or expired.' });

      const { sessionDir, meta } = session;
      if (!Number.isSafeInteger(chunkIdx) || chunkIdx < 0 || chunkIdx >= meta.totalChunks) {
        return res.status(400).json({ error: 'Chunk index out of bounds.' });
      }
      if (!Buffer.isBuffer(req.body)) {
        return res.status(415).json({ error: 'Binary octet-stream chunk body required.' });
      }

      const expectedLen = expectedChunkBytes(meta, chunkIdx);
      if (req.body.length !== expectedLen) {
        return res.status(400).json({ error: 'Incomplete or mismatched chunk byte length.' });
      }

      const claimedChunkSha = req.get('x-chunk-sha256')?.trim().toLowerCase();
      if (claimedChunkSha) {
        if (!SHA256_HEX_RE.test(claimedChunkSha)) {
          return res.status(400).json({ error: 'Invalid chunk checksum header.' });
        }
        const actualSha = crypto.createHash('sha256').update(req.body).digest('hex');
        if (!safeTimingEqualHex(claimedChunkSha, actualSha)) {
          return res.status(422).json({ error: 'Chunk checksum mismatch (corrupted transfer).' });
        }
      }

      const partPath = resolveWithin(sessionDir, `${chunkIdx}.part`);
      const tempWritePath = resolveWithin(sessionDir, `${chunkIdx}.part.tmp-${crypto.randomUUID()}`);
      try {
        await fs.writeFile(tempWritePath, req.body, { flag: 'wx', mode: 0o600 });
        await fs.rename(tempWritePath, partPath);
        meta.updatedAt = Date.now();
        await fs.writeFile(resolveWithin(sessionDir, 'meta.json'), JSON.stringify(meta), { mode: 0o600 }).catch((metaErr) => {
          logger.warn('storage.meta_touch_failed', 'Failed updating chunk upload timestamp', metaErr, { uploadId });
        });
        return res.json({ ok: true, index: chunkIdx, size: req.body.length });
      } catch (err) {
        logger.error('storage.chunk_persist_failed', 'Failed persisting upload chunk', err, { uploadId, chunkIdx });
        await fs.rm(tempWritePath, { force: true }).catch(() => {});
        return res.status(503).json({ error: 'Could not persist chunk.' });
      }
    }
  );

  // 4) Assemble verified chunks, check full SHA-256 + binary magic bytes, and store final image
  router.post('/complete/:uploadId', requireXhrHeader, async (req, res) => {
    const actor = res.locals.actor;
    const { uploadId } = req.params;
    const lockKey = `${actor.uid}:${uploadId}`;
    if (completingUploads.has(lockKey)) {
      return res.status(409).json({ error: 'Upload completion already in progress.' });
    }
    completingUploads.add(lockKey);

    try {
      const session = await readSessionMeta(tmpRoot, actor.uid, uploadId);
      if (!session) return res.status(404).json({ error: 'Upload session not found or expired.' });

      const { sessionDir, meta } = session;
      const category: UploadCategory =
        meta.category === 'chat-attachment'
          ? 'chat-attachment'
          : meta.category === 'sculpture-glb'
            ? 'sculpture-glb'
            : meta.category === 'exhibition'
              ? 'exhibition'
              : 'catalog';
      if (actor.role === 'visitor' && category !== 'chat-attachment') {
        await fs.rm(sessionDir, { recursive: true, force: true }).catch(() => {});
        return res.status(403).json({ error: 'Upload not permitted.' });
      }
      if (category === 'sculpture-glb' && actor.role === 'seller' && !actor.sculpture_ar_enabled) {
        await fs.rm(sessionDir, { recursive: true, force: true }).catch(() => {});
        return res.status(403).json({ error: 'امکان بارگذاری مدل سه‌بعدی مجسمه فعال نیست.' });
      }
      const maxAllowedBytes = getActorMaxBytes(actor, category);
      if (meta.totalSize > maxAllowedBytes) {
        await fs.rm(sessionDir, { recursive: true, force: true }).catch(() => {});
        return res.status(400).json({
          error:
            category === 'chat-attachment'
              ? 'حجم تصویر در چت نباید بیشتر از ۱ مگابایت باشد.'
              : category === 'sculpture-glb'
                ? 'حجم فایل GLB نباید بیشتر از ۵۰ مگابایت باشد.'
                : 'Image exceeds your account size limit.',
        });
      }

      const missingChunks: number[] = [];
      const buffers: Buffer[] = [];
      let totalCollected = 0;

      for (let idx = 0; idx < meta.totalChunks; idx++) {
        const partPath = resolveWithin(sessionDir, `${idx}.part`);
        const expectedLen = expectedChunkBytes(meta, idx);
        try {
          const buf = await fs.readFile(partPath);
          if (buf.length !== expectedLen) {
            missingChunks.push(idx);
          } else {
            buffers.push(buf);
            totalCollected += buf.length;
          }
        } catch (err: any) {
          if (err?.code !== 'ENOENT') {
            logger.warn('storage.chunk_read_failed', 'Failed reading upload chunk during assembly', err, {
              uploadId,
              chunkIdx: idx,
            });
          }
          missingChunks.push(idx);
        }
      }

      if (missingChunks.length > 0) {
        return res.status(409).json({
          error: 'برخی قطعات تصویر ناقص یا ارسال نشده‌اند.',
          missingChunks,
        });
      }

      if (totalCollected !== meta.totalSize) {
        await fs.rm(sessionDir, { recursive: true, force: true }).catch(() => {});
        return res.status(400).json({ error: 'Assembled file size mismatch.' });
      }

      const assembled = Buffer.concat(buffers, totalCollected);
      if (meta.totalSha256) {
        const actualTotalSha = crypto.createHash('sha256').update(assembled).digest('hex');
        if (!safeTimingEqualHex(meta.totalSha256, actualTotalSha)) {
          await fs.rm(sessionDir, { recursive: true, force: true }).catch(() => {});
          return res.status(422).json({ error: 'File integrity checksum mismatch.' });
        }
      }

      let finalBuffer: Buffer = assembled;
      let extension: string | null = null;
      if (category === 'sculpture-glb') {
        if (!isValidGlbBinary(assembled)) {
          await fs.rm(sessionDir, { recursive: true, force: true }).catch(() => {});
          return res.status(400).json({ error: 'فایل انتخابی یک مدل سه‌بعدی معتبر با فرمت استاندارد GLB (glTF 2.0) نیست.' });
        }
        extension = 'glb';
      } else {
        const detectedExt = imageType(assembled) as SupportedUploadImageExt | null;
        if (!detectedExt) {
          await fs.rm(sessionDir, { recursive: true, force: true }).catch(() => {});
          return res.status(400).json({ error: 'Only JPEG, PNG and WebP images are supported.' });
        }
        try {
          const opt = await optimizeUploadedImageBuffer(assembled, detectedExt);
          finalBuffer = opt.buffer;
          extension = opt.ext;
        } catch (sanErr: any) {
          await fs.rm(sessionDir, { recursive: true, force: true }).catch(() => {});
          return res.status(400).json({
            error: sanErr?.message || 'ساختار تصویر نامعتبر یا ناامن است و آپلود آن رد شد.',
          });
        }
      }

      const finalFileName = `${crypto.randomUUID()}.${extension}`;
      const userUploadDir = resolveWithin(root, actor.uid);
      const finalPath = resolveWithin(userUploadDir, finalFileName);
      await fs.mkdir(userUploadDir, { recursive: true });
      await fs.writeFile(finalPath, finalBuffer, { flag: 'wx', mode: 0o600 });
      await fs.rm(sessionDir, { recursive: true, force: true }).catch(() => {});

      return res.status(201).json({ url: `/media/${actor.uid}/${finalFileName}`, sizeBytes: finalBuffer.length });
    } catch (err) {
      logger.error('storage.complete_failed', 'Failed finalizing chunked upload', err, { uploadId });
      return res.status(503).json({ error: 'File could not be finalized.' });
    } finally {
      completingUploads.delete(lockKey);
    }
  });

  // 5) Abort and clean up an interrupted upload session
  router.delete('/abort/:uploadId', requireXhrHeader, async (req, res) => {
    const actor = res.locals.actor;
    const { uploadId } = req.params;
    if (!UUID_RE.test(uploadId)) return res.sendStatus(400);
    try {
      const sessionDir = resolveWithin(tmpRoot, actor.uid, uploadId);
      await fs.rm(sessionDir, { recursive: true, force: true });
      return res.json({ ok: true });
    } catch (err) {
      logger.warn('storage.abort_failed', 'Failed cleaning up aborted upload session', err, { uploadId });
      return res.status(503).json({ error: 'Could not clean up upload session.' });
    }
  });

  // Legacy single-shot multipart upload (preserved for small direct callers)
  router.post('/', (req, res) => {
    const actor = res.locals.actor;
    const category: UploadCategory = req.query.category === 'chat-attachment' ? 'chat-attachment' : 'catalog';
    if (actor.role === 'visitor' && category !== 'chat-attachment') {
      return res.status(403).json({ error: 'Upload not permitted.' });
    }
    upload.single('file')(req, res, async (error) => {
      if (error || !req.file) return res.status(400).json({ error: 'Invalid file or file exceeds 10 MB.' });
      const detectedExt = imageType(req.file.buffer) as SupportedUploadImageExt | null;
      if (!detectedExt) return res.status(400).json({ error: 'Only JPEG, PNG and WebP images are supported.' });
      const maxSize = getActorMaxBytes(actor, category);
      if ((actor.role === 'seller' || category === 'chat-attachment') && req.file.size > maxSize) {
        return res.status(400).json({
          error:
            category === 'chat-attachment'
              ? 'حجم تصویر در چت نباید بیشتر از ۱ مگابایت باشد.'
              : 'Image exceeds your account size limit.',
        });
      }
      let opt;
      try {
        opt = await optimizeUploadedImageBuffer(req.file.buffer, detectedExt);
      } catch (sanErr: any) {
        return res.status(400).json({
          error: sanErr?.message || 'ساختار تصویر نامعتبر یا ناامن است و آپلود آن رد شد.',
        });
      }
      const fileName = `${crypto.randomUUID()}.${opt.ext}`;
      try {
        const directory = resolveWithin(root, actor.uid);
        const finalPath = resolveWithin(directory, fileName);
        await fs.mkdir(directory, { recursive: true });
        await fs.writeFile(finalPath, opt.buffer, { flag: 'wx', mode: 0o600 });
        return res.status(201).json({ url: `/media/${actor.uid}/${fileName}` });
      } catch (err) {
        logger.error('storage.legacy_save_failed', 'Failed saving legacy multipart upload', err);
        return res.status(503).json({ error: 'Image could not be saved.' });
      }
    });
  });

  router.delete('/:owner/:file', async (req, res) => {
    const { owner, file } = req.params;
    if (!SAFE_UID_RE.test(owner) || !SAFE_MEDIA_FILE_RE.test(file)) return res.sendStatus(400);
    if (res.locals.actor.role !== 'admin' && res.locals.actor.uid !== owner) return res.sendStatus(403);
    try {
      const url = `/media/${owner}/${file}`;
      const used = await pool.query(
        "SELECT 1 FROM public.products WHERE image_url = $1 OR glb_file_url = $1 UNION ALL SELECT 1 FROM public.hero_slides WHERE image_url = $1 UNION ALL SELECT 1 FROM public.categories WHERE cover_image = $1 UNION ALL SELECT 1 FROM public.users WHERE company_logo = $1 UNION ALL SELECT 1 FROM public.magazine_articles WHERE cover_image = $1 OR article_data->>'coverImage' = $1 UNION ALL SELECT 1 FROM public.site_settings WHERE settings->'brand'->>'logoUrl' = $1 LIMIT 1",
        [url]
      );
      if (used.rowCount) return res.status(409).json({ error: 'Asset is still in use.' });
      const targetPath = resolveWithin(root, owner, file);
      await fs.unlink(targetPath);
      return res.json({ ok: true });
    } catch (error: any) {
      if (error?.code !== 'ENOENT') {
        logger.error('storage.delete_failed', 'Failed deleting media asset', error, { owner, file });
      }
      return res.status(error?.code === 'ENOENT' ? 404 : 503).json({ error: 'Image could not be deleted.' });
    }
  });

  return router;
}
