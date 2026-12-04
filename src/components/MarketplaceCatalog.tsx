import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Grid2X2,
  Heart,
  ImageOff,
  Layers,
  QrCode,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { isProductPubliclyVisible } from '../utils/productVisibility';
import { productPath, storePath } from '../utils/productPath';
import { Category, Language } from '../types';
import { CategoryFilterKey, ProductItem, UserProfile } from '../types/database';
import {
  DEFAULT_CATEGORY_FILTERS,
  doesProductMatchCategory,
  getEffectiveProductCategorySlug,
  resolveCategoryDef,
  resolveProductOrderingRules,
} from '../utils/productCategories';
import { getMaterialsForCategory } from '../utils/hashtagHelper';
import { resolveEffectiveDiscount, isDiscountWindowActive, normalizeDiscountPercent } from '../utils/discount';
import ProductReviewsModal from './ProductReviewsModal';
import ARQrModal from './common/ARQrModal';
import TopHeaderTools from './TopHeaderTools';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import { buildArtworkQrUrl, hasNative3DModel, resolveProductDescription } from '../utils/galleryFilters';

interface MarketplaceCatalogProps {
  category: Category;
  language: Language;
  products: ProductItem[];
  onBack: () => void;
  onSelectCategory?: (category: Category) => void;
  onOpenProduct: (product: ProductItem) => void;
  onOpenAccount: () => void;
  onOpenCart?: () => void;
  selection?: { products: ProductItem[]; onToggle: (product: ProductItem) => void; onFinish: () => void };
  storefront?: UserProfile;
  onOpenTool?: (category: Category) => void;
}

const COLOR_FILTER_OPTIONS = [
  { value: 'red', fa: 'سرخ / قرمز', en: 'Red' },
  { value: 'cream', fa: 'کرم / بژ', en: 'Cream / Beige' },
  { value: 'blue', fa: 'لاجورد / آبی', en: 'Blue' },
  { value: 'gold', fa: 'طلایی', en: 'Gold' },
  { value: 'gray', fa: 'طوسی / دودی', en: 'Gray' },
  { value: 'green', fa: 'سبز / زمرد', en: 'Green' },
  { value: 'white', fa: 'سفید / مرمر', en: 'White' },
  { value: 'black', fa: 'مشکی', en: 'Black' },
  { value: 'brown', fa: 'قهوه‌ای / چوبی', en: 'Brown' },
];

const PAGE_SIZE = 12;

