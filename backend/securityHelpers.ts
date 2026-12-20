import path from 'node:path';
import type express from 'express';

export const MAX_ABS_CATALOG_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_CHAT_IMAGE_BYTES = 1024 * 1024;
export const MAX_SCULPTURE_GLB_BYTES = 50 * 1024 * 1024;
export const MIN_SELLER_IMAGE_BYTES = 256 * 1024;
export const DEFAULT_SELLER_IMAGE_MB = 2.5;

export function resolveAppDataDir(localAuthEnabled: boolean): string {
  const configured = (process.env.APP_DATA_DIR || '').trim();
  if (configured) {
    return path.resolve(configured);
  }
  if (process.env.VERCEL) {
    return path.join('/tmp', 'npv-data');
  }
  if (localAuthEnabled) {
    return path.join(process.cwd(), '.local-data');
  }
  return process.cwd();
}

export function parseAllowedOrigins(): string[] {
  const raw = (process.env.ALLOWED_ORIGINS || '').trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export interface OriginRequestLike {
  protocol?: string;
  get(name: string): string | string[] | undefined;
}

function readHeaderString(req: OriginRequestLike, header: string): string {
  const val = req.get(header);
  if (Array.isArray(val)) return String(val[0] || '');
  return typeof val === 'string' ? val : '';
}

/**
 * Single source of truth for origin allowlist checks used across server.ts and localAuthRoutes.ts.
 */
export function isOriginAllowed(
  req: OriginRequestLike,
  origin: string,
  localAuthEnabled: boolean
): boolean {
  const normalized = origin.trim().replace(/\/+$/, '');
  if (!normalized) return false;

  const explicitAllowlist = parseAllowedOrigins();
  if (explicitAllowlist.includes(normalized)) {
    return true;
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(normalized);
  } catch {
    return false;
  }

  const reqHost = (readHeaderString(req, 'x-forwarded-host') || readHeaderString(req, 'host'))
    .split(',')[0]
    .trim()
    .toLowerCase();
  const reqProto = (readHeaderString(req, 'x-forwarded-proto') || req.protocol || 'https')
    .split(',')[0]
    .trim()
    .toLowerCase();

  if (localAuthEnabled) {
    if (
      reqHost &&
      (parsedOrigin.host.toLowerCase() === reqHost ||
        parsedOrigin.origin.toLowerCase() === `${reqProto}://${reqHost}` ||
        parsedOrigin.origin.toLowerCase() === `${req.protocol}://${reqHost}`)
    ) {
      return true;
    }
    return false;
  }

  if (reqHost && parsedOrigin.host.toLowerCase() === reqHost) {
    return true;
  }

  const hostname = parsedOrigin.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') {
    return true;
  }

  if (
    hostname.endsWith('.run.app') ||
    hostname.endsWith('.usercontent.goog') ||
    hostname === 'aistudio.google.com'
  ) {
    return true;
  }

  return false;
}

/**
 * Returns trusted client IP from Express (which only parses X-Forwarded-For when trust proxy is configured).
 * Never trusts spoofable CDN headers like cf-connecting-ip / cf-ray blindly.
 */
export function getTrustedClientIp(req: Pick<express.Request, 'app' | 'ip' | 'socket'>): string {
  const trustProxy = Boolean(req.app?.get('trust proxy'));
  if (trustProxy && req.ip) {
    return req.ip;
  }
  return req.socket?.remoteAddress || req.ip || 'unknown';
}

export interface LockoutEntry {
  failures: number[];
  lockedUntil: number;
}

export interface AccountLockoutOptions {
  windowMs?: number;
  maxFailures?: number;
  lockoutMs?: number;
  maxEntries?: number;
}

export class AccountLockoutTracker {
  private readonly entries = new Map<string, LockoutEntry>();
  private readonly windowMs: number;
  private readonly maxFailures: number;
  private readonly lockoutMs: number;
  private readonly maxEntries: number;

  constructor(options: AccountLockoutOptions = {}) {
    this.windowMs = options.windowMs ?? 15 * 60_000;
    this.maxFailures = options.maxFailures ?? 5;
    this.lockoutMs = options.lockoutMs ?? 15 * 60_000;
    this.maxEntries = options.maxEntries ?? 5000;
  }

