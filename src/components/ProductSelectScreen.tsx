import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  ChevronLeft,
  Heart,
} from 'lucide-react';
import { Category, Language, FlooringMaterial } from '../types';
import { ProductItem } from '../types/database';
import { useAuth } from '../contexts/AuthContext';
import MarketplaceCatalog from './MarketplaceCatalog';
import { RUG_MATERIALS, TABLO_RUG_MATERIALS, SCULPTURE_MATERIALS } from '../data';
import { resolveCategoryDef, resolveBaseType, doesProductMatchCategory } from '../utils/productCategories';
import { isProductPubliclyVisible } from '../utils/productVisibility';
import TopHeaderTools from './TopHeaderTools';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import { sanitizeLegacyRemovedModelUrl } from '../utils/sculptureHelpers';

interface ProductSelectScreenProps {
  category: Category;
  onBack: () => void;
  onSelectCategory?: (category: Category) => void;
  onLaunchSim: (productId: string, width: number, height: number, expoId?: string) => void;
  onOpenProductModal?: (product: any) => void;
  onOpenDirectAR?: (product: ProductItem) => void;
  onOpenAccount: () => void;
  onOpenCart?: () => void;
  language: Language;
  theme: 'light' | 'dark';
  selection?: { products: ProductItem[]; onToggle: (product: ProductItem) => void; onFinish: () => void };
}

interface SmartExhibition {
  id: string;
  nameFa: string;
  nameEn: string;
  descriptionFa: string;
  descriptionEn: string;
  coverUrl: string;
  glbUrl: string;
  usdzUrl: string;
  includedRugs: string[];
}

const DEFAULT_EXHIBITIONS: SmartExhibition[] = [
  {
    id: 'expo_golden',
    nameFa: 'تالار نمایشگاه طلایی',
    nameEn: 'Golden Exhibition Hall',
    descriptionFa: 'تالار نمایشگاه مجلل با جلوه سه‌بعدی و مشاهده زنده آثار هنری و قالی‌های اصیل در محیط.',
    descriptionEn: 'Curated Golden Exhibition showcasing exquisite artworks and rugs in high-fidelity 3D and live space view.',
    coverUrl: 'https://images.unsplash.com/photo-1600121848594-d8644e57abab?auto=format&fit=crop&w=600&q=80',
    glbUrl: '',
    usdzUrl: '',
    includedRugs: [],
  },
];

const EXHIBITIONS_PER_PAGE = 9;

