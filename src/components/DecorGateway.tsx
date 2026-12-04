import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpLeft,
  Box,
  Building2,
  ChevronLeft,
  ChevronRight,
  Grid2X2,
  Layers3,
  Pause,
  Play,
  Search,
  Store,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useAuth } from '../contexts/AuthContext';
import { Category } from '../types';
import type { BaseProductType } from '../types/database';
import { ProductItem } from '../types/database';
import {
  BASE_TYPE_LABELS,
  doesProductMatchCategory,
  getEffectiveProductCategorySlug,
  resolveBaseType,
  resolveProductOrderingRules,
} from '../utils/productCategories';
import { isProductPubliclyVisible } from '../utils/productVisibility';
import { resolveEffectiveDiscount } from '../utils/discount';
import { productPath } from '../utils/productPath';
import {
  buildArtworkQrUrl,
  exclude3DFromStandardGallery,
  filterAndSortArtworks,
  resolveProductDescription,
} from '../utils/galleryFilters';
import dotVisionXLogo from '../assets/images/dotvisionx_logo_1795531797318.jpg';
import DecorHero from './DecorHero';
import CategoryCarousel from './CategoryCarousel';
import TopHeaderTools from './TopHeaderTools';
import ARQrModal from './common/ARQrModal';
import SculptureShowcaseSection from './gallery/SculptureShowcaseSection';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';

interface DecorGatewayProps {
  onSelectCategory: (category: Category) => void;
  onSelectBrand: (name: string) => void;
  onOpenStudio: () => void;
  onOpenProduct: (product: ProductItem) => void;
  onOpenBestProducts: () => void;
  onOpenAccount?: () => void;
  onOpenCart?: () => void;
  onNavigate?: (path: string) => void;
}

function logImageError(urlValue: string, section: string, label: string, attempt = 1, candidates = 1) {
  let source = 'invalid URL';
  try {
    const url = new URL(urlValue, window.location.href);
    source = url.protocol === 'http:' || url.protocol === 'https:' ? url.origin + url.pathname : url.protocol;
  } catch {
    source = 'invalid URL';
  }
  console.warn('[dotVisionX image] Image failed to load', { section, label, source, attempt, candidates });
}

function PreviewImage({
  sources,
  fallback,
  label,
}: {
  sources: string[];
  fallback: 'category' | 'store';
  label: string;
}) {
  const [index, setIndex] = useState(0);
  useEffect(() => setIndex(0), [sources.join('|')]);
  const FallbackIcon = fallback === 'category' ? Grid2X2 : Store;
  return sources[index] ? (
    <img
      src={sources[index]}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        logImageError(sources[index], fallback, label, index + 1, sources.length);
        setIndex((current) => current + 1);
      }}
      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
    />
  ) : (
    <FallbackIcon size={34} strokeWidth={1} className="text-[#8A8177]" aria-hidden="true" />
  );
}

