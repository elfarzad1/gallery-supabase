import type { BaseProductType, CategoryDefinition, ProductItem } from '../types/database';
import { getEffectiveProductCategorySlug, resolveBaseType } from './productCategories';

export type ArtworkSortMode = 'newest' | 'price-asc' | 'price-desc' | 'title';

export interface ArtworkFilterOptions {
  query?: string;
  baseType?: BaseProductType | 'all';
  categorySlug?: string;
  only3D?: boolean;
  sellerId?: string;
  sort?: ArtworkSortMode;
}

/**
 * Resolves the localized description for a product or loose catalog object.
 * Handles snake_case or legacy field names safely without injecting fake copy.
 */
export function resolveProductDescription(
  product: (Partial<ProductItem> & Record<string, any>) | null | undefined,
  language: 'fa' | 'en' = 'fa'
): string {
  if (!product) return '';
  const faText = String(product.descriptionFa ?? product.description_fa ?? '').trim();
  const enText = String(product.descriptionEn ?? product.description_en ?? '').trim();
  const genericText = String(product.description ?? '').trim();

  if (language === 'en') {
    return enText || faText || genericText;
  }
  return faText || enText || genericText;
}

/**
 * Checks whether an artwork includes a native 3D GLB model ready for 360° & AR viewing.
 */
export function hasNative3DModel(
  product: Partial<ProductItem> | null | undefined,
  categories?: CategoryDefinition[]
): boolean {
  if (!product?.glbFileUrl) return false;
  if (!categories || categories.length === 0) return true;
  const slug = getEffectiveProductCategorySlug(product as ProductItem, categories);
  return resolveBaseType(slug, categories) === 'sculpture' || Boolean(product.glbFileUrl);
}

/**
 * Determines whether an artwork belongs in the dedicated 3D & Sculptures Pavilion
 * rather than the 2D painting/wall/floor gallery grid (prevents homepage duplication).
 */
export function is3DOrSculptureArtwork(
  product: Partial<ProductItem> | null | undefined,
  categories: CategoryDefinition[]
): boolean {
  if (!product) return false;
  if (Boolean(product.glbFileUrl && String(product.glbFileUrl).trim())) {
    return true;
  }
  const slug = getEffectiveProductCategorySlug(product as ProductItem, categories);
  return resolveBaseType(slug, categories) === 'sculpture';
}

/**
 * Excludes 3D & sculpture items from generic 2D/wall/floor gallery grids so
 * artworks never appear duplicated in both sections on the homepage.
 */
export function exclude3DFromStandardGallery(
  artworks: ProductItem[],
  categories: CategoryDefinition[]
): ProductItem[] {
  return artworks.filter((item) => !is3DOrSculptureArtwork(item, categories));
}

/**
 * Extracts and filters all 3D & sculpture artworks in scalable collections.
 */
export function selectSculptureAnd3DArtworks(
  artworks: ProductItem[],
  categories: CategoryDefinition[],
  options: Omit<ArtworkFilterOptions, 'baseType' | 'only3D'> & { onlyWithGlb?: boolean } = {}
): ProductItem[] {
  const onlyWithGlb = Boolean(options.onlyWithGlb);
  const basePool = artworks.filter((item) => {
    if (!is3DOrSculptureArtwork(item, categories)) return false;
    if (onlyWithGlb && !item.glbFileUrl) return false;
    if (options.sellerId && item.sellerId !== options.sellerId) return false;
    return true;
  });

  const sorted = filterAndSortArtworks(basePool, categories, {
    query: options.query,
    categorySlug: options.categorySlug,
    sort: options.sort || 'newest',
  });

  if (options.sort && options.sort !== 'newest') {
    return sorted;
  }

  // Default order: artworks with active GLB model first, preserving sort order
  const withGlb = sorted.filter((item) => Boolean(item.glbFileUrl));
  const withoutGlb = sorted.filter((item) => !item.glbFileUrl);
  return [...withGlb, ...withoutGlb];
}