  private normalizeKey(rawKey: string): string {
    return rawKey.trim().toLowerCase();
  }

  isLocked(rawKey: string, now = Date.now()): { locked: boolean; retryAfterSec: number } {
    const key = this.normalizeKey(rawKey);
    if (!key) return { locked: false, retryAfterSec: 0 };
    const entry = this.entries.get(key);
    if (!entry) return { locked: false, retryAfterSec: 0 };
    if (entry.lockedUntil > now) {
      return {
        locked: true,
        retryAfterSec: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
      };
    }
    const cutoff = now - this.windowMs;
    const recent = entry.failures.filter((ts) => ts > cutoff);
    if (!recent.length) {
      this.entries.delete(key);
    } else {
      entry.failures = recent;
      entry.lockedUntil = 0;
    }
    return { locked: false, retryAfterSec: 0 };
  }

  recordFailure(rawKey: string, now = Date.now()): { locked: boolean; retryAfterSec: number; remaining: number } {
    const key = this.normalizeKey(rawKey);
    if (!key) return { locked: false, retryAfterSec: 0, remaining: this.maxFailures };

    const cutoff = now - this.windowMs;
    const existing = this.entries.get(key);
    if (existing && existing.lockedUntil > now) {
      return {
        locked: true,
        retryAfterSec: Math.max(1, Math.ceil((existing.lockedUntil - now) / 1000)),
        remaining: 0,
      };
    }

    const recent = (existing?.failures || []).filter((ts) => ts > cutoff);
    recent.push(now);

    if (recent.length >= this.maxFailures) {
      const lockedUntil = now + this.lockoutMs;
      this.entries.set(key, { failures: recent, lockedUntil });
      this.pruneIfNeeded(now);
      return {
        locked: true,
        retryAfterSec: Math.max(1, Math.ceil(this.lockoutMs / 1000)),
        remaining: 0,
      };
    }

    this.entries.set(key, { failures: recent, lockedUntil: 0 });
    this.pruneIfNeeded(now);
    return {
      locked: false,
      retryAfterSec: 0,
      remaining: Math.max(0, this.maxFailures - recent.length),
    };
  }

  reset(rawKey: string): void {
    const key = this.normalizeKey(rawKey);
    if (key) this.entries.delete(key);
  }

  private pruneIfNeeded(now: number): void {
    if (this.entries.size <= this.maxEntries) return;
    const cutoff = now - this.windowMs;
    for (const [k, entry] of this.entries.entries()) {
      if (entry.lockedUntil <= now && entry.failures.every((ts) => ts <= cutoff)) {
        this.entries.delete(k);
      }
    }
  }
}

export function resolveSellerMaxImageBytes(actor: {
  role?: string;
  max_image_size_mb?: unknown;
}): number {
  if (actor?.role === 'admin') return MAX_ABS_CATALOG_IMAGE_BYTES;
  const parsedMb = Number(actor?.max_image_size_mb ?? DEFAULT_SELLER_IMAGE_MB);
  if (!Number.isFinite(parsedMb) || parsedMb <= 0) {
    return Math.round(DEFAULT_SELLER_IMAGE_MB * 1024 * 1024);
  }
  return Math.min(
    MAX_ABS_CATALOG_IMAGE_BYTES,
    Math.max(MIN_SELLER_IMAGE_BYTES, Math.round(parsedMb * 1024 * 1024))
  );
}

export interface StorageActorQuotaInput {
  role: string;
  category: 'catalog' | 'exhibition' | 'chat-attachment' | 'sculpture-glb';
  sizeBytes: number;
  maxImageSizeMb?: unknown;
  sculptureArEnabled?: boolean;
  sculptureArLimit?: number;
  uploadLimit?: number;
  existingSculptureCount?: number;
  existingRegularCount?: number;
  isEditingExistingOwnedProduct?: boolean;
  isProfileAsset?: boolean;
  isSculptureCover?: boolean;
}

