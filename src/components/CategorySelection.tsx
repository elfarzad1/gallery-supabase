/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Sparkles, 
  Image as ImageIcon, 
  Wallpaper, 
  Layers, 
  Globe, 
  Sun, 
  Moon, 
  ChevronRight, 
  ChevronLeft,
  Cpu,
  User,
  Menu,
  X,
  Building,
  Building2,
  Ruler,
  Heart,
  ArrowLeft,
  ArrowRight
} from 'lucide-react';
import { Language, Category } from '../types';
import { useAuth } from '../contexts/AuthContext';
import DashboardPanels from './DashboardPanels';
import { TouchScrollContainer } from './common/TouchScrollContainer';
import { createSlug } from '../utils/seo';
import { RUG_MATERIALS, TABLO_RUG_MATERIALS, SCULPTURE_MATERIALS } from '../data';
import { doesProductMatchCategory, resolveBaseType } from '../utils/productCategories';
import { isProductPubliclyVisible } from '../utils/productVisibility';
import TopHeaderTools from './TopHeaderTools';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';

interface CategorySelectionProps {
  onSelectCategory: (category: Category) => void;
  language: Language;
  setLanguage: React.Dispatch<React.SetStateAction<Language>>;
  theme: 'light' | 'dark';
  setTheme: React.Dispatch<React.SetStateAction<'light' | 'dark'>>;
  onOpenProductModal?: (product: any) => void;
  onOpenAccount: () => void;
  onOpenCart?: () => void;
  onNavigate?: (path: string) => void;
}

