import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Box, ImageOff, QrCode } from 'lucide-react';
import { ProductItem, ProductType } from '../types/database';
import { doesProductMatchCategory, resolveProductOrderingRules } from '../utils/productCategories';
import { rankProducts } from '../utils/rankProducts';
import { resolveEffectiveDiscount } from '../utils/discount';
import { useReviews } from '../contexts/ReviewsContext';
import { useAuth } from '../contexts/AuthContext';
import TopHeaderTools from './TopHeaderTools';
import ARQrModal from './common/ARQrModal';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import { buildArtworkQrUrl, hasNative3DModel, resolveProductDescription } from '../utils/galleryFilters';
import { productPath } from '../utils/productPath';

const PAGE_SIZE = 12;

export default function BestProducts({
  products,
  selectedCategory,
  onSelectCategory,
  onProduct,
  onBack,
  onOpenCart,
}: {
  products: ProductItem[];
  selectedCategory: string | null;
  onSelectCategory: (category: ProductType) => void;
  onProduct: (product: ProductItem) => void;
  onBack: () => void;
  onOpenCart?: () => void;
}) {
  const { getProductRating, loadAllReviews } = useReviews();
  const { categories, activeCategories, storeCollections, allUserProfiles } = useAuth();
  const isHeaderVisible = useScrollHeaderVisible(selectedCategory);
  const [seed] = useState(() => Math.floor(Math.random() * 0x100000000));
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [qrProduct, setQrProduct] = useState<ProductItem | null>(null);
  const ranked = useMemo(() => rankProducts(products, getProductRating, seed), [products, getProductRating, seed]);
  const displayCategories = useMemo(() => {
    const source = activeCategories.length > 0 ? activeCategories : categories;
    return source.filter(c => !selectedCategory || c.slug === selectedCategory);
  }, [activeCategories, categories, selectedCategory]);

  useEffect(() => {
    loadAllReviews(true);
  }, [loadAllReviews]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [selectedCategory]);

  return (
    <div dir="rtl" className="min-h-screen bg-[#F7F4EE] text-[#1C1B18] pb-28">
      <header className={`sticky top-0 z-20 border-b border-[#E2DBD0] bg-[#F7F4EE]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-8">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-10 items-center gap-1.5 text-xs sm:text-sm font-bold text-[#2B2623] hover:text-[#9C7A54] shrink-0 cursor-pointer"
          >
            <ArrowRight size={16} />
            <span>بازگشت</span>
          </button>
          <TopHeaderTools language="fa" onOpenCart={onOpenCart} />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pt-8">
        <h1 className="text-3xl font-black text-[#1C1B18]">آثار برگزیده و پرامتیاز</h1>
        {displayCategories.map(category => {
          const items = ranked.filter(p => doesProductMatchCategory(p, category.slug, categories));
          return (
            <section key={category.slug} className="mt-10">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-[#1C1B18]">{category.nameFa}</h2>
                {!selectedCategory && (
                  <button
                    type="button"
                    className="text-sm font-bold text-[#7D5F3E] hover:text-[#2B2623] underline cursor-pointer"
                    onClick={() => onSelectCategory(category.slug)}
                  >
                    مشاهده همه
                  </button>
                )}
              </div>

              <div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-4">
                {items.slice(0, selectedCategory ? visibleCount : 4).map(product => {
                  const r = getProductRating(product.id);
                  const disc = resolveEffectiveDiscount(product, storeCollections);
                  const rules = resolveProductOrderingRules(product, categories);
                  const is3D = hasNative3DModel(product, categories);
                  const desc = resolveProductDescription(product, 'fa');

                  return (
                    <article
                      key={product.id}
                      className="flex flex-col overflow-hidden rounded-2xl border border-[#E2DBD0] bg-white text-right shadow-sm transition hover:border-[#9C7A54]"
                    >
                      <button
                        type="button"
                        onClick={() => onProduct(product)}
                        className="flex-1 w-full text-right cursor-pointer flex flex-col"
                      >
                        <span className="relative flex aspect-square w-full items-center justify-center bg-[#EFEAE0] overflow-hidden">
                          {product.imageUrl ? (
                            <img
                              src={product.imageUrl}
                              alt={product.titleFa}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover transition duration-500 hover:scale-105"
                            />
                          ) : (
                            <ImageOff size={28} className="text-[#8A8177]" aria-hidden="true" />
                          )}
                          {is3D && (
                            <span className="pointer-events-none absolute start-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-lg bg-[#2B2623]/90 px-2 py-0.5 text-[10px] font-bold text-[#F7F4EE]">
                              <Box size={11} className="text-[#C4A47C]" />
                              <span>۳بعدی · AR</span>
                            </span>
                          )}
                        </span>

                        <span className="flex-1 flex flex-col p-4">
                          {product.sellerName && (
                            <span className="block truncate text-[11px] font-bold text-[#6E675F]">{product.sellerName}</span>
                          )}
                          <strong className="mt-1 block text-sm font-black leading-6 text-[#1C1B18] line-clamp-2">
                            {product.titleFa}
                          </strong>
                          {desc && (
                            <span className="mt-1 block text-[11px] leading-5 text-[#6E675F] line-clamp-2">{desc}</span>
                          )}
                          <span className="mt-2 block text-xs font-bold text-[#2B2623] tabular-nums">
                            {rules.priceInquiryOnly || product.price == null
                              ? 'استعلام قیمت اثر'
                              : disc.hasDiscount && disc.finalPrice != null
                                ? `${disc.finalPrice.toLocaleString('fa-IR')} تومان`
                                : `${Number(product.price).toLocaleString('fa-IR')} تومان`}
                          </span>
                          <span className="mt-auto pt-2 block text-[11px] text-[#6E675F]">
                            {r.reviewCount ? `★ ${r.avgRating} · ${r.reviewCount.toLocaleString('fa-IR')} رأی` : 'هنوز دیدگاهی ثبت نشده'}
                          </span>
                        </span>
                      </button>

                      {is3D && (
                        <div className="border-t border-[#EFEAE0] px-4 py-2 flex items-center justify-end">
                          <button
                            type="button"
                            onClick={() => setQrProduct(product)}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#E2DBD0] px-2.5 text-[11px] font-bold text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
                          >
                            <QrCode size={13} className="text-[#9C7A54]" />
                            <span>کد QR موبایل</span>
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>

              {!items.length && <p className="mt-4 text-sm text-[#6E675F]">اثری در این بخش وجود ندارد.</p>}
              {selectedCategory && visibleCount < items.length && (
                <div className="mt-8 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount(count => count + PAGE_SIZE)}
                    className="rounded-xl bg-[#2B2623] hover:bg-[#171412] px-6 py-3 text-sm font-bold text-[#F7F4EE] cursor-pointer"
                  >
                    نمایش آثار بیشتر
                  </button>
                </div>
              )}
            </section>
          );
        })}
      </main>

      <ARQrModal
        isOpen={Boolean(qrProduct)}
        onClose={() => setQrProduct(null)}
        title={qrProduct?.titleFa || ''}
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
        language="fa"
        onOpenDirectAR={qrProduct ? () => onProduct(qrProduct) : undefined}
      />
    </div>
  );
}

