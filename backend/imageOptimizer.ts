import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export type SupportedUploadImageExt = 'jpg' | 'png' | 'webp';

const IMAGEMAGICK_TIMEOUT_MS = 15_000;
const MAX_PIXEL_AREA_LIMIT = '64MP';
const MAX_MEMORY_LIMIT = '128MiB';
const MAX_MAP_LIMIT = '256MiB';
const MAX_DISK_LIMIT = '256MiB';

export const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function isWebpBuffer(buf: Buffer): boolean {
  return (
    Buffer.isBuffer(buf) &&
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  );
}

/**
 * Strictly validates container structure and rejects trailing bytes (polyglot defense).
 * JPEG must start with FF D8 FF and end with FF D9 (no extra payload after EOI).
 * PNG must walk chunk lengths strictly and end at the exact end of IEND chunk.
 * WebP must match RIFF declared payload length exactly.
 */
export function validateImageContainerIntegrity(
  buf: Buffer,
  ext: SupportedUploadImageExt
): { valid: true } | { valid: false; reason: string } {
  if (!Buffer.isBuffer(buf) || buf.length < 16) {
    return { valid: false, reason: 'ساختار باینری تصویر ناقص یا بسیار کوچک است.' };
  }

  if (ext === 'jpg') {
    if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
      return { valid: false, reason: 'سرآیند فایل JPEG معتبر نیست.' };
    }
    if (buf[buf.length - 2] !== 0xff || buf[buf.length - 1] !== 0xd9) {
      return { valid: false, reason: 'داده اضافی یا ساختار نامعتبر در انتهای فایل JPEG شناسایی شد.' };
    }
    return { valid: true };
  }

  if (ext === 'png') {
    if (!buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
      return { valid: false, reason: 'سرآیند فایل PNG معتبر نیست.' };
    }
    let offset = 8;
    let sawIend = false;
    while (offset + 12 <= buf.length) {
      const length = buf.readUInt32BE(offset);
      const chunkType = buf.toString('ascii', offset + 4, offset + 8);
      if (length > buf.length - offset - 12) {
        return { valid: false, reason: 'ساختار تکه‌های فایل PNG نامعتبر یا دست‌کاری شده است.' };
      }
      offset += 12 + length;
      if (chunkType === 'IEND') {
        sawIend = true;
        break;
      }
    }
    if (!sawIend || offset !== buf.length) {
      return { valid: false, reason: 'داده اضافی پس از پایان فایل PNG شناسایی شد و آپلود رد گردید.' };
    }
    return { valid: true };
  }

  if (ext === 'webp') {
    if (!isWebpBuffer(buf)) {
      return { valid: false, reason: 'سرآیند فایل WebP معتبر نیست.' };
    }
    const riffSize = buf.readUInt32LE(4);
    const expectedTotal = riffSize + 8;
    // RIFF chunks are padded to even byte lengths
    if (expectedTotal !== buf.length && expectedTotal + 1 !== buf.length) {
      return { valid: false, reason: 'طول فایل WebP با سرآیند RIFF مطابقت ندارد (داده اضافی مشکوک).' };
    }
    return { valid: true };
  }

  return { valid: false, reason: 'فرمت تصویر پشتیبانی نمی‌شود.' };
}

/**
 * Strict GLB (glTF 2.0) validation rejecting trailing bytes after declared binary length.
 */
export function isStrictGlbBinary(buf: Buffer): boolean {
  if (!Buffer.isBuffer(buf) || buf.length < 20) return false;
  if (buf.readUInt32LE(0) !== 0x46546c67) return false; // 'glTF' LE
  if (buf.readUInt32LE(4) !== 2) return false; // version 2
  const declaredLength = buf.readUInt32LE(8);
  return declaredLength >= 20 && declaredLength === buf.length;
}

/**
 * Checks whether mandatory re-encoding should run for a given extension and size.
 * All valid image formats (jpg/png/webp) MUST be re-encoded regardless of size.
 */
export function shouldOptimizeImageToWebp(ext: string, sizeBytes: number): boolean {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) return false;
  const normalized = ext.toLowerCase();
  return normalized === 'jpg' || normalized === 'png' || normalized === 'webp';
}

export interface OptimizeImageResult {
  buffer: Buffer;
  ext: SupportedUploadImageExt;
  optimized: boolean;
}

/**
 * Mandatory server-side image sanitization and high-fidelity WebP conversion.
 * - Rejects malformed containers and trailing polyglot payloads.
 * - Enforces pixel area, memory, map, disk, and time limits against decompression bombs.
 * - Strips all metadata (EXIF/XMP/IPTC/comments) and re-encodes purely from decoded pixels to WebP.
 * - Preserves visual quality (high-quality WebP, lossless for PNG when reasonable).
 * - NEVER falls back to the raw untrusted input buffer.
 */
export async function optimizeUploadedImageBuffer(
  buffer: Buffer,
  ext: SupportedUploadImageExt
): Promise<OptimizeImageResult> {
  const integrity = validateImageContainerIntegrity(buffer, ext);
  if ('reason' in integrity) {
    throw new Error(integrity.reason);
  }

  const jobId = crypto.randomUUID();
  const inPath = path.join(os.tmpdir(), `npv-san-in-${jobId}.${ext}`);
  const outPath = path.join(os.tmpdir(), `npv-san-out-${jobId}.webp`);

  const qualityArgs =
    ext === 'png'
      ? ['-define', 'webp:lossless=true', '-define', 'webp:method=4']
      : ['-quality', '94', '-define', 'webp:method=4'];

  try {
    await fs.writeFile(inPath, buffer, { mode: 0o600 });
    await execFileAsync(
      'convert',
      [
        '-limit',
        'memory',
        MAX_MEMORY_LIMIT,
        '-limit',
        'map',
        MAX_MAP_LIMIT,
        '-limit',
        'disk',
        MAX_DISK_LIMIT,
        '-limit',
        'area',
        MAX_PIXEL_AREA_LIMIT,
        '-limit',
        'time',
        '12',
        `${ext}:${inPath}`,
        '-auto-orient',
        '-strip',
        ...qualityArgs,
        `webp:${outPath}`,
      ],
      { timeout: IMAGEMAGICK_TIMEOUT_MS }
    );

    const outBuf = await fs.readFile(outPath);
    const outIntegrity = validateImageContainerIntegrity(outBuf, 'webp');
    if (!outIntegrity.valid) {
      throw new Error('خروجی تصویر پاک‌سازی‌شده معتبر نیست.');
    }

    return {
      buffer: outBuf,
      ext: 'webp',
      optimized: true,
    };
  } catch (err: any) {
    const message =
      err instanceof Error && err.message.includes('معتبر')
        ? err.message
        : 'تصویر انتخابی ساختار سالم یا ایمن ندارد و بازکدگذاری امن آن ناموفق بود.';
    throw new Error(message);
  } finally {
    await Promise.all([
      fs.unlink(inPath).catch(() => {}),
      fs.unlink(outPath).catch(() => {}),
    ]);
  }
}
