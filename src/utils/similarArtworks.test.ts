import test from 'node:test';
import assert from 'node:assert/strict';
import type { CategoryDefinition, ProductItem } from '../types/database';
import { rankSimilarArtworks } from './similarArtworks';

const categories: CategoryDefinition[] = [
  {
    id: 'table-rug',
    slug: 'table-rug',
    nameFa: 'آثار هنری دیواری',
    nameEn: 'Wall Art',
    baseType: 'table-rug',
    filtersConfig: ['color', 'hashtags'],
    hashtags: [],
    materialsConfig: [],
    sortOrder: 1,
    isActive: true,
    createdAt: 1,
  },
];

function makeArtwork(overrides: Partial<ProductItem>): ProductItem {
  return {
    id: 'p0',
    sellerId: 's1',
    sellerName: 'Gallery A',
    titleFa: 'اثر',
    titleEn: 'Artwork',
    imageUrl: '/media/test.jpg',
    category: 'table-rug',
    categorySlug: 'table-rug',
    tags: [],
    color: '#2B6CB0',
    material: 'canvas',
    createdAt: 1000,
    approved: true,
    ...overrides,
  };
}

test('rankSimilarArtworks prioritizes shared canonical color hashtags even when another artwork has many non-color tags', () => {
  const target = makeArtwork({
    id: 'target',
    sellerId: 's-target',
    tags: ['آبی_لاجوردی', 'طلایی_زرد', 'پست_امپرسیونیسم', 'رنگ_روغن', 'کاردک', 'منظره'],
  });

  // Candidate A shares all 4 non-color tags + same artist, but ZERO color hashtags
  const manyTagsNoColor = makeArtwork({
    id: 'many-tags-no-color',
    sellerId: 's-target',
    color: '#B22234',
    tags: ['قرمز_لاکی', 'مشکی_زغالی', 'پست_امپرسیونیسم', 'رنگ_روغن', 'کاردک', 'منظره'],
  });

  // Candidate B shares both canonical color hashtags (from different artist), fewer regular tags
  const matchingTwoColors = makeArtwork({
    id: 'matching-two-colors',
    sellerId: 's-other',
    color: '#2B6CB0',
    tags: ['آبی_لاجوردی', 'طلایی_زرد', 'امپرسیونیسم'],
  });

  // Candidate C shares 1 canonical color hashtag + 1 movement tag
  const matchingOneColor = makeArtwork({
    id: 'matching-one-color',
    sellerId: 's-other',
    color: '#2B6CB0',
    tags: ['آبی_لاجوردی', 'پست_امپرسیونیسم'],
  });

  const ranked = rankSimilarArtworks(
    target,
    [manyTagsNoColor, matchingOneColor, matchingTwoColors],
    categories,
    8
  );

  assert.equal(ranked[0].id, 'matching-two-colors');
  assert.equal(ranked[1].id, 'matching-one-color');
  assert.equal(ranked[2].id, 'many-tags-no-color');
});

test('rankSimilarArtworks weights shared non-color hashtags when no color hashtags overlap', () => {
  const target = makeArtwork({
    id: 'target2',
    sellerId: 's1',
    color: '#1F6F54',
    tags: ['سبز_زمردی', 'کوبیسم', 'رنگ_روغن', 'پرتره'],
  });

  const oneSharedTag = makeArtwork({
    id: 'one-tag',
    sellerId: 's2',
    color: '#6E4730',
    tags: ['قهوه‌ای', 'کوبیسم'],
  });

  const threeSharedTags = makeArtwork({
    id: 'three-tags',
    sellerId: 's2',
    color: '#6E4730',
    tags: ['قهوه‌ای', 'کوبیسم', 'رنگ_روغن', 'پرتره'],
  });

  const ranked = rankSimilarArtworks(target, [oneSharedTag, threeSharedTags], categories, 8);
  assert.equal(ranked[0].id, 'three-tags');
  assert.equal(ranked[1].id, 'one-tag');
});
