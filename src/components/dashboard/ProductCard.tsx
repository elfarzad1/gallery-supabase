import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ProductItem, ProductType } from '../../types/database';
import { Heart, ImageOff, Sparkles, Loader2 } from 'lucide-react';
import { preloadImage } from '../../utils/imageCompressor';
import { useAuth } from '../../contexts/AuthContext';
import { getEffectiveProductCategorySlug, resolveCategoryDef } from '../../utils/productCategories';
import { resolveProductDescription } from '../../utils/galleryFilters';

export interface ProductCardProps {
  key?: string;
  product: ProductItem;
  isFa: boolean;
  onLaunch: (category: ProductType, presetId: string) => void;
  onFavToggle: (productId: string) => void;
  isFav: boolean;
  isLight?: boolean;
}

export function ProductCard({ product, isFa, onLaunch, onFavToggle, isFav, isLight = true }: ProductCardProps) {
  const { categories } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [imgBroken, setImgBroken] = useState(false);
  const catDef = resolveCategoryDef(getEffectiveProductCategorySlug(product, categories), categories);
  const descriptionText = resolveProductDescription(product, isFa ? 'fa' : 'en');

  const handleLaunchClick = async () => {
    setIsLoading(true);
    try {
      if (product.imageUrl) {
        await preloadImage(product.imageUrl);
      }
    } catch {
      // preload fallback handled quietly
    } finally {
      setIsLoading(false);
    }
    onLaunch(product.category, product.id);
  };

  return (
    <motion.div
      whileHover={{ y: -4 }}
      className={`p-3 sm:p-4 rounded-[22px] border transition-all flex flex-col justify-between ${
        isLight
          ? 'bg-white border-[#E2DBD0] hover:border-[#9C7A54] text-[#1C1B18] shadow-xs'
          : 'bg-[#181614] border-[#2E2924] hover:border-[#C4A47C] text-[#F7F4EE]'
      }`}
    >
      <div className="space-y-3.5">
        {/* Visual Showcase */}
        <div
          className={`relative aspect-square rounded-xl overflow-hidden border flex items-center justify-center ${
            isLight ? 'bg-[#F7F4EE] border-[#E2DBD0]' : 'bg-[#141210] border-[#2E2924]'
          }`}
        >
          {product.imageUrl && !imgBroken ? (
            <img
              src={product.imageUrl}
              alt={isFa ? product.titleFa : product.titleEn || product.titleFa}
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
              onError={() => setImgBroken(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <ImageOff className={`w-8 h-8 ${isLight ? 'text-[#8A8177]' : 'text-[#6E675F]'}`} />
          )}

          {/* Action Heart button */}
          <button
            type="button"
            onClick={() => onFavToggle(product.id)}
            aria-label={isFa ? 'تغییر علاقه‌مندی' : 'Toggle favorite'}
            aria-pressed={isFav}
            className={`absolute top-2 end-2 w-11 h-11 flex items-center justify-center rounded-full backdrop-blur-md border transition-all cursor-pointer ${
              isFav
                ? 'bg-[#9E3333]/20 border-[#9E3333] text-[#9E3333]'
                : isLight
                  ? 'bg-white/90 border-[#E2DBD0] text-[#6E675F] hover:text-[#1C1B18]'
                  : 'bg-[#141210]/70 border-[#2E2924] text-[#D6CEC1] hover:text-[#F7F4EE]'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
          </button>

          {/* Category Tag */}
          <div
            className={`absolute bottom-2.5 start-2.5 px-2 py-0.5 rounded text-[10px] font-bold border ${
              isLight
                ? 'bg-white/95 border-[#E2DBD0] text-[#2B2623]'
                : 'bg-[#141210]/85 border-[#2E2924] text-[#C4A47C]'
            }`}
          >
            {catDef ? (isFa ? catDef.nameFa : catDef.nameEn) : product.category}
          </div>
        </div>

        {/* Title and Seller details */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <h4 className={`text-sm font-black truncate ${isLight ? 'text-[#1C1B18]' : 'text-[#F7F4EE]'}`}>
              {isFa ? product.titleFa : product.titleEn || product.titleFa}
            </h4>
          </div>
          {descriptionText && (
            <p className={`text-[11px] line-clamp-1 ${isLight ? 'text-[#6E675F]' : 'text-[#D6CEC1]/80'}`}>
              {descriptionText}
            </p>
          )}
          <div className={`flex items-center gap-1 text-[11px] ${isLight ? 'text-[#6E675F]' : 'text-[#D6CEC1]'}`}>
            <span className="font-bold">{isFa ? 'هنرمند / نگارخانه:' : 'Artist / Gallery:'}</span>
            <span className="truncate">{product.sellerName}</span>
          </div>
          {product.price != null && (
            <p className={`pt-1 text-xs font-bold tabular-nums ${isLight ? 'text-[#2B2623]' : 'text-[#C4A47C]'}`}>
              {Number(product.price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
            </p>
          )}
        </div>

        {/* Dynamic Hashtags/Tags Cloud */}
        <div className="flex flex-wrap gap-1">
          {(product.tags || []).slice(0, 4).map((tag, idx) => (
            <span
              key={idx}
              className={`text-[10px] px-1.5 py-0.5 rounded border ${
                isLight
                  ? 'bg-[#F7F4EE] text-[#6E675F] border-[#E2DBD0]'
                  : 'bg-[#221F1C] text-[#D6CEC1] border-[#2E2924]'
              }`}
            >
              #{tag}
            </span>
          ))}
        </div>
      </div>

      <button
        type="button"
        disabled={isLoading}
        onClick={handleLaunchClick}
        className={`w-full mt-4 min-h-11 py-2.5 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
          isLoading ? 'opacity-80 cursor-wait' : ''
        }`}
      >
        {isLoading ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>{isFa ? 'در حال بارگذاری تصویر...' : 'Loading HD Image...'}</span>
          </>
        ) : (
          <>
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isFa ? 'مشاهده و بررسی اثر' : 'Explore Artwork'}</span>
          </>
        )}
      </button>
    </motion.div>
  );
}

export default ProductCard;
