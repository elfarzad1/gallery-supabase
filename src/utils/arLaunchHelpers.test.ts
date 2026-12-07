import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isMobileOrTabletDevice,
  resolveInitialInPlaceArMode,
  resolveProductArConfig,
  resolveProductTitle,
  shouldOpenQrForLiveEnvironment,
} from './arLaunchHelpers';
import type { CategoryDefinition } from '../types/database';

const SAMPLE_CATEGORIES: CategoryDefinition[] = [
  {
    id: 'cat-rug',
    slug: 'rug',
    baseType: 'rug',
    nameFa: 'فرش و گلیم',
    nameEn: 'Rugs',
    sortOrder: 1,
    isActive: true,
    filtersConfig: [],
    hashtags: [],
    materialsConfig: [],
    priceInquiryOnly: false,
    createdAt: 0,
  },
  {
    id: 'cat-wall',
    slug: 'table-rug',
    baseType: 'table-rug',
    nameFa: 'تابلو و آثار دیواری',
    nameEn: 'Wall Art',
    sortOrder: 2,
    isActive: true,
    filtersConfig: [],
    hashtags: [],
    materialsConfig: [],
    priceInquiryOnly: false,
    createdAt: 0,
  },
  {
    id: 'cat-custom-paint',
    slug: 'contemporary-painting',
    baseType: 'table-rug',
    nameFa: 'نقاشی معاصر',
    nameEn: 'Contemporary Painting',
    sortOrder: 3,
    isActive: true,
    filtersConfig: [],
    hashtags: [],
    materialsConfig: [],
    priceInquiryOnly: false,
    createdAt: 0,
  },
  {
    id: 'cat-sculpture',
    slug: 'sculpture',
    baseType: 'sculpture',
    nameFa: 'مجسمه',
    nameEn: 'Sculpture',
    sortOrder: 4,
    isActive: true,
    filtersConfig: [],
    hashtags: [],
    materialsConfig: [],
    priceInquiryOnly: true,
    createdAt: 0,
  },
];

describe('resolveProductArConfig', () => {
  it('configures floor placement and 150x220 fallback for rugs', () => {
    const config = resolveProductArConfig(
      {
        id: 'rug-1',
        category: 'rug',
        imageUrl: 'https://example.com/rug.jpg',
      },
      SAMPLE_CATEGORIES
    );

    assert.equal(config.presetKey, 'rug');
    assert.equal(config.placementMode, 'floor');
    assert.equal(config.arCategory, 'floor-non-repeatable');
    assert.equal(config.defaultWidthCm, 150);
    assert.equal(config.defaultHeightCm, 220);
    assert.equal(config.defaultGlossiness, 0.15);
    assert.equal(config.defaultMetallic, 0.02);
    assert.equal(config.supportsCameraSpaceMode, true);
  });

  it('configures wall placement and glossier preset for wall-art subcategories', () => {
    const config = resolveProductArConfig(
      {
        id: 'paint-1',
        categorySlug: 'contemporary-painting',
        imageUrl: 'https://example.com/painting.jpg',
        width: 90,
        height: 120,
      },
      SAMPLE_CATEGORIES
    );

    assert.equal(config.baseType, 'table-rug');
    assert.equal(config.presetKey, 'table-rug');
    assert.equal(config.placementMode, 'wall');
    assert.equal(config.arCategory, 'wall-non-repeatable');
    assert.equal(config.defaultWidthCm, 90);
    assert.equal(config.defaultHeightCm, 120);
    assert.equal(config.defaultGlossiness, 0.25);
    assert.equal(config.defaultMetallic, 0.03);
    assert.equal(config.supportsCameraSpaceMode, true);
  });

  it('configures native GLB sculptures without switching to flat camera extrusion', () => {
    const config = resolveProductArConfig(
      {
        id: 'sc-1',
        category: 'sculpture',
        imageUrl: 'https://example.com/thumb.jpg',
        glbFileUrl: 'https://example.com/model.glb',
      },
      SAMPLE_CATEGORIES
    );

    assert.equal(config.presetKey, 'sculpture');
    assert.equal(config.arCategory, 'sculpture');
    assert.equal(config.placementMode, 'floor');
    assert.equal(config.hasNativeGlb, true);
    assert.equal(config.supportsCameraSpaceMode, false);
    assert.equal(resolveInitialInPlaceArMode(config, 'camera'), 'ar');
  });

  it('honors requested camera mode when artwork is 2D with image', () => {
    const config = resolveProductArConfig(
      {
        id: 'wall-2',
        category: 'table-rug',
        imageUrl: 'https://example.com/wall.jpg',
      },
      SAMPLE_CATEGORIES
    );

    assert.equal(resolveInitialInPlaceArMode(config, 'camera'), 'camera');
    assert.equal(resolveInitialInPlaceArMode(config, 'ar'), 'ar');
  });

  it('supports fallbackCategory when product is omitted', () => {
    const config = resolveProductArConfig(null, SAMPLE_CATEGORIES, 'table-rug');
    assert.equal(config.presetKey, 'table-rug');
    assert.equal(config.placementMode, 'wall');
    assert.equal(config.defaultWidthCm, 100);
    assert.equal(config.defaultHeightCm, 150);
  });
});

describe('resolveProductTitle', () => {
  it('selects Persian and English titles safely with fallbacks', () => {
    assert.equal(
      resolveProductTitle({ titleFa: 'نقاشی آرامش', titleEn: 'Calm Painting' }, 'fa'),
      'نقاشی آرامش'
    );
    assert.equal(
      resolveProductTitle({ titleFa: 'نقاشی آرامش', titleEn: 'Calm Painting' }, 'en'),
      'Calm Painting'
    );
    assert.equal(resolveProductTitle(null, 'fa'), 'اثر هنری dotVisionX');
  });
});

describe('isMobileOrTabletDevice & shouldOpenQrForLiveEnvironment', () => {
  it('routes desktop browsers to QR scan prompt for live environment preview', () => {
    const desktopNav = {
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36',
      maxTouchPoints: 0,
      platform: 'Win32',
    };
    assert.equal(isMobileOrTabletDevice(desktopNav), false);
    assert.equal(shouldOpenQrForLiveEnvironment(desktopNav), true);
  });

  it('routes mobile phones directly into live environment view without QR prompt', () => {
    const iphoneNav = {
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
      maxTouchPoints: 5,
      platform: 'iPhone',
    };
    const androidNav = {
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36',
      maxTouchPoints: 5,
      platform: 'Linux armv8l',
    };
    assert.equal(isMobileOrTabletDevice(iphoneNav), true);
    assert.equal(shouldOpenQrForLiveEnvironment(iphoneNav), false);
    assert.equal(isMobileOrTabletDevice(androidNav), true);
    assert.equal(shouldOpenQrForLiveEnvironment(androidNav), false);
  });

  it('detects iPadOS desktop-class Safari via multi-touch points', () => {
    const ipadDesktopNav = {
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',
      maxTouchPoints: 5,
      platform: 'MacIntel',
    };
    assert.equal(isMobileOrTabletDevice(ipadDesktopNav), true);
    assert.equal(shouldOpenQrForLiveEnvironment(ipadDesktopNav), false);
  });
});
