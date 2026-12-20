import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import { logger } from './logger';

export type StorageUploadCategory = 'catalog' | 'exhibition' | 'chat-attachment' | 'sculpture-glb';

export const SUPABASE_MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const SUPABASE_MAX_CHAT_BYTES = 1024 * 1024; // 1 MB
export const SUPABASE_MAX_GLB_BYTES = 50 * 1024 * 1024; // 50 MB

const ALLOWED_IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp']);
const SAFE_SCOPE_RE = /^[a-zA-Z0-9_-]{1,64}$/;

export interface SupabaseStorageConfig {
  url: string;
  key: string;
  hasServiceRoleKey: boolean;
  bucket: string;
  enabled: boolean;
}

export const DEFAULT_SUPABASE_URL = 'https://ofgozkgviioptzetbzdo.supabase.co';

export function getSupabaseStorageConfig(): SupabaseStorageConfig {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    DEFAULT_SUPABASE_URL
  )
    .trim()
    .replace(/\/+$/, '');
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  const bucket =
    (process.env.SUPABASE_STORAGE_BUCKET || process.env.VITE_SUPABASE_STORAGE_BUCKET || 'gallery-media')
      .trim()
      .replace(/^\/+|\/+$/g, '') || 'gallery-media';

  const key = serviceRoleKey || anonKey;
  return {
    url,
    key,
    hasServiceRoleKey: Boolean(serviceRoleKey),
    bucket,
    enabled: Boolean(url && key),
  };
}

export function normalizeUploadExtension(rawExt: string): string {
  const cleaned = String(rawExt || '').trim().toLowerCase().replace(/^\./, '');
  return cleaned === 'jpeg' ? 'jpg' : cleaned;
}

export function contentTypeForExtension(ext: string): string {
  switch (normalizeUploadExtension(ext)) {
    case 'jpg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'glb':
      return 'model/gltf-binary';
    default:
      return 'application/octet-stream';
  }
}

export function validateStorageUploadRequest(params: {
  category: unknown;
  ext: unknown;
  sizeBytes: unknown;
  ownerScope?: string;
  maxBytesOverride?: number;
}):
  | {
      ok: true;
      category: StorageUploadCategory;
      ext: 'jpg' | 'png' | 'webp' | 'glb';
      contentType: string;
      sizeBytes: number;
      objectPath: string;
    }
  | { ok: false; status: number; error: string } {
  const rawCategory = typeof params.category === 'string' ? params.category.trim() : 'catalog';
  if (rawCategory !== 'catalog' && rawCategory !== 'exhibition' && rawCategory !== 'chat-attachment' && rawCategory !== 'sculpture-glb') {
    return { ok: false, status: 400, error: 'دسته‌بندی فایل آپلودی نامعتبر است.' };
  }
  const category: StorageUploadCategory = rawCategory;

  const ext = normalizeUploadExtension(typeof params.ext === 'string' ? params.ext : '');
  const sizeBytes = Number(params.sizeBytes);
  if (!Number.isFinite(sizeBytes) || sizeBytes < 20) {
    return { ok: false, status: 400, error: 'اندازه فایل انتخابی نامعتبر یا خالی است.' };
  }

  if (category === 'sculpture-glb') {
    if (ext !== 'glb') {
      return { ok: false, status: 400, error: 'برای مدل‌های سه‌بعدی فقط پسوند .glb مجاز است.' };
    }
    const maxGlb =
      typeof params.maxBytesOverride === 'number' && Number.isFinite(params.maxBytesOverride) && params.maxBytesOverride > 0
        ? Math.min(SUPABASE_MAX_GLB_BYTES, params.maxBytesOverride)
        : SUPABASE_MAX_GLB_BYTES;
    if (sizeBytes > maxGlb) {
      return { ok: false, status: 413, error: 'حجم فایل GLB نباید بیشتر از ۵۰ مگابایت باشد.' };
    }
  } else {
    if (!ALLOWED_IMAGE_EXTS.has(ext)) {
      return { ok: false, status: 400, error: 'فقط فرمت‌های تصویری JPG، PNG و WebP مجاز هستند.' };
    }
    const baseCap = category === 'chat-attachment' ? SUPABASE_MAX_CHAT_BYTES : SUPABASE_MAX_IMAGE_BYTES;
    const maxAllowed =
      typeof params.maxBytesOverride === 'number' && Number.isFinite(params.maxBytesOverride) && params.maxBytesOverride > 0
        ? Math.min(baseCap, params.maxBytesOverride)
        : baseCap;
    if (sizeBytes > maxAllowed) {
      const maxMbLabel = (maxAllowed / (1024 * 1024)).toFixed(2).replace(/\.?0+$/, '');
      return {
        ok: false,
        status: 413,
        error:
          category === 'chat-attachment'
            ? 'حجم تصویر در چت نباید بیشتر از ۱ مگابایت باشد.'
            : `حجم تصویر نباید بیشتر از ${maxMbLabel} مگابایت باشد.`,
      };
    }
  }

  const rawScope = (params.ownerScope || 'gallery').trim();
  const safeScope = SAFE_SCOPE_RE.test(rawScope) ? rawScope : 'gallery';
  const fileName = `${crypto.randomUUID()}.${ext}`;
  const objectPath = `${category}/${safeScope}/${fileName}`;

  return {
    ok: true,
    category,
    ext: ext as 'jpg' | 'png' | 'webp' | 'glb',
    contentType: contentTypeForExtension(ext),
    sizeBytes,
    objectPath,
  };
}

