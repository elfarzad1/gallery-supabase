import { compressImageToBlob, MAX_FILE_SIZE_BYTES, MAX_FILE_SIZE_MB } from './imageCompressor';
import { localAuthMode } from '../lib/localAuth';
import { isValidGlbFilename, validateGlbHeaderBytes, SCULPTURE_MAX_GLB_BYTES } from './sculptureHelpers';

export { MAX_FILE_SIZE_BYTES, MAX_FILE_SIZE_MB };
export const MAX_UPLOAD_FILE_SIZE_BYTES = MAX_FILE_SIZE_BYTES;

export const MAX_GLB_FILE_BYTES = SCULPTURE_MAX_GLB_BYTES;

export interface StorageUploadOptions {
  maxBytes?: number;
  maxDimension?: number;
  quality?: number;
  category?: 'catalog' | 'exhibition' | 'chat-attachment' | 'sculpture-glb';
  purpose?: 'catalog' | 'profile-asset' | 'sculpture-cover';
  productId?: string;
  onProgress?: (percent: number) => void;
}

export interface StorageUploadResult {
  url: string;
  wasCompressed: boolean;
  originalBytes: number;
  finalBytes: number;
}

export interface GlbUploadResult {
  url: string;
  sizeBytes: number;
}

export function formatGlbSizeMb(bytes?: number | null): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes <= 0) return '0.00 MB';
  const mb = bytes / (1024 * 1024);
  return `${mb >= 10 ? mb.toFixed(1) : mb.toFixed(2)} MB`;
}

const DEFAULT_CHUNK_BYTES = 128 * 1024; // 128 KB: resilient against DPI/proxy resets
const MICRO_CHUNK_BYTES = 48 * 1024; // 48 KB fallback for severely degraded 2G/3G links
const CHUNK_TIMEOUT_MS = 30_000;
const CONTROL_TIMEOUT_MS = 20_000;
const CHUNK_RETRY_DELAYS_MS = [500, 1200, 2400, 4000, 6500, 9000];
const CONTROL_RETRY_DELAYS_MS = [600, 1400, 2800, 5000];

class RetryableUploadError extends Error {
  status?: number;
  missingChunks?: number[];
  constructor(message: string, status?: number, missingChunks?: number[]) {
    super(message);
    this.name = 'RetryableUploadError';
    this.status = status;
    this.missingChunks = missingChunks;
  }
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withJitter(baseMs: number): number {
  return baseMs + Math.floor(Math.random() * 280);
}

async function waitUntilOnline(maxWaitMs = 25_000): Promise<void> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  if (navigator.onLine !== false) return;

  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.removeEventListener('online', finish);
      clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, maxWaitMs);
    window.addEventListener('online', finish, { once: true });
  });
}

