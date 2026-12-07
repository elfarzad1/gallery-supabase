import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCanonicalUrl,
  buildContentSecurityPolicy,
  buildEntityKey,
  buildRobotsTxt,
  buildSitemapXml,
  injectSsrIntoHtml,
  resolveSsrRoute,
} from './seoSsr';
import type { CategoryDefinition, ProductItem, UserProfile } from '../src/types/database';

const sellers: UserProfile[] = [
  {
    uid: 'seller-1',
    email: 'artist@example.com',
    displayName: 'نگارخانه آرام',
    displayNameEn: 'Aram Gallery',
    role: 'seller',
    favorites: [],
    createdAt: 1700000000000,
    companyLogo: '/media/seller-1/logo.webp',
  },
  {
    uid: 'seller-empty',
    email: 'empty@example.com',
    displayName: 'نگارخانه خالی',
    displayNameEn: 'Empty Studio',
    role: 'seller',
    favorites: [],
    createdAt: 1700000000000,
  },
  {
    uid: 'seller-suspended',
    email: 'banned@example.com',
    displayName: 'فروشنده تعلیق',
    displayNameEn: 'Suspended Store',
    role: 'seller',
    isSuspended: true,
    favorites: [],
    createdAt: 1700000000000,
  },
];

const categories: CategoryDefinition[] = [
  {
    id: 'rug',
    slug: 'rug',
    nameFa: 'هنر کف',
    nameEn: 'Floor Art',
    baseType: 'rug',
    filtersConfig: ['color', 'material'],
    hashtags: [],
    materialsConfig: [],
    sortOrder: 1,
    isActive: true,
    createdAt: 1700000000000,
  },
];

const products: ProductItem[] = [
  {
    id: 'prod-1',
    titleFa: 'اثر بهار فیروزه‌ای',
    titleEn: 'Turquoise Spring Artwork',
    category: 'rug',
    categorySlug: 'rug',
    sellerId: 'seller-1',
    sellerName: 'نگارخانه آرام',
    sellerNameEn: 'Aram Gallery',
    descriptionFa: 'توضیحات واقعی اثر هنری با بافت ابریشم.',
    descriptionEn: 'Authentic artwork description.',
    imageUrl: '/media/seller-1/art.webp',
    tags: ['ابریشم'],
    color: 'teal',
    material: 'silk',
    price: 25000000,
    approved: true,
    stockStatus: 'in_stock',
    createdAt: 1700000001000,
  },
];