export function extractSupabaseObjectPathFromPublicUrl(
  rawUrl: string,
  expectedSupabaseUrl: string,
  expectedBucket: string
): string | null {
  if (!rawUrl || !expectedSupabaseUrl || !expectedBucket) return null;
  let parsedTarget: URL;
  let parsedBase: URL;
  try {
    parsedTarget = new URL(rawUrl.trim());
    parsedBase = new URL(expectedSupabaseUrl.trim());
  } catch {
    return null;
  }

  if (parsedTarget.origin.toLowerCase() !== parsedBase.origin.toLowerCase()) {
    return null;
  }

  const prefix = `/storage/v1/object/public/${expectedBucket}/`;
  if (!parsedTarget.pathname.startsWith(prefix)) {
    return null;
  }

  const encodedRel = parsedTarget.pathname.slice(prefix.length);
  if (!encodedRel) return null;

  let decodedRel: string;
  try {
    decodedRel = decodeURIComponent(encodedRel);
  } catch {
    return null;
  }

  if (
    !decodedRel ||
    decodedRel.startsWith('/') ||
    decodedRel.includes('\\') ||
    decodedRel.split('/').some((seg) => !seg || seg === '.' || seg === '..')
  ) {
    return null;
  }

  return decodedRel;
}

let cachedClient: { cacheKey: string; client: SupabaseClient } | null = null;
let ensuredBuckets = new Set<string>();

function getSupabaseClient(): { client: SupabaseClient; config: SupabaseStorageConfig } {
  const config = getSupabaseStorageConfig();
  if (!config.enabled) {
    throw new Error('Supabase Storage is not configured.');
  }
  const cacheKey = `${config.url}::${config.key}`;
  if (!cachedClient || cachedClient.cacheKey !== cacheKey) {
    cachedClient = {
      cacheKey,
      client: createClient(config.url, config.key, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
    };
    ensuredBuckets = new Set<string>();
  }
  return { client: cachedClient.client, config };
}

async function ensurePublicBucket(client: SupabaseClient, config: SupabaseStorageConfig): Promise<void> {
  if (!config.hasServiceRoleKey || ensuredBuckets.has(config.bucket)) return;
  const { data: existing, error: getErr } = await client.storage.getBucket(config.bucket);
  if (existing && !getErr) {
    ensuredBuckets.add(config.bucket);
    return;
  }
  const { error: createErr } = await client.storage.createBucket(config.bucket, {
    public: true,
    fileSizeLimit: SUPABASE_MAX_GLB_BYTES,
    allowedMimeTypes: [
      'image/jpeg',
      'image/png',
      'image/webp',
      'model/gltf-binary',
      'application/octet-stream',
    ],
  });
  if (createErr && !/already exists|duplicate/i.test(createErr.message || '')) {
    throw new Error(`خطا در آماده‌سازی مخزن Supabase (${config.bucket}): ${createErr.message}`);
  }
  ensuredBuckets.add(config.bucket);
}

export async function createSupabaseSignedUpload(params: {
  category: unknown;
  ext: unknown;
  sizeBytes: unknown;
  ownerScope?: string;
  maxBytesOverride?: number;
}) {
  const validation = validateStorageUploadRequest(params);
  if ('error' in validation) {
    return validation;
  }

  const { client, config } = getSupabaseClient();
  await ensurePublicBucket(client, config);

  const { data, error } = await client.storage
    .from(config.bucket)
    .createSignedUploadUrl(validation.objectPath);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message || 'ایجاد لینک آپلود در مخزن Supabase ناموفق بود.');
  }

  const { data: publicData } = client.storage.from(config.bucket).getPublicUrl(validation.objectPath);

  return {
    ok: true as const,
    provider: 'supabase' as const,
    bucket: config.bucket,
    path: validation.objectPath,
    token: data.token,
    signedUrl: data.signedUrl,
    publicUrl: publicData.publicUrl,
    contentType: validation.contentType,
  };
}