async function computeSha256Hex(buffer: ArrayBuffer | Uint8Array): Promise<string | null> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle) return null;
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const copied = new Uint8Array(bytes.byteLength);
    copied.set(bytes);
    const digest = await crypto.subtle.digest('SHA-256', copied.buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

function extractRetryableStatusError(status: number, parsed: any): Error {
  if (status === 413) {
    return new RetryableUploadError('قطعه ارسالی از سقف موقت پراکسی بزرگ‌تر بود (HTTP 413).', 413);
  }
  if (status === 422 || status === 408 || status === 429 || status === 502 || status === 503 || status === 504) {
    return new RetryableUploadError(
      parsed?.error || 'اختلال موقت شبکه یا پراکسی سرور هنگام انتقال داده؛ در حال تلاش مجدد...',
      status
    );
  }
  if (status === 409 && Array.isArray(parsed?.missingChunks)) {
    return new RetryableUploadError(
      parsed?.error || 'برخی قطعات نیاز به ارسال مجدد دارند.',
      409,
      parsed.missingChunks
    );
  }
  return new Error(parsed?.error || `آپلود تصویر ناموفق بود (${status || 'network'}).`);
}

async function requestJsonWithRetry(
  url: string,
  init: RequestInit,
  retryDelays = CONTROL_RETRY_DELAYS_MS
): Promise<any> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    await waitUntilOnline();
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), CONTROL_TIMEOUT_MS) : null;
    const cacheBustUrl = `${url}${url.includes('?') ? '&' : '?'}_a=${attempt}`;
    try {
      const response = await fetch(cacheBustUrl, {
        ...init,
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller?.signal,
        headers: {
          ...(init.headers || {}),
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      const parsed = await response.json().catch(() => ({}));
      if (response.ok) return parsed;
      throw extractRetryableStatusError(response.status, parsed);
    } catch (err: any) {
      const isAbortTimeout = err?.name === 'AbortError';
      const isNetworkFail = !(err instanceof RetryableUploadError) && (isAbortTimeout || err instanceof TypeError || err?.message === 'Failed to fetch');
      const shouldRetry = (err instanceof RetryableUploadError || isNetworkFail) && attempt < retryDelays.length;
      if (shouldRetry) {
        lastError = err;
        await sleepMs(withJitter(retryDelays[attempt]));
        continue;
      }
      if (isAbortTimeout || isNetworkFail) {
        throw new RetryableUploadError(
          'ارتباط با سرور هنگام هماهنگی آپلود برقرار نشد (قطع موقت اینترنت یا ناپایداری شبکه).'
        );
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new RetryableUploadError('ارتباط با سرور ناموفق بود.');
}

function sendChunkViaXhr(
  url: string,
  chunkBytes: Uint8Array,
  chunkSha256: string | null,
  onSliceProgress: (loadedFraction: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url, true);
    xhr.withCredentials = true;
    xhr.timeout = CHUNK_TIMEOUT_MS;
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
    if (chunkSha256) {
      xhr.setRequestHeader('X-Chunk-Sha256', chunkSha256);
    }
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onSliceProgress(Math.min(1, ev.loaded / ev.total));
      }
    };
    xhr.onload = () => {
      let parsed: any = {};
      try {
        parsed = JSON.parse(xhr.responseText || '{}');
      } catch {
        parsed = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        onSliceProgress(1);
        resolve();
        return;
      }
      reject(extractRetryableStatusError(xhr.status, parsed));
    };
    xhr.onerror = () =>
      reject(
        new RetryableUploadError(
          'قطع لحظه‌ای شبکه یا ریست شدن سوکت هنگام ارسال قطعه تصویر.'
        )
      );
    xhr.ontimeout = () =>
      reject(new RetryableUploadError('تاخیر بیش از حد در ارسال قطعه تصویر (Timeout).'));
    xhr.onabort = () => reject(new Error('آپلود تصویر لغو شد.'));
    const bodyCopy = new Uint8Array(chunkBytes.byteLength);
    bodyCopy.set(chunkBytes);
    xhr.send(new Blob([bodyCopy], { type: 'application/octet-stream' }));
  });
}