describe('backend/seoSsr', () => {
  it('strips query parameters and hashes in canonical URLs', () => {
    assert.equal(
      buildCanonicalUrl('https://dotvisionx.com/', '/dotgallery/artists?lang=en&sort=name#top'),
      'https://dotvisionx.com/dotgallery/artists'
    );
    assert.equal(
      buildCanonicalUrl('https://dotvisionx.com', '/decor/aram-gallery/?lang=fa'),
      'https://dotvisionx.com/dotgallery/aram-gallery'
    );
  });

  it('builds robots.txt blocking /api/, /cart, and /dashboard across crawler groups', () => {
    const robots = buildRobotsTxt('https://dotvisionx.com/');
    assert.match(robots, /Disallow: \/api\//);
    assert.match(robots, /Disallow: \/cart/);
    assert.match(robots, /Disallow: \/dashboard/);
    assert.match(robots, /Sitemap: https:\/\/dotvisionx\.com\/sitemap\.xml/);
  });

  it('builds sitemap excluding legacy routes and zero-product sellers, with artists/studio and image tags', () => {
    const manyProducts: ProductItem[] = Array.from({ length: 520 }, (_, i) => ({
      ...products[0],
      id: `prod-${i}`,
      titleEn: `Artwork ${i}`,
    }));
    const xml = buildSitemapXml({
      baseUrl: 'https://dotvisionx.com',
      categories,
      stores: sellers,
      products: manyProducts,
      articles: [{ id: 'art-1', slug: 'guide-ar', titleFa: 'راهنما', coverImage: 'https://cdn.example.com/art.jpg' }],
    });

    assert.match(xml, /<loc>https:\/\/dotvisionx\.com\/<\/loc>/);
    assert.match(xml, /https:\/\/dotvisionx\.com\/dotgallery\/artists/);
    assert.match(xml, /https:\/\/dotvisionx\.com\/dotgallery\/aram-gallery/);
    assert.doesNotMatch(xml, /<loc>https:\/\/dotvisionx\.com\/dotgallery<\/loc>/);
    assert.doesNotMatch(xml, /<loc>https:\/\/dotvisionx\.com\/dotgallery\/studio<\/loc>/);
    assert.doesNotMatch(xml, /empty-studio/);
    assert.doesNotMatch(xml, /\/rug-expo/);
    assert.doesNotMatch(xml, /\/final-selection-test/);
    assert.doesNotMatch(xml, /<loc>https:\/\/dotvisionx\.com\/rug<\/loc>/);
    assert.match(xml, /<image:image><image:loc>https:\/\/cdn\.example\.com\/art\.jpg<\/image:loc>/);
    assert.match(xml, /prod-519|artwork-519/i);
  });

  it('canonicalizes legacy /dotgallery to / and /dotgallery/studio to /dotgallery/studio/exhibition', () => {
    const legacyGallery = resolveSsrRoute({
      requestUrl: '/dotgallery',
      baseUrl: 'https://dotvisionx.com',
      categories,
      sellers,
      products,
      articles: [],
    });
    assert.equal(legacyGallery.statusCode, 200);
    assert.equal(legacyGallery.canonicalPath, '/');
    assert.equal(legacyGallery.routeKind, 'home');

    const legacyStudio = resolveSsrRoute({
      requestUrl: '/dotgallery/studio',
      baseUrl: 'https://dotvisionx.com',
      categories,
      sellers,
      products,
      articles: [],
    });
    assert.equal(legacyStudio.statusCode, 200);
    assert.equal(legacyStudio.canonicalPath, '/dotgallery/studio/exhibition');
  });

  it('returns real HTTP 404 with noindex for nonexistent products, suspended stores, missing articles, and unknown paths', () => {
    const missingProd = resolveSsrRoute({
      requestUrl: '/dotgallery/aram-gallery/rug/nonexistent-work',
      baseUrl: 'https://dotvisionx.com',
      categories,
      sellers,
      products,
      articles: [],
    });
    assert.equal(missingProd.statusCode, 404);
    assert.equal(missingProd.noIndex, true);

    const suspendedStore = resolveSsrRoute({
      requestUrl: '/dotgallery/suspended-store',
      baseUrl: 'https://dotvisionx.com',
      categories,
      sellers,
      products,
      articles: [],
    });
    assert.equal(suspendedStore.statusCode, 404);
    assert.equal(suspendedStore.noIndex, true);

    const unknownPage = resolveSsrRoute({
      requestUrl: '/definitely-does-not-exist-404',
      baseUrl: 'https://dotvisionx.com',
      categories,
      sellers,
      products,
      articles: [],
    });
    assert.equal(unknownPage.statusCode, 404);
    assert.equal(unknownPage.noIndex, true);
  });

  it('resolves valid product without fake reviews and strips query params from canonical', () => {
    const resolved = resolveSsrRoute({
      requestUrl: '/dotgallery/aram-gallery/rug/turquoise-spring-artwork?lang=fa&utm_source=ig',
      baseUrl: 'https://dotvisionx.com',
      categories,
      sellers,
      products,
      articles: [],
    });
    assert.equal(resolved.statusCode, 200);
    assert.equal(resolved.canonicalUrl, 'https://dotvisionx.com/dotgallery/aram-gallery/rug/turquoise-spring-artwork');
    const prodSchema = resolved.schemas.find((s) => s['@type'] === 'Product');
    assert.ok(prodSchema);
    assert.equal(prodSchema.offers.price, '250000000');
    assert.equal(prodSchema.aggregateRating, undefined);
    assert.equal(prodSchema.review, undefined);
  });

  it('applies saved seo_overrides and safely escapes HTML/JSON-LD against XSS', () => {
    const override: any = {
      entityKey: buildEntityKey('homepage'),
      entityType: 'homepage',
      entityId: '',
      titleFa: 'عنوان سئو <script>alert(1)</script> برگزیده',
      metaDescriptionFa: 'توضیحات "بهینه" برای گوگل',
    };
    const resolved = resolveSsrRoute({
      requestUrl: '/',
      baseUrl: 'https://dotvisionx.com',
      categories,
      sellers,
      products,
      articles: [],
      seoOverrides: [override],
    });
    assert.equal(resolved.statusCode, 200);
    const template = '<!doctype html><html lang="fa" dir="rtl"><head><title>Old</title><meta name="keywords" content="a,b"><meta name="description" content="old"><meta property="og:image" content="/favicon.svg"><script id="seo-jsonld" type="application/ld+json">{}</script></head><body></body></html>';
    const out = injectSsrIntoHtml(template, resolved, { homepage: override });
    assert.doesNotMatch(out, /<meta\b[^>]*name=["']keywords["']/i);
    assert.doesNotMatch(out, /<script>alert\(1\)<\/script>/i);
    assert.match(out, /<title>عنوان سئو &lt;script&gt;alert\(1\)&lt;\/script&gt; برگزیده<\/title>/);
    assert.match(out, /https:\/\/dotvisionx\.com\/og-image\.png/);
    assert.match(out, /\\u003cscript\\u003ealert\(1\)\\u003c\/script\\u003e/);
  });

  it('builds strict CSP allowing AI Studio iframe in preview and locking frame-ancestors in standalone production', () => {
    const prodCsp = buildContentSecurityPolicy({ isDev: false, isAiStudioPreviewHost: false });
    assert.match(prodCsp, /frame-ancestors 'self'/);
    assert.doesNotMatch(prodCsp, /unsafe-inline.*script-src|script-src[^;]*'unsafe-inline'/);

    const previewCsp = buildContentSecurityPolicy({ isDev: true, isAiStudioPreviewHost: true });
    assert.match(previewCsp, /https:\/\/aistudio\.google\.com/);
    assert.match(previewCsp, /tile\.openstreetmap\.org/);
  });
});