/**
 * Extracts curated 3D/AR-featured artworks separately from generic catalog listings
 * so pages can render a lightweight showcase without auto-mounting heavy WebGL viewers.
 */
export function selectFeaturedARArtworks(
  artworks: ProductItem[],
  categories: CategoryDefinition[],
  limit = 6
): ProductItem[] {
  const all3D = selectSculptureAnd3DArtworks(artworks, categories, { onlyWithGlb: true });
  return limit > 0 ? all3D.slice(0, limit) : all3D;
}

/**
 * Filters and sorts artworks across gallery home & showcase sections.
 */
export function filterAndSortArtworks(
  artworks: ProductItem[],
  categories: CategoryDefinition[],
  options: ArtworkFilterOptions = {}
): ProductItem[] {
  const term = (options.query || '').trim().replace(/^#/, '').toLocaleLowerCase();
  const targetBaseType = options.baseType && options.baseType !== 'all' ? options.baseType : null;
  const targetCategory = (options.categorySlug || '').trim();
  const only3D = Boolean(options.only3D);
  const sortMode: ArtworkSortMode = options.sort || 'newest';

  const filtered = artworks.filter((product) => {
    const slug = getEffectiveProductCategorySlug(product, categories);
    const baseType = resolveBaseType(slug, categories);

    if (targetBaseType && baseType !== targetBaseType) {
      return false;
    }

    if (targetCategory && slug !== targetCategory && product.category !== targetCategory) {
      return false;
    }

    if (options.sellerId && product.sellerId !== options.sellerId) {
      return false;
    }

    if (only3D && !product.glbFileUrl) {
      return false;
    }

    if (term) {
      const searchableFields = [
        product.titleFa,
        product.titleEn,
        product.sellerName,
        product.sellerNameEn,
        product.descriptionFa,
        product.descriptionEn,
        product.material,
        product.color,
        ...(Array.isArray(product.tags) ? product.tags : []),
      ];
      const matches = searchableFields.some((val) =>
        String(val || '').toLocaleLowerCase().includes(term)
      );
      if (!matches) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (sortMode === 'price-asc') {
      const pa = a.price != null && Number(a.price) > 0 ? Number(a.price) : Number.POSITIVE_INFINITY;
      const pb = b.price != null && Number(b.price) > 0 ? Number(b.price) : Number.POSITIVE_INFINITY;
      if (pa !== pb) return pa - pb;
    } else if (sortMode === 'price-desc') {
      const pa = a.price != null && Number(a.price) > 0 ? Number(a.price) : -1;
      const pb = b.price != null && Number(b.price) > 0 ? Number(b.price) : -1;
      if (pa !== pb) return pb - pa;
    } else if (sortMode === 'title') {
      return (a.titleFa || '').localeCompare(b.titleFa || '', 'fa');
    } else {
      const ca = Number(a.createdAt || 0);
      const cb = Number(b.createdAt || 0);
      if (ca !== cb) return cb - ca;
    }
    return (a.titleFa || '').localeCompare(b.titleFa || '', 'fa');
  });

  return sorted;
}

/**
 * Builds an absolute deep link for QR code scanning on mobile devices.
 */
export function buildArtworkQrUrl(origin: string, relativePath: string, openArDirectly = true): string {
  const cleanOrigin = (origin || '').replace(/\/+$/, '');
  const cleanPath = relativePath.startsWith('/') ? relativePath : `/${relativePath}`;
  if (!cleanOrigin) return cleanPath;
  try {
    const url = new URL(`${cleanOrigin}${cleanPath}`);
    if (openArDirectly) {
      url.searchParams.set('ar', '1');
    }
    return url.toString();
  } catch {
    return `${cleanOrigin}${cleanPath}${openArDirectly ? '?ar=1' : ''}`;
  }
}