async function sendChunkViaFetch(
  url: string,
  chunkBytes: Uint8Array,
  chunkSha256: string | null,
  onSliceProgress: (loadedFraction: number) => void
): Promise<void> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), CHUNK_TIMEOUT_MS) : null;
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/octet-stream',
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (chunkSha256) headers['X-Chunk-Sha256'] = chunkSha256;
    const bodyCopy = new Uint8Array(chunkBytes.byteLength);
    bodyCopy.set(chunkBytes);
    const response = await fetch(url, {
      method: 'PUT',
      credentials: 'same-origin',
      cache: 'no-store',
      headers,
      body: new Blob([bodyCopy], { type: 'application/octet-stream' }),
      signal: controller?.signal,
    });
    const parsed = await response.json().catch(() => ({}));
    if (response.ok) {
      onSliceProgress(1);
      return;
    }
    throw extractRetryableStatusError(response.status, parsed);
  } catch (err: any) {
    if (err instanceof RetryableUploadError) throw err;
    if (err?.name === 'AbortError' || err instanceof TypeError || err?.message === 'Failed to fetch') {
      throw new RetryableUploadError('قطع موقت اتصال یا ناپایداری پراکسی هنگام ارسال قطعه تصویر.');
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function uploadSingleChunkResilient(
  uploadId: string,
  chunkIndex: number,
  chunkBytes: Uint8Array,
  onSliceProgress: (fraction: number) => void
): Promise<void> {
  const chunkSha = await computeSha256Hex(chunkBytes);
  let lastError: unknown;

  for (let attempt = 0; attempt <= CHUNK_RETRY_DELAYS_MS.length; attempt++) {
    await waitUntilOnline();
    const url = `/api/local-storage/chunk/${encodeURIComponent(uploadId)}/${chunkIndex}?attempt=${attempt}`;
    // Alternate between XHR (has byte-level upload progress) and fetch(cache: no-store) to break stuck HTTP/3 or Keep-Alive sockets
    const useFetch = attempt % 2 === 1 || typeof XMLHttpRequest === 'undefined';
    try {
      if (useFetch) {
        await sendChunkViaFetch(url, chunkBytes, chunkSha, onSliceProgress);
      } else {
        await sendChunkViaXhr(url, chunkBytes, chunkSha, onSliceProgress);
      }
      return;
    } catch (err: any) {
      if (!(err instanceof RetryableUploadError)) {
        throw err;
      }
      lastError = err;
      if (attempt < CHUNK_RETRY_DELAYS_MS.length) {
        await sleepMs(withJitter(CHUNK_RETRY_DELAYS_MS[attempt]));
        continue;
      }
    }
  }

  // Final status reconciliation: verify if the server actually persisted the chunk despite response drop
  try {
    const statusRes = await requestJsonWithRetry(
      `/api/local-storage/status/${encodeURIComponent(uploadId)}`,
      { method: 'GET' },
      [500]
    );
    if (Array.isArray(statusRes?.receivedChunks) && statusRes.receivedChunks.includes(chunkIndex)) {
      onSliceProgress(1);
      return;
    }
  } catch {
    // ignore reconciliation failure
  }

  throw lastError instanceof Error
    ? lastError
    : new RetryableUploadError('ارسال قطعه تصویر با وجود تلاش‌های مجدد ناموفق بود.');
}

async function runChunkedSessionUpload(
  bytes: Uint8Array,
  totalSha256: string | null,
  chunkSize: number,
  category: 'catalog' | 'exhibition' | 'chat-attachment' | 'sculpture-glb',
  onProgress?: (percent: number) => void
): Promise<{ url: string; sizeBytes: number }> {
  const totalSize = bytes.byteLength;
  const totalChunks = Math.max(1, Math.ceil(totalSize / chunkSize));

  const initRes = await requestJsonWithRetry('/api/local-storage/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      totalSize,
      chunkSize,
      totalChunks,
      category,
      ...(totalSha256 ? { totalSha256 } : {}),
    }),
  });

  const uploadId = String(initRes?.uploadId || '');
  if (!uploadId) {
    throw new RetryableUploadError('نشست آپلود سرور ایجاد نشد.');
  }

  const updateChunkProgress = (chunkIndex: number, sliceFraction: number) => {
    if (!onProgress) return;
    const baseDone = chunkIndex * chunkSize;
    const sliceLen = Math.min(chunkSize, totalSize - baseDone);
    const totalDone = Math.min(totalSize, baseDone + sliceLen * sliceFraction);
    const mapped = Math.min(94, Math.max(24, Math.round(24 + (totalDone / totalSize) * 70)));
    onProgress(mapped);
  };

  try {
    for (let idx = 0; idx < totalChunks; idx++) {
      const start = idx * chunkSize;
      const end = Math.min(totalSize, start + chunkSize);
      const slice = bytes.subarray(start, end);
      await uploadSingleChunkResilient(uploadId, idx, slice, (frac) => updateChunkProgress(idx, frac));
    }

    onProgress?.(96);

    for (let repairPass = 0; repairPass < 2; repairPass++) {
      try {
        const completeRes = await requestJsonWithRetry(
          `/api/local-storage/complete/${encodeURIComponent(uploadId)}`,
          { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }
        );
        if (typeof completeRes?.url === 'string') {
          onProgress?.(99);
          return {
            url: completeRes.url,
            sizeBytes: Number(completeRes.sizeBytes || totalSize),
          };
        }
        throw new Error(completeRes?.error || 'تکمیل و تایید تصویر در سرور ناموفق بود.');
      } catch (err: any) {
        if (err instanceof RetryableUploadError && err.status === 409 && Array.isArray(err.missingChunks) && err.missingChunks.length > 0) {
          for (const missingIdx of err.missingChunks) {
            if (missingIdx >= 0 && missingIdx < totalChunks) {
              const start = missingIdx * chunkSize;
              const end = Math.min(totalSize, start + chunkSize);
              await uploadSingleChunkResilient(uploadId, missingIdx, bytes.subarray(start, end), () => {});
            }
          }
          continue;
        }
        throw err;
      }
    }

    throw new RetryableUploadError('تایید نهایی قطعات تصویر در سرور کامل نشد.');
  } catch (err) {
    // Best-effort cleanup of abandoned temp directory
    fetch(`/api/local-storage/abort/${encodeURIComponent(uploadId)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
      keepalive: true,
    }).catch(() => {});
    throw err;
  }
}

function detectImageExtFromMime(mimeType: string): 'jpg' | 'png' | 'webp' {
  const lower = (mimeType || '').toLowerCase();
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  return 'jpg';
}

function uploadBytesViaXhrPut(
  url: string,
  contentType: string,
  bytes: Uint8Array,
  onProgress?: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url, true);
    xhr.timeout = 120_000;
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.upload.onprogress = (ev) => {
      if (onProgress && ev.lengthComputable && ev.total > 0) {
        const mapped = Math.min(97, Math.max(25, Math.round(25 + (ev.loaded / ev.total) * 72)));
        onProgress(mapped);
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(99);
        resolve();
        return;
      }
      reject(new Error(`آپلود مستقیم به مخزن Supabase ناموفق بود (HTTP ${xhr.status}).`));
    };
    xhr.onerror = () => reject(new Error('خطای شبکه هنگام انتقال فایل به مخزن Supabase.'));
    xhr.ontimeout = () => reject(new Error('زمان انتقال فایل به مخزن Supabase به پایان رسید.'));
    const bodyCopy = new Uint8Array(bytes.byteLength);
    bodyCopy.set(bytes);
    xhr.send(new Blob([bodyCopy], { type: contentType }));
  });
}

async function trySupabaseStorageUpload(params: {
  category: 'catalog' | 'exhibition' | 'chat-attachment' | 'sculpture-glb';
  ext: 'jpg' | 'png' | 'webp' | 'glb';
  contentType: string;
  bytes: Uint8Array;
  purpose?: 'catalog' | 'profile-asset' | 'sculpture-cover';
  productId?: string;
  onProgress?: (percent: number) => void;
}): Promise<{ url: string; sizeBytes: number } | null> {
  // All images MUST go through server-side validation & mandatory WebP re-encoding (/api/storage/upload).
  // Only GLB binaries use direct signed-upload URLs.
  if (params.category !== 'sculpture-glb') {
    const cfgRes = await fetch('/api/storage/config', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    }).catch(() => null);
    const cfg = cfgRes && cfgRes.ok ? await cfgRes.json().catch(() => null) : null;
    if (cfg?.provider !== 'supabase') {
      return null;
    }
    const copy = new Uint8Array(params.bytes.byteLength);
    copy.set(params.bytes);
    const query = new URLSearchParams({ category: params.category });
    if (params.purpose) query.set('purpose', params.purpose);
    if (params.productId) query.set('productId', params.productId);
    const proxyRes = await fetch(`/api/storage/upload?${query.toString()}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: new Blob([copy], { type: 'application/octet-stream' }),
    });
    const parsed = await proxyRes.json().catch(() => ({}));
    if (!proxyRes.ok || typeof parsed?.url !== 'string') {
      throw new Error(parsed?.error || 'آپلود تصویر با خطا مواجه شد.');
    }
    params.onProgress?.(99);
    return { url: parsed.url, sizeBytes: Number(parsed.sizeBytes || params.bytes.byteLength) };
  }

  const initRes = await requestJsonWithRetry('/api/storage/signed-upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      category: params.category,
      ext: params.ext,
      sizeBytes: params.bytes.byteLength,
      ...(params.purpose ? { purpose: params.purpose } : {}),
      ...(params.productId ? { productId: params.productId } : {}),
    }),
  });

  if (initRes?.provider !== 'supabase' || typeof initRes?.signedUrl !== 'string' || typeof initRes?.publicUrl !== 'string') {
    return null;
  }

  try {
    await uploadBytesViaXhrPut(initRes.signedUrl, params.contentType, params.bytes, params.onProgress);
    return { url: initRes.publicUrl, sizeBytes: params.bytes.byteLength };
  } catch (directErr) {
    // Fallback to server-side upload proxy when file fits comfortably under proxy limit
    if (params.bytes.byteLength <= 3.8 * 1024 * 1024) {
      const copy = new Uint8Array(params.bytes.byteLength);
      copy.set(params.bytes);
      const query = new URLSearchParams({ category: params.category });
      if (params.purpose) query.set('purpose', params.purpose);
      if (params.productId) query.set('productId', params.productId);
      const proxyRes = await fetch(`/api/storage/upload?${query.toString()}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: new Blob([copy], { type: 'application/octet-stream' }),
      });
      const parsed = await proxyRes.json().catch(() => ({}));
      if (proxyRes.ok && typeof parsed?.url === 'string') {
        params.onProgress?.(99);
        return { url: parsed.url, sizeBytes: Number(parsed.sizeBytes || params.bytes.byteLength) };
      }
    }
    throw directErr;
  }
}

export async function uploadImageWithDetails(
  imageOrFile: File | Blob | string,
  _filename?: string,
  options: StorageUploadOptions = {}
): Promise<StorageUploadResult> {
  if (typeof imageOrFile === 'string') {
    const trimmed = imageOrFile.trim();
    if (
      /^\/media\/(?:[a-zA-Z0-9_-]{1,100}|preview)\/[0-9a-f-]{36}\.(?:jpg|png|webp)$/.test(trimmed) ||
      /^https?:\/\//.test(trimmed)
    ) {
      options.onProgress?.(100);
      return { url: trimmed, wasCompressed: false, originalBytes: 0, finalBytes: 0 };
    }
    if (trimmed.startsWith('data:')) {
      throw new Error('استفاده از رشته Base64 در پروژه مجاز نیست. لطفاً فایل تصویر را مستقیماً آپلود کنید.');
    }
    throw new Error('آدرس تصویر نامعتبر است. لطفاً فایل تصویر را انتخاب کنید.');
  }

  const category: 'catalog' | 'exhibition' | 'chat-attachment' =
    options.category === 'chat-attachment'
      ? 'chat-attachment'
      : options.category === 'exhibition'
      ? 'exhibition'
      : 'catalog';
  const effectiveMaxBytes =
    category === 'chat-attachment'
      ? Math.min(options.maxBytes ?? 1024 * 1024, 1024 * 1024)
      : (options.maxBytes ?? MAX_FILE_SIZE_BYTES);

  options.onProgress?.(8);
  let compressed = await compressImageToBlob(imageOrFile, {
    maxDimension: options.maxDimension ?? (category === 'chat-attachment' ? 1280 : 3840),
    quality: options.quality ?? (category === 'chat-attachment' ? 0.84 : 0.9),
    targetMaxSizeBytes: effectiveMaxBytes,
  });
  if (category === 'chat-attachment' && compressed.blob.size > 1024 * 1024) {
    compressed = await compressImageToBlob(compressed.blob, {
      maxDimension: 900,
      quality: 0.72,
      mimeType: 'image/jpeg',
      targetMaxSizeBytes: 1024 * 1024,
    });
  }
  if (category === 'chat-attachment' && compressed.blob.size > 1024 * 1024) {
    throw new Error('حجم تصویر پس از فشرده‌سازی همچنان بیش از ۱ مگابایت است.');
  }
  options.onProgress?.(20);

  // Detach bytes completely into an in-memory Uint8Array so OS/cloud file handles cannot trigger ERR_UPLOAD_FILE_CHANGED
  const rawBuffer = await compressed.blob.arrayBuffer();
  const bytes = new Uint8Array(rawBuffer);
  const ext = detectImageExtFromMime(compressed.blob.type);
  const contentType = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

  options.onProgress?.(25);
  const supabaseResult = await trySupabaseStorageUpload({
    category,
    ext,
    contentType,
    bytes,
    purpose: options.purpose,
    productId: options.productId,
    onProgress: options.onProgress,
  });
  if (supabaseResult) {
    options.onProgress?.(100);
    return {
      url: supabaseResult.url,
      wasCompressed: compressed.wasCompressed,
      originalBytes: compressed.originalBytes,
      finalBytes: compressed.finalBytes,
    };
  }

  if (!localAuthMode) {
    const previewBody = new Uint8Array(bytes.byteLength);
    previewBody.set(bytes);
    const previewRes = await fetch('/api/preview-media/image', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: new Blob([previewBody], { type: 'application/octet-stream' }),
    });
    const parsed = await previewRes.json().catch(() => ({}));
    if (!previewRes.ok || typeof parsed?.url !== 'string') {
      throw new Error(parsed?.error || 'آپلود تصویر با خطا مواجه شد.');
    }
    options.onProgress?.(100);
    return {
      url: parsed.url,
      wasCompressed: compressed.wasCompressed,
      originalBytes: compressed.originalBytes,
      finalBytes: compressed.finalBytes,
    };
  }

  const totalSha256 = await computeSha256Hex(bytes);
  options.onProgress?.(24);

  const primaryChunkSize = Math.min(DEFAULT_CHUNK_BYTES, Math.max(bytes.byteLength, 1));
  try {
    const uploaded = await runChunkedSessionUpload(bytes, totalSha256, primaryChunkSize, category, options.onProgress);
    options.onProgress?.(100);
    return {
      url: uploaded.url,
      wasCompressed: compressed.wasCompressed,
      originalBytes: compressed.originalBytes,
      finalBytes: compressed.finalBytes,
    };
  } catch (primaryErr: any) {
    // If network/proxy rejected or stalled 128 KB chunks, automatically downgrade to 48 KB micro-chunks
    const shouldTryMicroChunks =
      primaryErr instanceof RetryableUploadError && bytes.byteLength > MICRO_CHUNK_BYTES;
    if (!shouldTryMicroChunks) {
      throw primaryErr instanceof Error
        ? primaryErr
        : new Error('خطای شبکه در آپلود تصویر رخ داد.');
    }

    options.onProgress?.(24);
    const uploaded = await runChunkedSessionUpload(bytes, totalSha256, MICRO_CHUNK_BYTES, category, options.onProgress);
    options.onProgress?.(100);
    return {
      url: uploaded.url,
      wasCompressed: compressed.wasCompressed,
      originalBytes: compressed.originalBytes,
      finalBytes: compressed.finalBytes,
    };
  }
}

export async function uploadImageToStorage(
  imageOrFile: File | Blob | string,
  filename?: string,
  options: StorageUploadOptions = {}
): Promise<string> {
  return (await uploadImageWithDetails(imageOrFile, filename, options)).url;
}

export async function uploadGlbWithDetails(
  file: File | Blob,
  options: { productId?: string; onProgress?: (percent: number) => void } = {}
): Promise<GlbUploadResult> {
  const fileName = file instanceof File ? file.name : 'model.glb';
  if (file instanceof File && !isValidGlbFilename(fileName)) {
    throw new Error('فقط فایل سه‌بعدی استاندارد با پسوند .glb مجاز است.');
  }
  if (file.size < 20) {
    throw new Error('فایل GLB انتخابی معتبر نیست یا خالی است.');
  }
  if (file.size > MAX_GLB_FILE_BYTES) {
    throw new Error('حجم فایل GLB نباید بیشتر از ۵۰ مگابایت باشد.');
  }

  options.onProgress?.(10);
  const rawBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(rawBuffer);
  const glbCheck = validateGlbHeaderBytes(bytes);
  if (!glbCheck.valid) {
    throw new Error(glbCheck.reasonFa || 'ساختار فایل باینری با استاندارد glTF 2.0 (.glb) مطابقت ندارد.');
  }

  options.onProgress?.(25);
  const supabaseResult = await trySupabaseStorageUpload({
    category: 'sculpture-glb',
    ext: 'glb',
    contentType: 'model/gltf-binary',
    bytes,
    productId: options.productId,
    onProgress: options.onProgress,
  });
  if (supabaseResult) {
    options.onProgress?.(100);
    return supabaseResult;
  }

  if (!localAuthMode) {
    options.onProgress?.(35);
    const previewBody = new Uint8Array(bytes.byteLength);
    previewBody.set(bytes);
    const res = await fetch('/api/preview-media/glb', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: new Blob([previewBody], { type: 'application/octet-stream' }),
    });
    const parsed = await res.json().catch(() => ({}));
    if (!res.ok || typeof parsed?.url !== 'string') {
      throw new Error(parsed?.error || 'آپلود مدل سه‌بعدی GLB ناموفق بود.');
    }
    options.onProgress?.(100);
    return { url: parsed.url, sizeBytes: Number(parsed.sizeBytes || bytes.byteLength) };
  }

  const totalSha256 = await computeSha256Hex(bytes);
  options.onProgress?.(24);
  const primaryChunkSize = Math.min(DEFAULT_CHUNK_BYTES, Math.max(bytes.byteLength, 1));
  try {
    const uploaded = await runChunkedSessionUpload(bytes, totalSha256, primaryChunkSize, 'sculpture-glb', options.onProgress);
    options.onProgress?.(100);
    return { url: uploaded.url, sizeBytes: uploaded.sizeBytes || bytes.byteLength };
  } catch (primaryErr: any) {
    if (!(primaryErr instanceof RetryableUploadError) || bytes.byteLength <= MICRO_CHUNK_BYTES) {
      throw primaryErr instanceof Error ? primaryErr : new Error('خطای شبکه در آپلود فایل GLB رخ داد.');
    }
    options.onProgress?.(24);
    const uploaded = await runChunkedSessionUpload(bytes, totalSha256, MICRO_CHUNK_BYTES, 'sculpture-glb', options.onProgress);
    options.onProgress?.(100);
    return { url: uploaded.url, sizeBytes: uploaded.sizeBytes || bytes.byteLength };
  }
}

export async function deleteImageFromStorage(imageUrl: string): Promise<boolean> {
  if (!imageUrl || typeof imageUrl !== 'string') return false;
  if (imageUrl.includes('/storage/v1/object/public/')) {
    const res = await fetch('/api/storage/object', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ url: imageUrl }),
    });
    return res.ok;
  }
  if (!localAuthMode) {
    const previewGlbMatch = imageUrl.match(/^\/media\/preview\/([0-9a-f-]{36}\.glb)$/);
    if (previewGlbMatch) {
      const res = await fetch(`/api/preview-media/glb/${previewGlbMatch[1]}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      return res.ok;
    }
    const previewImgMatch = imageUrl.match(/^\/media\/preview\/([0-9a-f-]{36}\.(?:jpg|png|webp))$/);
    if (previewImgMatch) {
      const res = await fetch(`/api/preview-media/image/${previewImgMatch[1]}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      return res.ok;
    }
    return false;
  }
  const match = imageUrl.match(/^\/media\/([a-zA-Z0-9_-]{1,100})\/([0-9a-f-]{36}\.(?:jpg|png|webp|glb))$/);
  if (!match) return false;
  const response = await fetch(`/api/local-storage/${match[1]}/${match[2]}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
  });
  if (!response.ok) throw new Error('حذف فایل ناموفق بود.');
  return true;
}
