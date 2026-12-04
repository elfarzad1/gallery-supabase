import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ArrowLeft, 
  ChevronRight, 
  ChevronLeft,
  Sparkles, 
  Maximize2, 
  Sliders, 
  Check, 
  Grid, 
  Info, 
  X, 
  Building, 
  Hash, 
  Ruler,
  HelpCircle,
  Clock,
  Heart,
  Loader2,
  Star,
  MessageSquare,
} from 'lucide-react';
import { Category, Language, FlooringMaterial } from '../types';
import { ProductItem } from '../types/database';
import { useAuth } from '../contexts/AuthContext';
import { useReviews } from '../contexts/ReviewsContext';
import ProductReviewsModal from './ProductReviewsModal';
import MarketplaceCatalog from './MarketplaceCatalog';
import { RUG_MATERIALS, TABLO_RUG_MATERIALS, SCULPTURE_MATERIALS } from '../data';
import { preloadImage } from '../utils/imageCompressor';
import { resolveCategoryDef, resolveBaseType, doesProductMatchCategory } from '../utils/productCategories';
import { isProductPubliclyVisible } from '../utils/productVisibility';
import TopHeaderTools from './TopHeaderTools';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import { sanitizeLegacyRemovedModelUrl } from '../utils/sculptureHelpers';
import { formatCardRatingBadge } from '../utils/ratingDisplay';

interface ProductSelectScreenProps {
  category: Category;
  onBack: () => void;
  onSelectCategory?: (category: Category) => void;
  onLaunchSim: (productId: string, width: number, height: number, expoId?: string) => void;
  onOpenProductModal?: (product: any) => void;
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
    descriptionFa: 'تالار نمایشگاه مجلل با جلوه سه‌بعدی و شبیه‌سازی واقعیت افزوده آثار هنری و قالی‌های اصیل.',
    descriptionEn: 'Curated Golden Exhibition showcasing exquisite artworks and rugs in high-fidelity 3D and standalone mobile AR.',
    coverUrl: 'https://images.unsplash.com/photo-1600121848594-d8644e57abab?auto=format&fit=crop&w=600&q=80',
    glbUrl: '',
    usdzUrl: '',
    includedRugs: []
  }
];

