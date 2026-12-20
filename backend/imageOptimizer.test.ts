import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import {
  isStrictGlbBinary,
  isWebpBuffer,
  optimizeUploadedImageBuffer,
  shouldOptimizeImageToWebp,
  validateImageContainerIntegrity,
} from './imageOptimizer';

const execFileAsync = promisify(execFile);

test('shouldOptimizeImageToWebp mandates conversion for all supported image formats', () => {
  assert.equal(shouldOptimizeImageToWebp('glb', 500_000), false);
  assert.equal(shouldOptimizeImageToWebp('jpg', 1024), true);
  assert.equal(shouldOptimizeImageToWebp('png', 2048), true);
  assert.equal(shouldOptimizeImageToWebp('webp', 1024), true);
  assert.equal(shouldOptimizeImageToWebp('svg', 1024), false);
});

test('isWebpBuffer validates RIFF WEBP signature cleanly', () => {
  const validHeader = Buffer.from('RIFF\x00\x00\x00\x00WEBPxxxx', 'binary');
  assert.equal(isWebpBuffer(validHeader), true);
  assert.equal(isWebpBuffer(Buffer.from('not-a-webp')), false);
});

test('validateImageContainerIntegrity rejects trailing polyglot bytes after JPEG and PNG', async () => {
  const tmpPng = path.join(os.tmpdir(), `npv-poly-${crypto.randomUUID()}.png`);
  try {
    await execFileAsync('convert', ['-size', '32x32', 'xc:white', tmpPng]);
    const validPng = await fs.readFile(tmpPng);
    assert.equal(validateImageContainerIntegrity(validPng, 'png').valid, true);

    const polyglotPng = Buffer.concat([validPng, Buffer.from('<script>alert(1)</script>')]);
    assert.equal(validateImageContainerIntegrity(polyglotPng, 'png').valid, false);
    await assert.rejects(() => optimizeUploadedImageBuffer(polyglotPng, 'png'));
  } finally {
    await fs.unlink(tmpPng).catch(() => {});
  }

  const fakeJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0xff, 0xd9]);
  assert.equal(validateImageContainerIntegrity(fakeJpg, 'jpg').valid, true);
  const polyglotJpg = Buffer.concat([fakeJpg, Buffer.from('<?php echo 1; ?>')]);
  assert.equal(validateImageContainerIntegrity(polyglotJpg, 'jpg').valid, false);
});

test('isStrictGlbBinary rejects GLB buffers with trailing appended data', () => {
  const valid = Buffer.alloc(28);
  valid.writeUInt32LE(0x46546c67, 0);
  valid.writeUInt32LE(2, 4);
  valid.writeUInt32LE(28, 8);
  assert.equal(isStrictGlbBinary(valid), true);

  const appended = Buffer.concat([valid, Buffer.from('payload')]);
  assert.equal(isStrictGlbBinary(appended), false);
});

test('optimizeUploadedImageBuffer converts valid PNG strictly to lossless/high-fidelity WebP', async () => {
  const tmpPng = path.join(os.tmpdir(), `npv-test-${crypto.randomUUID()}.png`);
  try {
    await execFileAsync('convert', ['-size', '256x256', 'plasma:fractal', tmpPng]);
    const pngBuffer = await fs.readFile(tmpPng);
    const result = await optimizeUploadedImageBuffer(pngBuffer, 'png');
    assert.equal(result.optimized, true);
    assert.equal(result.ext, 'webp');
    assert.equal(isWebpBuffer(result.buffer), true);
  } finally {
    await fs.unlink(tmpPng).catch(() => {});
  }
});

test('optimizeUploadedImageBuffer rejects corrupt input instead of falling back', async () => {
  const garbage = Buffer.alloc(8192, 0x42);
  await assert.rejects(() => optimizeUploadedImageBuffer(garbage, 'jpg'));
});
