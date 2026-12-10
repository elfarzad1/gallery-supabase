import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  ImageOff,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import type { CategoryDefinition, ProductItem } from '../../types/database';
import {
  ArtworkSortMode,
  resolveProductDescription,
  selectSculptureAnd3DArtworks,
} from '../../utils/galleryFilters';
import { getEffectiveProductCategorySlug } from '../../utils/productCategories';
import { formatGlbSizeMb } from '../../utils/storageUploader';
import { INPUT_LIMITS, sanitizeSearchQuery } from '../../utils/inputSanitizer';

interface SculptureShowcaseSectionProps {
  id?: string;
  language?: Language;
  artworks: ProductItem[];
  categories: CategoryDefinition[];
  variant?: 'gallery' | 'gateway';
  initialBatchSize?: number;
  onPreview: (product: ProductItem) => void;
  onProduct: (product: ProductItem) => void;
  onViewAllHall: () => void;
}

const DEFAULT_BATCH_SIZE = 8;

export default function SculptureShowcaseSection({
  id = 'sculptures-ar',
  language = 'fa',
  artworks,
  categories,
  variant = 'gallery',
  initialBatchSize = DEFAULT_BATCH_SIZE,
  onPreview,
  onProduct,
  onViewAllHall,
}: SculptureShowcaseSectionProps) {
  const isFa = language !== 'en';
  const [query, setQuery] = useState('');
  const [selectedSellerId, setSelectedSellerId] = useState<string>('all');
  const [selectedSubCat, setSelectedSubCat] = useState<string>('all');
  const [sortMode, setSortMode] = useState<ArtworkSortMode>('newest');
  const [visibleCount, setVisibleCount] = useState<number>(initialBatchSize);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const allSculptures = useMemo(
    () => selectSculptureAnd3DArtworks(artworks, categories),
    [artworks, categories]
  );

  // Build available sub-categories & sculptors for scalable filtering
  const availableSubCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of allSculptures) {
      const slug = getEffectiveProductCategorySlug(item, categories);
      counts.set(slug, (counts.get(slug) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([slug, count]) => {
        const def = categories.find((c) => c.slug === slug);
        return {
          slug,
          label: isFa ? def?.nameFa || slug : def?.nameEn || def?.nameFa || slug,
          count,
        };
      })
      .sort((a, b) => b.count - a.count);
  }, [allSculptures, categories, isFa]);

  const availableSculptors = useMemo(() => {
    const map = new Map<string, { sellerId: string; name: string; count: number }>();
    for (const item of allSculptures) {
      if (!item.sellerId || !item.sellerName) continue;
      const existing = map.get(item.sellerId);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(item.sellerId, {
          sellerId: item.sellerId,
          name: isFa ? item.sellerName : item.sellerNameEn || item.sellerName,
          count: 1,
        });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [allSculptures, isFa]);

  const filteredSculptures = useMemo(
    () =>
      selectSculptureAnd3DArtworks(artworks, categories, {
        query,
        sellerId: selectedSellerId !== 'all' ? selectedSellerId : undefined,
        categorySlug: selectedSubCat !== 'all' ? selectedSubCat : undefined,
        sort: sortMode,
      }),
    [artworks, categories, query, selectedSellerId, selectedSubCat, sortMode]
  );

  if (allSculptures.length === 0) return null;

  const visibleItems = filteredSculptures.slice(0, visibleCount);
  const remainingCount = Math.max(0, filteredSculptures.length - visibleItems.length);
  const hasActiveFilter =
    Boolean(query.trim()) ||
    selectedSellerId !== 'all' ||
    selectedSubCat !== 'all';

  const resetFilters = () => {
    setQuery('');
    setSelectedSellerId('all');
    setSelectedSubCat('all');
    setVisibleCount(initialBatchSize);
  };

  const isGateway = variant === 'gateway';
  const liveCtaLabel = isFa ? 'مشاهده زنده در محیط' : 'Live View in Space';

  return (
    <section
      id={id}
      aria-label={isFa ? 'تالار مجسمه‌ها و آثار سه‌بعدی' : '3D Sculptures Pavilion'}
      className={
        isGateway
          ? 'scroll-mt-24 border-y border-[#E2DBD0] py-14 sm:py-18 mt-14 sm:mt-18'
          : 'mx-auto max-w-7xl border-b border-[#E2DBD0] px-5 py-14 sm:px-10 sm:py-20 scroll-mt-24'
      }
    >
      {/* Header Row */}
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p dir="ltr" className={`mb-2.5 text-[10px] font-bold tracking-[.2em] text-[#9C7A54] ${isFa ? 'text-right' : 'text-left'}`}>
            3D SCULPTURES PAVILION
          </p>
          <h2 className="text-2xl font-black text-[#1C1B18] sm:text-3xl">
            {isFa ? 'تالار مجسمه‌ها و آثار سه‌بعدی' : '3D Sculptures Pavilion'}
          </h2>
          <p className="mt-2.5 text-xs leading-6 text-[#6E675F] sm:text-sm sm:leading-7">
            {isFa
              ? 'تمامی مجسمه‌ها و آثار حجمی سه‌بعدی در این بخش مجزا قرار دارند؛ با زدن «مشاهده زنده در محیط» اثر را در فضای خود ببینید یا وارد صفحه محصول شوید.'
              : 'All sculptural and volumetric 3D artworks are showcased here; launch Live View in Space or open any artwork page.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <span className="text-xs font-bold text-[#6E675F] tabular-nums">
            {isFa
              ? `${allSculptures.length.toLocaleString('fa-IR')} اثر در تالار سه‌بعدی`
              : `${allSculptures.length} sculptures`}
          </span>
          <button
            type="button"
            onClick={onViewAllHall}
            className="inline-flex min-h-10 items-center gap-2 border-b border-[#9C7A54] pb-1.5 text-xs font-bold text-[#7D5F3E] hover:text-[#1C1B18] transition cursor-pointer"
          >
            <span>{isFa ? 'ورود به کاتالوگ کامل مجسمه‌ها' : 'Explore Full Sculpture Catalog'}</span>
            {isFa ? <ArrowLeft size={14} aria-hidden="true" /> : <ArrowRight size={14} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Search, Filter & Sort Toolbar for Large Sculpture Collections */}
      <div className="mb-7 space-y-3 rounded-2xl border border-[#E2DBD0] bg-white p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="npv-field-box flex flex-1 items-center gap-2 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3.5 py-2.5">
            <Search size={16} aria-hidden="true" className="text-[#8A8177] shrink-0" />
            <span className="sr-only">{isFa ? 'جست‌وجو در مجسمه‌ها و آثار سه‌بعدی' : 'Search 3D sculptures'}</span>
            <input
              type="text"
              maxLength={INPUT_LIMITS.search}
              value={query}
              onChange={(e) => {
                setQuery(sanitizeSearchQuery(e.target.value));
                setVisibleCount(initialBatchSize);
              }}
              placeholder={
                isFa
                  ? 'جست‌وجوی نام مجسمه، هنرمند، جنس یا توضیحات...'
                  : 'Search sculpture title, artist, medium...'
              }
              className="w-full bg-transparent text-xs sm:text-sm text-[#1C1B18] outline-none placeholder:text-[#8A8177]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={isFa ? 'پاک کردن جست‌وجوی مجسمه‌ها' : 'Clear sculpture search'}
                className="text-[#8A8177] hover:text-[#1C1B18] cursor-pointer"
              >
                <X size={15} />
              </button>
            )}
          </label>

          <div className="flex flex-wrap items-center gap-2 shrink-0">

            <label className="npv-field-box flex items-center gap-2 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 text-xs text-[#6E675F]">
              <SlidersHorizontal size={14} aria-hidden="true" />
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as ArtworkSortMode)}
                aria-label={isFa ? 'مرتب‌سازی مجسمه‌ها' : 'Sort sculptures'}
                className="min-h-10 bg-transparent text-xs font-bold text-[#1C1B18] outline-none cursor-pointer"
              >
                <option value="newest">{isFa ? 'جدیدترین مجسمه‌ها' : 'Newest'}</option>
                <option value="price-asc">{isFa ? 'ارزان‌ترین' : 'Price: Low to High'}</option>
                <option value="price-desc">{isFa ? 'گران‌ترین' : 'Price: High to Low'}</option>
                <option value="title">{isFa ? 'حروف الفبا' : 'Alphabetical'}</option>
              </select>
            </label>
          </div>
        </div>

        {(availableSubCategories.length > 1 || availableSculptors.length > 1) && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar border-t border-[#EFEAE0] pt-3" role="group" aria-label={isFa ? 'فیلتر تالار مجسمه‌ها' : 'Sculpture hall filters'}>
            <button
              type="button"
              aria-pressed={selectedSubCat === 'all' && selectedSellerId === 'all'}
              onClick={() => {
                setSelectedSubCat('all');
                setSelectedSellerId('all');
                setVisibleCount(initialBatchSize);
              }}
              className={`min-h-9 shrink-0 rounded-lg border px-3 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                selectedSubCat === 'all' && selectedSellerId === 'all'
                  ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE]'
                  : 'border-[#E2DBD0] bg-[#FAF8F4] text-[#6E675F] hover:text-[#1C1B18]'
              }`}
            >
              {isFa ? `همه (${allSculptures.length.toLocaleString('fa-IR')})` : `All (${allSculptures.length})`}
            </button>

            {availableSubCategories.length > 1 &&
              availableSubCategories.map((sub) => (
                <button
                  key={sub.slug}
                  type="button"
                  aria-pressed={selectedSubCat === sub.slug}
                  onClick={() => {
                    setSelectedSubCat((prev) => (prev === sub.slug ? 'all' : sub.slug));
                    setVisibleCount(initialBatchSize);
                  }}
                  className={`min-h-9 shrink-0 rounded-lg border px-3 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                    selectedSubCat === sub.slug
                      ? 'border-[#9C7A54] bg-[#9C7A54] text-[#F7F4EE]'
                      : 'border-[#E2DBD0] bg-white text-[#2B2623] hover:border-[#9C7A54]'
                  }`}
                >
                  {sub.label} ({sub.count.toLocaleString(isFa ? 'fa-IR' : 'en-US')})
                </button>
              ))}

            {availableSculptors.length > 1 &&
              availableSculptors.map((artist) => (
                <button
                  key={artist.sellerId}
                  type="button"
                  aria-pressed={selectedSellerId === artist.sellerId}
                  onClick={() => {
                    setSelectedSellerId((prev) => (prev === artist.sellerId ? 'all' : artist.sellerId));
                    setVisibleCount(initialBatchSize);
                  }}
                  className={`min-h-9 shrink-0 rounded-lg border px-3 text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                    selectedSellerId === artist.sellerId
                      ? 'border-[#2B2623] bg-[#EFE5D8] text-[#1C1B18]'
                      : 'border-[#E2DBD0] bg-white text-[#6E675F] hover:border-[#9C7A54]'
                  }`}
                >
                  {artist.name} ({artist.count.toLocaleString(isFa ? 'fa-IR' : 'en-US')})
                </button>
              ))}
          </div>
        )}
      </div>

      {/* Scalable Multi-Column Sculpture Grid (Zero WebGL auto-mount, Zero standalone QR buttons) */}
      {visibleItems.length > 0 ? (
        <>
          <div className="grid grid-cols-2 gap-3.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
            {visibleItems.map((product) => {
              const titleText = isFa ? product.titleFa : product.titleEn || product.titleFa;
              const description = resolveProductDescription(product, language);
              const imgFailed = Boolean(failedImages[product.id]);

              return (
                <article
                  key={product.id}
                  className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#E2DBD0] bg-white transition hover:border-[#9C7A54]"
                >
                  <button
                    type="button"
                    onClick={() => onProduct(product)}
                    aria-label={isFa ? `مشاهده شناسنامه ${titleText}` : `Inspect ${titleText}`}
                    className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-[#EFEAE0] p-4 cursor-pointer"
                  >
                    {product.imageUrl && !imgFailed ? (
                      <img
                        src={product.imageUrl}
                        alt={titleText}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [product.id]: true }))
                        }
                        className="max-h-full max-w-full object-contain transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-1.5 text-[#8A8177]">
                        <ImageOff size={28} strokeWidth={1.25} aria-hidden="true" />
                        <span className="text-[10px] font-bold">{isFa ? 'تصویر اثر' : 'Artwork'}</span>
                      </div>
                    )}

                    {product.glbFileUrl && (
                      <span className="pointer-events-none absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-md bg-[#1C1B18]/85 px-2 py-0.5 text-[10px] font-bold text-[#F7F4EE]">
                        <Box size={11} className="text-[#C4A47C]" aria-hidden="true" />
                        <span>{isFa ? 'مدل ۳بعدی' : '3D'}</span>
                      </span>
                    )}
                  </button>

                  <div className="flex flex-1 flex-col p-3.5 sm:p-4">
                    <p className="truncate text-[11px] font-medium text-[#6E675F]">
                      {isFa
                        ? product.sellerName || 'آتلیه مجسمه‌سازی dotVisionX'
                        : product.sellerNameEn || product.sellerName || 'dotVisionX Studio'}
                      {product.material ? ` · ${product.material}` : ''}
                      {product.glbFileSizeBytes
                        ? ` · ${formatGlbSizeMb(product.glbFileSizeBytes)}`
                        : ''}
                    </p>

                    <button
                      type="button"
                      onClick={() => onProduct(product)}
                      className={`mt-1 truncate text-sm font-black text-[#1C1B18] hover:text-[#9C7A54] cursor-pointer ${
                        isFa ? 'text-right' : 'text-left'
                      }`}
                    >
                      {titleText}
                    </button>

                    {description && (
                      <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-[#6E675F]">
                        {description}
                      </p>
                    )}

                    <p className="mt-auto pt-2.5 text-xs font-bold text-[#1C1B18] tabular-nums">
                      {product.price != null && Number(product.price) > 0
                        ? `${Number(product.price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${isFa ? 'تومان' : 'T'}`
                        : isFa
                        ? 'استعلام ارزش اثر'
                        : 'Valuation on request'}
                    </p>

                    <div className="mt-3 flex flex-col gap-2 border-t border-[#EFEAE0] pt-3">
                      <button
                        type="button"
                        onClick={() => onPreview(product)}
                        aria-label={`${liveCtaLabel} — ${titleText}`}
                        className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[#2B2623] px-3 text-[11px] font-bold text-[#F7F4EE] hover:bg-[#171412] transition whitespace-nowrap cursor-pointer"
                      >
                        <Sparkles size={13} className="text-[#EFE5D8] shrink-0" aria-hidden="true" />
                        <span>{isFa ? 'مشاهده زنده در محیط' : 'View in Space'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onProduct(product)}
                        aria-label={isFa ? `صفحه محصول ${titleText}` : `Product page — ${titleText}`}
                        className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[#D6CEC1] bg-[#FAF8F4] px-3 text-[11px] font-bold text-[#2B2623] hover:border-[#9C7A54] hover:bg-[#EFEAE0] transition whitespace-nowrap cursor-pointer"
                      >
                        <span>{isFa ? 'صفحه محصول' : 'Product Page'}</span>
                        {isFa ? <ArrowLeft size={12} aria-hidden="true" /> : <ArrowRight size={12} aria-hidden="true" />}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Load More / Collapse Bar for Many Sculptures */}
          {(remainingCount > 0 || visibleCount > initialBatchSize) && (
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <span className="text-xs text-[#6E675F] tabular-nums" aria-live="polite">
                {isFa
                  ? `نمایش ${visibleItems.length.toLocaleString('fa-IR')} از ${filteredSculptures.length.toLocaleString('fa-IR')} اثر سه‌بعدی`
                  : `Showing ${visibleItems.length} of ${filteredSculptures.length} sculptures`}
              </span>
              {remainingCount > 0 && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + initialBatchSize)}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#2B2623] bg-white px-5 text-xs font-black text-[#2B2623] hover:bg-[#2B2623] hover:text-[#F7F4EE] transition cursor-pointer"
                >
                  <span>
                    {isFa
                      ? `نمایش مجسمه‌های بیشتر (+${Math.min(remainingCount, initialBatchSize).toLocaleString('fa-IR')})`
                      : `Load More (+${Math.min(remainingCount, initialBatchSize)})`}
                  </span>
                  <ArrowDown size={14} aria-hidden="true" />
                </button>
              )}
              {visibleCount > initialBatchSize && (
                <button
                  type="button"
                  onClick={() => setVisibleCount(initialBatchSize)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#D6CEC1] bg-[#FAF8F4] px-4 text-xs font-bold text-[#6E675F] hover:text-[#1C1B18] transition cursor-pointer"
                >
                  <span>{isFa ? 'نمایش فشرده' : 'Show Less'}</span>
                  <ArrowUp size={13} aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-[#D6CEC1] bg-white px-6 py-12 text-center">
          <p role="status" className="text-sm font-bold text-[#1C1B18]">
            {isFa
              ? 'مجسمه‌ای مطابق فیلتر یا جست‌وجوی انتخاب‌شده یافت نشد.'
              : 'No sculptures match your active filters.'}
          </p>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#D6CEC1] bg-[#FAF8F4] px-4 text-xs font-bold text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
            >
              <X size={14} />
              <span>{isFa ? 'پاک کردن فیلترهای تالار مجسمه' : 'Reset Sculpture Filters'}</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
