import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CATEGORIES,
  allowedProductCategories,
  doesProductMatchCategory,
  isSculptureCategory,
  normalizeLegacyBaseType,
  resolveCategoryDef,
  resolveProductOrderingRules,
} from './productCategories';
import type { ProductItem, UserProfile } from '../types/database';

test('normalizeLegacyBaseType maps legacy aliases to canonical gallery base types', () => {
  assert.equal(normalizeLegacyBaseType('wall-art'), 'table-rug');
  assert.equal(normalizeLegacyBaseType('tablo'), 'table-rug');
  assert.equal(normalizeLegacyBaseType('sculpture'), 'sculpture');
  assert.equal(normalizeLegacyBaseType('statue'), 'sculpture');
  assert.equal(normalizeLegacyBaseType(undefined), 'rug');
});

test('doesProductMatchCategory and resolveCategoryDef resolve slugs and base types', () => {
  const artwork: Pick<ProductItem, 'category' | 'categorySlug'> = {
    category: 'table-rug',
    categorySlug: 'table-rug',
  };
  assert.equal(doesProductMatchCategory(artwork, 'table-rug', DEFAULT_CATEGORIES), true);
  assert.equal(doesProductMatchCategory(artwork, 'rug', DEFAULT_CATEGORIES), false);
  assert.equal(doesProductMatchCategory({ category: 'rug' }, 'premade-decor', DEFAULT_CATEGORIES), true);
  assert.equal(resolveCategoryDef('table-rug', DEFAULT_CATEGORIES)?.nameEn, 'Wall Art');
  assert.equal(isSculptureCategory('sculpture', DEFAULT_CATEGORIES), true);
  assert.equal(resolveCategoryDef('sculpture', DEFAULT_CATEGORIES)?.nameEn, 'Sculpture & 3D Works');
});

test('allowedProductCategories gates sculpture category behind admin AR permission and quota', () => {
  const sellerWithoutSculpture: UserProfile = {
    uid: 'seller-1',
    email: 'gallery@example.com',
    displayName: 'گالری نمونه',
    role: 'seller',
    favorites: [],
    allowedCategories: ['table-rug'],
    sculptureArEnabled: false,
    sculptureArLimit: 0,
    createdAt: 1700000000000,
  };
  assert.deepEqual(allowedProductCategories(sellerWithoutSculpture, DEFAULT_CATEGORIES), ['table-rug']);

  const sellerWithSculpture: UserProfile = {
    ...sellerWithoutSculpture,
    sculptureArEnabled: true,
    sculptureArLimit: 3,
  };
  assert.deepEqual(allowedProductCategories(sellerWithSculpture, DEFAULT_CATEGORIES), ['table-rug', 'sculpture']);
  assert.deepEqual(allowedProductCategories(null, DEFAULT_CATEGORIES), ['rug', 'table-rug', 'sculpture']);
});

test('resolveProductOrderingRules applies gallery unit labels and sculpture limits', () => {
  const handmadeRug: Partial<ProductItem> = {
    category: 'rug',
    titleFa: 'فرش دستباف هنری',
    titleEn: 'Handwoven Art Rug',
  };
  const rugRules = resolveProductOrderingRules(handmadeRug, DEFAULT_CATEGORIES);
  assert.equal(rugRules.unitLabelFa, 'اثر');
  assert.equal(rugRules.unitLabelEn, 'Piece');
  assert.equal(rugRules.maxOrderQty, 1);

  const sculptureRules = resolveProductOrderingRules({ category: 'sculpture' }, DEFAULT_CATEGORIES);
  assert.equal(sculptureRules.unitLabelFa, 'اثر');
  assert.equal(sculptureRules.unitLabelEn, 'Sculpture');
  assert.equal(sculptureRules.maxOrderQty, 1);
});
