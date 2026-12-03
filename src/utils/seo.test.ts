import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCleanCanonicalUrl,
  buildSchemaJsonLd,
  findSeoOverrideForContext,
  resolveSeoShareImage,
  setClientSeoOverrides,
} from './seo';

describe('src/utils/seo', () => {
  it('strips query strings and hashes in buildCleanCanonicalUrl and migrates /decor to /dotgallery', () => {
    assert.equal(
      buildCleanCanonicalUrl('https://dotvisionx.com/dotgallery/artists?lang=en&sort=new#sec', 'https://dotvisionx.com'),
      'https://dotvisionx.com/dotgallery/artists'
    );
    assert.equal(
      buildCleanCanonicalUrl('/decor/aram-gallery/?view=sim&productId=123', 'https://dotvisionx.com'),
      'https://dotvisionx.com/dotgallery/aram-gallery'
    );
    assert.equal(buildCleanCanonicalUrl('https://dotvisionx.com/?lang=fa', 'https://dotvisionx.com'), 'https://dotvisionx.com/');
  });

  it('never returns .svg or data: URIs for social share images', () => {
    assert.equal(resolveSeoShareImage('/favicon.svg', 'https://dotvisionx.com'), 'https://dotvisionx.com/og-image.png');
    assert.equal(resolveSeoShareImage('data:image/png;base64,abc', 'https://dotvisionx.com'), 'https://dotvisionx.com/og-image.png');
    assert.equal(resolveSeoShareImage('/media/art.webp', 'https://dotvisionx.com'), 'https://dotvisionx.com/media/art.webp');
  });

  it('omits fake reviews and fake zero price from Product schema, using /logo.png for Organization', () => {
    const schemas = buildSchemaJsonLd(
      {
        language: 'fa',
        product: {
          id: 'prod-99',
          nameFa: 'تابلو معاصر',
          nameEn: 'Contemporary Piece',
          type: 'carpet',
          descriptionFa: 'توضیح واقعی اثر',
          descriptionEn: 'Real artwork description',
          baseColor: '#fff',
          accentColor: '#000',
          thumbnailGradient: '',
        },
        price: null,
        priceInquiryOnly: true,
        stockStatus: 'out_of_stock_renewable',
      },
      true,
      'https://dotvisionx.com/dotgallery/atelier/rug/contemporary-piece',
      'https://dotvisionx.com',
      'https://dotvisionx.com/og-image.png',
      'تابلو معاصر | dotVisionX',
      'توضیح واقعی اثر'
    );

    const org = schemas.find((s) => s['@type'] === 'Organization');
    assert.equal(org.logo, 'https://dotvisionx.com/logo.png');

    const prod = schemas.find((s) => s['@type'] === 'Product');
    assert.equal(prod.aggregateRating, undefined);
    assert.equal(prod.review, undefined);
    assert.equal(prod.offers.price, undefined);
    assert.equal(prod.offers.availability, 'https://schema.org/OutOfStock');
  });

  it('emits real price in IRR and authentic reviews only when reviewCount > 0', () => {
    const schemas = buildSchemaJsonLd(
      {
        language: 'fa',
        product: {
          id: 'prod-100',
          nameFa: 'اثر بهار',
          nameEn: 'Spring Work',
          type: 'carpet',
          descriptionFa: 'توضیح اثر',
          descriptionEn: 'Work description',
          baseColor: '#fff',
          accentColor: '#000',
          thumbnailGradient: '',
        },
        price: 15000000,
        stockStatus: 'in_stock',
        ratingStats: {
          avgRating: 4.8,
          reviewCount: 2,
          reviews: [{ author: 'مریم', comment: 'عالی بود', rating: 5, date: '2026-10-01' }],
        },
      },
      true,
      'https://dotvisionx.com/dotgallery/atelier/rug/spring-work',
      'https://dotvisionx.com',
      'https://dotvisionx.com/media/spring.webp',
      'اثر بهار',
      'توضیح اثر'
    );

    const prod = schemas.find((s) => s['@type'] === 'Product');
    assert.equal(prod.offers.price, '150000000');
    assert.equal(prod.offers.priceCurrency, 'IRR');
    assert.equal(prod.offers.availability, 'https://schema.org/InStock');
    assert.equal(prod.aggregateRating.reviewCount, '2');
    assert.equal(prod.review[0].author.name, 'مریم');
  });

  it('matches client seo_overrides by entityKey or normalized path', () => {
    setClientSeoOverrides({
      homepage: { entityKey: 'homepage', titleFa: 'عنوان سفارشی صفحه اصلی' },
      'product:p-7': { entityKey: 'product:p-7', titleFa: 'عنوان محصول سئو' },
    });
    assert.equal(findSeoOverrideForContext(['homepage'], '/')?.titleFa, 'عنوان سفارشی صفحه اصلی');
    assert.equal(findSeoOverrideForContext(['product:p-7'], '/dotgallery/a/b/c')?.titleFa, 'عنوان محصول سئو');
  });
});
