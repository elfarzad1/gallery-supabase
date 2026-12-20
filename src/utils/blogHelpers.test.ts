import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateReadingTimeMinutes,
  extractArticleHeadings,
  formatReadingTime,
  selectRelatedArtworksForArticle,
} from './blogHelpers';
import type { ProductItem } from '../types/database';

test('estimateReadingTimeMinutes and formatReadingTime work for empty and long copy', () => {
  assert.equal(estimateReadingTimeMinutes(''), 1);
  assert.equal(estimateReadingTimeMinutes(Array(400).fill('art').join(' ')), 3);
  assert.equal(formatReadingTime('short', false, '4 min read'), '4 min read');
  assert.equal(formatReadingTime(Array(200).fill('هنر').join(' '), true).includes('دقیقه مطالعه'), true);
});

test('extractArticleHeadings pulls ### headings in order', () => {
  const toc = extractArticleHeadings('Intro\n\n### نورپردازی\nBody\n\n### انتخاب قاب\nMore');
  assert.deepEqual(toc, [
    { id: 'article-sec-1', label: 'نورپردازی' },
    { id: 'article-sec-2', label: 'انتخاب قاب' },
  ]);
});

test('selectRelatedArtworksForArticle ranks matching artworks first', () => {
  const products = [
    { id: 'p1', titleFa: 'تابلو آرامش', tags: ['آبی'], imageUrl: 'a.jpg', material: 'بوم' },
    { id: 'p2', titleFa: 'نقاشی انتزاعی آبی', tags: ['انتزاعی', 'رنگ_روغن'], imageUrl: 'b.jpg', material: 'رنگ روغن' },
    { id: 'p3', titleFa: 'مجسمه برنز', tags: ['برنز'], imageUrl: 'c.jpg', material: 'برنز' },
  ] as unknown as ProductItem[];

  const result = selectRelatedArtworksForArticle(['انتزاعی', 'رنگ_روغن'], 'نقاشی معاصر', products, 2);
  assert.equal(result[0]?.id, 'p2');
});