export function checkActorUploadPolicy(
  input: StorageActorQuotaInput
): { ok: true; maxAllowedBytes: number } | { ok: false; status: number; error: string } {
  if (input.role === 'visitor' && input.category !== 'chat-attachment') {
    return { ok: false, status: 403, error: 'آپلود فایل کاتالوگ فقط برای هنرمندان و مدیر مجاز است.' };
  }

  if (input.category === 'chat-attachment') {
    if (input.sizeBytes > MAX_CHAT_IMAGE_BYTES) {
      return { ok: false, status: 413, error: 'حجم تصویر در چت نباید بیشتر از ۱ مگابایت باشد.' };
    }
    return { ok: true, maxAllowedBytes: MAX_CHAT_IMAGE_BYTES };
  }

  if (input.category === 'sculpture-glb') {
    if (input.role === 'seller') {
      const limit = Number(input.sculptureArLimit ?? 0);
      if (!input.sculptureArEnabled || limit <= 0) {
        return {
          ok: false,
          status: 403,
          error: 'امکان بارگذاری مدل سه‌بعدی مجسمه (GLB) برای حساب شما فعال نشده است.',
        };
      }
      if (
        !input.isEditingExistingOwnedProduct &&
        typeof input.existingSculptureCount === 'number' &&
        input.existingSculptureCount >= limit
      ) {
        return {
          ok: false,
          status: 403,
          error: `سقف مجاز ثبت مجسمه سه‌بعدی شما (${limit} اثر) تکمیل شده است.`,
        };
      }
    }
    if (input.sizeBytes > MAX_SCULPTURE_GLB_BYTES) {
      return { ok: false, status: 413, error: 'حجم فایل GLB نباید بیشتر از ۵۰ مگابایت باشد.' };
    }
    return { ok: true, maxAllowedBytes: MAX_SCULPTURE_GLB_BYTES };
  }

  const maxCatalogBytes = resolveSellerMaxImageBytes({
    role: input.role,
    max_image_size_mb: input.maxImageSizeMb,
  });

  if (input.role === 'seller' && input.category !== 'exhibition' && !input.isProfileAsset && !input.isEditingExistingOwnedProduct) {
    if (input.isSculptureCover) {
      const limit = Number(input.sculptureArLimit ?? 0);
      if (!input.sculptureArEnabled || limit <= 0) {
        return {
          ok: false,
          status: 403,
          error: 'امکان ثبت مجسمه سه‌بعدی برای حساب شما فعال نشده است.',
        };
      }
      if (typeof input.existingSculptureCount === 'number' && input.existingSculptureCount >= limit) {
        return {
          ok: false,
          status: 403,
          error: `سقف مجاز ثبت مجسمه سه‌بعدی شما (${limit} اثر) تکمیل شده است.`,
        };
      }
    } else if (
      typeof input.existingRegularCount === 'number' &&
      typeof input.uploadLimit === 'number' &&
      input.existingRegularCount >= input.uploadLimit
    ) {
      return {
        ok: false,
        status: 403,
        error: `سقف مجاز ثبت آثار گالری شما (${input.uploadLimit} اثر) تکمیل شده است.`,
      };
    }
  }

  if (input.sizeBytes > maxCatalogBytes) {
    const maxMbLabel = (maxCatalogBytes / (1024 * 1024)).toFixed(2).replace(/\.?0+$/, '');
    return {
      ok: false,
      status: 413,
      error: `حجم تصویر از سقف مجاز حساب شما (${maxMbLabel} مگابایت) بیشتر است.`,
    };
  }

  return { ok: true, maxAllowedBytes: maxCatalogBytes };
}

export function isUnsafeSvgImage(rawContentType: string, rawUrl: string): boolean {
  const mime = (rawContentType || '').split(';')[0].trim().toLowerCase();
  if (mime === 'image/svg+xml' || mime.includes('svg')) {
    return true;
  }
  try {
    const pathname = new URL(rawUrl, 'https://example.com').pathname.toLowerCase();
    if (pathname.endsWith('.svg') || pathname.endsWith('.svgz')) {
      return true;
    }
  } catch {
    if (/\.svgz?(\?|$)/i.test(rawUrl)) {
      return true;
    }
  }
  return false;
}

export function parsePositiveIntEnv(rawValue: string | undefined, fallback: number): number {
  const parsed = Number(rawValue);
  if (Number.isSafeInteger(parsed) && parsed > 0) {
    return parsed;
  }
  return fallback;
}
