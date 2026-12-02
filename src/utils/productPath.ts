import { ProductItem, UserProfile } from '../types/database';
import { createSlug } from './seo';

export const RESERVED_GALLERY_SLUGS = new Set([
  'dotvisionx',
  'npv',
  'artists',
  'artworks',
  'exhibitions',
  'best-products',
  'featured',
  'studio',
  'compare',
  'room',
  'exhibition',
  'cart',
  'about',
  'contact',
  'blog',
  'terms',
  'privacy',
  'return-policy',
  '404',
]);

export const SYSTEM_TOP_LEVEL_ROUTES = new Set([
  'dotgallery',
  'art-gallery',
  'artists',
  'decor',
  'dotkala',
  'rug',
  'table-rug',
  'sculpture',
  'rug-expo',
  'premade-decor',
  'final-selection-test',
  'cart',
  'about',
  'contact',
  'blog',
  'terms',
  'privacy',
  'return-policy',
  'store',
  'product',
  'p',
  'api',
  'assets',
  'media',
  'index.html',
]);

function sellerBase(s: UserProfile): string {
  return createSlug(s.displayNameEn || s.displayName || 'artist');
}

function productBase(p: ProductItem): string {
  return createSlug(p.titleEn || p.titleFa || 'artwork');
}

// Numbered suffixes resolve matching names without exposing account or artwork IDs.
function assignSlug<T>(
  items: T[],
  id: (item: T) => string,
  base: (item: T) => string,
  blocked: Set<string> = new Set()
): Map<string, string> {
  const result = new Map<string, string>();
  const used = new Set(blocked);
  for (const item of [...items].sort((a, b) => (id(a) < id(b) ? -1 : id(a) > id(b) ? 1 : 0))) {
    const root = base(item) || 'item';
    let slug = root;
    let number = 2;
    while (used.has(slug)) slug = root + '-' + number++;
    used.add(slug);
    result.set(id(item), slug);
  }
  return result;
}

export function normalizeGalleryPath(pathname: string): string {
  return pathname
    .replace(/^\/(?:decor|dotkala)(?=\/|$)/, '/dotgallery')
    .replace(/^\/dotgallery\/npv(?=\/|$)/, '/dotgallery/dotvisionx');
}

export function isKnownNonBrandPath(pathname: string): boolean {
  const decoded = decodeURIComponent(pathname || '').replace(/^\/+|\/+$/g, '').trim();
  if (!decoded) return true;
  const firstSegment = decoded.split('/')[0]?.toLowerCase() || '';
  if (!firstSegment) return true;
  if (decoded.includes('/')) return true;
  return SYSTEM_TOP_LEVEL_ROUTES.has(firstSegment);
}

export function storePath(seller: UserProfile, profiles: UserProfile[] = []): string {
  const sellers = profiles.filter((p) => p.role === 'seller');
  if (!sellers.some((p) => p.uid === seller.uid)) sellers.push(seller);
  return '/dotgallery/' + assignSlug(sellers, (p) => p.uid, sellerBase, RESERVED_GALLERY_SLUGS).get(seller.uid);
}

export const artistPath = storePath;

export function productPath(product: ProductItem, profiles: UserProfile[], products: ProductItem[] = []): string {
  const seller = profiles.find((p) => p.uid === product.sellerId);
  const store =
    !product.sellerId || seller?.role === 'admin'
      ? '/dotgallery/dotvisionx'
      : seller
      ? storePath(seller, profiles)
      : '/dotgallery/' + createSlug(product.sellerNameEn || product.sellerName || 'artist');
  const effectiveCat = product.categorySlug || product.category || 'rug';
  const category = encodeURIComponent(effectiveCat);
  const siblings = products.filter(
    (p) => p.sellerId === product.sellerId && (p.categorySlug || p.category || 'rug') === effectiveCat
  );
  if (!siblings.some((p) => p.id === product.id)) siblings.push(product);
  const slug = assignSlug(siblings, (p) => p.id, productBase).get(product.id);
  return `${store}/${category}/${slug}`;
}

export const artworkPath = productPath;

export function productIdFromPath(path: string): string | null {
  const match = path.match(/^\/(?:dotgallery|dotkala|decor)\/[^/]+\/[^/]+\/[^/]+--([^/]+)\/?$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

export function resolveProductPath(path: string, products: ProductItem[], profiles: UserProfile[]): ProductItem | undefined {
  const normalized = normalizeGalleryPath(path).replace(/\/$/, '');
  return products.find((product) => productPath(product, profiles, products) === normalized);
}

export function resolveStorePath(path: string, profiles: UserProfile[]): UserProfile | undefined {
  const match = path.match(/^\/(?:dotgallery|dotkala|decor)\/([^/]+)(?:\/([^/]+))?\/?$/);
  if (!match) return undefined;
  const firstSeg = decodeURIComponent(match[1]).toLowerCase();
  if (RESERVED_GALLERY_SLUGS.has(firstSeg)) return undefined;
  const canonicalPrefix = '/dotgallery/' + decodeURIComponent(match[1]);
  return profiles.find((p) => p.role === 'seller' && storePath(p, profiles) === canonicalPrefix);
}
