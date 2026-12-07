import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearRecentlyViewedIds,
  MAX_RECENTLY_VIEWED,
  normalizeRecentlyViewedIds,
  readRecentlyViewedIds,
  recordRecentlyViewedId,
  resolveRecentlyViewedProducts,
  type StorageLike,
} from './recentlyViewed';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key) {
      return store.get(key) ?? null;
    },
    setItem(key, val) {
      store.set(key, val);
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

test('normalizeRecentlyViewedIds filters non-strings, deduplicates, and caps length', () => {
  assert.deepEqual(normalizeRecentlyViewedIds('invalid'), []);
  assert.deepEqual(
    normalizeRecentlyViewedIds(['p1', '', '  p2  ', 'p1', 123, null, 'p3']),
    ['p1', 'p2', 'p3']
  );

  const many = Array.from({ length: 16 }, (_, idx) => `item-${idx}`);
  assert.equal(normalizeRecentlyViewedIds(many).length, MAX_RECENTLY_VIEWED);
});

test('recordRecentlyViewedId prepends newest, removes duplicates, and persists cleanly', () => {
  const storage = createMemoryStorage();
  recordRecentlyViewedId('art-1', storage);
  recordRecentlyViewedId('art-2', storage);
  recordRecentlyViewedId('art-3', storage);
  recordRecentlyViewedId('art-1', storage);

  assert.deepEqual(readRecentlyViewedIds(storage), ['art-1', 'art-3', 'art-2']);

  clearRecentlyViewedIds(storage);
  assert.deepEqual(readRecentlyViewedIds(storage), []);
});

test('readRecentlyViewedIds recovers safely from malformed JSON', () => {
  const storage = createMemoryStorage({ npv_recently_viewed_v1: '{broken-json' });
  assert.deepEqual(readRecentlyViewedIds(storage), []);
});

test('resolveRecentlyViewedProducts preserves MRU order, excludes current artwork, and skips missing items', () => {
  const catalog = [
    { id: 'a1', titleFa: 'اول' },
    { id: 'a2', titleFa: 'دوم' },
    { id: 'a3', titleFa: 'سوم' },
  ];

  const resolved = resolveRecentlyViewedProducts(['a3', 'missing-id', 'a1', 'a2'], catalog, {
    excludeProductId: 'a3',
    limit: 6,
  });

  assert.deepEqual(
    resolved.map((item) => item.id),
    ['a1', 'a2']
  );
});
