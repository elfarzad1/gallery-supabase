import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RESERVED_GALLERY_SLUGS,
  artistPath,
  artworkPath,
  isKnownNonBrandPath,
  normalizeGalleryPath,
  productPath,
  resolveProductPath,
  resolveStorePath,
  storePath,
} from './productPath';
import type { ProductItem, UserProfile } from '../types/database';

const artistProfile: UserProfile = {
  uid: 'artist-1',
  email: 'artist@example.com',
  displayName: 'نگارخانه بهشتی',
  displayNameEn: 'Beheshti Atelier',
  role: 'seller',
  favorites: [],
  createdAt: 1700000000000,
};

const reservedNameArtist: UserProfile = {
  uid: 'artist-reserved',
  email: 'artists@example.com',
  displayName: 'Artists',
  displayNameEn: 'Artists',
  role: 'seller',
  favorites: [],
  createdAt: 1700000000001,
};

const sampleArtwork: ProductItem = {
  id: 'art-101',
  sellerId: 'artist-1',
  sellerName: 'نگارخانه بهشتی',
  sellerNameEn: 'Beheshti Atelier',
  titleFa: 'نگارگری باغ ایرانی',
  titleEn: 'Persian Garden Miniature',
  descriptionFa: 'اثر هنری',
  descriptionEn: 'Fine artwork',
  imageUrl: '/sample.jpg',
  category: 'table-rug',
  categorySlug: 'table-rug',
  tags: [],
  color: 'cream',
  material: 'canvas',
  createdAt: 1700000000000,
  approved: true,
};

test('storePath and artistPath avoid reserved dotgallery segments', () => {
  assert.equal(RESERVED_GALLERY_SLUGS.has('artists'), true);
  assert.equal(RESERVED_GALLERY_SLUGS.has('studio'), true);
  assert.equal(storePath(artistProfile, [artistProfile]), '/dotgallery/beheshti-atelier');
  assert.equal(artistPath(reservedNameArtist, [reservedNameArtist]), '/dotgallery/artists-2');
});

test('productPath and resolveProductPath support canonical and legacy dotgallery paths', () => {
  const canonical = productPath(sampleArtwork, [artistProfile], [sampleArtwork]);
  assert.equal(canonical, '/dotgallery/beheshti-atelier/table-rug/persian-garden-miniature');
  assert.equal(artworkPath(sampleArtwork, [artistProfile], [sampleArtwork]), canonical);

  assert.equal(resolveProductPath(canonical, [sampleArtwork], [artistProfile])?.id, 'art-101');
  assert.equal(
    resolveProductPath('/decor/beheshti-atelier/table-rug/persian-garden-miniature', [sampleArtwork], [artistProfile])?.id,
    'art-101'
  );
  assert.equal(
    resolveProductPath('/dotkala/beheshti-atelier/table-rug/persian-garden-miniature', [sampleArtwork], [artistProfile])?.id,
    'art-101'
  );
});

test('resolveStorePath matches artist root and category subpaths while ignoring reserved routes', () => {
  assert.equal(resolveStorePath('/dotgallery/beheshti-atelier', [artistProfile])?.uid, 'artist-1');
  assert.equal(resolveStorePath('/dotgallery/beheshti-atelier/table-rug', [artistProfile])?.uid, 'artist-1');
  assert.equal(resolveStorePath('/dotgallery/artists', [artistProfile, reservedNameArtist]), undefined);
  assert.equal(resolveStorePath('/dotgallery/studio', [artistProfile]), undefined);
  assert.equal(resolveStorePath('/dotgallery/best-products', [artistProfile]), undefined);
});

test('normalizeGalleryPath and isKnownNonBrandPath handle gallery routes cleanly', () => {
  assert.equal(normalizeGalleryPath('/decor/dotvisionx/table-rug'), '/dotgallery/dotvisionx/table-rug');
  assert.equal(normalizeGalleryPath('/dotgallery/npv/rug'), '/dotgallery/dotvisionx/rug');
  assert.equal(isKnownNonBrandPath('/artists'), true);
  assert.equal(isKnownNonBrandPath('/dotgallery'), true);
  assert.equal(isKnownNonBrandPath('/about'), true);
  assert.equal(isKnownNonBrandPath('/contact'), true);
  assert.equal(isKnownNonBrandPath('/blog'), true);
  assert.equal(isKnownNonBrandPath('/terms'), true);
  assert.equal(isKnownNonBrandPath('/privacy'), true);
  assert.equal(isKnownNonBrandPath('/return-policy'), true);
  assert.equal(isKnownNonBrandPath('/cart'), true);
  assert.equal(RESERVED_GALLERY_SLUGS.has('terms'), true);
  assert.equal(RESERVED_GALLERY_SLUGS.has('privacy'), true);
  assert.equal(RESERVED_GALLERY_SLUGS.has('return-policy'), true);
  assert.equal(isKnownNonBrandPath('/custom-gallery-name'), false);
});