export default function DecorGateway({
  onSelectCategory,
  onSelectBrand,
  onOpenStudio,
  onOpenProduct,
  onOpenBestProducts,
  onOpenCart,
  onNavigate,
}: DecorGatewayProps) {
  const handleLinkClick = (path: string, e: React.MouseEvent) => {
    if (!onNavigate) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const { allUserProfiles, allProducts, activeCategories, categories, storeCollections, loading, activeHeroSlides } = useAuth();
  const isHeaderVisible = useScrollHeaderVisible();
  const [search, setSearch] = useState('');
  const [brandPage, setBrandPage] = useState(0);
  const [brandsPaused, setBrandsPaused] = useState(false);
  const [brandsInteracting, setBrandsInteracting] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [showAllCategoriesModal, setShowAllCategoriesModal] = useState(false);
  const [allCategoriesSearch, setAllCategoriesSearch] = useState('');
  const [showAllStoresModal, setShowAllStoresModal] = useState(false);
  const [allStoresSearch, setAllStoresSearch] = useState('');
  const [selectedModalStoreCat, setSelectedModalStoreCat] = useState<string | null>(null);
  const [bestBaseTypeFilter, setBestBaseTypeFilter] = useState<BaseProductType | 'all'>('all');
  const [qrProduct, setQrProduct] = useState<ProductItem | null>(null);

  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const reducedMotion = useReducedMotion();
  const [imageSeed] = useState(() => Math.random());

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const suspendedSellerIds = useMemo(
    () =>
      new Set(
        allUserProfiles
          .filter((profile) => profile.role === 'seller' && profile.isSuspended)
          .map((profile) => profile.uid)
      ),
    [allUserProfiles]
  );

  const visibleProducts = useMemo(
    () => allProducts.filter((product) => product.imageUrl && isProductPubliclyVisible(product, suspendedSellerIds)),
    [allProducts, suspendedSellerIds]
  );

  const standardVisibleProducts = useMemo(
    () => exclude3DFromStandardGallery(visibleProducts, categories),
    [visibleProducts, categories]
  );

  const [bestPreviewProducts, setBestPreviewProducts] = useState<ProductItem[]>([]);
  const previewSelected = useRef(false);

  useEffect(() => {
    if (previewSelected.current || standardVisibleProducts.length === 0) return;
    const candidates = [...standardVisibleProducts];
    for (let i = 0; i < Math.min(8, candidates.length); i++) {
      const chosen = i + Math.floor(Math.random() * (candidates.length - i));
      [candidates[i], candidates[chosen]] = [candidates[chosen], candidates[i]];
    }
    previewSelected.current = true;
    setBestPreviewProducts(candidates.slice(0, 8));
  }, [standardVisibleProducts]);

  const images = useMemo(() => {
    const byCategory = new Map<string, string[]>();
    const bySeller = new Map<string, string[]>();
    const byName = new Map<string, string[]>();
    for (const product of visibleProducts) {
      const category = getEffectiveProductCategorySlug(product, activeCategories);
      const categoryImages = byCategory.get(category) || [];
      categoryImages.push(product.imageUrl);
      byCategory.set(category, categoryImages);
      const sellerImages = bySeller.get(product.sellerId) || [];
      sellerImages.push(product.imageUrl);
      bySeller.set(product.sellerId, sellerImages);
      if (product.sellerName) {
        const name = product.sellerName.trim().toLocaleLowerCase();
        const nameImages = byName.get(name) || [];
        nameImages.push(product.imageUrl);
        byName.set(name, nameImages);
      }
    }
    const order = (options: string[] = []) => {
      const index = Math.floor(imageSeed * options.length);
      return [...options.slice(index), ...options.slice(0, index)].slice(0, 3);
    };
    return {
      category: (id: string) => order(byCategory.get(id)),
      seller: (id: string, name: string) =>
        order(bySeller.get(id) || byName.get(name.trim().toLocaleLowerCase())),
    };
  }, [visibleProducts, imageSeed, activeCategories]);

  const nonEmptyCategories = useMemo(
    () =>
      activeCategories.filter((cat) =>
        visibleProducts.some((product) => doesProductMatchCategory(product, cat.slug, activeCategories))
      ),
    [activeCategories, visibleProducts]
  );

  // Alphabetically sorted categories in Persian for View All Categories & Directory filter pills
  const sortedAlphabeticalCategories = useMemo(
    () => [...nonEmptyCategories].sort((a, b) => a.nameFa.localeCompare(b.nameFa, 'fa')),
    [nonEmptyCategories]
  );

  const modalFilteredCategories = useMemo(() => {
    const q = allCategoriesSearch.trim().replace(/^#/, '').toLocaleLowerCase();
    if (!q) return sortedAlphabeticalCategories;
    return sortedAlphabeticalCategories.filter((cat) => {
      const metaMatch = [
        cat.nameFa,
        cat.nameEn,
        cat.descriptionFa,
        ...(cat.hashtags || []).flatMap((h) => [h.fa, h.en || '']),
      ].some((v) => v?.toLocaleLowerCase().includes(q));
      if (metaMatch) return true;

      return visibleProducts.some(
        (p) =>
          doesProductMatchCategory(p, cat.slug, activeCategories) &&
          [p.titleFa, p.titleEn, p.material, ...(p.tags || [])].some((v) =>
            v?.toLocaleLowerCase().includes(q)
          )
      );
    });
  }, [sortedAlphabeticalCategories, allCategoriesSearch, visibleProducts, activeCategories]);

  const activeSellerProductsIndex = useMemo(() => {
    const sellerIds = new Set<string>();
    const sellerNames = new Set<string>();
    for (const product of visibleProducts) {
      if (product.sellerId) {
        sellerIds.add(product.sellerId);
      }
      const normalizedName = product.sellerName?.trim().toLocaleLowerCase();
      if (normalizedName) {
        sellerNames.add(normalizedName);
      }
    }
    return { sellerIds, sellerNames };
  }, [visibleProducts]);

  const allActiveBrands = useMemo(() => {
    return allUserProfiles
      .filter((profile) => {
        if (profile.role !== 'seller' || profile.isSuspended) return false;
        return (
          activeSellerProductsIndex.sellerIds.has(profile.uid) ||
          (Boolean(profile.displayName?.trim()) &&
            activeSellerProductsIndex.sellerNames.has(profile.displayName.trim().toLocaleLowerCase()))
        );
      })
      .sort((a, b) => {
        const orderDiff = (a.storeSortOrder ?? 1000) - (b.storeSortOrder ?? 1000);
        if (orderDiff !== 0) return orderDiff;
        return (a.displayName || '').localeCompare(b.displayName || '', 'fa');
      });
  }, [allUserProfiles, activeSellerProductsIndex]);

  const brands = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return allActiveBrands.filter(
      (profile) =>
        !query ||
        [profile.displayName, profile.displayNameEn, profile.companySlogan].some((value) =>
          value?.toLocaleLowerCase().includes(query)
        )
    );
  }, [allActiveBrands, search]);

  const modalFilteredBrands = useMemo(() => {
    const q = allStoresSearch.trim().replace(/^#/, '').toLocaleLowerCase();
    return allActiveBrands.filter((profile) => {
      const storeProducts = visibleProducts.filter(
        (p) =>
          p.sellerId === profile.uid ||
          (p.sellerName &&
            profile.displayName &&
            p.sellerName.trim().toLocaleLowerCase() === profile.displayName.trim().toLocaleLowerCase())
      );

      if (selectedModalStoreCat) {
        const hasCategoryProduct = storeProducts.some((p) =>
          doesProductMatchCategory(p, selectedModalStoreCat, activeCategories)
        );
        if (!hasCategoryProduct) return false;
      }

      if (!q) return true;

      const storeMetaMatch = [profile.displayName, profile.displayNameEn, profile.companySlogan].some((value) =>
        value?.toLocaleLowerCase().includes(q)
      );
      if (storeMetaMatch) return true;

      return storeProducts.some((p) => {
        const catSlug = getEffectiveProductCategorySlug(p, activeCategories);
        const catDef = activeCategories.find((c) => c.slug === catSlug);
        return [
          p.titleFa,
          p.titleEn,
          p.material,
          catDef?.nameFa,
          catDef?.nameEn,
          ...(p.tags || []),
        ].some((val) => val?.toLocaleLowerCase().includes(q));
      });
    });
  }, [allActiveBrands, allStoresSearch, selectedModalStoreCat, visibleProducts, activeCategories]);

  const showCategoriesSection = loading || nonEmptyCategories.length > 0;
  const showBrandsSection = loading || brands.length > 0 || search.trim().length > 0;
  const brandsPerPage = isMobileViewport ? 12 : 8;
  const brandPages = Math.max(1, Math.ceil(brands.length / brandsPerPage));
  const currentBrandPage = Math.min(brandPage, Math.max(0, brandPages - 1));

  useEffect(() => {
    if (brandPages <= 1 || brandsPaused || brandsInteracting || reducedMotion) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setBrandPage((current) => (current + 1) % brandPages);
    }, 9000);
    return () => window.clearInterval(timer);
  }, [brandPages, brandsPaused, brandsInteracting, reducedMotion]);

  const availableBestBaseTypes = useMemo(() => {
    const types = new Set<BaseProductType>();
    for (const p of standardVisibleProducts) {
      types.add(resolveBaseType(getEffectiveProductCategorySlug(p, categories), categories));
    }
    return ([
      { id: 'table-rug' as const, label: 'آثار دیواری' },
      { id: 'rug' as const, label: 'هنر کف' },
    ]).filter((item) => types.has(item.id));
  }, [standardVisibleProducts, categories]);

  const displayedHomepageProducts = useMemo(() => {
    const pool =
      bestBaseTypeFilter === 'all'
        ? bestPreviewProducts
        : filterAndSortArtworks(standardVisibleProducts, categories, {
            baseType: bestBaseTypeFilter,
            sort: 'newest',
          });
    return isMobileViewport ? pool.slice(0, 6) : pool.slice(0, 8);
  }, [bestPreviewProducts, standardVisibleProducts, categories, bestBaseTypeFilter, isMobileViewport]);

  return (
    <main dir="rtl" className="lang-fa min-h-screen bg-[#F7F4EE] text-[#1C1B18]">
      <header className={`sticky top-0 z-20 border-b border-[#E2DBD0] bg-[#F7F4EE]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-4 sm:px-8 lg:px-12">
          <a
            href="/"
            className="flex shrink-0 items-center gap-2.5 text-sm font-black"
            aria-label="بازگشت به صفحه نخست گالری dotVisionX"
          >
            <img
              src={dotVisionXLogo}
              alt="لوگوی گالری هنر dotVisionX"
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-full object-cover border border-[#E2DBD0] shrink-0"
            />
            <span className="hidden sm:inline">
              dotVisionX
            </span>
          </a>
          <nav aria-label="بخش‌های گالری" className="hidden items-center gap-5 text-xs font-bold text-[#6E675F] md:flex">
            {showCategoriesSection && (
              <a href="#categories" className="hover:text-[#1C1B18]">
                کالکشن‌ها و بخش‌ها
              </a>
            )}
            {showBrandsSection && (
              <a href="#brands" className="hover:text-[#1C1B18]">
                هنرمندان و نگارخانه‌ها
              </a>
            )}
            <a href="#best-products" className="hover:text-[#1C1B18]">
              آثار برگزیده
            </a>
            <a href="/contact" onClick={(e) => handleLinkClick('/contact', e)} className="hover:text-[#1C1B18]">
              تماس
            </a>
          </nav>

          <TopHeaderTools language="fa" onOpenCart={onOpenCart} />
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 pb-16 pt-6 sm:px-8 sm:pt-9 lg:px-12">
        <DecorHero onSelectCategory={onSelectCategory} onOpenStudio={onOpenStudio} />
        {activeHeroSlides.length === 0 && (
          <section className="border-b border-[#E2DBD0] pb-8 pt-4 sm:pb-10">
            <span className="text-[10px] font-bold tracking-[.2em] text-[#9C7A54]" dir="ltr">
              DOTGALLERY COLLECTION
            </span>
            <h1 className="mt-2.5 max-w-2xl text-2xl font-black leading-[1.5] text-[#1C1B18] sm:text-3xl">
              دات‌گالری dotVisionX؛ ویترین هنرمندان، آثار دیواری و کلکسیون‌های سه‌بعدی
            </h1>
          </section>
        )}

        {/* 1. CATEGORIES / WINGS SECTION */}
        {showCategoriesSection && (
          <section id="categories" className="scroll-mt-24 pt-14 sm:pt-20">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="text-xs font-bold text-[#9C7A54]">انتخاب از میان تالارهای گالری</span>
                <h2 className="mt-3 text-2xl font-black sm:text-3xl text-[#1C1B18]">کدام گونه هنری را می‌پسندید؟</h2>
                <p className="mt-3 text-sm leading-7 text-[#6E675F]">
                  از میان آثار گردآوری‌شده هنرمندان و نگارخانه‌ها، بخش دلخواهتان را برگزینید.
                </p>
              </div>
              <Layers3 className="hidden text-[#9C7A54] sm:block" size={28} aria-hidden="true" />
            </div>

            {loading && nonEmptyCategories.length === 0 ? (
              <p className="mt-7 rounded-2xl border border-[#E2DBD0] bg-white p-6 text-sm text-[#6E675F]" role="status">
                در حال دریافت بخش‌های گالری...
              </p>
            ) : (
              <CategoryCarousel
                count={nonEmptyCategories.length}
                onViewAllCategories={() => setShowAllCategoriesModal(true)}
              >
                {nonEmptyCategories.map((cat) => {
                  const sources = images.category(cat.slug);
                  const fallbackDesc = BASE_TYPE_LABELS.find((b) => b.id === cat.baseType)?.fa || '';
                  const desc = cat.descriptionFa || fallbackDesc;
                  return (
                    <button
                      type="button"
                      key={cat.slug}
                      onClick={() => onSelectCategory(cat.slug)}
                      className="group flex flex-col w-full snap-start overflow-hidden rounded-[20px] border border-[#E2DBD0] bg-white text-right transition sm:w-[calc(33.333%-11px)] sm:shrink-0 lg:w-[calc(25%-12px)] hover:-translate-y-1 hover:border-[#9C7A54] hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9C7A54] cursor-pointer"
                    >
                      <span className="relative block h-28 w-full shrink-0 overflow-hidden bg-[#EFEAE0] sm:h-48">
                        <span className="flex h-full w-full items-center justify-center">
                          <PreviewImage sources={sources} fallback="category" label={cat.nameFa || cat.nameEn || cat.slug} />
                        </span>
                        <span className="absolute left-2.5 top-2.5 rounded-full bg-white/95 p-1.5 sm:p-2 text-[#2B2623]">
                          <ArrowUpLeft size={14} aria-hidden="true" />
                        </span>
                      </span>
                      <span className="block w-full shrink-0 p-3 sm:p-5 bg-white">
                        <span className="block text-xs font-black sm:text-base leading-snug text-[#1C1B18]">{cat.nameFa || cat.nameEn || cat.slug}</span>
                        <span className="mt-1 sm:mt-2 block text-[11px] sm:text-xs leading-5 sm:leading-6 text-[#6E675F] line-clamp-2">
                          {desc}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </CategoryCarousel>
            )}
          </section>
        )}

        {/* 2. ARTISTS & ATELIERS SECTION */}
        {showBrandsSection && (
          <section id="brands" className="scroll-mt-24 pt-16 sm:pt-20">
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <div>
                <span className="text-xs font-bold text-[#9C7A54]">گردشی در نگارخانه‌ها</span>
                <h2 className="mt-3 text-2xl font-black sm:text-3xl text-[#1C1B18]">از آتلیه هنرمندان دیدن کنید</h2>
                <p className="mt-3 text-sm leading-7 text-[#6E675F]">
                  نگارخانه‌ها، آتلیه‌ها و آثار شاخص هر هنرمند را از نزدیک بشناسید.
                </p>
              </div>
              <label className="relative block w-full sm:w-64">
                <span className="sr-only">جست‌وجوی هنرمند یا نگارخانه</span>
                <Search
                  size={17}
                  className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#8A8177]"
                  aria-hidden="true"
                />
                <input
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setBrandPage(0);
                  }}
                  placeholder="جست‌وجوی هنرمند یا آتلیه"
                  className="w-full rounded-full border border-[#E2DBD0] bg-white py-3 pl-4 pr-11 text-sm text-[#1C1B18] placeholder:text-[#8A8177] outline-none focus:border-[#2B2623]"
                />
              </label>
            </div>

            {loading ? (
              <p className="mt-7 rounded-2xl border border-[#E2DBD0] bg-white p-6 text-sm text-[#6E675F]" role="status">
                در حال دریافت فهرست هنرمندان...
              </p>
            ) : brands.length === 0 ? (
              <p
                className="mt-7 rounded-2xl border border-dashed border-[#D6CEC1] bg-white p-6 text-sm leading-7 text-[#6E675F]"
                role="status"
              >
                هنرمند یا نگارخانه‌ای با این نام پیدا نشد.
              </p>
            ) : (
              <div
                onMouseEnter={() => setBrandsInteracting(true)}
                onMouseLeave={() => setBrandsInteracting(false)}
                onFocus={() => setBrandsInteracting(true)}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setBrandsInteracting(false);
                }}
                onTouchStart={(event) => {
                  const touch = event.touches[0];
                  touchStart.current = { x: touch.clientX, y: touch.clientY };
                  setBrandsPaused(true);
                }}
                onTouchEnd={(event) => {
                  const touch = event.changedTouches[0];
                  if (
                    touchStart.current &&
                    Math.abs(touch.clientX - touchStart.current.x) > 50 &&
                    Math.abs(touch.clientX - touchStart.current.x) >
                      Math.abs(touch.clientY - touchStart.current.y)
                  ) {
                    setBrandPage(
                      (currentBrandPage + (touch.clientX > touchStart.current.x ? 1 : -1) + brandPages) %
                        brandPages
                    );
                  }
                  touchStart.current = null;
                }}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`${currentBrandPage}-${brandsPerPage}`}
                    initial={{ opacity: 0, x: reducedMotion ? 0 : -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: reducedMotion ? 0 : 12 }}
                    transition={{ duration: reducedMotion ? 0 : 0.2 }}
                    className="mt-7 flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory touch-pan-x no-scrollbar sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:pb-0 lg:grid-cols-4"
                  >
                    {brands
                      .slice(currentBrandPage * brandsPerPage, currentBrandPage * brandsPerPage + brandsPerPage)
                      .map((brand) => {
                        const sources = images.seller(brand.uid, brand.displayName);
                        return (
                          <button
                            type="button"
                            key={brand.uid}
                            onClick={() => onSelectBrand(brand.displayName)}
                            className="group w-[205px] shrink-0 snap-start sm:w-auto sm:shrink overflow-hidden rounded-[22px] border border-[#E2DBD0] bg-white text-right transition hover:-translate-y-1 hover:border-[#9C7A54] hover:shadow-lg cursor-pointer"
                          >
                            <span className="relative flex h-32 items-center justify-center overflow-hidden bg-[#EFEAE0] sm:h-44">
                              <PreviewImage sources={sources} fallback="store" label={brand.displayName} />
                            </span>
                            <span className="flex items-center gap-2.5 sm:gap-3 p-3 sm:p-4">
                              <span className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#FAF8F4] border border-[#E2DBD0]">
                                {brand.companyLogo ? (
                                  <img
                                    src={brand.companyLogo}
                                    alt=""
                                    loading="lazy"
                                    decoding="async"
                                    referrerPolicy="no-referrer"
                                    onError={(event) => {
                                      logImageError(brand.companyLogo || '', 'logo', brand.displayName);
                                      event.currentTarget.style.visibility = 'hidden';
                                    }}
                                    className="h-full w-full object-contain p-1"
                                  />
                                ) : (
                                  <Store size={18} className="text-[#9C7A54]" aria-hidden="true" />
                                )}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-xs sm:text-sm font-black text-[#1C1B18]">
                                  {brand.displayName}
                                </span>
                                <span className="mt-0.5 sm:mt-1 block truncate text-[11px] sm:text-xs text-[#6E675F]">
                                  {brand.companySlogan || 'مشاهده آتلیه و آثار'}
                                </span>
                              </span>
                              <ArrowLeft size={15} className="shrink-0 text-[#8A8177]" aria-hidden="true" />
                            </span>
                          </button>
                        );
                      })}
                  </motion.div>
                </AnimatePresence>

                <div className="mt-5 space-y-3">
                  {brandPages > 1 && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-[#6E675F] tabular-nums" aria-live="polite">
                        صفحه {(currentBrandPage + 1).toLocaleString('fa-IR')} از{' '}
                        {brandPages.toLocaleString('fa-IR')}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setBrandsPaused((value) => !value)}
                          aria-label={brandsPaused ? 'پخش خودکار هنرمندان' : 'توقف چرخش هنرمندان'}
                          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#D6CEC1] bg-white text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
                        >
                          {brandsPaused ? <Play size={15} /> : <Pause size={15} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBrandsPaused(true);
                            setBrandPage((currentBrandPage - 1 + brandPages) % brandPages);
                          }}
                          aria-label="صفحه قبلی هنرمندان"
                          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#D6CEC1] bg-white text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
                        >
                          <ChevronRight size={18} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBrandsPaused(true);
                            setBrandPage((currentBrandPage + 1) % brandPages);
                          }}
                          aria-label="صفحه بعدی هنرمندان"
                          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#D6CEC1] bg-white text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
                        >
                          <ChevronLeft size={18} />
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAllStoresModal(true)}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#2B2623] bg-white px-6 py-2 text-xs font-black text-[#2B2623] shadow-xs hover:bg-[#2B2623] hover:text-[#F7F4EE] transition cursor-pointer"
                    >
                      <Store size={15} />
                      <span>
                        مشاهده همه هنرمندان و نگارخانه‌ها ({allActiveBrands.length.toLocaleString('fa-IR')})
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* 2.5 DEDICATED SCALABLE 3D SCULPTURES & AR PAVILION (NO AUTO WEBGL LOAD) */}
        <SculptureShowcaseSection
          id="ar-showcase"
          artworks={visibleProducts}
          categories={categories}
          variant="gateway"
          onPreview={onOpenProduct}
          onProduct={onOpenProduct}
          onOpenQr={(p) => setQrProduct(p)}
          onViewAllHall={() => onSelectCategory('sculpture')}
        />

        {/* 3. FEATURED / TOP 2D ARTWORKS GRID */}
        <section id="best-products" className="scroll-mt-24 pt-16 sm:pt-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold text-[#9C7A54]">از آتلیه هنرمندان</span>
              <h2 className="mt-3 text-2xl font-black sm:text-3xl text-[#1C1B18]">آثار برگزیده گالری</h2>
              <p className="mt-2 text-sm leading-7 text-[#6E675F]">
                منتخب تابلوها و آثار دیواری و کفی برای بررسی شناسنامه و پیش‌نمایش در فضای واقعی.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="فیلتر آثار برگزیده">
              <button
                type="button"
                aria-pressed={bestBaseTypeFilter === 'all'}
                onClick={() => setBestBaseTypeFilter('all')}
                className={`min-h-9 rounded-lg border px-3.5 text-xs font-bold transition cursor-pointer ${
                  bestBaseTypeFilter === 'all'
                    ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE]'
                    : 'border-[#D6CEC1] bg-white text-[#2B2623] hover:border-[#9C7A54]'
                }`}
              >
                همه
              </button>
              {availableBestBaseTypes.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={bestBaseTypeFilter === t.id}
                  onClick={() => setBestBaseTypeFilter((prev) => (prev === t.id ? 'all' : t.id))}
                  className={`min-h-9 rounded-lg border px-3.5 text-xs font-bold transition cursor-pointer ${
                    bestBaseTypeFilter === t.id
                      ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE]'
                      : 'border-[#D6CEC1] bg-white text-[#2B2623] hover:border-[#9C7A54]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
              <a
                href="#ar-showcase"
                className="inline-flex min-h-9 items-center gap-1 px-2 text-xs font-bold text-[#7D5F3E] hover:text-[#1C1B18] underline underline-offset-4"
              >
                <Box size={13} aria-hidden="true" />
                <span>بخش مجسمه‌های ۳بعدی</span>
              </a>
            </div>
          </div>

          {displayedHomepageProducts.length > 0 ? (
            <div className="mt-7 space-y-5">
              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {displayedHomepageProducts.map((product) => {
                  const disc = resolveEffectiveDiscount(product, storeCollections);
                  const rules = resolveProductOrderingRules(product, categories);
                  const hasPrice =
                    product.price != null && Number.isFinite(Number(product.price)) && Number(product.price) > 0;
                  const description = resolveProductDescription(product, 'fa');
                  return (
                    <button
                      type="button"
                      key={product.id}
                      onClick={() => onOpenProduct(product)}
                      className="group relative overflow-hidden rounded-[22px] border border-[#E2DBD0] bg-white text-right transition hover:-translate-y-1 hover:border-[#9C7A54] hover:shadow-lg cursor-pointer flex flex-col"
                    >
                      {!rules.priceInquiryOnly && disc.hasDiscount && (
                        <span className="absolute start-2.5 top-2.5 z-10 rounded-lg bg-[#9E3333] px-2 py-0.5 text-[10px] font-black text-white shadow-sm tabular-nums">
                          {disc.discountPercent.toLocaleString('fa-IR')}٪ امتیاز ویژه
                        </span>
                      )}
                      <span className="relative flex aspect-square w-full items-center justify-center overflow-hidden bg-[#EFEAE0]">
                        <PreviewImage sources={[product.imageUrl]} fallback="category" label={product.titleFa} />
                      </span>
                      <span className="flex flex-1 flex-col p-3.5 sm:p-4 w-full">
                        <span className="block truncate text-[11px] font-medium text-[#6E675F]">
                          {product.sellerName || 'آتلیه همکار dotVisionX'}
                        </span>
                        <span className="mt-1 block truncate text-xs sm:text-sm font-black text-[#1C1B18]">
                          {product.titleFa}
                        </span>
                        {description && (
                          <span className="mt-1.5 block line-clamp-2 text-[11px] leading-5 text-[#6E675F]">
                            {description}
                          </span>
                        )}
                        <span className="mt-auto pt-2 block">
                          {rules.priceInquiryOnly || !hasPrice ? (
                            <span className="inline-block rounded-lg border border-[#D6CEC1] bg-[#FAF1E2] px-2 py-0.5 text-[11px] font-bold text-[#A66E24]">
                              استعلام ارزش اثر
                            </span>
                          ) : disc.hasDiscount && disc.finalPrice != null ? (
                            <span className="block text-xs font-black text-[#9E3333] tabular-nums">
                              {disc.finalPrice.toLocaleString('fa-IR')} تومان
                            </span>
                          ) : (
                            <span className="block text-xs font-bold text-[#2B2623] tabular-nums">
                              {Number(product.price).toLocaleString('fa-IR')} تومان
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={onOpenBestProducts}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#2B2623] bg-white px-6 py-2 text-xs font-black text-[#2B2623] shadow-xs hover:bg-[#2B2623] hover:text-[#F7F4EE] transition cursor-pointer"
                >
                  <span>مشاهده همه آثار برگزیده</span>
                  <ArrowLeft size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-5 text-sm text-[#6E675F]">
              {loading ? 'در حال دریافت آثار…' : 'اثری مطابق فیلتر انتخاب‌شده یافت نشد.'}
            </p>
          )}
        </section>
      </div>

      {/* Modal: View All Categories / Wings */}
      {showAllCategoriesModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setShowAllCategoriesModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="همه بخش‌های گالری"
        >
          <div
            className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-[26px] border border-[#E2DBD0] bg-[#F7F4EE] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DBD0] bg-white px-5 py-4">
              <div>
                <h3 className="text-base font-black text-[#1C1B18]">تمام بخش‌ها و تالارهای گالری</h3>
                <p className="mt-0.5 text-xs text-[#6E675F] tabular-nums">
                  {modalFilteredCategories.length.toLocaleString('fa-IR')} از{' '}
                  {sortedAlphabeticalCategories.length.toLocaleString('fa-IR')} بخش (مرتب‌سازی الفبایی)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search
                    size={15}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#8A8177]"
                  />
                  <input
                    value={allCategoriesSearch}
                    onChange={(e) => setAllCategoriesSearch(e.target.value)}
                    placeholder="جستجوی بخش، اثر یا هشتگ..."
                    className="h-10 w-44 sm:w-60 rounded-full border border-[#E2DBD0] bg-[#FAF8F4] pr-9 pl-3 text-xs outline-none focus:border-[#2B2623]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllCategoriesModal(false)}
                  aria-label="بستن"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E2DBD0] bg-[#FAF8F4] text-[#2B2623] hover:bg-[#EFEAE0] cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {modalFilteredCategories.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#6E675F]">
                بخشی یا اثری مطابق عبارت جستجو پیدا نشد.
              </div>
            ) : (
              <div className="grid grid-cols-2 auto-rows-max gap-3 overflow-y-auto flex-1 min-h-0 content-start p-4 sm:p-5 sm:grid-cols-3">
                {modalFilteredCategories.map((cat) => {
                  const sources = images.category(cat.slug);
                  const fallbackDesc = BASE_TYPE_LABELS.find((b) => b.id === cat.baseType)?.fa || '';
                  const desc = cat.descriptionFa || fallbackDesc;
                  const title = cat.nameFa || cat.nameEn || cat.slug;
                  return (
                    <button
                      type="button"
                      key={cat.slug}
                      onClick={() => {
                        setShowAllCategoriesModal(false);
                        onSelectCategory(cat.slug);
                      }}
                      className="group flex w-full flex-col overflow-hidden rounded-2xl border border-[#E2DBD0] bg-white text-right transition hover:border-[#9C7A54] hover:shadow-md cursor-pointer"
                    >
                      <span className="block h-24 sm:h-28 w-full shrink-0 overflow-hidden bg-[#EFEAE0]">
                        <span className="flex h-full w-full items-center justify-center">
                          <PreviewImage sources={sources} fallback="category" label={title} />
                        </span>
                      </span>
                      <span className="block w-full shrink-0 px-3 py-2.5 sm:px-3.5 sm:py-3 bg-white">
                        <span className="block text-xs sm:text-sm font-black leading-snug text-[#1C1B18]">{title}</span>
                        {desc && (
                          <span className="mt-1 block text-[11px] leading-4 text-[#6E675F] line-clamp-2">{desc}</span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: View All Artists & Ateliers */}
      {showAllStoresModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setShowAllStoresModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="همه هنرمندان و نگارخانه‌ها"
        >
          <div
            className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-[26px] border border-[#E2DBD0] bg-[#F7F4EE] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-b border-[#E2DBD0] bg-white px-5 py-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-[#1C1B18]">تمام هنرمندان و نگارخانه‌های همکار</h3>
                  <p className="mt-0.5 text-xs text-[#6E675F] tabular-nums">
                    {modalFilteredBrands.length.toLocaleString('fa-IR')} از{' '}
                    {allActiveBrands.length.toLocaleString('fa-IR')} آتلیه فعال
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search
                      size={15}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#8A8177]"
                    />
                    <input
                      value={allStoresSearch}
                      onChange={(e) => setAllStoresSearch(e.target.value)}
                      placeholder="جستجوی هنرمند، اثر، بخش یا هشتگ..."
                      className="h-10 w-48 sm:w-64 rounded-full border border-[#E2DBD0] bg-[#FAF8F4] pr-9 pl-3 text-xs outline-none focus:border-[#2B2623]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAllStoresModal(false)}
                    aria-label="بستن"
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E2DBD0] bg-[#FAF8F4] text-[#2B2623] hover:bg-[#EFEAE0] cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Category Filter Strip inside View All Artists */}
              {sortedAlphabeticalCategories.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                  <button
                    type="button"
                    onClick={() => setSelectedModalStoreCat(null)}
                    className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                      !selectedModalStoreCat
                        ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE]'
                        : 'border-[#E2DBD0] bg-[#FAF8F4] text-[#6E675F] hover:border-[#9C7A54]'
                    }`}
                  >
                    همه بخش‌ها
                  </button>
                  {sortedAlphabeticalCategories.map((cat) => {
                    const active = selectedModalStoreCat === cat.slug;
                    return (
                      <button
                        type="button"
                        key={cat.slug}
                        onClick={() => setSelectedModalStoreCat(active ? null : cat.slug)}
                        className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                          active
                            ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE]'
                            : 'border-[#E2DBD0] bg-[#FAF8F4] text-[#6E675F] hover:border-[#9C7A54]'
                        }`}
                      >
                        {cat.nameFa}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {modalFilteredBrands.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#6E675F]">
                هنرمند یا نگارخانه‌ای با این مشخصات یافت نشد.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 overflow-y-auto p-5 sm:grid-cols-3 lg:grid-cols-4">
                {modalFilteredBrands.map((brand) => {
                  return (
                    <button
                      type="button"
                      key={brand.uid}
                      onClick={() => {
                        setShowAllStoresModal(false);
                        onSelectBrand(brand.displayName);
                      }}
                      className="group overflow-hidden rounded-2xl border border-[#E2DBD0] bg-white text-center transition hover:border-[#9C7A54] hover:shadow-md cursor-pointer flex flex-col"
                    >
                      <span className="flex h-28 w-full items-center justify-center overflow-hidden border-b border-[#E2DBD0] bg-[#FAF8F4] p-3">
                        {brand.companyLogo ? (
                          <img
                            src={brand.companyLogo}
                            alt={brand.displayName}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-contain transition duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EFEAE0] text-[#9C7A54]">
                            <Store size={26} strokeWidth={1.5} />
                          </div>
                        )}
                      </span>
                      <span className="block p-3 text-right w-full">
                        <span className="block truncate text-xs font-black text-[#1C1B18]">
                          {brand.displayName}
                        </span>
                        <span className="mt-0.5 block truncate text-[10px] text-[#6E675F]">
                          {brand.companySlogan || 'مشاهده آتلیه و آثار'}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <footer className="border-t border-[#E2DBD0] px-5 py-7 pb-28 text-xs leading-7 text-[#6E675F]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 sm:flex-row sm:px-8 lg:px-12">
          <p className="text-center sm:text-right">
            <Building2 size={15} className="ml-2 inline text-[#9C7A54]" aria-hidden="true" />
            گالری هنر dotVisionX بستری برای کشف آثار اصیل و آشنایی با هنرمندان است.
          </p>
          <nav aria-label="صفحات اطلاعاتی" className="flex flex-wrap items-center justify-center gap-5 font-bold text-[#2B2623]">
            <a href="/dotgallery/artists" onClick={(e) => handleLinkClick('/dotgallery/artists', e)} className="hover:text-[#9C7A54]">
              هنرمندان گالری
            </a>
            <a href="/about" onClick={(e) => handleLinkClick('/about', e)} className="hover:text-[#9C7A54]">
              درباره گالری
            </a>
            <a href="/contact" onClick={(e) => handleLinkClick('/contact', e)} className="hover:text-[#9C7A54]">
              تماس با ما
            </a>
            <a href="/blog" onClick={(e) => handleLinkClick('/blog', e)} className="hover:text-[#9C7A54]">
              مجله و یادداشت‌ها
            </a>
            <a href="/terms" onClick={(e) => handleLinkClick('/terms', e)} className="hover:text-[#9C7A54]">
              قوانین و مقررات
            </a>
            <a href="/privacy" onClick={(e) => handleLinkClick('/privacy', e)} className="hover:text-[#9C7A54]">
              حریم خصوصی
            </a>
            <a href="/return-policy" onClick={(e) => handleLinkClick('/return-policy', e)} className="hover:text-[#9C7A54]">
              شرایط مرجوعی
            </a>
          </nav>
        </div>
      </footer>
      <ARQrModal
        isOpen={Boolean(qrProduct)}
        onClose={() => setQrProduct(null)}
        title={qrProduct?.titleFa || ''}
        sellerName={qrProduct?.sellerName}
        imageUrl={qrProduct?.imageUrl}
        qrUrl={
          qrProduct
            ? buildArtworkQrUrl(
                typeof window !== 'undefined' ? window.location.origin : 'https://dotvisionx.com',
                productPath(qrProduct, allUserProfiles, allProducts),
                true
              )
            : ''
        }
        language="fa"
        onOpenDirectAR={qrProduct ? () => onOpenProduct(qrProduct) : undefined}
      />
    </main>
  );
}
