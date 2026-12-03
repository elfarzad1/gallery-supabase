import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export type SupportedUploadImageExt = 'jpg' | 'png' | 'webp';

const WEBP_REENCODE_THRESHOLD_BYTES = 1.5 * 1024 * 1024;
const MIN_OPTIMIZE_BYTES = 4 * 1024;
const IMAGEMAGICK_TIMEOUT_MS = 15_000;

export function isWebpBuffer(buf: Buffer): boolean {
  return (
    Buffer.isBuffer(buf) &&
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  );
}

export function shouldOptimizeImageToWebp(ext: string, sizeBytes: number): boolean {
  if (!Number.isFinite(sizeBytes) || sizeBytes < MIN_OPTIMIZE_BYTES) return false;
  const normalized = ext.toLowerCase();
  if (normalized === 'jpg' || normalized === 'png') return true;
  if (normalized === 'webp') return sizeBytes > WEBP_REENCODE_THRESHOLD_BYTES;
  return false;
}

export interface OptimizeImageResult {
  buffer: Buffer;
  ext: SupportedUploadImageExt;
  optimized: boolean;
}

/**
 * Best-effort server-side WebP normalization/recompression using ImageMagick (`convert`).
 * Strictly preserves the original buffer/ext if ImageMagick is absent, fails, or produces a larger file.
 */
export async function optimizeUploadedImageBuffer(
  buffer: Buffer,
  ext: SupportedUploadImageExt
): Promise<OptimizeImageResult> {
  if (!shouldOptimizeImageToWebp(ext, buffer.length)) {
    return { buffer, ext, optimized: false };
  }

  const jobId = crypto.randomUUID();
  const inPath = path.join(os.tmpdir(), `npv-opt-in-${jobId}.${ext}`);
  const outPath = path.join(os.tmpdir(), `npv-opt-out-${jobId}.webp`);

  try {
    await fs.writeFile(inPath, buffer, { mode: 0o600 });
    await execFileAsync(
      'convert',
      [
        `${ext}:${inPath}`,
        '-auto-orient',
        '-strip',
        '-quality',
        '84',
        '-define',
        'webp:method=5',
        `webp:${outPath}`,
      ],
      { timeout: IMAGEMAGICK_TIMEOUT_MS }
    );

    const outBuf = await fs.readFile(outPath);
    if (isWebpBuffer(outBuf) && outBuf.length > 0 && outBuf.length < buffer.length) {
      return {
        buffer: outBuf,
        ext: 'webp',
        optimized: true,
      };
    }
    return { buffer, ext, optimized: false };
  } catch {
    return { buffer, ext, optimized: false };
  } finally {
    await Promise.all([
      fs.unlink(inPath).catch(() => {}),
      fs.unlink(outPath).catch(() => {}),
    ]);
  }
}