export async function uploadBufferToSupabase(params: {
  category: StorageUploadCategory;
  ext: 'jpg' | 'png' | 'webp' | 'glb';
  buffer: Buffer;
  ownerScope?: string;
  maxBytesOverride?: number;
}) {
  const validation = validateStorageUploadRequest({
    category: params.category,
    ext: params.ext,
    sizeBytes: params.buffer.length,
    ownerScope: params.ownerScope,
    maxBytesOverride: params.maxBytesOverride,
  });
  if ('error' in validation) {
    throw new Error(validation.error);
  }

  const { client, config } = getSupabaseClient();
  await ensurePublicBucket(client, config);

  const { error } = await client.storage.from(config.bucket).upload(validation.objectPath, params.buffer, {
    contentType: validation.contentType,
    upsert: false,
  });
  if (error) {
    throw new Error(error.message || 'ذخیره فایل در مخزن Supabase ناموفق بود.');
  }

  const { data: publicData } = client.storage.from(config.bucket).getPublicUrl(validation.objectPath);
  return {
    url: publicData.publicUrl,
    path: validation.objectPath,
    bucket: config.bucket,
    sizeBytes: params.buffer.length,
  };
}

/**
 * Verifies an uploaded GLB object inside the configured Supabase Storage bucket using
 * an authenticated/origin-confined HTTP Range probe (reads 20-byte glTF 2.0 header and exact total size).
 */
export async function verifySupabaseGlbObjectSize(rawUrl: string): Promise<number | null> {
  const cfg = getSupabaseStorageConfig();
  if (!cfg.enabled) return null;
  const objectPath = extractSupabaseObjectPathFromPublicUrl(rawUrl, cfg.url, cfg.bucket);
  if (!objectPath || !objectPath.toLowerCase().endsWith('.glb')) return null;

  const normalizedUrl = `${cfg.url}/storage/v1/object/public/${cfg.bucket}/${objectPath.split('/').map(encodeURIComponent).join('/')}`;
  try {
    const rangeRes = await fetch(normalizedUrl, {
      method: 'GET',
      headers: { Range: 'bytes=0-19' },
      signal: AbortSignal.timeout(8_000),
    });

    if (rangeRes.status === 206 || rangeRes.ok) {
      const buf = Buffer.from(await rangeRes.arrayBuffer());
      if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67 || buf.readUInt32LE(4) !== 2) {
        return null;
      }
      const declaredTotal = buf.readUInt32LE(8);
      const contentRange = rangeRes.headers.get('content-range') || '';
      const rangeMatch = contentRange.match(/bytes\s+\d+-\d+\/(\d+)/i);
      const totalBytes = rangeMatch
        ? Number(rangeMatch[1])
        : Number(rangeRes.headers.get('content-length') || buf.length);

      if (
        !Number.isSafeInteger(totalBytes) ||
        totalBytes < 20 ||
        totalBytes > SUPABASE_MAX_GLB_BYTES ||
        declaredTotal < 20 ||
        declaredTotal > totalBytes
      ) {
        return null;
      }
      return totalBytes;
    }
    return null;
  } catch (err) {
    logger.warn('supabase_storage.verify_glb_failed', 'Failed verifying Supabase GLB object metadata/magic bytes', err);
    return null;
  }
}

export async function deleteSupabaseObjectByUrl(rawUrl: string): Promise<boolean> {
  const { client, config } = getSupabaseClient();
  const objectPath = extractSupabaseObjectPathFromPublicUrl(rawUrl, config.url, config.bucket);
  if (!objectPath) return false;
  const { error } = await client.storage.from(config.bucket).remove([objectPath]);
  if (error) {
    throw new Error(error.message || 'حذف فایل از مخزن Supabase ناموفق بود.');
  }
  return true;
}
