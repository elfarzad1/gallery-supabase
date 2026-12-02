import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  AccountLockoutTracker,
  checkActorUploadPolicy,
  getTrustedClientIp,
  isOriginAllowed,
  isUnsafeSvgImage,
  resolveAppDataDir,
  resolveSellerMaxImageBytes,
} from './securityHelpers';

test('getTrustedClientIp ignores spoofed cf-connecting-ip and cf-ray headers', () => {
  const fakeReq = {
    app: { get: (k: string) => (k === 'trust proxy' ? 'loopback' : undefined) } as any,
    ip: '198.51.100.10',
    socket: { remoteAddress: '127.0.0.1' } as any,
    headers: {
      'cf-connecting-ip': '203.0.113.99',
      'cf-ray': 'spoofed-ray-id',
    },
  };
  assert.equal(getTrustedClientIp(fakeReq as any), '198.51.100.10');

  const untrustedReq = {
    app: { get: () => false } as any,
    ip: '198.51.100.10',
    socket: { remoteAddress: '10.0.0.5' } as any,
  };
  assert.equal(getTrustedClientIp(untrustedReq as any), '10.0.0.5');
});

test('isOriginAllowed checks host/allowlist in localAuth mode and allows localhost in preview mode', () => {
  const prevOrigins = process.env.ALLOWED_ORIGINS;
  process.env.ALLOWED_ORIGINS = 'https://dotvisionx.com';
  try {
    const req = {
      protocol: 'https',
      get(header: string) {
        if (header === 'x-forwarded-host' || header === 'host') return 'dotvisionx.com';
        if (header === 'x-forwarded-proto') return 'https';
        return undefined;
      },
    };
    assert.equal(isOriginAllowed(req, 'https://dotvisionx.com', true), true);
    assert.equal(isOriginAllowed(req, 'https://evil.example', true), false);
    assert.equal(isOriginAllowed(req, 'http://localhost:3000', true), false);
    assert.equal(isOriginAllowed(req, 'http://localhost:3000', false), true);
  } finally {
    process.env.ALLOWED_ORIGINS = prevOrigins;
  }
});

test('AccountLockoutTracker locks after maxFailures and clears on reset', () => {
  const tracker = new AccountLockoutTracker({
    windowMs: 60_000,
    maxFailures: 3,
    lockoutMs: 120_000,
  });

  const t0 = 1_000_000;
  assert.equal(tracker.recordFailure('User@Example.com', t0).locked, false);
  assert.equal(tracker.recordFailure('user@example.com', t0 + 1000).locked, false);
  const third = tracker.recordFailure('user@example.com', t0 + 2000);
  assert.equal(third.locked, true);
  assert.equal(third.remaining, 0);

  const check = tracker.isLocked('USER@example.com', t0 + 10_000);
  assert.equal(check.locked, true);
  assert.ok(check.retryAfterSec > 0);

  tracker.reset('user@example.com');
  assert.equal(tracker.isLocked('user@example.com', t0 + 11_000).locked, false);
});

test('resolveSellerMaxImageBytes and checkActorUploadPolicy enforce seller image and sculpture quotas', () => {
  assert.equal(resolveSellerMaxImageBytes({ role: 'seller', max_image_size_mb: 2.5 }), Math.round(2.5 * 1024 * 1024));
  assert.equal(resolveSellerMaxImageBytes({ role: 'seller', max_image_size_mb: 99 }), 10 * 1024 * 1024);

  const oversizedImg = checkActorUploadPolicy({
    role: 'seller',
    category: 'catalog',
    sizeBytes: 3 * 1024 * 1024,
    maxImageSizeMb: 2.5,
  });
  assert.equal(oversizedImg.ok, false);
  if (!oversizedImg.ok) assert.equal(oversizedImg.status, 413);

  const atLimitNewProduct = checkActorUploadPolicy({
    role: 'seller',
    category: 'catalog',
    sizeBytes: 500_000,
    maxImageSizeMb: 2.5,
    uploadLimit: 10,
    existingRegularCount: 10,
    isEditingExistingOwnedProduct: false,
  });
  assert.equal(atLimitNewProduct.ok, false);
  if (!atLimitNewProduct.ok) assert.equal(atLimitNewProduct.status, 403);

  const atLimitEditProduct = checkActorUploadPolicy({
    role: 'seller',
    category: 'catalog',
    sizeBytes: 500_000,
    maxImageSizeMb: 2.5,
    uploadLimit: 10,
    existingRegularCount: 10,
    isEditingExistingOwnedProduct: true,
  });
  assert.equal(atLimitEditProduct.ok, true);

  const blockedGlb = checkActorUploadPolicy({
    role: 'seller',
    category: 'sculpture-glb',
    sizeBytes: 2 * 1024 * 1024,
    sculptureArEnabled: false,
    sculptureArLimit: 0,
  });
  assert.equal(blockedGlb.ok, false);
  if (!blockedGlb.ok) assert.equal(blockedGlb.status, 403);

  const sculptureCoverAllowedWhenRegularFull = checkActorUploadPolicy({
    role: 'seller',
    category: 'catalog',
    sizeBytes: 500_000,
    maxImageSizeMb: 2.5,
    uploadLimit: 5,
    existingRegularCount: 5,
    sculptureArEnabled: true,
    sculptureArLimit: 2,
    existingSculptureCount: 0,
    isSculptureCover: true,
  });
  assert.equal(sculptureCoverAllowedWhenRegularFull.ok, true);

  const profileLogoAllowedWhenRegularFull = checkActorUploadPolicy({
    role: 'seller',
    category: 'catalog',
    sizeBytes: 500_000,
    maxImageSizeMb: 2.5,
    uploadLimit: 5,
    existingRegularCount: 5,
    isProfileAsset: true,
  });
  assert.equal(profileLogoAllowedWhenRegularFull.ok, true);
});

test('isUnsafeSvgImage rejects SVG MIME types and extensions', () => {
  assert.equal(isUnsafeSvgImage('image/svg+xml; charset=utf-8', 'https://cdn.example.com/icon'), true);
  assert.equal(isUnsafeSvgImage('application/octet-stream', 'https://cdn.example.com/icon.svg?v=1'), true);
  assert.equal(isUnsafeSvgImage('image/webp', 'https://cdn.example.com/art.webp'), false);
});

test('resolveAppDataDir matches Vercel tmp and local-data defaults', () => {
  const prevAppData = process.env.APP_DATA_DIR;
  const prevVercel = process.env.VERCEL;
  delete process.env.APP_DATA_DIR;
  process.env.VERCEL = '1';
  try {
    assert.equal(resolveAppDataDir(true), path.join('/tmp', 'npv-data'));
    delete process.env.VERCEL;
    assert.equal(resolveAppDataDir(true), path.join(process.cwd(), '.local-data'));
  } finally {
    if (prevAppData !== undefined) process.env.APP_DATA_DIR = prevAppData;
    else delete process.env.APP_DATA_DIR;
    if (prevVercel !== undefined) process.env.VERCEL = prevVercel;
    else delete process.env.VERCEL;
  }
});