function CatalogImage({ product }: { product: ProductItem }) {
  const [failed, setFailed] = useState(false);
  const [useProxy, setUseProxy] = useState(false);
  useEffect(() => {
    setFailed(false);
    setUseProxy(false);
  }, [product.imageUrl]);

  if (!product.imageUrl || failed) {
    return <ImageOff size={30} className="text-[#8A8177]" aria-hidden="true" />;
  }

  return (
    <img
      src={useProxy ? `/api/proxy-image?url=${encodeURIComponent(product.imageUrl)}` : product.imageUrl}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
      onError={() => {
        console.warn('[dotVisionX image] Catalog product image failed', { productId: product.id, viaProxy: useProxy });
        if (!useProxy && /^https?:\/\//i.test(product.imageUrl)) setUseProxy(true);
        else setFailed(true);
      }}
    />
  );
}

interface CollectionInfo {
  title: string;
  productIds: string[];
  count: number;
  previewImages: string[];
  minPrice?: number;
  maxPrice?: number;
  materials: string[];
  activeDiscountPercent?: number;
}

export default function MarketplaceCatalog({
  category,
  language,
  products,
  onBack,
  onSelectCategory,
  onOpenProduct,
  onOpenCart,
  selection,
  storefront,
  onOpenTool,
}: MarketplaceCatalogProps) {
  const {
    allUserProfiles,
    brandFilter,
    clearBrandFilter,
    favorites,
    toggleFavorite,
    categories,
    activeCategories,
    storeCollections: authStoreCollections,
  } = useAuth();
  const isFa = language === 'fa';
  const isHeaderVisible = useScrollHeaderVisible(storefront?.uid || category);
  const suspendedSellerIds = useMemo(
    () => new Set(allUserProfiles.filter(profile => profile.role === 'seller' && profile.isSuspended).map(profile => profile.uid)),
    [allUserProfiles]
  );
  const approvedProducts = useMemo(
    () => products.filter(p => isProductPubliclyVisible(p, suspendedSellerIds)),
    [products, suspendedSellerIds]
  );

  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [reviewProduct, setReviewProduct] = useState<ProductItem | null>(null);
  const categoryFromPath = (): Category | null => {
    if (!storefront) return null;
    const cleanPath = window.location.pathname.replace(/\/+$/, '');
    const lastSeg = cleanPath.split('/').pop()?.toLowerCase() || '';
    const matched = categories.find(c => c.slug.toLowerCase() === lastSeg);
    return matched ? matched.slug : null;
  };
  const [storeCategory, setStoreCategory] = useState<Category | null>(categoryFromPath);
  useEffect(() => {
    const sync = () => setStoreCategory(categoryFromPath());
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, [storefront?.uid, categories]);
  const [collection, setCollection] = useState('');
  const [showAllProducts, setShowAllProducts] = useState(false);
  const [selectedSellers, setSelectedSellers] = useState<string[]>([]);
  const [weave, setWeave] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedMaterial, setSelectedMaterial] = useState('');
  const [selectedHashtag, setSelectedHashtag] = useState('');
  const [minWidth, setMinWidth] = useState('');
  const [minHeight, setMinHeight] = useState('');
  const [only3D, setOnly3D] = useState(false);
  const [qrProduct, setQrProduct] = useState<ProductItem | null>(null);
  const [isFiltersExpanded, setIsFiltersExpanded] = useState<boolean>(false);

  const catalogSectionRef = useRef<HTMLDivElement | null>(null);
  const collectionsSectionRef = useRef<HTMLDivElement | null>(null);

  // Extract collections from official store_collections (for storefronts) + legacy tags fallback
  const storeCollections = useMemo<CollectionInfo[]>(() => {
    const map = new Map<string, CollectionInfo>();

    const sellerOfficialCollections = storefront
      ? authStoreCollections
          .filter(c => c.sellerId === storefront.uid)
          .sort((a, b) => a.sortOrder - b.sortOrder)
      : authStoreCollections;

    for (const col of sellerOfficialCollections) {
      const colProducts = approvedProducts.filter(
        p =>
          p.collectionId === col.id ||
          (p.tags || []).some(
            t =>
              t.toLowerCase() === `collection:${col.nameFa.toLowerCase()}` ||
              (col.nameEn && t.toLowerCase() === `collection:${col.nameEn.toLowerCase()}`)
          )
      );
      if (colProducts.length > 0 || storefront) {
        const title = isFa ? col.nameFa : col.nameEn || col.nameFa;
        const prices = colProducts
          .map(i => resolveEffectiveDiscount(i, authStoreCollections).finalPrice || 0)
          .filter(p => p > 0);
        const colPct = normalizeDiscountPercent(col.discountPercent);
        const colActive = colPct > 0 && isDiscountWindowActive(colPct, col.discountStartsAt, col.discountEndsAt);
        map.set(title, {
          title,
          productIds: colProducts.map(p => p.id),
          count: colProducts.length,
          previewImages: colProducts.map(i => i.imageUrl).filter(Boolean).slice(0, 3),
          materials: Array.from(new Set(colProducts.map(p => p.material).filter(Boolean))),
          minPrice: prices.length > 0 ? Math.min(...prices) : undefined,
          maxPrice: prices.length > 0 ? Math.max(...prices) : undefined,
          activeDiscountPercent: colActive ? colPct : undefined,
        });
      }
    }

    const officialNamesLower = new Set(
      sellerOfficialCollections.flatMap(c => [c.nameFa.toLowerCase(), (c.nameEn || '').toLowerCase()].filter(Boolean))
    );

    for (const product of approvedProducts) {
      if (product.collectionId && sellerOfficialCollections.some(c => c.id === product.collectionId)) {
        continue;
      }
      const colTags = (product.tags || [])
        .filter(tag => tag.startsWith('collection:'))
        .map(tag => tag.slice('collection:'.length).trim())
        .filter(col => Boolean(col) && !officialNamesLower.has(col.toLowerCase()));

      const effectiveItemPrice = resolveEffectiveDiscount(product, authStoreCollections).finalPrice;

      for (const col of colTags) {
        const existing: CollectionInfo = map.get(col) || {
          title: col,
          productIds: [],
          count: 0,
          previewImages: [],
          materials: [],
        };
        existing.count++;
        existing.productIds.push(product.id);
        if (product.imageUrl && existing.previewImages.length < 3 && !existing.previewImages.includes(product.imageUrl)) {
          existing.previewImages.push(product.imageUrl);
        }
        if (product.material && !existing.materials.includes(product.material)) {
          existing.materials.push(product.material);
        }
        if (effectiveItemPrice != null && effectiveItemPrice > 0) {
          existing.minPrice = existing.minPrice ? Math.min(existing.minPrice, effectiveItemPrice) : effectiveItemPrice;
          existing.maxPrice = existing.maxPrice ? Math.max(existing.maxPrice, effectiveItemPrice) : effectiveItemPrice;
        }
        map.set(col, existing);
      }
    }

    // If seller has no explicit official collections or 'collection:' tags, derive thematic collections from materials
    if (storefront && map.size === 0 && approvedProducts.length > 0) {
      const byMaterial = new Map<string, ProductItem[]>();
      for (const p of approvedProducts) {
        const key = p.material || (p.tags && p.tags[0]) || 'آثار منتخب';
        const list = byMaterial.get(key) || [];
        list.push(p);
        byMaterial.set(key, list);
      }
      for (const [matName, items] of byMaterial.entries()) {
        const title = isFa ? `کالکشن آثار ${matName}` : `${matName} Collection`;
        const prices = items
          .map(i => resolveEffectiveDiscount(i, authStoreCollections).finalPrice || 0)
          .filter(p => p > 0);
        map.set(title, {
          title,
          productIds: items.map(item => item.id),
          count: items.length,
          previewImages: items.slice(0, 3).map(i => i.imageUrl).filter(Boolean),
          materials: [matName],
          minPrice: prices.length > 0 ? Math.min(...prices) : undefined,
          maxPrice: prices.length > 0 ? Math.max(...prices) : undefined,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [approvedProducts, isFa, storefront, authStoreCollections]);

  // Calculate live item counts per dynamic category
  const categoryStats = useMemo(() => {
    const counts: Record<string, { count: number; sampleImage?: string }> = {};
    for (const c of activeCategories) {
      counts[c.slug] = { count: 0 };
    }

    for (const p of approvedProducts) {
      const slug = getEffectiveProductCategorySlug(p, categories);
      if (!counts[slug]) counts[slug] = { count: 0 };
      counts[slug].count++;
      if (!counts[slug].sampleImage && p.imageUrl) {
        counts[slug].sampleImage = p.imageUrl;
      }
    }
    return counts;
  }, [approvedProducts, categories, activeCategories]);

  const activeCategorySlug = storefront ? storeCategory : category;
  const currentCategory = useMemo(
    () => (activeCategorySlug ? resolveCategoryDef(String(activeCategorySlug), categories) : undefined),
    [activeCategorySlug, categories]
  );
  const activeFilters: CategoryFilterKey[] = useMemo(
    () => (currentCategory?.filtersConfig ?? DEFAULT_CATEGORY_FILTERS),
    [currentCategory]
  );
  const categoryMaterials = useMemo(
    () => (activeCategorySlug ? getMaterialsForCategory(String(activeCategorySlug), categories) : []),
    [activeCategorySlug, categories]
  );
  const categoryHashtags = useMemo(() => currentCategory?.hashtags || [], [currentCategory]);

  const sellers = useMemo(() => allUserProfiles.filter(profile => profile.role === 'seller' && !profile.isSuspended), [allUserProfiles]);

  // Featured 4-6 products for the curated preview
  const featuredProducts = useMemo(() => {
    if (approvedProducts.length <= 6) return approvedProducts;
    return [...approvedProducts]
      .sort((a, b) => {
        const pa = resolveEffectiveDiscount(a, authStoreCollections).finalPrice ?? (a.price || 0);
        const pb = resolveEffectiveDiscount(b, authStoreCollections).finalPrice ?? (b.price || 0);
        return pb - pa;
      })
      .slice(0, 6);
  }, [approvedProducts, authStoreCollections]);

  // Filtered products list
  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const result = approvedProducts.filter(product => {
      const categoryMatches = storefront && !storeCategory
        ? true
        : doesProductMatchCategory(product, String(storeCategory || category), categories);
      const brandMatches = storefront || selectedSellers.length === 0 || selectedSellers.includes(product.sellerId);
      const searchMatches = !query || [product.titleFa, product.titleEn, product.sellerName, product.sellerNameEn, product.material, ...(product.tags || [])].some(value => value?.toLocaleLowerCase().includes(query));
      const description = [product.titleFa, product.titleEn, product.material, ...(product.tags || [])].join(' ').toLowerCase().replace(/[‌\s-]/g, '');
      const weaveMatches = !weave || (weave === 'hand' ? /دستباف|handmade|handwoven/.test(description) : /ماشینی|machine/.test(description));
      const colorMatches = !selectedColor || (product.color || '').toLowerCase() === selectedColor.toLowerCase();
      const materialMatches = !selectedMaterial || (product.material || '').toLowerCase() === selectedMaterial.toLowerCase();
      const hashtagMatches = !selectedHashtag || (product.tags || []).some(t => t.replace(/^#/, '').toLowerCase() === selectedHashtag.replace(/^#/, '').toLowerCase());
      const sizeMatches = (!minWidth || (product.width != null && product.width >= Number(minWidth))) && (!minHeight || (product.height != null && product.height >= Number(minHeight)));
      const collectionMatches = !collection || storeCollections.find(item => item.title === collection)?.productIds.includes(product.id);
      const model3DMatches = !only3D || hasNative3DModel(product, categories);
      return categoryMatches && brandMatches && searchMatches && weaveMatches && colorMatches && materialMatches && hashtagMatches && sizeMatches && collectionMatches && model3DMatches;
    });

    return [...result].sort((first, second) => {
      if (sort === 'oldest') return first.createdAt - second.createdAt;
      if (sort === 'price-low' || sort === 'price-high') {
        const p1 = resolveEffectiveDiscount(first, authStoreCollections).finalPrice ?? (first.price || 0);
        const p2 = resolveEffectiveDiscount(second, authStoreCollections).finalPrice ?? (second.price || 0);
        return sort === 'price-low' ? p1 - p2 : p2 - p1;
      }
      return second.createdAt - first.createdAt;
    });
  }, [approvedProducts, category, categories, storefront, storeCategory, selectedSellers, weave, selectedColor, selectedMaterial, selectedHashtag, minWidth, minHeight, collection, only3D, search, sort, storeCollections, authStoreCollections]);

  useEffect(() => {
    setPage(1);
  }, [category, selectedSellers, weave, selectedColor, selectedMaterial, selectedHashtag, minWidth, minHeight, collection, only3D, storefront?.uid, storeCategory, search, sort]);

  useEffect(() => {
    setSelectedColor('');
    setSelectedMaterial('');
    setSelectedHashtag('');
  }, [category, storeCategory]);

  // If a filter is applied, automatically switch to full catalog view
  useEffect(() => {
    if (search || collection || storeCategory || weave || selectedColor || selectedMaterial || selectedHashtag || minWidth || minHeight || only3D) {
      setShowAllProducts(true);
    }
  }, [search, collection, storeCategory, weave, selectedColor, selectedMaterial, selectedHashtag, minWidth, minHeight, only3D]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice(0, currentPage * PAGE_SIZE);

  const handleSelectCollection = (colTitle: string) => {
    if (collection === colTitle) {
      setCollection('');
    } else {
      setCollection(colTitle);
      setStoreCategory(null);
      if (storefront) window.history.replaceState({ npvNavigation: true, storeId: storefront.uid }, '', storePath(storefront, allUserProfiles));
      setShowAllProducts(true);
      setTimeout(() => {
        catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);
    }
  };

  const handleSelectCategory = (catId: Category | null) => {
    setStoreCategory(catId);
    if (storefront) {
      const path = storePath(storefront, allUserProfiles) + (catId ? `/${catId}` : '');
      if (window.location.pathname !== path) window.history.pushState({ npvNavigation: true, storeId: storefront.uid }, '', path);
    }
    setShowAllProducts(true);
    setTimeout(() => {
      catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const clearAllFilters = () => {
    setSearch('');
    setSelectedSellers([]);
    setWeave('');
    setSelectedColor('');
    setSelectedMaterial('');
    setSelectedHashtag('');
    setMinWidth('');
    setMinHeight('');
    setOnly3D(false);
    setCollection('');
    setStoreCategory(null);
  };

  const brandDisplayName = storefront ? (isFa ? storefront.displayName : storefront.displayNameEn || storefront.displayName) : '';
  const isViewingCuratedSubset = storefront && !showAllProducts && !search && !collection && !storeCategory && !only3D;
  const activeFilterCount =
    (search.trim() ? 1 : 0) +
    selectedSellers.length +
    (weave ? 1 : 0) +
    (selectedColor ? 1 : 0) +
    (selectedMaterial ? 1 : 0) +
    (selectedHashtag ? 1 : 0) +
    (minWidth ? 1 : 0) +
    (minHeight ? 1 : 0) +
    (only3D ? 1 : 0) +
    (collection ? 1 : 0) +
    (storeCategory ? 1 : 0);

  return (
    <main dir={isFa ? 'rtl' : 'ltr'} className={`min-h-[100dvh] bg-[#F7F4EE] text-[#1C1B18] ${selection ? 'pb-40' : 'pb-28'}`}>
      {/* Top Header Navigation */}
      <header className={`sticky top-0 z-20 border-b border-[#E2DBD0] bg-[#F7F4EE]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-8">
          <button
            type="button"
            onClick={onBack}
            aria-label={isFa ? 'بازگشت به گالری' : 'Back to gallery'}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#E2DBD0] bg-white text-[#2B2623] transition hover:bg-[#EFEAE0]"
          >
            {isFa ? <ArrowRight size={18} /> : <ArrowLeft size={18} />}
          </button>

          <div className="min-w-0">
            <p className="text-xs text-[#6E675F]">{isFa ? 'گالری هنر dotVisionX' : 'dotVisionX Art Gallery'}</p>
            <h1 className="mt-0.5 truncate text-base font-black sm:text-lg text-[#1C1B18]">
              {storefront ? brandDisplayName : (isFa ? currentCategory?.nameFa : currentCategory?.nameEn) || category}
            </h1>
          </div>

          {/* Store Jump Navigation on Large Screens */}
          {storefront && (
            <nav aria-label={isFa ? 'بخش‌های نگارخانه' : 'Studio sections'} className="hidden lg:flex items-center gap-5 ms-6 text-xs font-bold text-[#6E675F]">
              {storeCollections.length > 0 && (
                <button
                  type="button"
                  onClick={() => collectionsSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                  className="hover:text-[#9C7A54] transition whitespace-nowrap"
                >
                  {isFa ? 'مجموعه‌ها' : 'Collections'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setStoreCategory(null);
                  setShowAllProducts(true);
                  catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="hover:text-[#9C7A54] transition whitespace-nowrap"
              >
                {isFa ? 'آثار هنری' : 'Artworks'}
              </button>
              {onOpenTool && (
                <button
                  type="button"
                  onClick={() => onOpenTool('rug-expo')}
                  className="hover:text-[#9C7A54] transition whitespace-nowrap"
                >
                  {isFa ? 'نمایشگاه' : 'Exhibition'}
                </button>
              )}
            </nav>
          )}

          <TopHeaderTools
            language={language}
            onOpenCart={onOpenCart}
            className="ms-auto"
          />
        </div>
      </header>

      <div className={`mx-auto max-w-7xl px-4 sm:px-8 ${selection ? 'pb-28' : ''}`}>
        {/* ============================================================== */}
        {/* 1. STOREFRONT BRAND HERO (MICROSITE WEBSITE EXPERIENCE)        */}
        {/* ============================================================== */}
        {storefront ? (
          <section className="pt-6 sm:pt-10">
            <div className="relative overflow-hidden rounded-[28px] border border-[#E2DBD0] bg-gradient-to-b from-white via-white to-[#FAF8F4] p-6 sm:p-10 shadow-xs">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="flex items-start sm:items-center gap-5">
                  <div className="flex h-20 w-20 sm:h-24 sm:w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#E2DBD0] bg-[#FAF8F4] p-2 shadow-xs">
                    {storefront.companyLogo ? (
                      <img src={storefront.companyLogo} alt="" referrerPolicy="no-referrer" className="h-full w-full object-contain" />
                    ) : (
                      <Store size={36} className="text-[#9C7A54]" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9C7A54]">
                        <ShieldCheck size={15} className="text-[#9C7A54]" />
                        <span>{isFa ? 'نگارخانه و آتلیه رسمی dotVisionX' : 'Official Verified Art Studio'}</span>
                      </span>
                      {storefront.displayNameEn && (
                        <span className="text-xs text-[#8A8177] font-mono">/ {storefront.displayNameEn}</span>
                      )}
                    </div>

                    <h2 className="mt-1 text-2xl font-black sm:text-3xl tracking-tight text-[#1C1B18]">
                      {isFa ? storefront.displayName : storefront.displayNameEn || storefront.displayName}
                    </h2>

                    {storefront.companySlogan && (
                      <p className="mt-1 text-sm font-medium text-[#6E675F]">
                        {storefront.companySlogan}
                      </p>
                    )}
                  </div>
                </div>

                {/* Brand Trust Metrics Strip */}
                <div className="grid grid-cols-3 gap-3 w-full md:w-auto shrink-0 border-t md:border-t-0 md:border-s border-[#E2DBD0] pt-4 md:pt-0 md:ps-6 text-center">
                  <div className="px-2">
                    <span className="block text-xl font-black text-[#2B2623] tabular-nums">
                      {approvedProducts.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                    </span>
                    <span className="mt-0.5 block text-[11px] font-bold text-[#6E675F]">
                      {isFa ? 'اثر در دسترس' : 'Active artworks'}
                    </span>
                  </div>
                  <div className="px-2 border-s border-[#E2DBD0]">
                    <span className="block text-xl font-black text-[#2B2623] tabular-nums">
                      {storeCollections.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                    </span>
                    <span className="mt-0.5 block text-[11px] font-bold text-[#6E675F]">
                      {isFa ? 'مجموعه اختصاصی' : 'Collections'}
                    </span>
                  </div>
                  <div className="px-2 border-s border-[#E2DBD0]">
                    <span className="block text-xl font-black text-[#2B2623] tabular-nums">
                      {Object.values(categoryStats).filter((c: { count: number }) => c.count > 0).length.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                    </span>
                    <span className="mt-0.5 block text-[11px] font-bold text-[#6E675F]">
                      {isFa ? 'سبک و دسته' : 'Categories'}
                    </span>
                  </div>
                </div>
              </div>

              {storefront.companyDescription && (
                <p className="mt-5 border-t border-[#EFEAE0] pt-4 text-xs leading-6 text-[#6E675F] max-w-4xl">
                  {storefront.companyDescription}
                </p>
              )}

              {/* Direct Virtual Suite Tools Shortcuts */}
              {onOpenTool && (
                <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-[#EFEAE0] pt-5">
                  <span className="me-2 text-xs font-bold text-[#6E675F] flex items-center gap-1.5">
                    <Sparkles size={14} className="text-[#9C7A54]" />
                    <span>{isFa ? 'فضای نمایش سه‌بعدی این نگارخانه:' : 'Studio 3D Exhibition Suite:'}</span>
                  </span>
                  {(
                    [
                      { key: 'expo', route: 'rug-expo', fa: 'سالن نمایشگاه سه‌بعدی', en: '3D Exhibition Hall' },
                      { key: 'final-test', route: 'final-selection-test', fa: 'آتلیه مقایسه و کیوریشن', en: 'Curatorial Comparison Atelier' },
                      { key: 'premade-decor', route: 'premade-decor', fa: 'پرو در فضای آماده', en: 'Gallery Room Fitting' },
                    ] as const
                  ).map(tool => (
                    <button
                      key={tool.key}
                      type="button"
                      onClick={() => onOpenTool(tool.route)}
                      className="min-h-10 rounded-full border border-[#D6CEC1] bg-white px-4 text-xs font-bold text-[#2B2623] hover:bg-[#EFEAE0] transition"
                    >
                      {isFa ? tool.fa : tool.en}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        ) : (
          /* Generic Marketplace Header */
          <section className="pt-8 sm:pt-12">
            <p className="text-xs font-bold text-[#9C7A54]">{isFa ? 'از نگارخانه‌ها و هنرمندان همکار' : 'From our partner artists & galleries'}</p>
            <h2 className="mt-2 text-2xl font-black sm:text-3xl text-[#1C1B18]">
              {isFa ? `مجموعه آثار ${currentCategory?.nameFa || category}` : `Explore ${currentCategory?.nameEn || category}`}
            </h2>
            <p className="mt-2 text-sm leading-7 text-[#6E675F]">
              {(isFa ? currentCategory?.descriptionFa : currentCategory?.descriptionEn) ||
                (isFa
                  ? 'آثار هنری را کشف کنید، کنار هم مقایسه کنید و پیش از انتخاب روی دیوار یا فضای خود ببینید.'
                  : 'Discover artworks, compare your choices and visualize them in your space.')}
            </p>
          </section>
        )}

        {/* ============================================================== */}
        {/* 2. BOLD COLLECTIONS SHOWCASE (MOST PROMINENT AT TOP)           */}
        {/* ============================================================== */}
        {storefront && storeCollections.length > 0 && (
          <section ref={collectionsSectionRef} className="mt-8 sm:mt-10" aria-label={isFa ? 'مجموعه‌های اختصاصی نگارخانه' : 'Curated Studio Collections'}>
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <p className="text-xs font-bold text-[#9C7A54] uppercase tracking-wider">
                  {isFa ? 'مجموعه‌های ویژه این نگارخانه' : 'Exclusive Curated Collections'}
                </p>
                <h3 className="mt-1 text-xl font-black text-[#1C1B18] sm:text-2xl flex items-center gap-2">
                  <Layers size={22} className="text-[#2B2623]" />
                  <span>{isFa ? 'مجموعه‌ها و کالکشن‌های اختصاصی' : 'Curated Collections'}</span>
                </h3>
              </div>
              {collection && (
                <button
                  type="button"
                  onClick={() => setCollection('')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E2DBD0] bg-white px-3.5 py-1.5 text-xs font-bold text-[#6E675F] hover:bg-[#EFEAE0] transition"
                >
                  <X size={14} />
                  <span>{isFa ? 'مشاهده همه مجموعه‌ها' : 'Clear collection filter'}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {storeCollections.map(col => {
                const isActive = collection === col.title;
                return (
                  <article
                    key={col.title}
                    onClick={() => handleSelectCollection(col.title)}
                    className={`group cursor-pointer relative overflow-hidden rounded-[22px] border transition-all duration-300 p-5 ${
                      isActive
                        ? 'border-[#2B2623] bg-white ring-2 ring-[#9C7A54]/25 shadow-md'
                        : 'border-[#E2DBD0] bg-white hover:border-[#9C7A54] hover:shadow-md'
                    }`}
                  >
                    {/* Visual Preview Image Banner */}
                    <div className="flex h-36 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-[#EFEAE0] p-2">
                      {col.previewImages.length > 0 ? (
                        col.previewImages.map((imgUrl, i) => (
                          <div
                            key={i}
                            className={`h-full overflow-hidden rounded-lg bg-white shadow-xs transition duration-500 group-hover:scale-105 ${
                              col.previewImages.length === 1 ? 'w-full' : col.previewImages.length === 2 ? 'w-1/2' : 'w-1/3'
                            }`}
                          >
                            <img src={imgUrl} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                          </div>
                        ))
                      ) : (
                        <div className="flex items-center justify-center text-[#8A8177]">
                          <Layers size={32} />
                        </div>
                      )}
                    </div>

                    {/* Collection Metadata */}
                    <div className="mt-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#6E675F] tabular-nums">
                          {col.count.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'اثر در این مجموعه' : 'artworks'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {col.activeDiscountPercent && (
                            <span className="inline-flex items-center rounded-lg bg-[#9E3333] px-2 py-0.5 text-[11px] font-black text-white tabular-nums">
                              {isFa
                                ? `${col.activeDiscountPercent.toLocaleString('fa-IR')}٪ تخفیف`
                                : `${col.activeDiscountPercent}% OFF`}
                            </span>
                          )}
                          {isActive && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#2B2623] px-2.5 py-0.5 text-[11px] font-bold text-[#F7F4EE]">
                              <Check size={12} />
                              <span>{isFa ? 'انتخاب شده' : 'Active'}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <h4 className="mt-2 text-base font-black text-[#1C1B18] group-hover:text-[#9C7A54] transition">
                        {col.title}
                      </h4>

                      {col.materials.length > 0 && (
                        <p className="mt-1 truncate text-xs text-[#6E675F]">
                          {col.materials.slice(0, 3).join(' · ')}
                        </p>
                      )}

                      {col.minPrice && (
                        <p className="mt-3 text-xs font-bold text-[#2B2623] tabular-nums">
                          {isFa
                            ? `از ${col.minPrice.toLocaleString('fa-IR')} تومان`
                            : `From ${col.minPrice.toLocaleString('en-US')} T`}
                        </p>
                      )}

                      <div className="mt-4 flex items-center justify-between border-t border-[#EFEAE0] pt-3 text-xs font-bold text-[#2B2623]">
                        <span>{isActive ? (isFa ? 'فیلتر شده روی این مجموعه' : 'Filtered to collection') : (isFa ? 'مشاهده مجموعه' : 'Explore collection')}</span>
                        {isFa ? <ArrowLeft size={14} className="group-hover:-translate-x-1 transition transform" /> : <ArrowRight size={14} className="group-hover:translate-x-1 transition transform" />}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* ============================================================== */}
        {/* 3. PRODUCT CATEGORY GROUPINGS BAR                              */}
        {/* ============================================================== */}
        <section className="mt-8 sm:mt-10" aria-label={isFa ? 'دسته‌بندی‌های آثار هنری' : 'Artwork Category Groupings'}>
          <div className="flex items-center justify-between gap-3 mb-3">
            <div>
              <p className="text-xs font-bold text-[#9C7A54]">
                {storefront ? (isFa ? 'تفکیک بخش‌ها' : 'Categories') : (isFa ? 'دسته‌بندی‌ها' : 'Categories')}
              </p>
              <h3 className="mt-0.5 text-lg font-black text-[#1C1B18]">
                {storefront ? (isFa ? 'گروه‌بندی آثار این نگارخانه' : 'Studio Artwork Categories') : (isFa ? 'انتخاب دسته‌بندی' : 'Select Category')}
              </h3>
            </div>
            {storefront && storeCategory && (
              <button
                type="button"
                onClick={() => handleSelectCategory(null)}
                className="text-xs font-bold text-[#9C7A54] underline"
              >
                {isFa ? 'نمایش همه دسته‌ها' : 'View all categories'}
              </button>
            )}
          </div>

          <div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0 scrollbar-none">
            {storefront && (
              <button
                type="button"
                onClick={() => handleSelectCategory(null)}
                className={`flex min-h-12 shrink-0 items-center gap-2.5 rounded-2xl border px-5 text-xs font-bold transition ${
                  !storeCategory
                    ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE] shadow-xs'
                    : 'border-[#E2DBD0] bg-white text-[#6E675F] hover:border-[#9C7A54]'
                }`}
              >
                <Grid2X2 size={16} />
                <span>{isFa ? 'همه آثار نگارخانه' : 'All gallery works'}</span>
                <span className={`ms-1 rounded-full px-2 py-0.5 text-[10px] tabular-nums font-black ${!storeCategory ? 'bg-white/20 text-white' : 'bg-[#EFEAE0] text-[#2B2623]'}`}>
                  {approvedProducts.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                </span>
              </button>
            )}

            {activeCategories.map(item => {
              const count = storefront ? categoryStats[item.slug]?.count || 0 : undefined;
              const isSelected = item.slug === (storefront ? storeCategory : category);

              return (
                <button
                  type="button"
                  key={item.slug}
                  disabled={!!selection && item.slug !== category}
                  onClick={() => (storefront ? handleSelectCategory(item.slug) : onSelectCategory?.(item.slug))}
                  className={`flex min-h-12 shrink-0 items-center gap-2 rounded-2xl border px-5 text-xs font-bold transition disabled:opacity-40 ${
                    isSelected
                      ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE] shadow-xs'
                      : 'border-[#E2DBD0] bg-white text-[#6E675F] hover:border-[#9C7A54]'
                  }`}
                >
                  <span>{isFa ? item.nameFa : item.nameEn}</span>
                  {count !== undefined && (
                    <span className={`rounded-full px-2 py-0.5 text-[10px] tabular-nums font-black ${isSelected ? 'bg-white/20 text-white' : 'bg-[#EFEAE0] text-[#2B2623]'}`}>
                      {count.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* ============================================================== */}
        {/* 4. CURATED PREVIEW (FEATURING 4-6 ITEMS) WITH "VIEW ALL"       */}
        {/* ============================================================== */}
        {isViewingCuratedSubset ? (
          <section className="mt-10" aria-label={isFa ? 'آثار برگزیده' : 'Featured Artworks'}>
            <div className="flex items-center justify-between gap-3 mb-5">
              <div>
                <p className="text-xs font-bold text-[#9C7A54] uppercase tracking-wider">
                  {isFa ? 'منتخب و برجسته' : 'Curated Highlights'}
                </p>
                <h3 className="mt-1 text-xl font-black text-[#1C1B18] sm:text-2xl">
                  {isFa ? 'آثار برگزیده این نگارخانه' : 'Featured Gallery Highlights'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAllProducts(true)}
                className="inline-flex items-center gap-2 text-xs font-black text-[#2B2623] hover:text-[#9C7A54] hover:underline"
              >
                <span>{isFa ? `دیدن همه (${approvedProducts.length.toLocaleString('fa-IR')})` : `View all (${approvedProducts.length})`}</span>
                {isFa ? <ArrowLeft size={14} /> : <ArrowRight size={14} />}
              </button>
            </div>

            {/* Featured Grid */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-3">
              {featuredProducts.map(product => {
                const disc = resolveEffectiveDiscount(product, authStoreCollections);
                const cardRules = resolveProductOrderingRules(product, categories);
                const is3DArtwork = hasNative3DModel(product, categories);
                return (
                <article
                  key={product.id}
                  className="group relative flex flex-col overflow-hidden rounded-[22px] border border-[#E2DBD0] bg-white transition-all duration-300 hover:shadow-lg hover:border-[#9C7A54]"
                >
                  {!cardRules.priceInquiryOnly && disc.hasDiscount && (
                    <span className="absolute start-3 top-3 z-10 rounded-xl bg-[#9E3333] px-2.5 py-1 text-[11px] font-black text-white shadow-sm tabular-nums">
                      {isFa ? `${disc.discountPercent.toLocaleString('fa-IR')}٪ تخفیف` : `${disc.discountPercent}% OFF`}
                    </span>
                  )}
                  {is3DArtwork && (
                    <span className="pointer-events-none absolute start-3 bottom-[44%] z-10 inline-flex items-center gap-1 rounded-lg bg-[#2B2623]/90 px-2 py-0.5 text-[10px] font-bold text-[#F7F4EE] backdrop-blur-sm">
                      <Box size={11} className="text-[#C4A47C]" />
                      <span>{isFa ? '۳بعدی · AR' : '3D · AR'}</span>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => (selection ? selection.onToggle(product) : onOpenProduct(product))}
                    className="block flex-1 w-full text-start cursor-pointer"
                  >
                    <span className="flex aspect-square items-center justify-center overflow-hidden bg-[#EFEAE0]">
                      <CatalogImage product={product} />
                    </span>

                    <span className="block p-4">
                      <span className="block truncate text-xs text-[#6E675F]">{product.sellerName}</span>
                      <span className="mt-1.5 block min-h-10 text-sm font-black leading-5 line-clamp-2 text-[#1C1B18]">
                        {isFa ? product.titleFa : product.titleEn || product.titleFa}
                      </span>
                      {resolveProductDescription(product, isFa ? 'fa' : 'en') && (
                        <span className="mt-1 block line-clamp-2 text-[11px] leading-5 text-[#6E675F]">
                          {resolveProductDescription(product, isFa ? 'fa' : 'en')}
                        </span>
                      )}

                      {cardRules.priceInquiryOnly || product.price == null ? (
                        <span className="mt-2 inline-block rounded-lg bg-[#FAF1E2] border border-[#A66E24]/30 px-2 py-0.5 text-[11px] font-bold text-[#A66E24]">
                          {isFa ? 'استعلام قیمت' : 'Price Inquiry'}
                        </span>
                      ) : (
                        disc.hasDiscount && disc.originalPrice != null && disc.finalPrice != null ? (
                          <span className="mt-2 flex flex-wrap items-center gap-2 tabular-nums">
                            <span className="text-[11px] font-bold text-[#8A8177] line-through">
                              {disc.originalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                            </span>
                            <span className="text-xs font-black text-[#9E3333]">
                              {disc.finalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                            </span>
                          </span>
                        ) : (
                          <span className="mt-2 block text-xs font-bold text-[#2B2623] tabular-nums">
                            {Number(product.price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                          </span>
                        )
                      )}

                      <span className="mt-3 flex items-center justify-between text-xs font-bold text-[#9C7A54]">
                        <span>{isFa ? 'مشاهده و نمایش سه‌بعدی' : 'View & 3D AR'}</span>
                        {isFa ? <ArrowLeft size={14} /> : <ArrowRight size={14} />}
                      </span>
                    </span>
                  </button>

                  {is3DArtwork && (
                    <div className="border-t border-[#EFEAE0] px-4 py-2 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => setQrProduct(product)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#E2DBD0] px-2.5 text-[11px] font-bold text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
                      >
                        <QrCode size={13} className="text-[#9C7A54]" />
                        <span>{isFa ? 'کد QR موبایل' : 'Mobile QR'}</span>
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={event => {
                      event.stopPropagation();
                      toggleFavorite(product.id);
                    }}
                    aria-label={isFa ? 'تغییر علاقه‌مندی' : 'Toggle favorite'}
                    aria-pressed={favorites.includes(product.id)}
                    className="absolute end-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#6E675F] shadow-sm hover:scale-105 transition cursor-pointer"
                  >
                    <Heart size={18} className={favorites.includes(product.id) ? 'fill-rose-500 text-rose-500' : ''} />
                  </button>
                </article>
                );
              })}
            </div>

            {/* BOLD CTA BANNER: VIEW ALL PRODUCTS */}
            <div className="mt-8 flex flex-col items-center justify-center rounded-[24px] border border-[#E2DBD0] bg-gradient-to-b from-white to-[#FAF8F4] p-8 text-center sm:p-10 shadow-xs">
              <span className="text-xs font-bold text-[#9C7A54]">
                {isFa ? 'آرشیو جامع این نگارخانه' : 'Complete Studio Archive'}
              </span>
              <h4 className="mt-2 text-xl font-black text-[#1C1B18] sm:text-2xl">
                {isFa
                  ? `مشاهده تمام آثار (${approvedProducts.length.toLocaleString('fa-IR')} اثر)`
                  : `Browse All Artworks (${approvedProducts.length} works)`}
              </h4>
              <p className="mt-2 max-w-lg text-xs leading-6 text-[#6E675F]">
                {isFa
                  ? 'جست‌وجوی پیشرفته، فیلتر ابعاد، تکنیک و متریال، مرتب‌سازی و مشاهده تمامی آثار این نگارخانه.'
                  : 'Search, filter by size, material, sort by price and explore every artwork from this studio.'}
              </p>
              <button
                type="button"
                onClick={() => setShowAllProducts(true)}
                className="mt-6 inline-flex items-center gap-3 rounded-full bg-[#2B2623] px-8 py-3.5 text-sm font-black text-[#F7F4EE] hover:bg-[#171412] shadow-sm transition transform hover:-translate-y-0.5"
              >
                <span>{isFa ? `دیدن همه آثار (${approvedProducts.length.toLocaleString('fa-IR')} اثر)` : `View All Artworks (${approvedProducts.length})`}</span>
                {isFa ? <ArrowLeft size={16} /> : <ArrowRight size={16} />}
              </button>
            </div>
          </section>
        ) : (
          /* ============================================================== */
          /* 5. FULL CATALOG SECTION (WITH SEARCH, FILTERS & PAGINATION)    */
          /* ============================================================== */
          <div ref={catalogSectionRef} className="mt-8">
            {/* Search & Collapsible Filters Bar */}
            <section aria-label={isFa ? 'جست‌وجو و فیلتر آثار' : 'Search and filter artworks'} className="rounded-[24px] border border-[#E2DBD0] bg-white p-4 sm:p-6 shadow-xs space-y-3">
              {/* Standalone Always-Visible Search + Sort + Filter Toggle */}
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px_auto]">
                <label className="relative block">
                  <span className="sr-only">{isFa ? 'جست‌وجوی اثر' : 'Search artworks'}</span>
                  <Search size={18} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-[#8A8177]" />
                  <input
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                    placeholder={storefront ? (isFa ? `جست‌وجو در آثار ${storefront.displayName}` : `Search in ${storefront.displayName}`) : (isFa ? 'جست‌وجوی اثر هنری، هنرمند یا سبک' : 'Search artworks or studios')}
                    className="h-12 w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] pe-4 ps-11 text-sm text-[#1C1B18] outline-none focus:border-[#9C7A54]"
                  />
                </label>

                <label className="relative block">
                  <span className="sr-only">{isFa ? 'مرتب‌سازی' : 'Sort'}</span>
                  <SlidersHorizontal size={17} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-[#8A8177]" />
                  <select
                    value={sort}
                    onChange={event => setSort(event.target.value)}
                    className="h-12 w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] pe-4 ps-11 text-sm text-[#1C1B18] outline-none focus:border-[#9C7A54]"
                  >
                    <option value="newest">{isFa ? 'جدیدترین' : 'Newest'}</option>
                    <option value="oldest">{isFa ? 'قدیمی‌ترین' : 'Oldest'}</option>
                    {activeFilters.includes('price') && (
                      <>
                        <option value="price-low">{isFa ? 'کم‌ترین قیمت' : 'Lowest price'}</option>
                        <option value="price-high">{isFa ? 'بیش‌ترین قیمت' : 'Highest price'}</option>
                      </>
                    )}
                  </select>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOnly3D(prev => !prev)}
                    aria-pressed={only3D}
                    className={`flex h-12 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      only3D
                        ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE]'
                        : 'border-[#E2DBD0] bg-[#F7F4EE] text-[#2B2623] hover:border-[#9C7A54]'
                    }`}
                  >
                    <Box size={15} className={only3D ? 'text-[#C4A47C]' : 'text-[#9C7A54]'} />
                    <span>{isFa ? 'فقط آثار ۳بعدی · AR' : '3D · AR Only'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsFiltersExpanded(prev => !prev)}
                    aria-expanded={isFiltersExpanded}
                    className={`flex h-12 flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl border px-4 text-xs font-bold transition cursor-pointer ${
                      isFiltersExpanded
                        ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE]'
                        : 'border-[#E2DBD0] bg-[#F7F4EE] text-[#2B2623] hover:border-[#9C7A54]'
                    }`}
                  >
                    <SlidersHorizontal size={15} />
                    <span>{isFa ? 'فیلترها' : 'Filters'}</span>
                    {activeFilterCount > 0 && (
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-black tabular-nums ${isFiltersExpanded ? 'bg-white text-[#2B2623]' : 'bg-[#2B2623] text-[#F7F4EE]'}`}>
                        {activeFilterCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                      </span>
                    )}
                    {isFiltersExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>

                  {storefront && (
                    <button
                      type="button"
                      onClick={() => {
                        clearAllFilters();
                        setShowAllProducts(false);
                      }}
                      className="text-xs font-bold text-[#9C7A54] hover:underline whitespace-nowrap"
                    >
                      {isFa ? '← برگزیده' : '← Featured'}
                    </button>
                  )}
                </div>
              </div>

              {/* Active Filter Badges (visible even when collapsible filters drawer is closed) */}
              {(collection || storeCategory || search || weave || selectedColor || selectedMaterial || selectedHashtag || minWidth || minHeight || only3D) && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[11px] font-bold text-[#6E675F]">{isFa ? 'فیلترهای فعال:' : 'Active filters:'}</span>
                  {only3D && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE5D8] px-3 py-1 text-xs font-bold text-[#2B2623]">
                      <span>{isFa ? 'آثار ۳بعدی و AR' : '3D · AR works'}</span>
                      <button type="button" onClick={() => setOnly3D(false)} aria-label="حذف فیلتر سه‌بعدی"><X size={13} /></button>
                    </span>
                  )}
                  {collection && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE5D8] px-3 py-1 text-xs font-bold text-[#2B2623]">
                      <span>{isFa ? `مجموعه: ${collection}` : `Collection: ${collection}`}</span>
                      <button type="button" onClick={() => setCollection('')} aria-label="حذف فیلتر مجموعه"><X size={13} /></button>
                    </span>
                  )}
                  {storeCategory && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE5D8] px-3 py-1 text-xs font-bold text-[#2B2623]">
                      <span>{isFa ? `دسته: ${resolveCategoryDef(storeCategory, categories)?.nameFa || storeCategory}` : `Category: ${resolveCategoryDef(storeCategory, categories)?.nameEn || storeCategory}`}</span>
                      <button type="button" onClick={() => setStoreCategory(null)} aria-label="حذف فیلتر دسته"><X size={13} /></button>
                    </span>
                  )}
                  {selectedColor && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE5D8] px-3 py-1 text-xs font-bold text-[#2B2623]">
                      <span>{isFa ? `رنگ: ${COLOR_FILTER_OPTIONS.find(c => c.value === selectedColor)?.fa || selectedColor}` : `Color: ${selectedColor}`}</span>
                      <button type="button" onClick={() => setSelectedColor('')} aria-label="حذف فیلتر رنگ"><X size={13} /></button>
                    </span>
                  )}
                  {selectedMaterial && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE5D8] px-3 py-1 text-xs font-bold text-[#2B2623]">
                      <span>{isFa ? `متریال: ${categoryMaterials.find(m => m.value === selectedMaterial)?.labelFa || selectedMaterial}` : `Material: ${selectedMaterial}`}</span>
                      <button type="button" onClick={() => setSelectedMaterial('')} aria-label="حذف فیلتر متریال"><X size={13} /></button>
                    </span>
                  )}
                  {selectedHashtag && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE5D8] px-3 py-1 text-xs font-bold text-[#2B2623]">
                      <span>#{selectedHashtag}</span>
                      <button type="button" onClick={() => setSelectedHashtag('')} aria-label="حذف فیلتر هشتگ"><X size={13} /></button>
                    </span>
                  )}
                  {search && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE5D8] px-3 py-1 text-xs font-bold text-[#2B2623]">
                      <span>{isFa ? `جستجو: "${search}"` : `Query: "${search}"`}</span>
                      <button type="button" onClick={() => setSearch('')} aria-label="حذف فیلتر جستجو"><X size={13} /></button>
                    </span>
                  )}
                  {weave && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE5D8] px-3 py-1 text-xs font-bold text-[#2B2623]">
                      <span>{weave === 'hand' ? (isFa ? 'دست‌باف / دست‌ساز' : 'Handmade') : (isFa ? 'ماشینی' : 'Machine')}</span>
                      <button type="button" onClick={() => setWeave('')} aria-label="حذف فیلتر بافت"><X size={13} /></button>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="ms-auto text-xs font-bold text-[#9E3333] hover:underline"
                  >
                    {isFa ? 'پاک کردن همه' : 'Clear all'}
                  </button>
                </div>
              )}

              {isFiltersExpanded && (
                <div className="border-t border-[#EFEAE0] pt-3 space-y-3">
                {!storefront && sellers.length > 0 && (
                  <div className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3">
                    <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#1C1B18]">
                      <span className="inline-flex items-center gap-2">
                        <Store size={15} className="shrink-0 text-[#9C7A54]" />
                        <span>
                          {isFa
                            ? `نگارخانه‌های انتخاب‌شده (${selectedSellers.length.toLocaleString('fa-IR')} از ${sellers.length.toLocaleString('fa-IR')})`
                            : `Filtered studios (${selectedSellers.length} of ${sellers.length})`}
                        </span>
                      </span>
                      {selectedSellers.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedSellers([])}
                          className="text-[11px] font-bold text-[#9E3333] hover:underline cursor-pointer"
                        >
                          {isFa ? 'همه نگارخانه‌ها' : 'All studios'}
                        </button>
                      )}
                    </div>
                    <div className="mt-2.5 flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pt-0.5">
                      {sellers.map(seller => {
                        const checked = selectedSellers.includes(seller.uid);
                        return (
                          <button
                            key={seller.uid}
                            type="button"
                            onClick={() =>
                              setSelectedSellers(current =>
                                current.includes(seller.uid) ? current.filter(id => id !== seller.uid) : [...current, seller.uid]
                              )
                            }
                            aria-pressed={checked}
                            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition cursor-pointer ${
                              checked
                                ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE]'
                                : 'border-[#E2DBD0] bg-white text-[#2B2623] hover:border-[#9C7A54]'
                            }`}
                          >
                            {checked && <Check size={12} />}
                            <span className="truncate max-w-36">{isFa ? seller.displayName : seller.displayNameEn || seller.displayName}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* Dynamic Per-Category Extra Filters */}
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {activeFilters.includes('color') && (
                  <label className="text-xs text-[#6E675F]">
                    {isFa ? 'رنگ' : 'Color'}
                    <select
                      value={selectedColor}
                      onChange={e => setSelectedColor(e.target.value)}
                      className="mt-1 h-11 w-full rounded-xl border border-[#E2DBD0] bg-white px-3 text-[#1C1B18]"
                    >
                      <option value="">{isFa ? 'همه رنگ‌ها' : 'All colors'}</option>
                      {COLOR_FILTER_OPTIONS.map(c => (
                        <option key={c.value} value={c.value}>{isFa ? c.fa : c.en}</option>
                      ))}
                    </select>
                  </label>
                )}

                {activeFilters.includes('material') && categoryMaterials.length > 0 && (
                  <label className="text-xs text-[#6E675F]">
                    {isFa ? 'جنس / متریال' : 'Material'}
                    <select
                      value={selectedMaterial}
                      onChange={e => setSelectedMaterial(e.target.value)}
                      className="mt-1 h-11 w-full rounded-xl border border-[#E2DBD0] bg-white px-3 text-[#1C1B18]"
                    >
                      <option value="">{isFa ? 'همه متریال‌ها' : 'All materials'}</option>
                      {categoryMaterials.map(m => (
                        <option key={m.value} value={m.value}>{isFa ? m.labelFa : m.labelEn}</option>
                      ))}
                    </select>
                  </label>
                )}

                {activeFilters.includes('weave') && (
                  <label className="text-xs text-[#6E675F]">
                    {isFa ? 'نوع بافت و اجرا' : 'Craft / Weave'}
                    <select
                      value={weave}
                      onChange={e => setWeave(e.target.value)}
                      className="mt-1 h-11 w-full rounded-xl border border-[#E2DBD0] bg-white px-3 text-[#1C1B18]"
                    >
                      <option value="">{isFa ? 'همه موارد' : 'All'}</option>
                      <option value="hand">{isFa ? 'دست‌باف / دست‌ساز' : 'Handmade'}</option>
                      <option value="machine">{isFa ? 'ماشینی' : 'Machine-made'}</option>
                    </select>
                  </label>
                )}

                {activeFilters.includes('collection') && storeCollections.length > 0 && (
                  <label className="text-xs text-[#6E675F]">
                    {isFa ? 'مجموعه نگارخانه' : 'Collection'}
                    <select
                      value={collection}
                      onChange={e => setCollection(e.target.value)}
                      className="mt-1 h-11 w-full rounded-xl border border-[#E2DBD0] bg-white px-3 text-[#1C1B18]"
                    >
                      <option value="">{isFa ? 'همه مجموعه‌ها' : 'All collections'}</option>
                      {storeCollections.map(col => (
                        <option key={col.title} value={col.title}>{col.title}</option>
                      ))}
                    </select>
                  </label>
                )}

                {activeFilters.includes('size') && (
                  <>
                    <label className="text-xs text-[#6E675F]">
                      {isFa ? 'حداقل عرض (سانتی‌متر)' : 'Minimum width (cm)'}
                      <input
                        type="number"
                        min="0"
                        value={minWidth}
                        onChange={e => setMinWidth(e.target.value)}
                        className="mt-1 h-11 w-full rounded-xl border border-[#E2DBD0] bg-white px-3 text-[#1C1B18]"
                      />
                    </label>

                    <label className="text-xs text-[#6E675F]">
                      {isFa ? 'حداقل طول (سانتی‌متر)' : 'Minimum length (cm)'}
                      <input
                        type="number"
                        min="0"
                        value={minHeight}
                        onChange={e => setMinHeight(e.target.value)}
                        className="mt-1 h-11 w-full rounded-xl border border-[#E2DBD0] bg-white px-3 text-[#1C1B18]"
                      />
                    </label>
                  </>
                )}
              </div>

              {/* Per-Category Curated Hashtags Filter */}
              {activeFilters.includes('hashtags') && categoryHashtags.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[#EFEAE0] pt-3">
                  <span className="text-[11px] font-bold text-[#6E675F] me-1">
                    {isFa ? 'برچسب‌های تخصصی:' : 'Curatorial Hashtags:'}
                  </span>
                  {categoryHashtags.map(tag => {
                    const tagVal = isFa ? tag.fa : tag.en || tag.fa;
                    const isActive = selectedHashtag === tagVal;
                    return (
                      <button
                        key={tag.fa}
                        type="button"
                        onClick={() => setSelectedHashtag(isActive ? '' : tagVal)}
                        className={`rounded-xl border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                          isActive
                            ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE]'
                            : 'border-[#E2DBD0] bg-[#FAF8F4] text-[#6E675F] hover:border-[#9C7A54]'
                        }`}
                      >
                        #{tagVal}
                      </button>
                    );
                  })}
                </div>
              )}
                </div>
              )}
            </section>

            {/* Catalog Products Grid Header */}
            <div className="mb-4 mt-8 flex items-center justify-between gap-3">
              <h3 className="text-base font-black text-[#1C1B18]">
                {storefront ? (isFa ? 'تمام آثار کاتالوگ' : 'Catalog Artworks') : (isFa ? 'آثار هنری' : 'Artworks')}
              </h3>
              {collection && <button type="button" onClick={() => setCollection('')} className="rounded-xl border border-[#2B2623] bg-white px-3 py-2 text-xs font-bold text-[#2B2623]">{isFa ? 'مشاهده همه آثار' : 'View all artworks'}</button>}
              <p className="text-xs text-[#6E675F] tabular-nums" aria-live="polite">
                {isFa ? `${filtered.length.toLocaleString('fa-IR')} اثر` : `${filtered.length} artworks`}
              </p>
            </div>

            {/* Grid */}
            {visible.length ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                {visible.map(product => {
                  const disc = resolveEffectiveDiscount(product, authStoreCollections);
                  const cardRules = resolveProductOrderingRules(product, categories);
                  const is3DArtwork = hasNative3DModel(product, categories);
                  return (
                  <article
                    key={product.id}
                    className={`group relative flex flex-col overflow-hidden rounded-[20px] border bg-white transition hover:shadow-lg ${selection?.products.some(item => item.id === product.id) ? 'border-[#9C7A54] ring-4 ring-[#9C7A54]/30 shadow-md' : 'border-[#E2DBD0]'}`}
                  >
                    {!cardRules.priceInquiryOnly && disc.hasDiscount && (
                      <span className="absolute start-2.5 top-2.5 z-10 rounded-xl bg-[#9E3333] px-2.5 py-1 text-[11px] font-black text-white shadow-sm tabular-nums">
                        {isFa ? `${disc.discountPercent.toLocaleString('fa-IR')}٪ تخفیف` : `${disc.discountPercent}% OFF`}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => (selection ? selection.onToggle(product) : onOpenProduct(product))}
                      aria-pressed={selection ? selection.products.some(item => item.id === product.id) : undefined}
                      className="block flex-1 w-full text-start cursor-pointer"
                    >
                      <span className="relative flex aspect-square items-center justify-center overflow-hidden bg-[#EFEAE0]">
                        <CatalogImage product={product} />
                        {is3DArtwork && (
                          <span className="pointer-events-none absolute start-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-lg bg-[#2B2623]/90 px-2 py-0.5 text-[10px] font-bold text-[#F7F4EE] backdrop-blur-sm">
                            <Box size={11} className="text-[#C4A47C]" />
                            <span>{isFa ? '۳بعدی · AR' : '3D · AR'}</span>
                          </span>
                        )}
                      </span>

                      <span className="block p-3 sm:p-4">
                        <span className="block truncate text-xs text-[#6E675F]">{product.sellerName}</span>
                        <span className="mt-2 block min-h-10 text-sm font-black leading-5 line-clamp-2 text-[#1C1B18]">
                          {isFa ? product.titleFa : product.titleEn || product.titleFa}
                        </span>
                        {resolveProductDescription(product, isFa ? 'fa' : 'en') && (
                          <span className="mt-1 block line-clamp-2 text-[11px] leading-5 text-[#6E675F]">
                            {resolveProductDescription(product, isFa ? 'fa' : 'en')}
                          </span>
                        )}

                        {cardRules.priceInquiryOnly || product.price == null ? (
                          <span className="mt-2 inline-block rounded-lg bg-[#FAF1E2] border border-[#A66E24]/30 px-2 py-0.5 text-[11px] font-bold text-[#A66E24]">
                            {isFa ? 'استعلام قیمت' : 'Price Inquiry'}
                          </span>
                        ) : (
                          disc.hasDiscount && disc.originalPrice != null && disc.finalPrice != null ? (
                            <span className="mt-2 flex flex-wrap items-center gap-2 tabular-nums">
                              <span className="text-[11px] font-bold text-[#8A8177] line-through">
                                {disc.originalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                              </span>
                              <span className="text-xs font-black text-[#9E3333]">
                                {disc.finalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                              </span>
                            </span>
                          ) : (
                            <span className="mt-2 block text-xs font-bold text-[#2B2623] tabular-nums">
                              {Number(product.price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                            </span>
                          )
                        )}

                        <span className="mt-3 flex items-center gap-2 text-xs font-bold text-[#9C7A54]">
                          {selection ? (
                            selection.products.some(item => item.id === product.id) ? (
                              isFa ? 'انتخاب شده ✓' : 'Selected ✓'
                            ) : (
                              isFa ? 'افزودن به انتخاب' : 'Add to selection'
                            )
                          ) : (
                            isFa ? 'مشاهده شناسنامه و اثر' : 'View artwork'
                          )}
                          {!selection && (isFa ? <ArrowLeft size={14} /> : <ArrowRight size={14} />)}
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={event => {
                        event.stopPropagation();
                        toggleFavorite(product.id);
                      }}
                      aria-label={isFa ? 'تغییر علاقه‌مندی' : 'Toggle favorite'}
                      aria-pressed={favorites.includes(product.id)}
                      className="absolute end-2 top-2 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#6E675F] shadow-sm hover:scale-105 transition cursor-pointer"
                    >
                      <Heart size={18} className={favorites.includes(product.id) ? 'fill-rose-500 text-rose-500' : ''} />
                    </button>

                    <div className="mx-3 mb-3 flex items-center justify-between gap-2 sm:mx-4">
                      <button
                        type="button"
                        onClick={() => setReviewProduct(product)}
                        className="rounded-lg px-1 py-1 text-xs text-[#6E675F] underline underline-offset-4 hover:text-[#1C1B18] cursor-pointer"
                      >
                        {isFa ? 'دیدگاه‌ها' : 'Reviews'}
                      </button>
                      {is3DArtwork && (
                        <button
                          type="button"
                          onClick={() => setQrProduct(product)}
                          className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[#E2DBD0] px-2 text-[11px] font-bold text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
                        >
                          <QrCode size={12} className="text-[#9C7A54]" />
                          <span>QR</span>
                        </button>
                      )}
                    </div>
                  </article>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-[24px] border border-dashed border-[#D6CEC1] bg-white px-6 py-12 text-center">
                <Search size={24} className="mx-auto text-[#8A8177]" />
                <p className="mt-4 text-sm font-bold text-[#1C1B18]">
                  {isFa ? 'اثری مطابق با فیلترهای انتخابی یافت نشد.' : 'No artworks found matching filters.'}
                </p>
                <p className="mt-2 text-xs leading-6 text-[#6E675F]">
                  {isFa ? 'فیلترهای انتخابی، مجموعه یا عبارت جستجو را تغییر دهید.' : 'Try adjusting your collection or search query.'}
                </p>
                {(search || brandFilter || collection || storeCategory || weave || selectedColor || selectedMaterial || selectedHashtag || minWidth || minHeight || only3D) && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#E2DBD0] px-4 py-2 text-xs font-bold text-[#2B2623] hover:bg-[#EFEAE0] transition"
                  >
                    <X size={14} />
                    {isFa ? 'پاک کردن همه فیلترها' : 'Clear filters'}
                  </button>
                )}
              </div>
            )}

            {/* Pagination */}
            {filtered.length > 0 && (
              <div className="mt-8 flex flex-col items-center gap-3">
                <span className="text-xs text-[#6E675F] tabular-nums" aria-live="polite">
                  {isFa
                    ? `نمایش ${visible.length.toLocaleString('fa-IR')} از ${filtered.length.toLocaleString('fa-IR')} اثر`
                    : `Showing ${visible.length} of ${filtered.length} artworks`}
                </span>
                {currentPage < pageCount && (
                  <button
                    type="button"
                    onClick={() => setPage(currentPage + 1)}
                    className="min-h-11 rounded-full border border-[#2B2623] bg-white px-7 text-sm font-bold text-[#2B2623] hover:bg-[#EFEAE0] transition"
                  >
                    {isFa ? 'نمایش آثار بیشتر' : 'Show more artworks'}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating Bottom Selection Bar (For 5-rug fitting / comparison) */}
      {selection && (
        <div className="fixed inset-x-0 bottom-0 z-50 border-t border-[#E2DBD0] bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-lg">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
            <span className="text-xs font-bold text-[#1C1B18] tabular-nums">
              {isFa
                ? `${selection.products.length.toLocaleString('fa-IR')} از ۵ اثر انتخاب شده`
                : `${selection.products.length} of 5 selected`}
            </span>
            <button
              type="button"
              disabled={!selection.products.length}
              onClick={selection.onFinish}
              className="min-h-11 rounded-full bg-[#2B2623] px-5 text-xs font-bold text-[#F7F4EE] disabled:opacity-40"
            >
              {isFa ? 'ادامه بررسی' : 'Continue'}
            </button>
          </div>
        </div>
      )}

      {/* Reviews Modal */}
      {reviewProduct && (
        <ProductReviewsModal
          isOpen
          onClose={() => setReviewProduct(null)}
          productId={reviewProduct.id}
          productTitle={isFa ? reviewProduct.titleFa : reviewProduct.titleEn || reviewProduct.titleFa}
          sellerId={reviewProduct.sellerId}
          sellerName={reviewProduct.sellerName}
          language={language}
        />
      )}

      {/* 3D Mobile AR QR Code Modal */}
      <ARQrModal
        isOpen={Boolean(qrProduct)}
        onClose={() => setQrProduct(null)}
        title={qrProduct ? (isFa ? qrProduct.titleFa : qrProduct.titleEn || qrProduct.titleFa) : ''}
        sellerName={qrProduct?.sellerName}
        imageUrl={qrProduct?.imageUrl}
        qrUrl={
          qrProduct
            ? buildArtworkQrUrl(
                typeof window !== 'undefined' ? window.location.origin : '',
                productPath(qrProduct, allUserProfiles, products),
                true
              )
            : ''
        }
        language={language}
        onOpenDirectAR={qrProduct ? () => onOpenProduct(qrProduct) : undefined}
      />
    </main>
  );
}
