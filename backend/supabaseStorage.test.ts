import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SUPABASE_URL,
  extractSupabaseObjectPathFromPublicUrl,
  getSupabaseStorageConfig,
  normalizeUploadExtension,
  SUPABASE_MAX_CHAT_BYTES,
  SUPABASE_MAX_GLB_BYTES,
  SUPABASE_MAX_IMAGE_BYTES,
  validateStorageUploadRequest,
} from './supabaseStorage';

test('getSupabaseStorageConfig defaults to configured project URL and respects env overrides', () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevViteUrl = process.env.VITE_SUPABASE_URL;
  const prevService = process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    delete process.env.SUPABASE_URL;
    delete process.env.VITE_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    const cfgDefault = getSupabaseStorageConfig();
    assert.equal(cfgDefault.url, DEFAULT_SUPABASE_URL);
    assert.equal(cfgDefault.enabled, false);

    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
    const cfgWithKey = getSupabaseStorageConfig();
    assert.equal(cfgWithKey.enabled, true);
    assert.equal(cfgWithKey.hasServiceRoleKey, true);
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevViteUrl === undefined) delete process.env.VITE_SUPABASE_URL;
    else process.env.VITE_SUPABASE_URL = prevViteUrl;
    if (prevService === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevService;
  }
});

test('normalizeUploadExtension normalizes jpeg and case', () => {
  assert.equal(normalizeUploadExtension('.JPEG'), 'jpg');
  assert.equal(normalizeUploadExtension('GLB'), 'glb');
  assert.equal(normalizeUploadExtension('png'), 'png');
});

test('validateStorageUploadRequest validates catalog images, chat attachments, and GLB sculptures', () => {
  const imgOk = validateStorageUploadRequest({
    category: 'catalog',
    ext: 'webp',
    sizeBytes: 512_000,
    ownerScope: 'seller-1',
  });
  assert.equal(imgOk.ok, true);
  if (imgOk.ok) {
    assert.equal(imgOk.contentType, 'image/webp');
    assert.match(imgOk.objectPath, /^catalog\/seller-1\/[0-9a-f-]{36}\.webp$/);
  }

  const chatTooBig = validateStorageUploadRequest({
    category: 'chat-attachment',
    ext: 'jpg',
    sizeBytes: SUPABASE_MAX_CHAT_BYTES + 1,
  });
  assert.equal(chatTooBig.ok, false);

  const imgTooBig = validateStorageUploadRequest({
    category: 'catalog',
    ext: 'png',
    sizeBytes: SUPABASE_MAX_IMAGE_BYTES + 1,
  });
  assert.equal(imgTooBig.ok, false);

  const glbOk = validateStorageUploadRequest({
    category: 'sculpture-glb',
    ext: 'glb',
    sizeBytes: 1024 * 1024,
  });
  assert.equal(glbOk.ok, true);
  if (glbOk.ok) {
    assert.equal(glbOk.contentType, 'model/gltf-binary');
    assert.match(glbOk.objectPath, /^sculpture-glb\/gallery\/[0-9a-f-]{36}\.glb$/);
  }

  const glbWrongExt = validateStorageUploadRequest({
    category: 'sculpture-glb',
    ext: 'jpg',
    sizeBytes: 1024,
  });
  assert.equal(glbWrongExt.ok, false);

  const glbTooBig = validateStorageUploadRequest({
    category: 'sculpture-glb',
    ext: 'glb',
    sizeBytes: SUPABASE_MAX_GLB_BYTES + 1,
  });
  assert.equal(glbTooBig.ok, false);
});

test('extractSupabaseObjectPathFromPublicUrl validates origin, bucket, and rejects path traversal', () => {
  const base = 'https://exampleproj.supabase.co';
  const bucket = 'gallery-media';

  assert.equal(
    extractSupabaseObjectPathFromPublicUrl(
      'https://exampleproj.supabase.co/storage/v1/object/public/gallery-media/sculpture-glb/gallery/abc.glb',
      base,
      bucket
    ),
    'sculpture-glb/gallery/abc.glb'
  );

  assert.equal(
    extractSupabaseObjectPathFromPublicUrl(
      'https://evil.example.com/storage/v1/object/public/gallery-media/abc.glb',
      base,
      bucket
    ),
    null
  );

  assert.equal(
    extractSupabaseObjectPathFromPublicUrl(
      'https://exampleproj.supabase.co/storage/v1/object/public/other-bucket/abc.glb',
      base,
      bucket
    ),
    null
  );

  assert.equal(
    extractSupabaseObjectPathFromPublicUrl(
      'https://exampleproj.supabase.co/storage/v1/object/public/gallery-media/..%2Fsecret.txt',
      base,
      bucket
    ),
    null
  );
});
