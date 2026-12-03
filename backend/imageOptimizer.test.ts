import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import {
  isWebpBuffer,
  optimizeUploadedImageBuffer,
  shouldOptimizeImageToWebp,
} from './imageOptimizer';

const execFileAsync = promisify(execFile);

test('shouldOptimizeImageToWebp respects extension and byte thresholds', () => {
  assert.equal(shouldOptimizeImageToWebp('glb', 500_000), false);
  assert.equal(shouldOptimizeImageToWebp('jpg', 1024), false);
  assert.equal(shouldOptimizeImageToWebp('jpg', 8192), true);
  assert.equal(shouldOptimizeImageToWebp('png', 8192), true);
  assert.equal(shouldOptimizeImageToWebp('webp', 100_000), false);
  assert.equal(shouldOptimizeImageToWebp('webp', 2 * 1024 * 1024), true);
});

test('isWebpBuffer validates RIFF WEBP signature cleanly', () => {
  const validHeader = Buffer.from('RIFF\x00\x00\x00\x00WEBPxxxx', 'binary');
  assert.equal(isWebpBuffer(validHeader), true);
  assert.equal(isWebpBuffer(Buffer.from('not-a-webp')), false);
});

test('optimizeUploadedImageBuffer converts compressible PNG to smaller WebP when convert exists', async () => {
  const tmpPng = path.join(os.tmpdir(), `npv-test-${crypto.randomUUID()}.png`);
  try {
    await execFileAsync('convert', [
      '-size',
      '512x512',
      'plasma:fractal',
      tmpPng,
    ]);
    const pngBuffer = await fs.readFile(tmpPng);
    const result = await optimizeUploadedImageBuffer(pngBuffer, 'png');
    assert.equal(result.optimized, true);
    assert.equal(result.ext, 'webp');
    assert.equal(isWebpBuffer(result.buffer), true);
    assert.ok(result.buffer.length < pngBuffer.length);
  } finally {
    await fs.unlink(tmpPng).catch(() => {});
  }
});

test('optimizeUploadedImageBuffer falls back gracefully on corrupt input', async () => {
  const garbage = Buffer.alloc(8192, 0x42);
  const result = await optimizeUploadedImageBuffer(garbage, 'jpg');
  assert.equal(result.optimized, false);
  assert.equal(result.ext, 'jpg');
  assert.equal(result.buffer.length, garbage.length);
});
