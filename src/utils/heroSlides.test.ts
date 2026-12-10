import test from 'node:test';
import assert from 'node:assert/strict';
import type { HeroSlide } from '../types/database';
import {
  buildHeroGradientOverlay,
  DEFAULT_MOBILE_HERO_ASPECT_RATIO,
  filterActiveHeroSlides,
  MAX_MOBILE_HERO_ASPECT_RATIO,
  MIN_MOBILE_HERO_ASPECT_RATIO,
  resolveHeroSlideImage,
  resolveMobileHeroAspectRatio,
} from './heroSlides';

test('resolveHeroSlideImage drops legacy preset:* keys and empty URLs without returning fallback images', () => {
  assert.equal(resolveHeroSlideImage(undefined), '');
  assert.equal(resolveHeroSlideImage(''), '');
  assert.equal(resolveHeroSlideImage('preset:beige'), '');
  assert.equal(resolveHeroSlideImage('preset:ivory'), '');
  assert.equal(resolveHeroSlideImage('preset:teal'), '');
  assert.equal(
    resolveHeroSlideImage(' https://cdn.example.com/banner.png '),
    'https://cdn.example.com/banner.png'
  );
});

test('filterActiveHeroSlides keeps only active slides sorted by sortOrder and does not inject defaults', () => {
  assert.deepEqual(filterActiveHeroSlides([]), []);

  const slides: HeroSlide[] = [
    {
      id: 's2',
      title: 'Second',
      actionLabel: 'Go',
      targetType: 'category',
      targetValue: 'categories',
      imageUrl: 'https://example.com/2.png',
      overlayEnabled: true,
      overlayColor: '#1C1B18',
      sortOrder: 2,
      isActive: true,
      createdAt: 2,
    },
    {
      id: 's-inactive',
      title: 'Hidden',
      actionLabel: 'Go',
      targetType: 'category',
      targetValue: 'categories',
      imageUrl: 'https://example.com/hidden.png',
      overlayEnabled: true,
      overlayColor: '#1C1B18',
      sortOrder: 0,
      isActive: false,
      createdAt: 3,
    },
    {
      id: 's1',
      title: 'First',
      actionLabel: 'Go',
      targetType: 'category',
      targetValue: 'categories',
      imageUrl: 'https://example.com/1.png',
      overlayEnabled: true,
      overlayColor: '#1C1B18',
      sortOrder: 1,
      isActive: true,
      createdAt: 1,
    },
  ];

  assert.deepEqual(
    filterActiveHeroSlides(slides).map((s) => s.id),
    ['s1', 's2']
  );
});

test('buildHeroGradientOverlay formats hex color overlays accurately', () => {
  assert.equal(
    buildHeroGradientOverlay('#1C1B18'),
    'linear-gradient(to left, rgba(28, 27, 24, 0.97) 0%, rgba(28, 27, 24, 0.88) 42%, rgba(28, 27, 24, 0.54) 70%, rgba(28, 27, 24, 0.18) 100%)'
  );
});

test('resolveMobileHeroAspectRatio preserves natural dimensions and safely clamps extremes', () => {
  assert.equal(resolveMobileHeroAspectRatio(undefined, undefined), DEFAULT_MOBILE_HERO_ASPECT_RATIO);
  assert.equal(resolveMobileHeroAspectRatio(0, 1080), DEFAULT_MOBILE_HERO_ASPECT_RATIO);
  assert.equal(resolveMobileHeroAspectRatio(1920, 1080), 1920 / 1080);
  assert.equal(resolveMobileHeroAspectRatio(1600, 1000), 1.6);
  assert.equal(resolveMobileHeroAspectRatio(4000, 1000), MAX_MOBILE_HERO_ASPECT_RATIO);
  assert.equal(resolveMobileHeroAspectRatio(500, 1200), MIN_MOBILE_HERO_ASPECT_RATIO);
});

