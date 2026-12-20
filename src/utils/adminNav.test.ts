import test from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_NAV_GROUPS, ADMIN_NAV_ITEMS, filterAdminNavItems, resolveAdminTabKey } from './adminNav';

test('admin nav items map cleanly to defined groups', () => {
  const groupIds = new Set(ADMIN_NAV_GROUPS.map((g) => g.id));
  for (const item of ADMIN_NAV_ITEMS) {
    assert.equal(groupIds.has(item.group), true, `Unknown group ${item.group} on ${item.key}`);
  }
  assert.equal(ADMIN_NAV_ITEMS.some((i) => i.key === 'overview'), true);
});

test('filterAdminNavItems matches Persian and English keywords', () => {
  assert.equal(filterAdminNavItems('').length, ADMIN_NAV_ITEMS.length);
  assert.equal(filterAdminNavItems('تخفیف').some((i) => i.key === 'coupons'), true);
  assert.equal(filterAdminNavItems('visitor').some((i) => i.key === 'visitor-logs'), true);
  assert.equal(filterAdminNavItems('zzzz-no-match').length, 0);
});

test('resolveAdminTabKey resolves matching section/subTab or falls back to overview', () => {
  assert.equal(resolveAdminTabKey('operations', 'sellers'), 'sellers');
  assert.equal(resolveAdminTabKey('catalog', 'banners'), 'banners');
  assert.equal(resolveAdminTabKey('operations', 'unknown'), 'overview');
});
