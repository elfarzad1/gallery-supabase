import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalogProductsEtag, isIfNoneMatchHit } from './cacheHelpers';

test('buildCatalogProductsEtag scopes ETag by actor role/identity and body', () => {
  const body = JSON.stringify({ products: [{ id: 'p1' }] });
  const publicTag = buildCatalogProductsEtag('public', body);
  const adminTag = buildCatalogProductsEtag('admin', body);
  const sellerTag = buildCatalogProductsEtag('seller:u1', body);

  assert.match(publicTag, /^W\/"[0-9a-f]{16}"$/);
  assert.notEqual(publicTag, adminTag);
  assert.notEqual(publicTag, sellerTag);
  assert.equal(publicTag, buildCatalogProductsEtag('public', body));
});

test('isIfNoneMatchHit matches exact, multi-value, strong/weak, and wildcard headers', () => {
  const tag = 'W/"0123456789abcdef"';
  assert.equal(isIfNoneMatchHit(tag, tag), true);
  assert.equal(isIfNoneMatchHit('"0123456789abcdef"', tag), true);
  assert.equal(isIfNoneMatchHit('"other", W/"0123456789abcdef"', tag), true);
  assert.equal(isIfNoneMatchHit('*', tag), true);
  assert.equal(isIfNoneMatchHit('W/"different"', tag), false);
  assert.equal(isIfNoneMatchHit(undefined, tag), false);
});
