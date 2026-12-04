import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProductItem } from '../types/database';
import { DEFAULT_CATEGORIES } from './productCategories';
import {
  buildArtworkQrUrl,
  exclude3DFromStandardGallery,
  filterAndSortArtworks,
  hasNative3DModel,
  is3DOrSculptureArtwork,
  resolveProductDescription,
  selectFeaturedARArtworks,
  selectSculptureAnd3DArtworks,
} from './galleryFilters';

const CATEGORIES = DEFAULT_CATEGORIES;

const SAMPLE_ARTWORKS: ProductItem[] = [
  {
    id: 'p1',
    sellerId: 's1',
    sellerName: 'گالری الف',
    titleFa: 'تابلو انتزاعی سحر',
    titleEn: 'Dawn Abstract',
    descriptionFa: 'نقاشی اکریلیک روی بوم کتان با لایه‌های بافت برجسته',
    descriptionEn: 'Acrylic on linen canvas with textured impasto layers',
    imageUrl: 'https://example.com/1.jpg',
    category: 'table-rug',
    categorySlug: 'table-rug',
    price: 12000000,
    color: 'کرم',
    material: 'اکریلیک',
    tags: ['مدرن'],
    createdAt: 1000,
  },
  {
    id: 'p2',
    sellerId: 's2',
    sellerName: 'استودیو حجم',
    titleFa: 'مجسمه برنزی قو',
    titleEn: 'Bronze Swan',
    descriptionFa: 'مجسمه دست‌ساز برنزی مناسب فضای نشیمن مدرن با امکان مشاهده ۳بعدی',
    descriptionEn: 'Handcrafted bronze sculpture with live AR preview',
    imageUrl: 'https://example.com/2.jpg',
    glbFileUrl: 'https://example.com/swan.glb',
    category: 'sculpture',
    categorySlug: 'sculpture',
    price: 45000000,
    color: 'برنز',
    material: 'برنز',
    tags: ['مجسمه'],
    createdAt: 3000,
  },
  {
    id: 'p3',
    sellerId: 's1',
    sellerName: 'گالری الف',
    titleFa: 'فرش ابریشم ترنج',
    titleEn: 'Toranj Silk Rug',
    descriptionFa: '',
    descriptionEn: 'Fine handwoven silk rug from Tabriz',
    imageUrl: 'https://example.com/3.jpg',
    category: 'rug',
    categorySlug: 'rug',
    price: 8500000,
    color: 'لاجوردی',
    material: 'ابریشم',
    tags: ['کلاسیک'],
    createdAt: 2000,
  },
  {
    id: 'p4',
    sellerId: 's3',
    sellerName: 'آتلیه سنگ',
    titleFa: 'تندیس مرمر سفید',
    titleEn: 'White Marble Bust',
    descriptionFa: 'تندیس دست‌تراش مرمر با مدل ۳۶۰ درجه',
    descriptionEn: 'Hand-carved white marble sculpture',
    imageUrl: 'https://example.com/4.jpg',
    glbFileUrl: 'https://example.com/marble.glb',
    category: 'sculpture',
    categorySlug: 'sculpture',
    price: 22000000,
    color: 'سفید',
    material: 'سنگ مرمر',
    tags: ['تندیس'],
    createdAt: 4000,
  },
];

test('resolveProductDescription prioritizes requested language and falls back cleanly', () => {
  assert.equal(
    resolveProductDescription(SAMPLE_ARTWORKS[0], 'fa'),
    'نقاشی اکریلیک روی بوم کتان با لایه‌های بافت برجسته'
  );
  assert.equal(
    resolveProductDescription(SAMPLE_ARTWORKS[0], 'en'),
    'Acrylic on linen canvas with textured impasto layers'
  );
  assert.equal(
    resolveProductDescription(SAMPLE_ARTWORKS[2], 'fa'),
    'Fine handwoven silk rug from Tabriz'
  );
  assert.equal(resolveProductDescription(undefined, 'fa'), '');
});

test('hasNative3DModel & selectFeaturedARArtworks identify 3D AR sculptures accurately', () => {
  assert.equal(hasNative3DModel(SAMPLE_ARTWORKS[0], CATEGORIES), false);
  assert.equal(hasNative3DModel(SAMPLE_ARTWORKS[1], CATEGORIES), true);
  const featured = selectFeaturedARArtworks(SAMPLE_ARTWORKS, CATEGORIES);
  assert.equal(featured.length, 2);
});

test('is3DOrSculptureArtwork and exclude3DFromStandardGallery prevent homepage duplication', () => {
  assert.equal(is3DOrSculptureArtwork(SAMPLE_ARTWORKS[0], CATEGORIES), false);
  assert.equal(is3DOrSculptureArtwork(SAMPLE_ARTWORKS[1], CATEGORIES), true);
  assert.equal(is3DOrSculptureArtwork(SAMPLE_ARTWORKS[3], CATEGORIES), true);

  const non3D = exclude3DFromStandardGallery(SAMPLE_ARTWORKS, CATEGORIES);
  assert.deepEqual(
    non3D.map((p) => p.id),
    ['p1', 'p3']
  );

  const sculptures = selectSculptureAnd3DArtworks(SAMPLE_ARTWORKS, CATEGORIES);
  assert.deepEqual(
    sculptures.map((p) => p.id),
    ['p4', 'p2']
  );

  const filteredBySeller = selectSculptureAnd3DArtworks(SAMPLE_ARTWORKS, CATEGORIES, {
    sellerId: 's3',
  });
  assert.deepEqual(
    filteredBySeller.map((p) => p.id),
    ['p4']
  );
});

test('filterAndSortArtworks filters by baseType, only3D, search query, and sorts properly', () => {
  const wallOnly = filterAndSortArtworks(SAMPLE_ARTWORKS, CATEGORIES, { baseType: 'table-rug' });
  assert.deepEqual(
    wallOnly.map((p) => p.id),
    ['p1']
  );

  const only3d = filterAndSortArtworks(SAMPLE_ARTWORKS, CATEGORIES, { only3D: true });
  assert.deepEqual(
    only3d.map((p) => p.id),
    ['p4', 'p2']
  );

  const priceAsc = filterAndSortArtworks(SAMPLE_ARTWORKS, CATEGORIES, { sort: 'price-asc' });
  assert.deepEqual(
    priceAsc.map((p) => p.id),
    ['p3', 'p1', 'p4', 'p2']
  );

  const byDescQuery = filterAndSortArtworks(SAMPLE_ARTWORKS, CATEGORIES, { query: 'اکریلیک' });
  assert.deepEqual(
    byDescQuery.map((p) => p.id),
    ['p1']
  );
});

test('buildArtworkQrUrl constructs absolute deep links with ar=1 parameter', () => {
  assert.equal(
    buildArtworkQrUrl('https://dotvisionx.com/', '/dotgallery/studio/sculpture/swan', true),
    'https://dotvisionx.com/dotgallery/studio/sculpture/swan?ar=1'
  );
  assert.equal(
    buildArtworkQrUrl('https://dotvisionx.com', 'dotgallery/studio/sculpture/swan', false),
    'https://dotvisionx.com/dotgallery/studio/sculpture/swan'
  );
});