export default function CategorySelection({
  onSelectCategory,
  language,
  setLanguage,
  theme,
  setTheme,
  onOpenProductModal,
  onOpenAccount,
  onOpenCart,
  onNavigate,
}: CategorySelectionProps) {
  const isFa = language === 'fa';
  const isLight = theme === 'light';
  
  const { 
    user, 
    brandFilter, 
    clearBrandFilter, 
    selectBrand,
    allUserProfiles,
    serverStatus,
    serverLatency,
    checkServerConnection,
    products,
    allProducts,
    openAuthModal,
    favorites,
    toggleFavorite,
    categories: authCategories,
    activeCategories,
  } = useAuth();
  const [showDashboard, setShowDashboard] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<Category | null>(null);
  const [isPinging, setIsPinging] = useState(false);
  const isHeaderVisible = useScrollHeaderVisible(brandFilter);

  const resolvedBrand = useMemo(() => {
    if (!brandFilter || !allUserProfiles) return null;
    const cleanFilter = brandFilter.toLowerCase().trim();
    const slugFilter = createSlug(cleanFilter);
    const compactFilter = cleanFilter.replace(/[\s_-]+/g, '');
    return allUserProfiles.find(u => {
      const dName = (u.displayName || '').toLowerCase().trim();
      const dNameEn = (u.displayNameEn || '').toLowerCase().trim();
      return (
        dName === cleanFilter ||
        (dNameEn && dNameEn === cleanFilter) ||
        createSlug(dName) === slugFilter ||
        (dNameEn && createSlug(dNameEn) === slugFilter) ||
        dName.replace(/[\s_-]+/g, '') === compactFilter ||
        (dNameEn && dNameEn.replace(/[\s_-]+/g, '') === compactFilter) ||
        u.uid.toLowerCase() === cleanFilter
      );
    }) || null;
  }, [brandFilter, allUserProfiles]);

  const suspendedSellerIds = useMemo(
    () => new Set((allUserProfiles || []).filter(p => p.role === 'seller' && p.isSuspended).map(p => p.uid)),
    [allUserProfiles]
  );

  // Curated 7 products for each active marketplace category
  const categoryStrips = useMemo(() => {
    const rawProductsList = ((allProducts && allProducts.length > 0) ? allProducts : products).filter(
      p => isProductPubliclyVisible(p, suspendedSellerIds)
    );
    let activeCompanyProducts = rawProductsList;
    if (brandFilter) {
      const brandMatched = rawProductsList.filter(
        p => (p.sellerName || p.seller_name || '').toLowerCase().trim() === brandFilter.toLowerCase().trim()
      );
      if (brandMatched.length > 0) {
        activeCompanyProducts = brandMatched;
      }
    }

    const presetMap = {
      rug: RUG_MATERIALS,
      'table-rug': TABLO_RUG_MATERIALS,
      sculpture: SCULPTURE_MATERIALS,
    };

    const iconMap = {
      rug: '🛋️',
      'table-rug': '🖼️',
      sculpture: '🗿',
    };

    const buildStrip = (
      catId: Category,
      presets: any[],
      titleFa: string,
      titleEn: string,
      subtitleFa: string,
      subtitleEn: string,
      icon: string,
      baseType: 'rug' | 'table-rug' | 'sculpture'
    ) => {
      const matched = activeCompanyProducts.filter(
        p => doesProductMatchCategory(p, catId, authCategories) && p.imageUrl
      );

      const presetItems = presets.map((item, idx) => ({
        id: item.id || `preset_${catId}_${idx}`,
        title: isFa ? item.nameFa : item.nameEn,
        titleFa: item.nameFa,
        titleEn: item.nameEn,
        descriptionFa: item.descriptionFa,
        descriptionEn: item.descriptionEn,
        imageUrl: item.imageUrl || item.customTextureUrl,
        glbFileUrl: item.glbFileUrl,
        glbFileSizeBytes: item.glbFileSizeBytes,
        category: catId,
        width: item.width || (baseType === 'table-rug' ? 100 : (baseType === 'sculpture' ? 60 : 150)),
        height: item.height || (baseType === 'table-rug' ? 150 : (baseType === 'sculpture' ? 120 : 220)),
        material: item.type || 'Curated',
        sellerName: 'dotVisionX Prime',
        color: item.baseColor || '#fff',
      }));

      const combined = [...matched];
      for (const pItem of presetItems) {
        if (combined.length >= 7) break;
        if (!combined.some(c => c.id === pItem.id)) {
          combined.push(pItem);
        }
      }

      return {
        catId,
        titleFa,
        titleEn,
        subtitleFa,
        subtitleEn,
        icon,
        items: combined.slice(0, 7)
      };
    };

    return activeCategories.map(cat => {
      const baseType = resolveBaseType(cat.slug, authCategories);
      return buildStrip(
        cat.slug,
        presetMap[baseType] || RUG_MATERIALS,
        cat.nameFa,
        cat.nameEn,
        cat.descriptionFa || (isFa ? 'آثار برگزیده این دسته‌بندی هنری' : 'Curated works in this category'),
        cat.descriptionEn || 'Curated works in this category',
        iconMap[baseType] || '🛋️',
        baseType
      );
    });
  }, [allProducts, products, suspendedSellerIds, brandFilter, isFa, activeCategories, authCategories]);

  // Curated Gallery Categories
  const categories = useMemo(() => {
    const rawProductsList = ((allProducts && allProducts.length > 0) ? allProducts : products).filter(
      p => isProductPubliclyVisible(p, suspendedSellerIds)
    );

    let activeCompanyProducts = rawProductsList;
    if (brandFilter) {
      const brandMatched = rawProductsList.filter(
        p => p.sellerName?.toLowerCase().trim() === brandFilter.toLowerCase().trim()
      );
      if (brandMatched.length > 0) {
        activeCompanyProducts = brandMatched;
      }
    }

    const getFirstImageForCategory = (catId: Category, fallbackUnsplash: string) => {
      if (catId === 'final-selection-test' || catId === 'rug-expo') {
        const firstInCatalog = activeCompanyProducts.find(p => p.imageUrl && p.imageUrl.trim().length > 0);
        return firstInCatalog?.imageUrl || fallbackUnsplash;
      }

      const firstMatchingProduct = activeCompanyProducts.find(
        p => doesProductMatchCategory(p, catId, authCategories) && p.imageUrl && p.imageUrl.trim().length > 0
      );
      if (firstMatchingProduct?.imageUrl) {
        return firstMatchingProduct.imageUrl;
      }

      const firstInCompanyCatalog = activeCompanyProducts.find(p => p.imageUrl && p.imageUrl.trim().length > 0);
      return firstInCompanyCatalog?.imageUrl || fallbackUnsplash;
    };

    const metaByBaseType = {
      rug: {
        fallbackImg: 'https://images.unsplash.com/photo-1600121848594-d8644e57abab?auto=format&fit=crop&w=800&q=80',
        themeColor: '#9C7A54',
        badgeFa: 'آثار کفی و بافت هنری',
        badgeEn: 'Floor Textiles & Art',
        defaultDescFa: 'شبیه‌سازی دقیق روی کف فضا در محیط سه‌بعدی و واقعیت افزوده',
        defaultDescEn: 'Experience bespoke works on your floor with real physical depth.',
        icon: Sparkles,
      },
      'table-rug': {
        fallbackImg: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=800&q=80',
        themeColor: '#7D5F3E',
        badgeFa: 'تابلو و آثار دیواری',
        badgeEn: 'Framed Wall Art',
        defaultDescFa: 'نصب و بررسی تابلوهای هنری در ابعاد واقعی روی دیوار فضای شما',
        defaultDescEn: 'Hang gallery-grade artwork virtually with real-time framing.',
        icon: ImageIcon,
      },
      sculpture: {
        fallbackImg: 'https://images.unsplash.com/photo-1554188248-986adbb73be4?auto=format&fit=crop&w=800&q=80',
        themeColor: '#2B2623',
        badgeFa: 'مجسمه و آثار حجمی ۳بعدی',
        badgeEn: '3D Sculpture & AR',
        defaultDescFa: 'نمایش سه‌بعدی مدل‌های GLB مجسمه و آثار حجمی در واقعیت افزوده',
        defaultDescEn: 'Inspect volumetric GLB sculptures in interactive 3D and room AR.',
        icon: Layers,
      },
    };

    const dynamicCatalogCards = activeCategories.map(cat => {
      const baseType = resolveBaseType(cat.slug, authCategories);
      const meta = metaByBaseType[baseType] || metaByBaseType.rug;
      return {
        id: cat.slug as Category,
        menuKey: cat.slug,
        defaultTitleFa: cat.nameFa,
        defaultTitleEn: cat.nameEn,
        descFa: cat.descriptionFa || meta.defaultDescFa,
        descEn: cat.descriptionEn || meta.defaultDescEn,
        image: cat.coverImage || getFirstImageForCategory(cat.slug, meta.fallbackImg),
        themeColor: meta.themeColor,
        badgeFa: meta.badgeFa,
        badgeEn: meta.badgeEn,
        icon: meta.icon,
      };
    });

    const studioToolCards = [
      {
        id: 'rug-expo' as Category,
        menuKey: 'expo' as const,
        defaultTitleFa: 'نمایشگاه مجازی سه‌بعدی',
        defaultTitleEn: 'Virtual Art Exhibition',
        descFa: 'قدم زدن در تالارهای نمایشگاهی آثار برگزیده و کم‌یاب سال',
        descEn: 'Take an architectural walkthrough across our curated virtual gallery halls.',
        image: getFirstImageForCategory('rug-expo', 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=800&q=80'),
        themeColor: '#9C7A54',
        badgeFa: 'تالار برگزیدگان dotVisionX',
        badgeEn: 'Curated Hall of Art',
        icon: Sparkles,
      },
      {
        id: 'final-selection-test' as Category,
        menuKey: 'final-test' as const,
        defaultTitleFa: 'آتلیه مقایسه نهایی آثار',
        defaultTitleEn: 'Final Selection Atelier',
        descFa: 'مقایسه هم‌زمان آثار منتخب در کنار هم با پالت نوری و چیدمان دلخواه',
        descEn: 'Compare your curated artwork choices side-by-side in your studio.',
        image: getFirstImageForCategory('final-selection-test', 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=800&q=80'),
        themeColor: '#2B2623',
        badgeFa: 'آتلیه انتخاب شخصی',
        badgeEn: 'Bespoke Comparison Suite',
        icon: Sparkles,
      },
      {
        id: 'premade-decor' as Category,
        menuKey: 'premade-decor' as const,
        defaultTitleFa: 'نمایش در فضای آماده',
        defaultTitleEn: 'Room Scene Studio',
        descFa: 'بررسی زنده ۵ اثر منتخب در چیدمان و فضاهای آماده با پرسپکتیو دقیق',
        descEn: 'Preview 5 selected artworks live in furnished interior scenes.',
        image: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=800&q=80',
        themeColor: '#7D5F3E',
        badgeFa: 'نمای پرسپکتیو فضا',
        badgeEn: 'Interactive Interior Scenes',
        icon: Sparkles,
      }
    ];

    return [...dynamicCatalogCards, ...studioToolCards].map(item => ({
      ...item,
      titleFa: item.defaultTitleFa,
      titleEn: item.defaultTitleEn,
    }));
  }, [brandFilter, allProducts, products, suspendedSellerIds, activeCategories, authCategories]);

  const handleThemeToggle = useCallback(() => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  }, [setTheme]);

  const handleLangToggle = useCallback(() => {
    setLanguage(prev => prev === 'fa' ? 'en' : 'fa');
  }, [setLanguage]);

  const handleCloseDashboard = useCallback(() => {
    setShowDashboard(false);
  }, []);

  const handleLaunchSim = useCallback((category: Category, presetId: string) => {
    setShowDashboard(false);
    onSelectCategory(category);
    localStorage.setItem('npv_active_preset_id', presetId);
  }, [onSelectCategory]);

  const handleNavigateRoute = useCallback((path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else if (typeof window !== 'undefined') {
      window.history.pushState({ npvNavigation: true }, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  }, [onNavigate]);

  const handlePingConnection = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isPinging) return;
    setIsPinging(true);
    await checkServerConnection();
    setTimeout(() => setIsPinging(false), 800);
  }, [isPinging, checkServerConnection]);

  return (
    <div 
      className={`min-h-full w-full flex flex-col transition-colors duration-500 pb-16 relative overflow-hidden ${
        isLight 
          ? 'bg-[#F7F4EE] text-[#1C1B18]' 
          : 'dark bg-[#141210] text-[#F7F4EE]'
      }`}
      dir={isFa ? 'rtl' : 'ltr'}
    >
      {/* LUXURY FLOATING GALLERY HEADER */}
      <header 
        dir="rtl"
        className={`px-2.5 sm:px-6 py-2 sm:py-4 flex items-center justify-between border-b sticky top-0 z-50 backdrop-blur-xl gap-1.5 sm:gap-4 ${getScrollHeaderClass(isHeaderVisible || isMobileMenuOpen)} ${
          isLight 
            ? 'border-[#E2DBD0] bg-[#F7F4EE]/95 shadow-xs' 
            : 'border-white/10 bg-[#181614]/95 shadow-[0_8px_32px_rgba(0,0,0,0.6)]'
        }`}
      >
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
          <a href="/dotgallery" onClick={(e) => { e.preventDefault(); handleNavigateRoute('/dotgallery'); }} className="hidden sm:inline-flex rounded-lg border border-[#D6CEC1] px-2.5 py-1.5 text-[10px] font-bold text-[#1C1B18] hover:bg-[#EFEAE0] dark:border-white/20 dark:text-[#F7F4EE] dark:hover:bg-white/10" aria-label={isFa ? 'بازگشت به گالری هنر dotVisionX' : 'Return to dotVisionX Art Gallery'}>
            {isFa ? 'گالری هنر' : 'Gallery'}
          </a>
          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2.5 min-w-0">
            <span className="text-[11px] sm:text-sm font-black tracking-wider text-[#1C1B18] dark:text-[#F7F4EE] flex items-center gap-1 whitespace-nowrap truncate max-w-[115px] sm:max-w-none">
              {brandFilter ? (
                <span className="text-[#9C7A54] dark:text-[#C4A47C] font-extrabold flex items-center gap-1 truncate">
                  {brandFilter}
                </span>
              ) : (
                'dotVisionX Art'
              )}
            </span>
            {brandFilter ? (
              <button
                onClick={clearBrandFilter}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[8px] sm:text-[9px] font-extrabold bg-[#9C7A54] hover:bg-[#7D5F3E] text-white transition-all cursor-pointer shadow-sm active:scale-95 shrink-0"
              >
                {isFa ? 'اصلی' : 'Main'}
              </button>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 py-0.5">
          <TopHeaderTools
            language={language}
            variant={isLight ? 'light' : 'dark'}
            onOpenCart={onOpenCart}
          />

          {/* DESKTOP INTERACTIVE CONTROLS */}
          <div className="hidden md:flex items-center gap-2 shrink-0">
          <button
            onClick={() => setShowDashboard(prev => !prev)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black tracking-wide transition-all cursor-pointer active:scale-95 border shrink-0 ${
              isLight
                ? 'bg-[#EFE5D8] border-[#D6CEC1] text-[#1C1B18] hover:bg-[#EFEAE0] shadow-xs'
                : 'bg-white/5 border-white/10 text-[#F7F4EE] hover:bg-white/10'
            }`}
            title={isFa ? 'آتلیه و تالارها' : 'Showrooms & Atelier'}
          >
            <Cpu className="w-3.5 h-3.5 text-[#9C7A54] dark:text-[#C4A47C] shrink-0" />
            <span className="whitespace-nowrap">
              {isFa ? 'تالار آثار' : 'Showroom'}
            </span>
          </button>

          <button
            onClick={() => user ? onOpenAccount() : openAuthModal()}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black tracking-wide transition-all cursor-pointer active:scale-95 border shrink-0 ${
              isLight
                ? 'bg-white border-[#E2DBD0] text-[#1C1B18] hover:bg-[#EFEAE0] shadow-xs'
                : 'bg-white/5 border-white/10 text-[#F7F4EE]/85 hover:bg-white/10'
            }`}
          >
            <User className="w-3.5 h-3.5 text-[#9C7A54] dark:text-[#C4A47C] shrink-0" />
            <span className="whitespace-nowrap max-w-[120px] truncate">
              {user ? (user.displayName || 'پروفایل') : (isFa ? 'ورود' : 'Login')}
            </span>
          </button>

          <button
            onClick={handleLangToggle}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black transition-all cursor-pointer active:scale-95 border shrink-0 ${
              isLight 
                ? 'bg-white border-[#E2DBD0] text-[#1C1B18] hover:bg-[#EFEAE0] shadow-xs' 
                : 'bg-white/5 border-white/10 text-[#F7F4EE]/85 hover:bg-white/10'
            }`}
          >
            <Globe className="w-3.5 h-3.5 text-[#9C7A54] dark:text-[#C4A47C] shrink-0" />
            <span className="font-bold text-[9.5px]">{isFa ? 'EN' : 'FA'}</span>
          </button>

          <button
            onClick={handleThemeToggle}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black transition-all cursor-pointer active:scale-95 border shrink-0 ${
              isLight 
                ? 'bg-[#EFEAE0] border-[#D6CEC1] text-[#1C1B18] hover:bg-[#EFE5D8]' 
                : 'bg-white/5 border-white/10 text-[#F7F4EE] hover:bg-white/10'
            }`}
            title={isFa ? 'تغییر رنگ پوسته' : 'Toggle Theme'}
          >
            {isLight ? (
              <>
                <Moon className="w-3.5 h-3.5 text-[#2B2623] shrink-0" />
                <span className="text-[9px] font-black uppercase tracking-wider">{isFa ? 'تیره' : 'Noir'}</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5 text-[#C4A47C] shrink-0" />
                <span className="text-[9px] font-black uppercase tracking-wider">{isFa ? 'روشن' : 'Limestone'}</span>
              </>
            )}
          </button>
          </div>

          {/* MOBILE HAMBURGER MENU BUTTON */}
          <div className="flex md:hidden items-center gap-2 shrink-0">
            <button
              onClick={() => setIsMobileMenuOpen(prev => !prev)}
              aria-label="Toggle Navigation Menu"
              className={`p-2 rounded-xl border transition-all cursor-pointer active:scale-90 flex items-center justify-center ${
                isLight
                  ? 'bg-[#2B2623] text-[#F7F4EE] border-[#2B2623] shadow-md'
                  : 'bg-[#2B2623] border-white/15 text-[#C4A47C]'
              }`}
            >
              {isMobileMenuOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* MOBILE COLLAPSIBLE HAMBURGER DRAWER MENU */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -10, height: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className={`sticky top-[52px] z-40 md:hidden border-b backdrop-blur-2xl px-4 py-3 space-y-2.5 overflow-hidden ${
              isLight
                ? 'bg-[#F7F4EE]/95 border-[#E2DBD0] shadow-xl text-[#1C1B18]'
                : 'bg-[#181614]/95 border-white/10 shadow-2xl text-[#F7F4EE]'
            }`}
          >
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  setShowDashboard(prev => !prev);
                  setIsMobileMenuOpen(false);
                }}
                className={`p-2.5 rounded-xl border flex items-center gap-2 text-xs font-black transition cursor-pointer active:scale-95 ${
                  isLight
                    ? 'bg-[#EFEAE0] border-[#D6CEC1] text-[#1C1B18]'
                    : 'bg-white/5 border-white/10 text-[#F7F4EE]'
                }`}
              >
                <Cpu className="w-4 h-4 text-[#9C7A54] shrink-0" />
                <span>{isFa ? 'تالار آثار' : 'Showroom'}</span>
              </button>

              <button
                onClick={() => {
                  if (user) onOpenAccount(); else openAuthModal();
                  setIsMobileMenuOpen(false);
                }}
                className={`p-2.5 rounded-xl border flex items-center gap-2 text-xs font-black transition cursor-pointer active:scale-95 ${
                  isLight
                    ? 'bg-[#EFEAE0] border-[#D6CEC1] text-[#1C1B18]'
                    : 'bg-white/5 border-white/10 text-[#F7F4EE]'
                }`}
              >
                <User className="w-4 h-4 text-[#9C7A54] shrink-0" />
                <span className="truncate">
                  {user ? (user.displayName || 'پروفایل کاربر') : (isFa ? 'ورود / حساب کاربری' : 'Login / Register')}
                </span>
              </button>

              <button
                onClick={() => {
                  handleLangToggle();
                  setIsMobileMenuOpen(false);
                }}
                className={`p-2.5 rounded-xl border flex items-center gap-2 text-xs font-black transition cursor-pointer active:scale-95 ${
                  isLight
                    ? 'bg-[#EFEAE0] border-[#D6CEC1] text-[#1C1B18]'
                    : 'bg-white/5 border-white/10 text-[#F7F4EE]'
                }`}
              >
                <Globe className="w-4 h-4 text-[#9C7A54] shrink-0" />
                <span>{isFa ? 'زبان: English' : 'Language: فارسی'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E2DBD0] dark:border-white/10">
              <button
                onClick={() => {
                  handleThemeToggle();
                  setIsMobileMenuOpen(false);
                }}
                className={`flex-1 py-2 px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-black transition cursor-pointer active:scale-95 ${
                  isLight
                    ? 'bg-[#EFEAE0] border-[#D6CEC1] text-[#1C1B18]'
                    : 'bg-white/5 border-white/10 text-[#F7F4EE]'
                }`}
              >
                {isLight ? (
                  <>
                    <Moon className="w-4 h-4 text-[#2B2623] shrink-0" />
                    <span>{isFa ? 'حالت گالری تیره' : 'Dark Mode'}</span>
                  </>
                ) : (
                  <>
                    <Sun className="w-4 h-4 text-[#C4A47C] shrink-0" />
                    <span>{isFa ? 'حالت گالری روشن' : 'Light Mode'}</span>
                  </>
                )}
              </button>

              <button
                onClick={handlePingConnection}
                className={`py-2 px-3 rounded-xl border text-[10px] font-black flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer ${
                  serverStatus === 'connected'
                    ? 'bg-[#E8F2EC] text-[#2F684E] border-[#E2DBD0]'
                    : 'bg-[#FAEAEA] text-[#9E3333] border-[#E2DBD0]'
                }`}
              >
                <span>{serverStatus === 'connected' ? (isFa ? `متصل (${serverLatency ?? '?'}ms)` : 'Online') : (isFa ? 'آفلاین' : 'Offline')}</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* HERO / WELCOME HEADER */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 md:py-12 flex flex-col justify-start space-y-10 z-10 relative">

        <section aria-labelledby="studio-tools-title" className="space-y-5">
          <div className={`rounded-[28px] p-6 sm:p-9 border ${isLight ? 'bg-[#EFEAE0] border-[#E2DBD0] text-[#1C1B18]' : 'bg-[#181614] border-white/10 text-[#F7F4EE]'}`}>
            <p className="text-xs font-bold text-[#9C7A54] dark:text-[#C4A47C]">{isFa ? 'استودیو نمایش آثار هنری' : 'ART VISUALIZATION STUDIO'}</p>
            <h2 id="studio-tools-title" className="mt-3 text-2xl font-black sm:text-3xl">{isFa ? 'انتخاب اثر را با دیدن در فضا آغاز کنید' : 'See artworks come to life in your space'}</h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 opacity-80">{isFa ? 'آثار نگارخانه‌های همکار را در فضای خود ببینید، چند اثر را کنار هم مقایسه کنید یا وارد تالار نمایشگاه سه‌بعدی شوید.' : 'Preview curated artworks in your room, compare pieces side by side, or walk a 3D exhibition.'}</p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((category) => {
              const Icon = category.icon;
              return (
                <button key={category.id} type="button" onClick={() => onSelectCategory(category.id)} className={`group flex min-h-40 flex-col items-start rounded-[22px] border p-5 text-start transition hover:-translate-y-0.5 cursor-pointer ${isLight ? 'border-[#E2DBD0] bg-white hover:border-[#9C7A54]' : 'border-white/10 bg-[#181614] hover:border-[#C4A47C]'}`}>
                  <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${isLight ? 'bg-[#EFEAE0] text-[#9C7A54]' : 'bg-white/10 text-[#C4A47C]'}`}><Icon size={20} aria-hidden="true" /></span>
                  <span className="mt-4 text-sm font-black">{isFa ? category.titleFa : category.titleEn}</span>
                  <span className={`mt-2 flex-1 text-xs leading-6 ${isLight ? 'text-[#6E675F]' : 'text-[#F7F4EE]/70'}`}>{isFa ? category.descFa : category.descEn}</span>
                  <span className="mt-4 flex items-center gap-2 text-xs font-bold text-[#9C7A54] dark:text-[#C4A47C]">{isFa ? 'انتخاب و ورود به تالار' : 'Explore'} {isFa ? <ArrowLeft size={15} /> : <ArrowRight size={15} />}</span>
                </button>
              );
            })}
          </div>
        </section>
        
        {/* LUXURY TYPOGRAPHY HERO SECTION WITH SPACIOUS WHITE-SPACE */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className="hidden"
        >
          <div className="flex flex-col items-center justify-center gap-4">
            {brandFilter && (
              <motion.div 
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.5, type: 'spring' }}
                className="h-16 sm:h-20 min-w-[72px] max-w-[220px] px-3.5 py-1.5 rounded-2xl bg-slate-900/90 border-2 border-amber-500/40 flex items-center justify-center text-3xl shadow-xl shadow-amber-500/5 mb-2 shrink-0"
              >
                {resolvedBrand?.companyLogo ? (
                  resolvedBrand.companyLogo.startsWith('data:image') || resolvedBrand.companyLogo.startsWith('http') ? (
                    <img 
                      src={resolvedBrand.companyLogo} 
                      alt={brandFilter} 
                      referrerPolicy="no-referrer"
                      className="max-h-full max-w-full w-auto h-auto object-contain drop-shadow-sm" 
                    />
                  ) : (
                    <span>{resolvedBrand.companyLogo}</span>
                  )
                ) : (
                  <span>🏛️</span>
                )}
              </motion.div>
            )}

            <div className="flex justify-center items-center gap-3">
              <span className="h-[1px] w-12 bg-gradient-to-r from-transparent to-[#9C7A54]/40 dark:to-white/40" />
              <span className="text-[10px] uppercase tracking-[0.3em] text-[#9C7A54] dark:text-[#C4A47C] font-extrabold">
                {brandFilter ? (
                  isFa ? `آتلیه تخصصی ${brandFilter}` : `${brandFilter.toUpperCase()} PRIVATE ATELIER`
                ) : (
                  isFa ? 'آتلیه هنر dotVisionX' : 'dotVisionX ART ATELIER'
                )}
              </span>
              <span className="h-[1px] w-12 bg-gradient-to-l from-transparent to-[#9C7A54]/40 dark:to-white/40" />
            </div>
          </div>
          
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-light tracking-tight leading-tight select-none">
            {brandFilter ? (
              isFa ? (
                <span className="font-extrabold text-[#1C1B18] dark:text-[#F7F4EE]">
                  نمایشگاه و آتلیه آثار {brandFilter}
                </span>
              ) : (
                <span className="font-serif font-light text-[#1C1B18] dark:text-[#F7F4EE]">
                  Gallery Atelier for {brandFilter}
                </span>
              )
            ) : (
              isFa ? (
                <span className="font-extrabold text-[#1C1B18] dark:text-[#F7F4EE]">
                  آتلیه سه‌بعدی گالری هنر dotVisionX
                </span>
              ) : (
                <span className="font-serif font-light text-[#1C1B18] dark:text-[#F7F4EE]">
                  dotVisionX 3D Art Gallery Atelier
                </span>
              )
            )}
          </h1>

          {brandFilter && resolvedBrand?.companySlogan && (
            <p className="text-xs sm:text-sm font-black text-[#9C7A54] dark:text-[#C4A47C] tracking-wider bg-[#EFE5D8] dark:bg-[#2B2623] px-4 py-1.5 rounded-full inline-block border border-[#E2DBD0] dark:border-white/10">
              {resolvedBrand.companySlogan}
            </p>
          )}
          
          <p className={`text-xs md:text-sm max-w-xl mx-auto leading-relaxed font-medium ${isLight ? 'text-[#6E675F]' : 'text-[#F7F4EE]/70'}`}>
            {brandFilter ? (
              resolvedBrand?.companyDescription || (
                isFa ? (
                  `به آتلیه تخصصی نگارخانه ${brandFilter} خوش آمدید. آثار برگزیده این مجموعه را در فضای سه‌بعدی و واقعیت افزوده مشاهده کنید.`
                ) : (
                  `Welcome to the private art atelier of ${brandFilter}. Preview our curated artworks in rich 3D and AR.`
                )
              )
            ) : (
              isFa ? (
                'به استودیو نمایش گالری هنر dotVisionX خوش آمدید. آثار هنری و دست‌بافته‌های اصیل را پیش از انتخاب در فضای خود تجربه کنید.'
              ) : (
                'Welcome to the dotVisionX Art Gallery Atelier. Preview curated artworks, tapestries, and sculptural surfaces in your own space.'
              )
            )}
          </p>

          <div className="pt-2 flex justify-center">
            <div className="h-[1px] w-24 bg-gradient-to-r from-transparent via-[#9C7A54]/30 dark:via-white/30 to-transparent" />
          </div>
        </motion.div>

        {/* QUICK CATEGORY SWITCHER & GALLERY FILTER BAR */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className={`w-full p-3.5 sm:p-4 rounded-3xl border backdrop-blur-xl shadow-sm flex flex-col md:flex-row items-center justify-between gap-4 ${
            isLight ? 'bg-white border-[#E2DBD0]' : 'bg-[#181614]/90 border-white/10 shadow-black/40'
          }`}
        >
          {/* Quick Categories Bar */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 scrollbar-none">
            <span className="text-[10px] font-black uppercase text-[#9C7A54] shrink-0 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#9C7A54]" />
              <span>{isFa ? 'انتخاب سریع دسته:' : 'Categories:'}</span>
            </span>
            {[
              ...activeCategories.map(cat => ({
                id: cat.slug,
                labelFa: cat.nameFa,
                labelEn: cat.nameEn,
              })),
              { id: 'final-selection-test', labelFa: 'آتلیه مقایسه نهایی', labelEn: 'Atelier' },
              { id: 'premade-decor', labelFa: 'نمایش در فضای آماده', labelEn: 'Room Scene' },
            ].map(catItem => (
              <button
                key={catItem.id}
                onClick={() => onSelectCategory(catItem.id as Category)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  isLight 
                    ? 'bg-[#EFEAE0] hover:bg-[#2B2623] hover:text-[#F7F4EE] text-[#1C1B18] border border-[#E2DBD0] active:scale-95' 
                    : 'bg-white/5 hover:bg-[#C4A47C] hover:text-[#181614] text-[#F7F4EE]/85 border border-white/10 active:scale-95'
                }`}
              >
                <span>{isFa ? catItem.labelFa : catItem.labelEn}</span>
              </button>
            ))}
          </div>

          {/* Quick Gallery Filter Dropdown */}
          <div className="flex items-center gap-2 shrink-0 w-full md:w-auto justify-end">
            <span className="text-[10.5px] font-bold text-[#8A8177] shrink-0">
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
              className={`text-xs font-black py-2 px-3 rounded-xl border outline-none cursor-pointer transition ${
                isLight ? 'bg-[#FAF8F4] border-[#D6CEC1] text-[#1C1B18]' : 'bg-black/60 border-white/15 text-[#C4A47C]'
              }`}
            >
              <option value="">{isFa ? 'همه نگارخانه‌های گالری' : 'All Galleries'}</option>
              {allUserProfiles?.filter(u => u.role === 'seller' || u.companyLogo).map(seller => (
                <option key={seller.uid} value={seller.displayName}>
                  {seller.displayName}
                </option>
              ))}
            </select>
            {brandFilter && (
              <button
                onClick={clearBrandFilter}
                className="p-2 rounded-xl bg-[#FAEAEA] hover:opacity-80 text-[#9E3333] transition cursor-pointer"
                title={isFa ? 'حذف فیلتر نگارخانه' : 'Clear filter'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </motion.div>
 
        {/* HORIZONTAL CATEGORY ARTWORK STRIPS */}
        <div className="space-y-12 max-w-6xl mx-auto w-full">
          {categoryStrips.map((strip, stripIdx) => (
            <motion.div
              key={strip.catId}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: stripIdx * 0.1 }}
              className={`p-5 sm:p-6 rounded-[2rem] border transition-all ${
                isLight 
                  ? 'bg-white border-[#E2DBD0]' 
                  : 'bg-[#181614] border-white/10'
              }`}
            >
              {/* Strip Header Row */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 border-b pb-4 border-dashed border-[#E2DBD0] dark:border-white/10">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-[#EFEAE0] border border-[#E2DBD0] flex items-center justify-center text-xl shrink-0">
                    {strip.icon}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base sm:text-lg font-black tracking-tight">
                        {isFa ? strip.titleFa : strip.titleEn}
                      </h2>
                      <span className="px-2 py-0.5 rounded-full bg-[#EFE5D8] text-[#9C7A54] text-[10px] font-bold">
                        {strip.items.length} {isFa ? 'اثر برگزیده' : 'Works'}
                      </span>
                    </div>
                    <p className="text-xs text-[#8A8177] font-medium mt-0.5">
                      {isFa ? strip.subtitleFa : strip.subtitleEn}
                    </p>
                  </div>
                </div>

                {/* View More / All in Category Button */}
                <button
                  onClick={() => onSelectCategory(strip.catId)}
                  className={`min-h-11 px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer self-start sm:self-auto active:scale-95 ${
                    isLight 
                      ? 'bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE]' 
                      : 'bg-[#EFEAE0] hover:bg-white text-[#1C1B18]'
                  }`}
                >
                  <span>{isFa ? 'مشاهده همه آثار' : 'View All'}</span>
                  {isFa ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                </button>
              </div>

              {/* Strip Products Carousel (Horizontal Scroll of 7 products) */}
              <div className="flex items-center gap-4 overflow-x-auto pb-3 pt-1 scrollbar-none snap-x">
                {strip.items.map((item, itemIdx) => {
                  const isItemFavorited = favorites.includes(item.id);
                  return (
                    <motion.div
                      key={item.id}
                      whileHover={{ y: -4 }}
                      onClick={() => onOpenProductModal && onOpenProductModal(item)}
                      onKeyDown={(event) => {
                        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                          event.preventDefault();
                          onOpenProductModal?.(item);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      className={`group shrink-0 w-[200px] sm:w-[220px] rounded-2xl border p-3 flex flex-col justify-between transition-all duration-300 cursor-pointer snap-start relative ${
                        isLight 
                          ? 'bg-[#FAF8F4] hover:bg-white border-[#E2DBD0] hover:border-[#9C7A54]' 
                          : 'bg-white/5 hover:bg-white/10 border-white/10 hover:border-[#C4A47C]'
                      }`}
                    >
                      {/* Artwork Thumbnail */}
                      <div className="w-full aspect-[4/3] rounded-xl overflow-hidden relative border border-black/5 dark:border-white/5 shrink-0 bg-[#EFEAE0] dark:bg-[#141210]">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.titleFa || item.title}
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                            referrerPolicy="no-referrer"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-[#8A8177]">
                            {isFa ? 'بدون تصویر' : 'No Image'}
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent pointer-events-none" />

                        {/* Favorite Button */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavorite(item.id);
                          }}
                          aria-label={isFa ? 'تغییر علاقه‌مندی' : 'Toggle favorite'}
                          aria-pressed={isItemFavorited}
                          className="absolute top-2 left-2 h-11 w-11 flex items-center justify-center rounded-full bg-black/60 hover:bg-black/90 text-white transition cursor-pointer z-10"
                          title={isFa ? 'افزودن به علاقه‌مندی‌ها' : 'Favorite'}
                        >
                          <Heart className={`w-3.5 h-3.5 ${isItemFavorited ? 'fill-[#9E3333] text-[#9E3333]' : 'text-white/90'}`} />
                        </button>

                        {/* Dimensions badge */}
                        <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-md text-[9px] font-bold text-[#F7F4EE] border border-white/10 flex items-center gap-1">
                          <Ruler className="w-2.5 h-2.5 text-[#C4A47C]" />
                          <span>{item.width || 150}×{item.height || 220}</span>
                        </div>
                      </div>

                      {/* Artwork Details */}
                      <div className="mt-2.5 space-y-1 text-right flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between text-[9px] font-bold text-[#8A8177]">
                            <span className="text-[#9C7A54] dark:text-[#C4A47C] truncate max-w-[110px]">{item.sellerName || 'dotVisionX Art'}</span>
                            <span className="uppercase">{item.material || 'Canvas'}</span>
                          </div>
                          <h3 className={`text-xs font-black truncate mt-0.5 ${isLight ? 'text-[#1C1B18]' : 'text-[#F7F4EE]'}`}>
                            {isFa ? (item.titleFa || item.title) : (item.titleEn || item.titleFa || item.title)}
                          </h3>
                        </div>

                        {/* Visual Action Tag */}
                        <div className="pt-2 flex items-center justify-between">
                          <span className="text-xs font-bold text-[#9C7A54] dark:text-[#C4A47C] group-hover:underline flex items-center gap-1">
                            <span>{isFa ? 'مشاهده اثر' : 'View artwork'}</span>
                            <Sparkles className="w-3 h-3" />
                          </span>
                          <span className={`text-[8.5px] font-mono font-bold px-1.5 py-0.5 rounded ${
                            isLight ? 'bg-[#EFEAE0] text-[#6E675F]' : 'bg-white/10 text-[#F7F4EE]/80'
                          }`}>
                            #{itemIdx + 1}
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>
          ))}
        </div>

        {/* PARTNER GALLERIES SHOWCASE */}
        <div className={`p-6 sm:p-8 rounded-[2.5rem] border space-y-6 max-w-6xl mx-auto w-full ${
          isLight 
            ? 'bg-[#EFEAE0] border-[#E2DBD0]' 
            : 'bg-[#181614] border-white/10'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4 border-dashed border-[#D6CEC1] dark:border-white/10">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#EFE5D8] dark:bg-[#2B2623] text-[#9C7A54] dark:text-[#C4A47C] flex items-center justify-center font-black text-2xl shadow-sm shrink-0">
                <Building className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-black tracking-tight">
                  {isFa ? 'نگارخانه‌ها و هنرمندان برگزیده گالری' : 'Featured Partner Galleries'}
                </h2>
                <p className="text-xs text-[#6E675F] dark:text-[#F7F4EE]/70 font-medium mt-0.5">
                  {isFa ? 'هر نگارخانه دارای صفحه اختصاصی، فهرست آثار و آتلیه نمایش سه‌بعدی است' : 'Each partner gallery maintains its own curated exhibition and 3D atelier'}
                </p>
              </div>
            </div>
          </div>

          {/* Galleries Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {allUserProfiles?.filter(u => u.role === 'seller' || u.companyLogo).map((seller) => {
              const isSelected = brandFilter && (
                brandFilter.toLowerCase().trim() === (seller.displayName || '').toLowerCase().trim()
              );
              return (
                <div
                  key={seller.uid}
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between space-y-3 ${
                    isSelected 
                      ? 'bg-[#EFE5D8] border-[#9C7A54] ring-2 ring-[#9C7A54]/30' 
                      : isLight ? 'bg-white border-[#E2DBD0] hover:border-[#9C7A54] shadow-xs' : 'bg-white/5 border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 rounded-xl bg-white border border-[#E2DBD0] shadow-xs flex items-center justify-center p-1 overflow-hidden shrink-0">
                      {seller.companyLogo ? (
                        <img src={seller.companyLogo} alt={seller.displayName} referrerPolicy="no-referrer" className="max-h-full max-w-full object-contain" />
                      ) : (
                        <Building2 className="w-5 h-5 text-[#9C7A54]" />
                      )}
                    </div>
                    <div className="overflow-hidden">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-xs font-black truncate">{seller.displayName}</h3>
                      </div>
                      {seller.companySlogan && (
                        <p className="text-[10px] text-[#8A8177] truncate mt-0.5">{seller.companySlogan}</p>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      selectBrand?.(seller.displayName);
                      onSelectCategory('final-selection-test');
                    }}
                    className={`w-full min-h-11 py-2 px-3 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5 ${
                      isSelected 
                        ? 'bg-[#2B2623] text-[#F7F4EE]' 
                        : isLight ? 'bg-[#EFEAE0] hover:bg-[#E2DBD0] text-[#1C1B18]' : 'bg-white/10 hover:bg-white/15 text-[#F7F4EE]'
                    }`}
                  >
                    <span>{isFa ? 'ورود به نگارخانه اختصاصی' : 'Enter Gallery'}</span>
                    {isFa ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </main>

      {/* FOOTER */}
      <footer className="mt-auto py-8 pb-24 text-center text-[11px] font-bold text-[#6E675F] dark:text-[#F7F4EE]/70 px-6 space-y-3 z-10 relative">
        <nav className="flex flex-wrap items-center justify-center gap-5 text-xs font-bold text-[#9C7A54] dark:text-[#C4A47C]">
          <a
            href="/about"
            onClick={(e) => { e.preventDefault(); handleNavigateRoute('/about'); }}
            className="hover:underline"
          >
            {isFa ? 'درباره گالری' : 'About Us'}
          </a>
          <a
            href="/contact"
            onClick={(e) => { e.preventDefault(); handleNavigateRoute('/contact'); }}
            className="hover:underline"
          >
            {isFa ? 'تماس با ما' : 'Contact Us'}
          </a>
          <a
            href="/blog"
            onClick={(e) => { e.preventDefault(); handleNavigateRoute('/blog'); }}
            className="hover:underline"
          >
            {isFa ? 'مجله هنر dotVisionX' : 'Art Journal'}
          </a>
          <a
            href="/terms"
            onClick={(e) => { e.preventDefault(); handleNavigateRoute('/terms'); }}
            className="hover:underline"
          >
            {isFa ? 'قوانین و مقررات' : 'Terms'}
          </a>
          <a
            href="/privacy"
            onClick={(e) => { e.preventDefault(); handleNavigateRoute('/privacy'); }}
            className="hover:underline"
          >
            {isFa ? 'حریم خصوصی' : 'Privacy'}
          </a>
          <a
            href="/return-policy"
            onClick={(e) => { e.preventDefault(); handleNavigateRoute('/return-policy'); }}
            className="hover:underline"
          >
            {isFa ? 'شرایط مرجوعی' : 'Returns'}
          </a>
        </nav>
        <p className="tracking-widest text-[9px] opacity-80">© 2026 dotVisionX ART GALLERY ATELIER</p>
        <p className="opacity-70 text-[10px] leading-relaxed max-w-md mx-auto">
          {isFa 
            ? 'پلتفرم نمایش سه‌بعدی و واقعیت افزوده گالری هنر dotVisionX؛ پیوند میان هنر اصیل و فضای زندگی معاصر.' 
            : 'dotVisionX Augmented Reality Art Gallery engine. Crafted for collectors, artists, and architectural curators.'}
        </p>
      </footer>

      {/* Modals & Portals */}
      <AnimatePresence>
        {showDashboard && (
          <DashboardPanels 
            language={language} 
            theme={theme}
            onClose={handleCloseDashboard} 
            onLaunchSim={handleLaunchSim}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