export default function ProductSelectScreen({
  category,
  onBack,
  onSelectCategory,
  onLaunchSim,
  onOpenProductModal,
  onOpenAccount,
  onOpenCart,
  language,
  theme,
  selection
}: ProductSelectScreenProps) {
  const isFa = language === 'fa';
  const isLight = theme === 'light';
  const isHeaderVisible = useScrollHeaderVisible(category);

  const { products, allProducts, brandFilter, allUserProfiles, clearBrandFilter, selectBrand, favorites, toggleFavorite, categories, activeCategories } = useAuth();
  const { getProductRating, loadAllReviews } = useReviews();

  useEffect(() => {
    loadAllReviews();
  }, [loadAllReviews]);

  // Find currently active brand details
  const activeBrand = useMemo(() => {
    if (!brandFilter || !allUserProfiles) return null;
    const normFilter = brandFilter.toLowerCase().trim().replace(/[\s_-]+/g, '');
    return allUserProfiles.find(u => {
      const dFa = (u.displayName || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
      const dEn = (u.displayNameEn || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
      return (dFa && (dFa.includes(normFilter) || normFilter.includes(dFa))) ||
             (dEn && (dEn.includes(normFilter) || normFilter.includes(dEn)));
    });
  }, [brandFilter, allUserProfiles]);

  // Load exhibitions from localStorage or defaults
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

    // Filter products by brand if brand filter is active
    let brandProducts = products;
    if (brandFilter) {
      const normFilter = brandFilter.toLowerCase().trim().replace(/[\s_-]+/g, '');
      const matched = products.filter(p => {
        const sFa = (p.sellerName || p.seller_name || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
        const sEn = (p.sellerNameEn || p.seller_name_en || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
        return (sFa && (sFa.includes(normFilter) || normFilter.includes(sFa))) ||
               (sEn && (sEn.includes(normFilter) || normFilter.includes(sEn)));
      });
      if (matched.length > 0) brandProducts = matched;
    }

    const firstProductImage = brandProducts.find(p => p.imageUrl && p.imageUrl.trim().length > 0)?.imageUrl;
    if (firstProductImage) {
      return list.map(expo => ({
        ...expo,
        coverUrl: firstProductImage
      }));
    }

    return list;
  }, [products, brandFilter]);

  // Filter products by category
  const categoryProducts = useMemo(() => {
    // For normal categories
    if (category === 'rug-expo' || category === 'final-selection-test') {
      return []; // Handled separately
    }

    const suspendedIds = new Set<string>(
      (allUserProfiles || []).filter(profile => profile.role === 'seller' && profile.isSuspended).map(profile => String(profile.uid))
    );
    const rawList = ((allProducts && allProducts.length > 0) ? allProducts : products).filter(
      p => isProductPubliclyVisible(p, suspendedIds)
    );
    let items = rawList.filter(p => doesProductMatchCategory(p, String(category), categories));

    // If context products are empty, use fallback presets
    if (items.length === 0) {
      const baseType = resolveBaseType(String(category), categories);
      const fallbackMap: Record<string, FlooringMaterial[]> = {
        'rug': RUG_MATERIALS,
        'table-rug': TABLO_RUG_MATERIALS,
        'sculpture': SCULPTURE_MATERIALS,
      };
      const fallbacks = fallbackMap[baseType] || [];
      items = fallbacks.map(f => ({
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
        createdAt: Date.now()
      }));
    }

    // Apply brand filter if active
    if (brandFilter) {
      const normFilter = brandFilter.toLowerCase().trim().replace(/[\s_-]+/g, '');
      const brandMatched = items.filter(item => {
        const sFa = (item.sellerName || (item as any).seller_name || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
        const sEn = (item.sellerNameEn || (item as any).seller_name_en || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
        return (sFa && (sFa.includes(normFilter) || normFilter.includes(sFa))) ||
               (sEn && (sEn.includes(normFilter) || normFilter.includes(sEn)));
      });

      if (brandMatched.length > 0) {
        items = brandMatched;
      }
    }

    return items;
  }, [category, products, allProducts, allUserProfiles, brandFilter, isFa, categories]);

  // Selected item state
  const [selectedItemId, setSelectedItemId] = useState<string>('');

  // Dimensions state (for Rug and Table-Rug categories only)
  const [width, setWidth] = useState<number>(() => {
    return resolveBaseType(String(category), categories) === 'table-rug' ? 100 : 150; // default width in cm
  });
  const [height, setHeight] = useState<number>(() => {
    return resolveBaseType(String(category), categories) === 'table-rug' ? 150 : 220; // default height in cm
  });

  const handleDimensionPreset = (w: number, h: number) => {
    setWidth(w);
    setHeight(h);
  };

  // Hashtags filtering
  const [activeTag, setActiveTag] = useState<string>('All');

  // Pagination state (10 items per page)
  const ITEMS_PER_PAGE = 10;
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [jumpPageInput, setJumpPageInput] = useState<string>('');

  // Review Modal State
  const [reviewModalTarget, setReviewModalTarget] = useState<{
    productId: string;
    title: string;
    sellerId: string;
    sellerName?: string;
  } | null>(null);

  // Collect all available tags dynamically
  const availableTags = useMemo(() => {
    if (category === 'rug-expo') {
      return [isFa ? 'نمایشگاه' : 'Exhibitions'];
    }
    const tagsSet = new Set<string>();
    categoryProducts.forEach(p => {
      if (p.tags) {
        p.tags.forEach(t => {
          if (t.startsWith('#')) {
            tagsSet.add(t);
          } else {
            tagsSet.add('#' + t);
          }
        });
      }
    });
    return ['All', ...Array.from(tagsSet)];
  }, [categoryProducts, category, isFa]);

  // Filtered designs/products based on hashtag selection
  const filteredProducts = useMemo(() => {
    if (category === 'rug-expo') return [];
    if (activeTag === 'All') return categoryProducts;
    return categoryProducts.filter(p => {
      const formattedTags = p.tags?.map(t => t.startsWith('#') ? t : '#' + t) || [];
      return formattedTags.includes(activeTag);
    });
  }, [categoryProducts, activeTag, category]);

  // Reset pagination page when tag, category or brand filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [category, activeTag, brandFilter]);

  // Calculate total items & pages
  const totalItemsList = useMemo(() => {
    return category === 'rug-expo' ? exhibitions : filteredProducts;
  }, [category, exhibitions, filteredProducts]);

  const totalPages = useMemo(() => {
    return Math.ceil(totalItemsList.length / ITEMS_PER_PAGE) || 1;
  }, [totalItemsList.length]);

  // Paginated items
  const paginatedProducts = useMemo(() => {
    if (category === 'rug-expo') return [];
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredProducts.slice(start, start + ITEMS_PER_PAGE);
  }, [category, filteredProducts, currentPage]);

  const paginatedExhibitions = useMemo(() => {
    if (category !== 'rug-expo') return [];
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return exhibitions.slice(start, start + ITEMS_PER_PAGE);
  }, [category, exhibitions, currentPage]);

  const handleJumpPage = useCallback(() => {
    const pNum = parseInt(jumpPageInput, 10);
    if (!isNaN(pNum)) {
      const clamped = Math.max(1, Math.min(totalPages, pNum));
      setCurrentPage(clamped);
    }
    setJumpPageInput('');
  }, [jumpPageInput, totalPages]);

  // Set initial selected item when filtered products change
  useEffect(() => {
    if (category === 'rug-expo') {
      if (exhibitions.length > 0) {
        setSelectedItemId(exhibitions[0].id);
      }
    } else if (filteredProducts.length > 0) {
      const exists = filteredProducts.some(p => p.id === selectedItemId);
      if (!exists) {
        setSelectedItemId(filteredProducts[0].id);
      }
    } else {
      setSelectedItemId('');
    }
  }, [filteredProducts, exhibitions, category]);

  // Details of the currently selected design
  const selectedProduct = useMemo(() => {
    if (category === 'rug-expo') {
      return exhibitions.find(e => e.id === selectedItemId);
    }
    return categoryProducts.find(p => p.id === selectedItemId);
  }, [categoryProducts, exhibitions, selectedItemId, category]);

  // Category Info block
  const categoryInfo = useMemo(() => {
    const toolMap: Record<string, { titleFa: string; titleEn: string; descFa: string; descEn: string }> = {
      'rug-expo': {
        titleFa: 'نمایشگاه هوشمند مجازی',
        titleEn: 'dotVisionX Virtual Exhibition',
        descFa: 'ورود به تالارهای سه‌بعدی و نمایشگاه‌های مجلل آثار منتخب گالری dotVisionX.',
        descEn: 'Step into pre-baked animated virtual gallery halls featuring curated collections.'
      },
      'final-selection-test': {
        titleFa: 'آتلیه مقایسه و انتخاب نهایی',
        titleEn: 'Curatorial Multi-Artwork Studio',
        descFa: 'مقایسه همزمان آثار، رندر سه‌بعدی متحرک و مشاهده در حالت واقعیت افزوده.',
        descEn: 'Conduct real-time comparison, customized transitions and standalone quick-look exports.'
      },
      'premade-decor': {
        titleFa: 'نمایش اثر در فضای آماده',
        titleEn: 'Artwork in Curated Room',
        descFa: 'نمایش اثر در فضاهای چیدمان‌شده واقعی با امکان تغییر رنگ مبلمان و نور محیط.',
        descEn: 'Test artworks in curated interior layouts with lighting and perspective mapping.'
      },
      'cart': {
        titleFa: 'سبد انتخاب و مقایسه آثار',
        titleEn: 'Curated Artwork Selection',
        descFa: 'بررسی، مدیریت و شبیه‌سازی گروهی آثار منتخب در فضاهای سه‌بعدی و واقعیت افزوده.',
        descEn: 'Review, manage and simulate your shortlisted artworks in 3D and AR spaces.'
      }
    };
    if (toolMap[String(category)]) return toolMap[String(category)];

    const def = resolveCategoryDef(String(category), categories);
    if (def) {
      return {
        titleFa: def.nameFa,
        titleEn: def.nameEn,
        descFa: def.descriptionFa || '',
        descEn: def.descriptionEn || '',
      };
    }
    return { titleFa: String(category), titleEn: String(category), descFa: '', descEn: '' };
  }, [category, categories]);

  const [loadingImageId, setLoadingImageId] = useState<string | null>(null);

  const handleLaunchWithPreload = useCallback(async (pId: string, imgUrl?: string, itemWidth?: number, itemHeight?: number) => {
    if (!pId) return;
    setLoadingImageId(pId);
    try {
      if (imgUrl) {
        await preloadImage(imgUrl);
      }
    } catch (err) {
      console.warn('Image preload notice:', err);
    } finally {
      setLoadingImageId(null);
    }

    if (category === 'rug-expo') {
      onLaunchSim('', 0, 0, pId);
    } else {
      const pObj = filteredProducts.find(p => p.id === pId);
      const isTapestry = resolveBaseType(String(category), categories) === 'table-rug';
      const w = itemWidth ?? pObj?.width ?? (isTapestry ? 100 : 150);
      const h = itemHeight ?? pObj?.height ?? (isTapestry ? 150 : 220);
      localStorage.setItem('npv_active_preset_id', pId);
      onLaunchSim(pId, w, h);
    }
  }, [category, categories, onLaunchSim, filteredProducts]);

  const handleLaunch = useCallback(() => {
    if (!selectedItemId) return;
    const itemObj = (category === 'rug-expo' ? exhibitions : filteredProducts).find(i => i.id === selectedItemId);
    const imgUrl = itemObj ? ('imageUrl' in itemObj ? itemObj.imageUrl : itemObj.coverUrl) : undefined;
    const w = itemObj && 'width' in itemObj ? itemObj.width : undefined;
    const h = itemObj && 'height' in itemObj ? itemObj.height : undefined;
    handleLaunchWithPreload(selectedItemId, imgUrl, w, h);
  }, [selectedItemId, category, exhibitions, filteredProducts, handleLaunchWithPreload]);

  const isCatalogCategory =
    !['rug-expo', 'final-selection-test', 'premade-decor', 'cart'].includes(String(category)) &&
    Boolean(resolveCategoryDef(String(category), categories));

  if (onOpenProductModal && isCatalogCategory) {
    const publicList = (products && products.length > 0 ? products : allProducts.filter(p => isProductPubliclyVisible(p)));
    return <MarketplaceCatalog category={category} language={language} products={publicList.length ? publicList : categoryProducts} onBack={onBack} onSelectCategory={onSelectCategory} onOpenProduct={onOpenProductModal} onOpenAccount={onOpenAccount} onOpenCart={onOpenCart} selection={selection} />;
  }

  if (String(category) === 'rug-expo') {
    return (
      <div dir={isFa ? 'rtl' : 'ltr'} className={`min-h-[100dvh] ${isLight ? 'bg-[#F7F4EE] text-[#1C1B18]' : 'bg-[#141210] text-[#F7F4EE]'}`}>
        <header className={`sticky top-0 z-30 border-b px-4 py-3 backdrop-blur ${getScrollHeaderClass(isHeaderVisible)} ${isLight ? 'border-[#E2DBD0] bg-[#F7F4EE]/95' : 'border-[#2B2623] bg-[#141210]/95'}`}>
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <button type="button" onClick={onBack} className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-current/20 px-3 sm:px-4 text-xs font-bold cursor-pointer">{isFa ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}<span className="hidden sm:inline">{isFa ? 'بازگشت به استودیو' : 'Back to studio'}</span><span className="sm:hidden">{isFa ? 'بازگشت' : 'Back'}</span></button>
            <TopHeaderTools language={language} variant={isLight ? 'light' : 'dark'} onOpenCart={onOpenCart} />
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
          <div className={`rounded-[28px] p-6 sm:p-9 border ${isLight ? 'bg-[#EFEAE0] border-[#E2DBD0]' : 'bg-[#181614] border-[#2B2623]'}`}>
            <p className="text-xs font-bold text-[#9C7A54]">{isFa ? 'استودیو نمایش آثار و فرش‌های هنری' : 'GALLERY EXHIBITION STUDIO'}</p>
            <h1 className="mt-3 text-2xl font-black sm:text-3xl">{isFa ? 'تالارهای نمایشگاه سه‌بعدی' : '3D Exhibition Halls'}</h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 opacity-80">{isFa ? 'یک نمایشگاه انتخاب کنید و مجموعه آثار را به‌صورت سه‌بعدی در فضا مشاهده کنید.' : 'Choose an exhibition to explore its curated collection in 3D.'}</p>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-black">{isFa ? 'نمایشگاه‌های در دسترس' : 'Available exhibitions'}</h2>
            <div className="flex items-center gap-3">
              <span className="text-xs opacity-70">{isFa ? `${exhibitions.length} نمایشگاه` : `${exhibitions.length} exhibitions`}</span>
              <select aria-label={isFa ? 'انتخاب نگارخانه' : 'Select gallery'} value={brandFilter || ''} onChange={event => event.target.value ? selectBrand(event.target.value) : clearBrandFilter()} className={`min-h-11 max-w-44 rounded-xl border px-3 text-xs ${isLight ? 'border-[#E2DBD0] bg-white text-[#1C1B18]' : 'border-[#2B2623] bg-[#181614] text-[#F7F4EE]'}`}>
                <option value="">{isFa ? 'همه نگارخانه‌ها' : 'All galleries'}</option>
                {allUserProfiles?.filter(profile => profile.role === 'seller' || profile.companyLogo).map(profile => <option key={profile.uid} value={profile.displayName}>{profile.displayName}</option>)}
              </select>
            </div>
          </div>
          {brandFilter && <div className="mt-4 flex items-center gap-3 text-xs"><span>{isFa ? `نگارخانه: ${brandFilter}` : `Gallery: ${brandFilter}`}</span><button type="button" onClick={clearBrandFilter} className="min-h-11 underline text-[#9C7A54] cursor-pointer">{isFa ? 'حذف فیلتر' : 'Clear filter'}</button></div>}
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {paginatedExhibitions.map(expo => (
              <article key={expo.id} className={`overflow-hidden rounded-[24px] border ${isLight ? 'border-[#E2DBD0] bg-white' : 'border-[#2B2623] bg-[#181614]'}`}>
                <div className="relative aspect-[16/10] overflow-hidden bg-[#EFEAE0]">
                  <img src={expo.coverUrl} alt={isFa ? expo.nameFa : expo.nameEn} referrerPolicy="no-referrer" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                  <button type="button" onClick={event => toggleFavorite(expo.id, event)} aria-label={isFa ? 'تغییر وضعیت علاقه‌مندی' : 'Toggle favorite'} aria-pressed={favorites.includes(expo.id)} className="absolute left-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white cursor-pointer"><Heart size={18} className={favorites.includes(expo.id) ? 'fill-[#9E3333] text-[#9E3333]' : ''} /></button>
                </div>
                <div className="p-5"><h3 className="font-black">{isFa ? expo.nameFa : expo.nameEn}</h3><p className="mt-2 min-h-12 text-xs leading-6 opacity-75">{isFa ? expo.descriptionFa : expo.descriptionEn}</p><button type="button" onClick={() => onLaunchSim(expo.id, width, height, expo.id)} className="mt-5 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#2B2623] px-4 text-sm font-bold text-[#F7F4EE] hover:bg-[#171412] transition cursor-pointer">{isFa ? 'ورود به نمایشگاه' : 'Enter exhibition'} {isFa ? <ArrowLeft size={16} /> : <ChevronRight size={16} />}</button></div>
              </article>
            ))}
          </div>
          {exhibitions.length === 0 && <p className="mt-8 text-sm opacity-70">{isFa ? 'در حال حاضر نمایشگاهی موجود نیست.' : 'No exhibitions are currently available.'}</p>}
          {totalPages > 1 && <nav aria-label={isFa ? 'صفحات نمایشگاه‌ها' : 'Exhibition pages'} className="mt-7 flex items-center justify-center gap-4"><button type="button" disabled={currentPage === 1} onClick={() => setCurrentPage(page => page - 1)} className="min-h-11 rounded-xl border border-current/20 px-4 text-xs disabled:opacity-40 cursor-pointer">{isFa ? 'قبلی' : 'Previous'}</button><span className="text-xs">{currentPage} / {totalPages}</span><button type="button" disabled={currentPage === totalPages} onClick={() => setCurrentPage(page => page + 1)} className="min-h-11 rounded-xl border border-current/20 px-4 text-xs disabled:opacity-40 cursor-pointer">{isFa ? 'بعدی' : 'Next'}</button></nav>}
        </main>
      </div>
    );
  }

  return (
    <div className={`w-full min-h-[100dvh] flex flex-col ${isLight ? 'bg-[#F7F4EE] text-[#1C1B18]' : 'bg-[#141210] text-[#F7F4EE]'} font-sans relative pb-10`}>
      
      {/* 1. BRAND OR CATEGORY HEADER BANNER */}
      <div className={`w-full border-b backdrop-blur-md sticky top-0 z-40 ${getScrollHeaderClass(isHeaderVisible)} ${
        isLight ? 'bg-[#FAF8F4]/90 border-[#E2DBD0] shadow-sm' : 'bg-[#141210]/90 border-[#2B2623]'
      }`}>
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          
          <div className="flex items-center gap-4 w-full sm:w-auto">
            {/* Back button */}
            <button
              onClick={onBack}
              className={`p-2.5 rounded-full border transition active:scale-95 flex items-center justify-center cursor-pointer ${
                isLight ? 'bg-[#EFEAE0] border-[#E2DBD0] hover:bg-[#E2DBD0] text-[#1C1B18]' : 'bg-white/5 border-[#2B2623] hover:bg-white/10 text-[#E2DBD0]'
              }`}
            >
              {isFa ? <ChevronRight className="w-5 h-5 text-[#9C7A54]" /> : <ChevronLeft className="w-5 h-5 text-[#9C7A54]" />}
            </button>

            {/* Seller profile or Standard Category branding */}
            {activeBrand ? (
              <div className="flex items-center gap-3">
                {activeBrand.companyLogo ? (
                  <div className="h-12 min-w-[48px] max-w-[140px] px-2 py-1 rounded-2xl border border-[#9C7A54]/30 bg-white shadow-md shrink-0 flex items-center justify-center">
                    <img 
                      src={activeBrand.companyLogo} 
                      alt={activeBrand.displayName} 
                      className="max-h-full max-w-full w-auto h-auto object-contain"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-2xl border border-[#9C7A54]/30 bg-[#EFE5D8] flex items-center justify-center text-[#9C7A54] font-bold uppercase shrink-0">
                    <Building className="w-6 h-6" />
                  </div>
                )}
                <div className="text-right">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-black tracking-widest text-[#9C7A54] uppercase">
                      {isFa ? 'نگارخانه و آتلیه اختصاصی' : 'OFFICIAL GALLERY STUDIO'}
                    </span>
                  </div>
                  <h1 className="text-sm font-black tracking-tight">{activeBrand.displayName}</h1>
                  {activeBrand.companySlogan && (
                    <p className="text-[9px] text-[#6E675F] font-medium italic mt-0.5">{activeBrand.companySlogan}</p>
                  )}
                </div>
              </div>
            ) : (
              <div>
                <span className="text-[9px] font-black tracking-widest text-[#9C7A54] uppercase flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  {isFa ? 'آرشیو گالری هوشمند dotVisionX' : 'dotVisionX CURATED ARCHIVE'}
                </span>
                <h1 className="text-base font-black tracking-tight mt-0.5">
                  {isFa ? categoryInfo.titleFa : categoryInfo.titleEn}
                </h1>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
            <TopHeaderTools language={language} variant={isLight ? 'light' : 'dark'} onOpenCart={onOpenCart} />
            {/* Quick exit brand profile if filtered */}
            {brandFilter && (
              <button
                onClick={clearBrandFilter}
                className="px-3.5 py-1.5 rounded-full border border-[#9E3333]/30 bg-[#FAEAEA] hover:opacity-90 text-[#9E3333] text-[10px] font-black transition active:scale-95 flex items-center gap-1.5 cursor-pointer self-end sm:self-auto"
              >
                <X className="w-3.5 h-3.5" />
                <span>{isFa ? 'حذف فیلتر نگارخانه و نمایش همه آثار' : 'Show All Galleries'}</span>
              </button>
            )}
          </div>

        </div>

        {/* TOP CATEGORY & BRAND FILTER NAV BAR */}
        <div className={`w-full border-t border-dashed px-4 py-2.5 flex items-center justify-between gap-3 overflow-x-auto scrollbar-none ${
          isLight ? 'border-[#E2DBD0] bg-[#FAF8F4]' : 'border-[#2B2623] bg-[#181614]'
        }`}>
          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 shrink-0">
            {[
              ...activeCategories.map(c => ({ id: c.slug, labelFa: c.nameFa, labelEn: c.nameEn })),
              { id: 'final-selection-test', labelFa: 'آتلیه مقایسه چندتایی آثار', labelEn: 'Final Atelier' },
              { id: 'premade-decor', labelFa: 'فضای آماده گالری', labelEn: 'Gallery Room' },
            ].map(catItem => {
              const isActive = category === catItem.id;
              return (
                <button
                  key={catItem.id}
                  onClick={() => onSelectCategory && onSelectCategory(catItem.id as Category)}
                  className={`px-3 py-1.5 rounded-xl text-[10.5px] font-black transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-[#2B2623] text-[#F7F4EE] shadow-sm'
                      : isLight 
                      ? 'bg-white hover:bg-[#EFEAE0] text-[#1C1B18] border border-[#E2DBD0]' 
                      : 'bg-white/5 hover:bg-white/10 text-[#E2DBD0] border border-[#2B2623]'
                  }`}
                >
                  <span>{isFa ? catItem.labelFa : catItem.labelEn}</span>
                </button>
              );
            })}
          </div>

          {/* Brand Quick Selector */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[10px] text-[#6E675F] font-bold hidden sm:inline">
              {isFa ? 'فیلتر نگارخانه:' : 'Gallery:'}
            </span>
            <select
              value={brandFilter || ''}
              onChange={(e) => {
                const val = e.target.value;
                if (!val) {
                  clearBrandFilter();
                } else if (selectBrand) {
                  selectBrand(val);
                }
              }}
              className={`text-[10.5px] font-black py-1.5 px-3 rounded-xl border outline-none cursor-pointer transition ${
                isLight ? 'bg-white border-[#E2DBD0] text-[#1C1B18]' : 'bg-[#141210] border-[#2B2623] text-[#C4A47C]'
              }`}
            >
              <option value="">{isFa ? 'همه نگارخانه‌ها و هنرمندان' : 'All Galleries'}</option>
              {allUserProfiles?.filter(u => u.role === 'seller' || u.companyLogo).map(seller => (
                <option key={seller.uid} value={seller.displayName}>
                  {seller.displayName}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Brand Bio Section if active */}
      {activeBrand?.companyDescription && (
        <div className={`w-full max-w-7xl mx-auto px-4 mt-6`}>
          <div className={`p-4 rounded-3xl border transition-all duration-300 ${
            isLight ? 'bg-[#EFE5D8] border-[#9C7A54]/30 text-[#1C1B18]' : 'bg-[#181614] border-[#9C7A54]/30 text-[#E2DBD0]'
          }`}>
            <h3 className="text-xs font-black flex items-center gap-1.5 mb-1 text-[#9C7A54]">
              <Info className="w-4 h-4" />
              <span>{isFa ? 'درباره این نگارخانه:' : 'Gallery Profile:'}</span>
            </h3>
            <p className="text-[11px] leading-relaxed font-bold">
              {activeBrand.companyDescription}
            </p>
          </div>
        </div>
      )}

      {/* 2. BOUTIQUE STORY STRIP */}
      <div className="w-full max-w-7xl mx-auto px-4 mt-5">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-[10px] font-black uppercase text-[#9C7A54] tracking-wider flex items-center gap-1.5">
            <Building className="w-3.5 h-3.5" />
            <span>{isFa ? 'نگارخانه‌ها و هنرمندان همکار در گالری:' : 'Partner Galleries:'}</span>
          </span>
          {brandFilter && (
            <button
              onClick={clearBrandFilter}
              className="text-[9.5px] font-black text-[#9C7A54] hover:underline cursor-pointer"
            >
              {isFa ? 'مشاهده همه نگارخانه‌ها' : 'View All'}
            </button>
          )}
        </div>

        {/* Story Carousel */}
        <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none">
          {/* Card 1: All Brands */}
          <button
            onClick={clearBrandFilter}
            className={`flex flex-col items-center gap-1.5 p-2 rounded-2xl border transition-all cursor-pointer shrink-0 min-w-[80px] active:scale-95 ${
              !brandFilter 
                ? 'bg-[#EFE5D8] border-[#9C7A54] shadow-sm' 
                : isLight ? 'bg-white border-[#E2DBD0] hover:border-[#9C7A54]/50' : 'bg-[#181614] border-[#2B2623] hover:border-[#9C7A54]/50'
            }`}
          >
            <div className={`w-13 h-13 rounded-2xl flex items-center justify-center font-black text-lg transition-transform ${
              !brandFilter ? 'bg-[#2B2623] text-[#F7F4EE]' : isLight ? 'bg-[#EFEAE0] text-[#1C1B18]' : 'bg-white/10 text-[#E2DBD0]'
            }`}>
              <Building className="w-5 h-5" />
            </div>
            <span className={`text-[10px] font-black tracking-tight ${!brandFilter ? 'text-[#9C7A54]' : 'text-[#6E675F]'}`}>
              {isFa ? 'همه نگارخانه‌ها' : 'All Galleries'}
            </span>
          </button>

          {/* Cards 2...N: Registered Sellers */}
          {allUserProfiles?.filter(u => u.role === 'seller' || u.companyLogo).map((seller) => {
            const isSellerActive = brandFilter && (
              brandFilter.toLowerCase().trim() === (seller.displayName || '').toLowerCase().trim() ||
              brandFilter.toLowerCase().trim() === (seller.displayNameEn || '').toLowerCase().trim()
            );

            // Count products in this category for this seller
            const sellerProdsCount = categoryProducts.filter(
              p => (p.sellerName || p.seller_name || '').toLowerCase().trim() === (seller.displayName || '').toLowerCase().trim()
            ).length;

            return (
              <button
                key={seller.uid}
                onClick={() => selectBrand?.(seller.displayName)}
                className={`flex flex-col items-center gap-1.5 p-2 rounded-2xl border transition-all cursor-pointer shrink-0 min-w-[88px] max-w-[110px] active:scale-95 ${
                  isSellerActive
                    ? 'bg-[#EFE5D8] border-[#9C7A54] shadow-sm'
                    : isLight ? 'bg-white border-[#E2DBD0] hover:border-[#9C7A54]/50' : 'bg-[#181614] border-[#2B2623] hover:border-[#9C7A54]/50'
                }`}
              >
                <div className={`w-13 h-13 rounded-2xl p-1 bg-white border flex items-center justify-center overflow-hidden transition-transform shadow-sm relative ${
                  isSellerActive ? 'border-[#9C7A54]' : 'border-[#E2DBD0]'
                }`}>
                  {seller.companyLogo ? (
                    <img 
                      src={seller.companyLogo} 
                      alt={seller.displayName} 
                      className="max-h-full max-w-full w-auto h-auto object-contain" 
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <Building className="w-6 h-6 text-[#9C7A54]" />
                  )}
                  {isSellerActive && (
                    <span className="absolute bottom-0 right-0 w-3 h-3 bg-[#9C7A54] rounded-full border border-white" />
                  )}
                </div>
                <span className={`text-[10px] font-black tracking-tight text-center truncate max-w-[95px] ${
                  isSellerActive ? 'text-[#9C7A54] font-extrabold' : isLight ? 'text-[#1C1B18]' : 'text-[#E2DBD0]'
                }`}>
                  {seller.displayName}
                </span>
                {sellerProdsCount > 0 && (
                  <span className="text-[8px] font-bold text-[#6E675F]">
                    {sellerProdsCount} {isFa ? 'اثر' : 'works'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. DYNAMIC HASHTAG FILTERS */}
      {availableTags.length > 1 && (
        <div className="w-full max-w-7xl mx-auto px-4 mt-6">
          <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
            <span className={`text-[10px] font-extrabold flex items-center gap-1 shrink-0 ${isLight ? 'text-[#6E675F]' : 'text-[#A89F94]'}`}>
              <Hash className="w-3.5 h-3.5 text-[#9C7A54]" />
              <span>{isFa ? 'کلیدواژه‌های هنری:' : 'Curatorial Tags:'}</span>
            </span>
            {availableTags.map((tag) => {
              const isActive = activeTag === tag;
              return (
                <button
                  key={tag}
                  onClick={() => setActiveTag(tag)}
                  className={`px-3.5 py-1.5 rounded-full text-[10px] font-bold transition duration-300 cursor-pointer active:scale-95 shrink-0 ${
                    isActive 
                      ? 'bg-[#2B2623] text-[#F7F4EE] font-black shadow-sm' 
                      : isLight 
                        ? 'bg-white border border-[#E2DBD0] hover:border-[#9C7A54]/60 text-[#1C1B18]' 
                        : 'bg-[#181614] border border-[#2B2623] hover:border-[#9C7A54]/60 text-[#E2DBD0]'
                  }`}
                >
                  {tag === 'All' ? (isFa ? 'همه آثار' : 'All Works') : tag}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. MAIN INTERACTIVE CONTENT GRID */}
      <div className="max-w-7xl mx-auto px-4 mt-6 flex-1 flex flex-col space-y-6 w-full">
        
        {/* Product Catalog Grid Header */}
        <div className="flex justify-between items-center">
          <h2 className="text-xs font-black tracking-wider text-[#9C7A54] uppercase flex items-center gap-1.5">
            <Grid className="w-4 h-4" />
            <span>
              {category === 'rug-expo' 
                ? (isFa ? 'فهرست تالارهای نمایش سه‌بعدی' : '3D Exhibition Halls')
                : (isFa ? 'آثار منتخب قابل بررسی در فضا' : 'Select Curated Artwork')
              }
            </span>
          </h2>
          <span className="text-[10px] text-[#6E675F] font-black">
            {category === 'rug-expo' 
              ? (isFa ? `${exhibitions.length} تالار` : `${exhibitions.length} Halls`)
              : (isFa ? `${filteredProducts.length} اثر یافت شد (صفحه ${currentPage} از ${totalPages})` : `${filteredProducts.length} works (Page ${currentPage} of ${totalPages})`)
            }
          </span>
        </div>

        {/* Catalog grid */}
        {category === 'rug-expo' ? (
          // Expositions Catalog
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {paginatedExhibitions.map((expo) => {
              const isSelected = selectedItemId === expo.id;
              return (
                <motion.div
                  key={expo.id}
                  layout
                  onClick={() => setSelectedItemId(expo.id)}
                  className={`group relative flex flex-col p-3 rounded-2xl border transition-all duration-300 cursor-pointer ${
                    isSelected 
                      ? 'bg-[#EFE5D8] border-[#9C7A54] shadow-sm'
                      : isLight 
                        ? 'bg-white border-[#E2DBD0] hover:border-[#9C7A54]/60 shadow-sm' 
                        : 'bg-[#181614] border-[#2B2623] hover:border-[#9C7A54]/60'
                  }`}
                >
                  <div className="w-full aspect-[4/3] rounded-xl overflow-hidden relative">
                    <img src={expo.coverUrl} alt={expo.nameEn} referrerPolicy="no-referrer" className="w-full h-full object-cover transition duration-500 group-hover:scale-105" />
                    <div className="absolute top-2.5 right-2.5 bg-black/70 backdrop-blur-md text-[#C4A47C] text-[8px] font-black px-2.5 py-0.5 rounded-full border border-[#9C7A54]/30">
                      {isFa ? 'فضای سه‌بعدی' : '3D Animated'}
                    </div>
                    
                    {/* Favorite Button */}
                    <button
                      onClick={(e) => toggleFavorite(expo.id, e)}
                      className="absolute top-2.5 left-2.5 p-1.5 rounded-full bg-black/55 hover:bg-black/85 transition z-10 cursor-pointer"
                      title={isFa ? 'نشان‌کردن اثر' : 'Add to Favorites'}
                    >
                      <Heart className={`w-3.5 h-3.5 ${favorites.includes(expo.id) ? 'fill-[#9E3333] text-[#9E3333]' : 'text-[#E2DBD0]'}`} />
                    </button>

                    {isSelected && (
                      <div className="absolute inset-0 bg-[#9C7A54]/15 flex items-center justify-center">
                        <div className="w-8 h-8 rounded-full bg-[#2B2623] text-[#F7F4EE] flex items-center justify-center shadow-lg">
                          <Check className="w-5 h-5 stroke-[3]" />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 text-right flex-1 flex flex-col justify-between">
                    <div>
                      <h4 className="text-xs font-black text-[#9C7A54]">{isFa ? expo.nameFa : expo.nameEn}</h4>
                      <p className={`text-[10px] mt-1 leading-relaxed ${isLight ? 'text-[#6E675F]' : 'text-[#A89F94]'} ${isSelected ? '' : 'line-clamp-2'}`}>
                        {isFa ? expo.descriptionFa : expo.descriptionEn}
                      </p>
                    </div>

                    {/* Direct AR Launch Button under tapped item */}
                    {isSelected && (
                      <motion.div 
                        initial={{ opacity: 0, height: 0, marginTop: 0 }}
                        animate={{ opacity: 1, height: 'auto', marginTop: 12 }}
                        exit={{ opacity: 0, height: 0, marginTop: 0 }}
                        className="pt-2 border-t border-[#9C7A54]/30 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onLaunchSim(expo.id, width, height, expo.id);
                          }}
                          className="w-full py-2.5 px-3 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-black text-xs shadow-md active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Sparkles className="w-4 h-4 text-[#C4A47C]" />
                          <span>{isFa ? 'نمایش واقعیت افزوده (AR)' : 'Launch AR View'}</span>
                          <Maximize2 className="w-3.5 h-3.5" />
                        </button>
                      </motion.div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        ) : (
          // Standard Products Catalog
          paginatedProducts.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {paginatedProducts.map((p, pIdx) => {
                const isSelected = selectedItemId === p.id;
                return (
                  <motion.div
                    key={`${p.id}-${pIdx}`}
                    layout
                    onClick={() => {
                      if (onOpenProductModal) {
                        onOpenProductModal(p);
                      } else {
                        setSelectedItemId(p.id);
                      }
                    }}
                    className={`group relative flex flex-col p-3 rounded-2xl border transition-all duration-300 cursor-pointer ${
                      isSelected 
                        ? 'bg-[#EFE5D8] border-[#9C7A54] shadow-sm'
                        : isLight 
                          ? 'bg-white border-[#E2DBD0] hover:border-[#9C7A54]/60 shadow-sm' 
                          : 'bg-[#181614] border-[#2B2623] hover:border-[#9C7A54]/60'
                    }`}
                  >
                    {/* Product Image Cover */}
                    <div className={`w-full aspect-[4/3] rounded-xl overflow-hidden relative border shrink-0 ${isLight ? 'bg-[#EFEAE0] border-[#E2DBD0]' : 'bg-[#141210] border-[#2B2623]'}`}>
                      {p.imageUrl ? (
                        <img 
                          src={p.imageUrl} 
                          alt={p.titleEn || p.titleFa} 
                          className="w-full h-full object-cover transition duration-500 group-hover:scale-105" 
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            const target = e.currentTarget;
                            if (p.imageUrl && p.imageUrl.startsWith('http') && !target.dataset.proxied) {
                              target.dataset.proxied = 'true';
                              target.src = `/api/proxy-image?url=${encodeURIComponent(p.imageUrl)}`;
                            }
                          }}
                        />
                      ) : (
                        <div className={`w-full h-full flex items-center justify-center text-xs ${isLight ? 'bg-[#EFEAE0] text-[#6E675F]' : 'bg-[#141210] text-[#8A8177]'}`}>
                          {isFa ? 'بدون تصویر' : 'No Image'}
                        </div>
                      )}
                      
                      {/* Tags Badges overlay */}
                      <div className="absolute top-2 right-2 flex flex-wrap gap-1">
                        {p.tags?.slice(0, 2).map((t, idx) => (
                          <span key={idx} className="bg-black/70 backdrop-blur-md text-[8px] font-black text-[#E2DBD0] px-2 py-0.5 rounded-full border border-white/10">
                            {t}
                          </span>
                        ))}
                      </div>

                      {/* Favorite Button */}
                      <button
                        onClick={(e) => toggleFavorite(p.id, e)}
                        className="absolute top-2 left-2 p-1.5 rounded-full bg-black/55 hover:bg-black/85 transition z-10 cursor-pointer"
                        title={isFa ? 'نشان‌کردن اثر' : 'Add to Favorites'}
                      >
                        <Heart className={`w-3.5 h-3.5 ${favorites.includes(p.id) ? 'fill-[#9E3333] text-[#9E3333]' : 'text-[#E2DBD0]'}`} />
                      </button>

                      {isSelected && (
                        <div className="absolute inset-0 bg-[#9C7A54]/15 flex items-center justify-center">
                          <div className="w-8 h-8 rounded-full bg-[#2B2623] text-[#F7F4EE] flex items-center justify-center shadow-lg">
                            <Check className="w-5 h-5 stroke-[3]" />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Info lines & Registered Description */}
                    <div className="mt-3 text-right flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex justify-between items-center mb-1">
                          <span className="text-[8px] font-extrabold uppercase text-[#9C7A54] bg-[#EFE5D8] px-2 py-0.5 rounded-full">
                            {p.material || 'Curated'}
                          </span>
                          <span className={`text-[9px] font-medium ${isLight ? 'text-[#6E675F]' : 'text-[#A89F94]'}`}>
                            {p.sellerName || 'dotVisionX Art'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-1">
                          <h4 className={`text-xs font-black mt-1 ${isLight ? 'text-[#1C1B18]' : 'text-[#C4A47C]'}`}>{isFa ? (p.titleFa || p.nameFa) : (p.titleEn || p.nameEn)}</h4>

                          {(() => {
                            const prodRating = getProductRating(p.id);
                            const badge = formatCardRatingBadge(prodRating.avgRating, prodRating.reviewCount, isFa);
                            return (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setReviewModalTarget({
                                    productId: p.id,
                                    title: isFa ? (p.titleFa || p.nameFa) : (p.titleEn || p.nameEn),
                                    sellerId: p.sellerId || 'system-preset',
                                    sellerName: p.sellerName || 'dotVisionX Art',
                                  });
                                }}
                                className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EFE5D8] hover:bg-[#E2DBD0] text-[#9C7A54] border border-[#9C7A54]/30 text-[9px] font-bold transition-all shrink-0 cursor-pointer"
                                title={isFa ? 'نقد و دیدگاه مجموعه‌داران' : 'Collector Reviews'}
                              >
                                <Star className={`w-3 h-3 text-[#9C7A54] ${badge.hasReviews ? 'fill-[#9C7A54]' : ''}`} />
                                <span className="tabular-nums">{badge.label}</span>
                              </button>
                            );
                          })()}
                        </div>
                        
                        <p className={`text-[10px] mt-1.5 leading-relaxed ${
                          isLight 
                            ? (isSelected ? 'font-medium bg-white p-2 rounded-xl border border-[#E2DBD0] text-[#1C1B18]' : 'text-[#6E675F] line-clamp-2') 
                            : (isSelected ? 'font-medium bg-black/20 p-2 rounded-xl border border-[#2B2623] text-[#E2DBD0]' : 'text-[#A89F94] line-clamp-2')
                        }`}>
                          {isFa ? p.descriptionFa : p.descriptionEn}
                        </p>
                      </div>

                      {/* Direct AR Launch & Dimension controls when selected */}
                      {isSelected && (
                        <motion.div 
                          initial={{ opacity: 0, height: 0, marginTop: 0 }}
                          animate={{ opacity: 1, height: 'auto', marginTop: 12 }}
                          exit={{ opacity: 0, height: 0, marginTop: 0 }}
                          className={`pt-2 border-t space-y-3 ${isLight ? 'border-[#E2DBD0]' : 'border-[#2B2623]'}`}
                        >
                          {/* Registered Product Dimensions Badge */}
                          {(() => {
                            const itemWidth = p.width || (category === 'table-rug' ? 100 : (category === 'sculpture' ? 60 : 150));
                            const itemHeight = p.height || (category === 'table-rug' ? 150 : (category === 'sculpture' ? 120 : 220));
                            return (
                              <div className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                                isLight ? 'bg-[#FAF8F4] border-[#E2DBD0] text-[#1C1B18]' : 'bg-black/40 border-[#2B2623] text-[#E2DBD0]'
                              }`}>
                                <div className="flex items-center gap-1.5 text-[10px] font-extrabold text-[#9C7A54]">
                                  <Ruler className="w-3.5 h-3.5" />
                                  <span>{isFa ? 'ابعاد ثبت‌شده اثر:' : 'Registered Dimensions:'}</span>
                                </div>
                                <div className="text-[11px] font-mono font-black text-[#9C7A54] bg-[#EFE5D8] px-2.5 py-1 rounded-lg border border-[#9C7A54]/20 dir-ltr">
                                  {isFa ? `${itemWidth} × ${itemHeight} سانتی‌متر` : `${itemWidth} × ${itemHeight} cm`}
                                </div>
                              </div>
                            );
                          })()}

                          <button
                            type="button"
                            disabled={loadingImageId === p.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              const itemWidth = p.width || (category === 'table-rug' ? 100 : (category === 'sculpture' ? 60 : 150));
                              const itemHeight = p.height || (category === 'table-rug' ? 150 : (category === 'sculpture' ? 120 : 220));
                              handleLaunchWithPreload(p.id, p.imageUrl, itemWidth, itemHeight);
                            }}
                            className={`w-full py-2.5 px-3 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-black text-xs shadow-md active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer ${
                              loadingImageId === p.id ? 'opacity-80 cursor-wait' : ''
                            }`}
                          >
                            {loadingImageId === p.id ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>{isFa ? 'در حال دریافت تصویر باکیفیت...' : 'Loading HD Image...'}</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-4 h-4 text-[#C4A47C]" />
                                <span>{isFa ? 'نمایش AR در فضا' : 'Launch AR View'}</span>
                                <Maximize2 className="w-3.5 h-3.5" />
                              </>
                            )}
                          </button>
                        </motion.div>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12 border border-dashed border-[#D6CEC1] rounded-3xl p-6">
              <div className="w-12 h-12 bg-[#EFE5D8] border border-[#9C7A54]/30 text-[#9C7A54] flex items-center justify-center rounded-full mx-auto mb-3">
                <X className="w-6 h-6" />
              </div>
              <h3 className="text-xs font-black">{isFa ? 'هیچ اثری با این کلیدواژه یافت نشد' : 'No artworks found under this tag'}</h3>
              <p className="text-[10px] text-[#6E675F] mt-1">{isFa ? 'لطفاً کلیدواژه دیگری را انتخاب کنید یا فیلتر نگارخانه را بردارید.' : 'Please try a different tag or clear the gallery filter.'}</p>
            </div>
          )
        )}

        {/* PAGINATION BAR */}
        {totalPages > 1 && (
          <div className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-4 mt-4 ${
            isLight ? 'bg-white border-[#E2DBD0] shadow-sm' : 'bg-[#181614] border-[#2B2623]'
          }`}>
            {/* Page number buttons & prev/next */}
            <div className="flex items-center gap-2">
              <button
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                className={`p-2 rounded-xl border transition text-xs font-bold flex items-center gap-1 cursor-pointer ${
                  currentPage <= 1
                    ? 'opacity-30 cursor-not-allowed'
                    : isLight ? 'bg-[#EFEAE0] hover:bg-[#E2DBD0] border-[#D6CEC1] text-[#1C1B18]' : 'bg-white/5 border-[#2B2623] hover:bg-white/10'
                }`}
              >
                <ChevronRight className="w-4 h-4" />
                <span>{isFa ? 'صفحه قبلی' : 'Previous'}</span>
              </button>

              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-[220px] sm:max-w-none">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((pg) => (
                  <button
                    key={pg}
                    onClick={() => setCurrentPage(pg)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer ${
                      currentPage === pg
                        ? 'bg-[#2B2623] text-[#F7F4EE] shadow-sm'
                        : isLight ? 'bg-[#EFEAE0] border border-[#E2DBD0] text-[#1C1B18]' : 'bg-white/5 text-[#E2DBD0] border border-[#2B2623]'
                    }`}
                  >
                    {pg}
                  </button>
                ))}
              </div>

              <button
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                className={`p-2 rounded-xl border transition text-xs font-bold flex items-center gap-1 cursor-pointer ${
                  currentPage >= totalPages
                    ? 'opacity-30 cursor-not-allowed'
                    : isLight ? 'bg-[#EFEAE0] hover:bg-[#E2DBD0] border-[#D6CEC1] text-[#1C1B18]' : 'bg-white/5 border-[#2B2623] hover:bg-white/10'
                }`}
              >
                <span>{isFa ? 'صفحه بعدی' : 'Next'}</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            {/* Jump to Page Control */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#6E675F]">
                {isFa ? 'پرش به صفحه:' : 'Jump to page:'}
              </span>
              <input
                type="number"
                min={1}
                max={totalPages}
                value={jumpPageInput}
                onChange={(e) => setJumpPageInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleJumpPage();
                }}
                placeholder={currentPage.toString()}
                className={`w-14 text-center text-xs py-1.5 px-2 rounded-xl border font-mono focus:outline-none focus:border-[#9C7A54] ${
                  isLight ? 'bg-[#FAF8F4] border-[#D6CEC1] text-[#1C1B18]' : 'bg-[#141210] border-[#2B2623] text-[#C4A47C]'
                }`}
              />
              <button
                type="button"
                onClick={handleJumpPage}
                className="px-3.5 py-1.5 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-black text-xs transition active:scale-95 cursor-pointer shadow-sm"
              >
                {isFa ? 'پرش' : 'Go'}
              </button>
            </div>
          </div>
        )}

      </div>

      {reviewModalTarget && (
        <ProductReviewsModal
          isOpen={!!reviewModalTarget}
          onClose={() => setReviewModalTarget(null)}
          productId={reviewModalTarget.productId}
          productTitle={reviewModalTarget.title}
          sellerId={reviewModalTarget.sellerId}
          sellerName={reviewModalTarget.sellerName}
          language={language}
        />
      )}

    </div>
  );
}
