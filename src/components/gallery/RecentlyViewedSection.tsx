import React, { useEffect, useMemo, useState } from 'react';
import { Clock, ImageOff, Trash2 } from 'lucide-react';
import type { CategoryDefinition, ProductItem } from '../../types/database';
import type { Language } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { resolveProductOrderingRules } from '../../utils/productCategories';
import { resolveEffectiveDiscount } from '../../utils/discount';
import {
  clearRecentlyViewedIds,
  readRecentlyViewedIds,
  RECENTLY_VIEWED_EVENT,
  resolveRecentlyViewedProducts,
} from '../../utils/recentlyViewed';

interface RecentlyViewedSectionProps {
  products: ProductItem[];
  categories: CategoryDefinition[];
  language?: Language;
  excludeProductId?: string;
  onSelectProduct: (product: ProductItem) => void;
  className?: string;
  variant?: 'gallery' | 'details';
}

export default function RecentlyViewedSection({
  products,
  categories,
  language = 'fa',
  excludeProductId,
  onSelectProduct,
  className = '',
  variant = 'gallery',
}: RecentlyViewedSectionProps) {
  const isFa = language !== 'en';
  const { storeCollections } = useAuth();
  const [recentIds, setRecentIds] = useState<string[]>(() => readRecentlyViewedIds());

  useEffect(() => {
    setRecentIds(readRecentlyViewedIds());
    const sync = () => setRecentIds(readRecentlyViewedIds());
    window.addEventListener(RECENTLY_VIEWED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(RECENTLY_VIEWED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [excludeProductId]);

  const recentProducts = useMemo(
    () =>
      resolveRecentlyViewedProducts(recentIds, products, {
        excludeProductId,
        limit: 8,
      }),
    [recentIds, products, excludeProductId]
  );

  if (recentProducts.length === 0) return null;

  return (
    <section
      aria-label={isFa ? 'بازدیدهای اخیر شما' : 'Your Recently Viewed'}
      data-testid="recently-viewed-section"
      className={
        variant === 'gallery'
          ? `mx-auto max-w-7xl border-t border-[#E2DBD0] px-5 py-12 sm:px-10 sm:py-16 ${className}`
          : `mt-12 border-t border-[#E2DBD0] pt-8 ${className}`
      }
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#9C7A54]">
            <Clock size={14} aria-hidden="true" />
            <span>{isFa ? 'تاریخچه مرور شما' : 'RECENTLY VIEWED'}</span>
          </p>
          <h2 className="mt-1 text-lg sm:text-xl font-black text-[#1C1B18]">
            {isFa ? 'بازدیدهای اخیر شما' : 'Your Recently Viewed'}
          </h2>
        </div>

        <button
          type="button"
          onClick={() => clearRecentlyViewedIds()}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#E2DBD0] bg-white px-3.5 text-[11px] font-bold text-[#6E675F] hover:border-[#9E3333]/40 hover:text-[#9E3333] transition cursor-pointer"
        >
          <Trash2 size={13} aria-hidden="true" />
          <span>{isFa ? 'پاک کردن تاریخچه' : 'Clear History'}</span>
        </button>
      </div>

      <div className="-mx-2 flex gap-3.5 overflow-x-auto px-2 pb-2 no-scrollbar snap-x snap-mandatory">
        {recentProducts.map((item) => {
          const itemTitle = isFa ? item.titleFa || item.titleEn : item.titleEn || item.titleFa;
          const rules = resolveProductOrderingRules(item, categories);
          const hasPrice =
            item.price != null && Number.isFinite(Number(item.price)) && Number(item.price) > 0;
          const disc = resolveEffectiveDiscount(item, storeCollections);

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectProduct(item)}
              className="group relative flex w-40 sm:w-48 shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-[#E2DBD0] bg-white text-start transition hover:-translate-y-1 hover:border-[#9C7A54] hover:shadow-md cursor-pointer"
            >
              {!rules.priceInquiryOnly && disc.hasDiscount && (
                <span className="absolute start-2 top-2 z-10 rounded-lg bg-[#9E3333] px-2 py-0.5 text-[10px] font-black text-white shadow-xs tabular-nums">
                  {isFa ? `${disc.discountPercent.toLocaleString('fa-IR')}٪` : `-${disc.discountPercent}%`}
                </span>
              )}
              <div className="aspect-square w-full overflow-hidden bg-[#EFEAE0]">
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={itemTitle}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[#8A8177]">
                    <ImageOff size={22} aria-hidden="true" />
                  </div>
                )}
              </div>
              <div className="flex flex-1 flex-col p-3">
                <span className="line-clamp-1 text-xs font-black text-[#1C1B18] group-hover:text-[#9C7A54]">
                  {itemTitle}
                </span>
                <span className="mt-1 line-clamp-1 text-[11px] text-[#8A8177]">
                  {isFa ? item.sellerName || 'نگارخانه همکار' : item.sellerNameEn || item.sellerName || 'Partner Studio'}
                </span>
                <div className="mt-2 pt-2 border-t border-[#EFEAE0] flex items-center justify-between gap-2">
                  {!rules.priceInquiryOnly && hasPrice ? (
                    <span className="text-[11px] font-bold text-[#1C1B18] tabular-nums">
                      {Number(disc.hasDiscount && disc.finalPrice != null ? disc.finalPrice : item.price).toLocaleString(
                        isFa ? 'fa-IR' : 'en-US'
                      )}{' '}
                      {isFa ? 'تومان' : 'T'}
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold text-[#A66E24] bg-[#FAF1E2] px-2 py-0.5 rounded-md">
                      {isFa ? 'استعلام قیمت' : 'Inquiry'}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