export default function ProductSelectScreen({
  category,
  onBack,
  onSelectCategory,
  onLaunchSim,
  onOpenProductModal,
  onOpenDirectAR,
  onOpenAccount,
  onOpenCart,
  language,
  theme,
  selection,
}: ProductSelectScreenProps) {
  const isFa = language === 'fa';
  const isLight = theme === 'light';
  const isHeaderVisible = useScrollHeaderVisible(category);

  const {
    products,
    allProducts,
    brandFilter,
    allUserProfiles,
    clearBrandFilter,
    selectBrand,
    favorites,
    toggleFavorite,
    categories,
  } = useAuth();

  const [currentPage, setCurrentPage] = useState<number>(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [category, brandFilter]);

  const exhibitions = useMemo<SmartExhibition[]>(() => {
    let list = DEFAULT_EXHIBITIONS;
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('npv_smart_exhibitions');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            list = parsed.map((expo: SmartExhibition) => ({
              ...expo,
              glbUrl: sanitizeLegacyRemovedModelUrl(expo.glbUrl) || '',
              usdzUrl: sanitizeLegacyRemovedModelUrl(expo.usdzUrl) || '',
            }));
          }
        } catch {
          // parse error fallback
        }
      }
    }

    let brandProducts = products;
    if (brandFilter) {
      const normFilter = brandFilter.toLowerCase().trim().replace(/[\s_-]+/g, '');
      const matched = products.filter((p) => {
        const sFa = (p.sellerName || (p as any).seller_name || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
        const sEn = (p.sellerNameEn || (p as any).seller_name_en || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
        return (
          (sFa && (sFa.includes(normFilter) || normFilter.includes(sFa))) ||
          (sEn && (sEn.includes(normFilter) || normFilter.includes(sEn)))
        );
      });
      if (matched.length > 0) brandProducts = matched;
    }

    const firstProductImage = brandProducts.find((p) => p.imageUrl && p.imageUrl.trim().length > 0)?.imageUrl;
    if (firstProductImage) {
      return list.map((expo) => ({
        ...expo,
        coverUrl: firstProductImage,
      }));
    }

    return list;
  }, [products, brandFilter]);

  const fallbackCatalogProducts = useMemo<ProductItem[]>(() => {
    if (String(category) === 'rug-expo') return [];

    const suspendedIds = new Set<string>(
      (allUserProfiles || [])
        .filter((profile) => profile.role === 'seller' && profile.isSuspended)
        .map((profile) => String(profile.uid))
    );
    const rawList = ((allProducts && allProducts.length > 0) ? allProducts : products).filter((p) =>
      isProductPubliclyVisible(p, suspendedIds)
    );
    const matched = rawList.filter((p) => doesProductMatchCategory(p, String(category), categories));
    if (matched.length > 0) return matched;

    const baseType = resolveBaseType(String(category), categories);
    const fallbackMap: Record<string, FlooringMaterial[]> = {
      rug: RUG_MATERIALS,
      'table-rug': TABLO_RUG_MATERIALS,
      sculpture: SCULPTURE_MATERIALS,
    };
    const fallbacks = fallbackMap[baseType] || [];
    return fallbacks.map((f) => ({
      id: f.id,
      sellerId: 'system-preset',
      sellerName: (f as any).sellerName || 'dotVisionX Prime',
      titleFa: f.nameFa,
      titleEn: f.nameEn,
      descriptionFa: f.descriptionFa,
      descriptionEn: f.descriptionEn,
      imageUrl: f.imageUrl || '',
      glbFileUrl: (f as any).glbFileUrl,
      glbFileSizeBytes: (f as any).glbFileSizeBytes,
      category: baseType,
      categorySlug: String(category),
      tags: [isFa ? '#لوکس' : '#Luxury', isFa ? '#بافت_اصیل' : '#Authentic'],
      color: f.baseColor,
      material: f.type,
      createdAt: Date.now(),
    }));
  }, [category, products, allProducts, allUserProfiles, isFa, categories]);

  const isCatalogCategory =
    !['rug-expo', 'final-selection-test', 'premade-decor', 'cart'].includes(String(category)) &&
    Boolean(resolveCategoryDef(String(category), categories));

  if (onOpenProductModal && (isCatalogCategory || String(category) !== 'rug-expo')) {
    const publicList = products && products.length > 0 ? products : allProducts.filter((p) => isProductPubliclyVisible(p));
    return (
      <MarketplaceCatalog
        category={category}
        language={language}
        products={publicList.length ? publicList : fallbackCatalogProducts}
        onBack={onBack}
        onSelectCategory={onSelectCategory}
        onOpenProduct={onOpenProductModal}
        onOpenDirectAR={onOpenDirectAR}
        onOpenAccount={onOpenAccount}
        onOpenCart={onOpenCart}
        selection={selection}
      />
    );
  }

  const totalPages = Math.ceil(exhibitions.length / EXHIBITIONS_PER_PAGE) || 1;
  const paginatedExhibitions = exhibitions.slice(
    (currentPage - 1) * EXHIBITIONS_PER_PAGE,
    currentPage * EXHIBITIONS_PER_PAGE
  );

  return (
    <div
      dir={isFa ? 'rtl' : 'ltr'}
      className={`min-h-[100dvh] ${isLight ? 'bg-[#F7F4EE] text-[#1C1B18]' : 'bg-[#141210] text-[#F7F4EE]'}`}
    >
      <header
        className={`sticky top-0 z-30 border-b px-4 py-3 backdrop-blur ${getScrollHeaderClass(isHeaderVisible)} ${
          isLight ? 'border-[#E2DBD0] bg-[#F7F4EE]/95' : 'border-[#2B2623] bg-[#141210]/95'
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-current/20 px-3 sm:px-4 text-xs font-bold cursor-pointer"
          >
            {isFa ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
            <span className="hidden sm:inline">{isFa ? 'بازگشت به گالری' : 'Back to gallery'}</span>
            <span className="sm:hidden">{isFa ? 'بازگشت' : 'Back'}</span>
          </button>
          <TopHeaderTools language={language} variant={isLight ? 'light' : 'dark'} onOpenCart={onOpenCart} />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
        <div className={`rounded-[28px] p-6 sm:p-9 border ${isLight ? 'bg-[#EFEAE0] border-[#E2DBD0]' : 'bg-[#181614] border-[#2B2623]'}`}>
          <p className="text-xs font-bold text-[#9C7A54]">
            {isFa ? 'استودیو نمایش آثار و فرش‌های هنری' : 'GALLERY EXHIBITION STUDIO'}
          </p>
          <h1 className="mt-3 text-2xl font-black sm:text-3xl">
            {isFa ? 'تالارهای نمایشگاه سه‌بعدی' : '3D Exhibition Halls'}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 opacity-80">
            {isFa
              ? 'یک نمایشگاه انتخاب کنید و مجموعه آثار را به‌صورت سه‌بعدی در فضا مشاهده کنید.'
              : 'Choose an exhibition to explore its curated collection in 3D.'}
          </p>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-black">{isFa ? 'نمایشگاه‌های در دسترس' : 'Available exhibitions'}</h2>
          <div className="flex items-center gap-3">
            <span className="text-xs opacity-70">
              {isFa ? `${exhibitions.length} نمایشگاه` : `${exhibitions.length} exhibitions`}
            </span>
            <select
              aria-label={isFa ? 'انتخاب نگارخانه' : 'Select gallery'}
              value={brandFilter || ''}
              onChange={(event) => (event.target.value ? selectBrand(event.target.value) : clearBrandFilter())}
              className={`min-h-11 max-w-44 rounded-xl border px-3 text-xs ${
                isLight ? 'border-[#E2DBD0] bg-white text-[#1C1B18]' : 'border-[#2B2623] bg-[#181614] text-[#F7F4EE]'
              }`}
            >
              <option value="">{isFa ? 'همه نگارخانه‌ها' : 'All galleries'}</option>
              {allUserProfiles
                ?.filter((profile) => profile.role === 'seller' || profile.companyLogo)
                .map((profile) => (
                  <option key={profile.uid} value={profile.displayName}>
                    {profile.displayName}
                  </option>
                ))}
            </select>
          </div>
        </div>

        {brandFilter && (
          <div className="mt-4 flex items-center gap-3 text-xs">
            <span>{isFa ? `نگارخانه: ${brandFilter}` : `Gallery: ${brandFilter}`}</span>
            <button type="button" onClick={clearBrandFilter} className="min-h-11 underline text-[#9C7A54] cursor-pointer">
              {isFa ? 'حذف فیلتر' : 'Clear filter'}
            </button>
          </div>
        )}

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {paginatedExhibitions.map((expo) => (
            <article
              key={expo.id}
              className={`overflow-hidden rounded-[24px] border ${
                isLight ? 'border-[#E2DBD0] bg-white' : 'border-[#2B2623] bg-[#181614]'
              }`}
            >
              <div className="relative aspect-[16/10] overflow-hidden bg-[#EFEAE0]">
                <img
                  src={expo.coverUrl}
                  alt={isFa ? expo.nameFa : expo.nameEn}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => toggleFavorite(expo.id)}
                  aria-label={isFa ? 'تغییر وضعیت علاقه‌مندی' : 'Toggle favorite'}
                  aria-pressed={favorites.includes(expo.id)}
                  className="absolute left-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white cursor-pointer"
                >
                  <Heart size={18} className={favorites.includes(expo.id) ? 'fill-[#9E3333] text-[#9E3333]' : ''} />
                </button>
              </div>
              <div className="p-5">
                <h3 className="font-black">{isFa ? expo.nameFa : expo.nameEn}</h3>
                <p className="mt-2 min-h-12 text-xs leading-6 opacity-75">
                  {isFa ? expo.descriptionFa : expo.descriptionEn}
                </p>
                <button
                  type="button"
                  onClick={() => onLaunchSim(expo.id, 150, 220, expo.id)}
                  className="mt-5 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#2B2623] px-4 text-sm font-bold text-[#F7F4EE] hover:bg-[#171412] transition cursor-pointer"
                >
                  {isFa ? 'ورود به نمایشگاه' : 'Enter exhibition'}{' '}
                  {isFa ? <ArrowLeft size={16} /> : <ChevronRight size={16} />}
                </button>
              </div>
            </article>
          ))}
        </div>

        {exhibitions.length === 0 && (
          <p className="mt-8 text-sm opacity-70">
            {isFa ? 'در حال حاضر نمایشگاهی موجود نیست.' : 'No exhibitions are currently available.'}
          </p>
        )}

        {totalPages > 1 && (
          <nav aria-label={isFa ? 'صفحات نمایشگاه‌ها' : 'Exhibition pages'} className="mt-7 flex items-center justify-center gap-4">
            <button
              type="button"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((page) => page - 1)}
              className="min-h-11 rounded-xl border border-current/20 px-4 text-xs disabled:opacity-40 cursor-pointer"
            >
              {isFa ? 'قبلی' : 'Previous'}
            </button>
            <span className="text-xs">
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((page) => page + 1)}
              className="min-h-11 rounded-xl border border-current/20 px-4 text-xs disabled:opacity-40 cursor-pointer"
            >
              {isFa ? 'بعدی' : 'Next'}
            </button>
          </nav>
        )}
      </main>
    </div>
  );
}
