/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { showAppToast } from './common/Toast';
import { 
  Sparkles, 
  ArrowLeft, 
  Search, 
  Heart, 
  Check, 
  Plus, 
  Upload, 
  Globe, 
  Copy, 
  CheckCircle2, 
  Building2, 
  Layers, 
  Filter, 
  Trash2,
  ExternalLink,
  ShieldCheck,
  Zap,
  Lock,
  Loader2
} from 'lucide-react';
import { Language } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { RUG_MATERIALS, TABLO_RUG_MATERIALS, SCULPTURE_MATERIALS } from '../data';
import { preloadImage } from '../utils/imageCompressor';
import { TouchScrollContainer } from './common/TouchScrollContainer';
import { createSlug } from '../utils/seo';
import { resolveBaseType, doesProductMatchCategory, BASE_TYPE_LABELS } from '../utils/productCategories';
import { isProductPubliclyVisible } from '../utils/productVisibility';

interface CompanyProductsScreenProps {
  onBackHome: () => void;
  onProceedTo3DSim: (selectedRugs: any[]) => void;
  language: Language;
  setLanguage: React.Dispatch<React.SetStateAction<Language>>;
  theme: 'light' | 'dark';
  setTheme: React.Dispatch<React.SetStateAction<'light' | 'dark'>>;
  initialSelectedItems?: any[];
}

export default function CompanyProductsScreen({
  onBackHome,
  onProceedTo3DSim,
  language,
  setLanguage,
  theme,
  setTheme,
  initialSelectedItems = []
}: CompanyProductsScreenProps) {
  const isFa = language === 'fa';
  const isLight = theme === 'light';

  const authContext = useAuth();
  const { 
    brandFilter, 
    allUserProfiles, 
    products, 
    allProducts, 
    favorites, 
    toggleFavorite, 
    clearBrandFilter,
    categories: authCategories,
    activeCategories,
    storeCollections,
  } = authContext;

  // Active brand details
  const activeBrandProfile = useMemo(() => {
    if (!brandFilter || !allUserProfiles) return null;
    const filterLower = brandFilter.toLowerCase().trim();
    const slugFilter = createSlug(filterLower);
    const compactFilter = filterLower.replace(/[\s_-]+/g, '');
    return allUserProfiles.find(u => {
      const dFa = (u.displayName || '').toLowerCase().trim();
      const dEn = (u.displayNameEn || '').toLowerCase().trim();
      const uId = (u.uid || '').toLowerCase().trim();
      return (
        dFa === filterLower ||
        dEn === filterLower ||
        uId === filterLower ||
        createSlug(dFa) === slugFilter ||
        createSlug(dEn) === slugFilter ||
        dFa.replace(/[\s_-]+/g, '') === compactFilter ||
        dEn.replace(/[\s_-]+/g, '') === compactFilter
      );
    }) || null;
  }, [brandFilter, allUserProfiles]);

  useEffect(() => {
    if (activeBrandProfile?.defaultLanguage) {
      setLanguage(activeBrandProfile.defaultLanguage);
    }
  }, [activeBrandProfile?.defaultLanguage, setLanguage]);

  const activeCompanyName = (isFa ? activeBrandProfile?.displayName : activeBrandProfile?.displayNameEn) 
    || activeBrandProfile?.displayName 
    || activeBrandProfile?.displayNameEn 
    || brandFilter 
    || (isFa ? 'نگارخانه و آتلیه اختصاصی dotVisionX' : 'dotVisionX Art Atelier');
  const activeCompanySlogan = activeBrandProfile?.companySlogan || (isFa ? 'نمایشگاه آنلاین و آتلیه نمایش سه‌بعدی آثار هنری' : 'Official Online Exhibition & AR Art Atelier');

  // URL / Website path string
  const currentDomain = typeof window !== 'undefined' ? window.location.host : 'www.dotvisionx.com';
  const brandSlug = (activeBrandProfile?.displayNameEn || activeBrandProfile?.displayName || brandFilter || 'dotvisionx-gallery')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-');
  const companyWebsiteUrl = `${currentDomain}/dotgallery/${brandSlug}`;

  const [copiedUrl, setCopiedUrl] = useState(false);
  const [activeTab, setActiveTab] = useState<'company-all' | 'favorites'>('company-all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [customRugs, setCustomRugs] = useState<any[]>([]);
  const [selectedItems, setSelectedItems] = useState<any[]>(() => initialSelectedItems.slice(0, 5).map(item => ({ ...item, nameFa: item.nameFa || item.titleFa, nameEn: item.nameEn || item.titleEn, customTextureUrl: item.customTextureUrl || item.imageUrl })));

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(`https://${companyWebsiteUrl}`);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const normalizeCategory = (cat?: string): string => resolveBaseType(cat, authCategories);

  const lockedCategory = selectedItems.length > 0 ? normalizeCategory(selectedItems[0].categorySlug || selectedItems[0].category) : null;

  const brandCollections = useMemo(() => {
    if (!activeBrandProfile) return [];
    return storeCollections.filter(c => c.sellerId === activeBrandProfile.uid);
  }, [storeCollections, activeBrandProfile]);

  // Combine products from context, S3 uploads, and presets
  const allCatalogItems = useMemo(() => {
    const suspendedIds = new Set<string>(
      (allUserProfiles || []).filter(u => u.role === 'seller' && u.isSuspended).map(u => String(u.uid))
    );
    const rawList = ((allProducts && allProducts.length > 0) ? allProducts : products).filter(
      p => isProductPubliclyVisible(p, suspendedIds)
    );

    let items = rawList.map(p => ({
      id: p.id,
      nameFa: p.titleFa,
      nameEn: p.titleEn,
      type: p.material || 'rug',
      descriptionFa: p.descriptionFa || '',
      descriptionEn: p.descriptionEn || '',
      baseColor: p.color || '#1e293b',
      accentColor: '#111111',
      thumbnailGradient: `linear-gradient(135deg, ${p.color || '#1e293b'}, #0f172a)`,
      imageUrl: p.imageUrl,
      price: p.price,
      customTextureUrl: p.imageUrl,
      category: p.category || 'rug',
      categorySlug: p.categorySlug || p.category || 'rug',
      collectionId: p.collectionId || null,
      tags: p.tags || [],
      sellerName: p.sellerName || 'dotVisionX Prime',
      sellerId: p.sellerId
    }));

    // If brandFilter is set, show items matching sellerName or sellerId or activeBrandProfile
    if (brandFilter) {
      const cleanFilter = brandFilter.toLowerCase().trim();
      const slugFilter = createSlug(cleanFilter);
      const compactFilter = cleanFilter.replace(/[\s_-]+/g, '');
      const profNameFa = (activeBrandProfile?.displayName || '').toLowerCase().trim();
      const profNameEn = (activeBrandProfile?.displayNameEn || '').toLowerCase().trim();
      const profUid = (activeBrandProfile?.uid || '').toLowerCase().trim();

      const brandMatched = items.filter(i => {
        const sName = (i.sellerName || '').toLowerCase().trim();
        const sId = (i.sellerId || '').toLowerCase().trim();
        return (
          sName === cleanFilter ||
          createSlug(sName) === slugFilter ||
          sName.replace(/[\s_-]+/g, '') === compactFilter ||
          (profNameFa && sName === profNameFa) ||
          (profNameEn && sName === profNameEn) ||
          (profNameFa && createSlug(sName) === createSlug(profNameFa)) ||
          (profNameEn && createSlug(sName) === createSlug(profNameEn)) ||
          (profUid && sId === profUid)
        );
      });

      items = brandMatched;
    }

    // Only add presets if brandFilter is NOT set (public main catalog)
    const presetRugs = !brandFilter ? RUG_MATERIALS.map(item => ({ ...item, category: 'rug', sellerName: 'dotVisionX Presets' })) : [];
    const presetTablos = !brandFilter ? TABLO_RUG_MATERIALS.map(item => ({ ...item, category: 'table-rug', sellerName: 'dotVisionX Presets' })) : [];
    const presetSculptures = !brandFilter ? SCULPTURE_MATERIALS.map(item => ({ ...item, category: 'sculpture', sellerName: 'dotVisionX Presets' })) : [];

    const combined = [...items, ...customRugs, ...presetRugs, ...presetTablos, ...presetSculptures];
    
    // Deduplicate by ID
    const map = new Map();
    combined.forEach(item => {
      if (!map.has(item.id)) {
        map.set(item.id, item);
      }
    });

    return Array.from(map.values());
  }, [allProducts, products, brandFilter, customRugs, activeBrandProfile]);

  // Filter and sort items based on Tab, Category, Search, and Category Lock
  const filteredDisplayItems = useMemo(() => {
    const items = allCatalogItems.filter(item => {
      // Tab filter
      if (activeTab === 'favorites') {
        if (!favorites.includes(item.id)) return false;
      }

      // Collection filter
      if (selectedCollectionId) {
        const colObj = brandCollections.find(c => c.id === selectedCollectionId);
        const matchesColId = item.collectionId === selectedCollectionId;
        const matchesColTag = colObj && (item.tags || []).some(
          (t: string) =>
            t.toLowerCase() === `collection:${colObj.nameFa.toLowerCase()}` ||
            (colObj.nameEn && t.toLowerCase() === `collection:${colObj.nameEn.toLowerCase()}`)
        );
        if (!matchesColId && !matchesColTag) return false;
      }

      // Category filter
      if (selectedCategory !== 'all') {
        if (!doesProductMatchCategory(item, selectedCategory, authCategories)) return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const nFa = (item.nameFa || '').toLowerCase();
        const nEn = (item.nameEn || '').toLowerCase();
        const desc = (item.descriptionFa || '').toLowerCase();
        return nFa.includes(q) || nEn.includes(q) || desc.includes(q);
      }

      return true;
    });

    // Re-sort items: favorites always first (respecting category lock priority when an item is selected)
    return [...items].sort((a, b) => {
      if (lockedCategory) {
        const aCat = normalizeCategory(a.categorySlug || a.category);
        const bCat = normalizeCategory(b.categorySlug || b.category);
        const aUnlocked = aCat === lockedCategory || selectedItems.some(i => i.id === a.id);
        const bUnlocked = bCat === lockedCategory || selectedItems.some(i => i.id === b.id);
        if (aUnlocked && !bUnlocked) return -1;
        if (!aUnlocked && bUnlocked) return 1;
      }
      const aFav = favorites.includes(a.id) ? 1 : 0;
      const bFav = favorites.includes(b.id) ? 1 : 0;
      return bFav - aFav;
    });
  }, [allCatalogItems, activeTab, favorites, selectedCategory, selectedCollectionId, brandCollections, searchQuery, lockedCategory, selectedItems, authCategories]);

  // Favorite items count
  const favoriteItemsCount = useMemo(() => {
    return allCatalogItems.filter(item => favorites.includes(item.id)).length;
  }, [allCatalogItems, favorites]);

  // Pagination state (10 items per page)
  const ITEMS_PER_PAGE = 10;
  const [currentPage, setCurrentPage] = useState<number>(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, selectedCategory, selectedCollectionId, searchQuery, brandFilter]);

  useEffect(() => {
    setSelectedCollectionId('');
  }, [brandFilter]);

  const totalPages = Math.ceil(filteredDisplayItems.length / ITEMS_PER_PAGE) || 1;

  const paginatedDisplayItems = useMemo(() => {
    return filteredDisplayItems.slice(0, currentPage * ITEMS_PER_PAGE);
  }, [filteredDisplayItems, currentPage]);

  // Handle custom image upload (Object URL for local atelier preview — never Base64)
  const handleCustomUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const objectUrl = URL.createObjectURL(file);
    const newCustom: any = {
      id: `custom_company_${Date.now()}`,
      nameFa: `طرح آپلودی اختصاصی ${customRugs.length + 1}`,
      nameEn: `Custom Company Upload #${customRugs.length + 1}`,
      type: 'custom',
      descriptionFa: 'تصویر آپلود شده توسط کاربر برای آتلیه شرکت',
      descriptionEn: 'User uploaded custom material texture',
      baseColor: '#2563eb',
      accentColor: '#1d4ed8',
      thumbnailGradient: 'linear-gradient(135deg, #2563eb, #1e40af)',
      customTextureUrl: objectUrl,
      imageUrl: objectUrl,
      category: 'rug',
      sellerName: activeCompanyName
    };

    setCustomRugs(prev => [newCustom, ...prev]);
    if (selectedItems.length < 5) {
      setSelectedItems(prev => [...prev, newCustom]);
    }
    e.target.value = '';
  };

  const getCategoryLabel = (catStr: string, isFaLang: boolean) => {
    const base = normalizeCategory(catStr);
    const meta = BASE_TYPE_LABELS.find(b => b.id === base);
    if (meta) return isFaLang ? meta.fa : meta.en;
    return base;
  };

  const handleToggleSelect = (item: any) => {
    const isSelected = selectedItems.some(i => i.id === item.id);
    if (isSelected) {
      setSelectedItems(prev => prev.filter(i => i.id !== item.id));
    } else {
      const itemCat = normalizeCategory(item.categorySlug || item.category);
      if (lockedCategory && lockedCategory !== itemCat) {
        showAppToast({
          type: 'warning',
          title: isFa ? 'قفل دسته‌بندی انیمیشن' : 'Category Lock',
          message: isFa
            ? `تمامی فایل‌های انتخابی باید از یک دسته باشند. دسته فعال فعلی: «${getCategoryLabel(lockedCategory, true)}».`
            : `All items must belong to the same category ("${getCategoryLabel(lockedCategory, false)}").`,
        });
        return;
      }
      if (selectedItems.length >= 5) {
        showAppToast({
          type: 'warning',
          title: isFa ? 'حداکثر ۵ اثر هنری قابل انتخاب است' : 'Maximum 5 artworks',
          message: isFa ? 'حداکثر ۵ اثر می‌توانید برای نمایش و مقایسه هم‌زمان انتخاب کنید.' : 'Up to 5 artworks allowed.',
        });
        return;
      }
      setSelectedItems(prev => [...prev, item]);
    }
  };

  const [isLaunchingSim, setIsLaunchingSim] = useState(false);

  const handleStartSim = async () => {
    let itemsToProceed = selectedItems;
    if (itemsToProceed.length === 0) {
      const favItems = allCatalogItems.filter(item => favorites.includes(item.id));
      if (favItems.length > 0) {
        const cat = normalizeCategory(favItems[0].category);
        const sameCatFavs = favItems.filter(item => normalizeCategory(item.category) === cat).slice(0, 5);
        itemsToProceed = sameCatFavs.length > 0 ? sameCatFavs : favItems.slice(0, 5);
      } else {
        const firstCategory = normalizeCategory(allCatalogItems[0]?.category);
        itemsToProceed = allCatalogItems.filter(item => normalizeCategory(item.category) === firstCategory).slice(0, 2);
      }
    }
    setIsLaunchingSim(true);
    try {
      await Promise.all(
        itemsToProceed.map(item => {
          const url = item.customTextureUrl || item.imageUrl;
          return url ? preloadImage(url).catch(() => null) : Promise.resolve();
        })
      );
    } catch (err) {
      console.warn('Sim preloading notice:', err);
    } finally {
      setIsLaunchingSim(false);
    }
    onProceedTo3DSim(itemsToProceed);
  };

  return (
    <div className={`w-full min-h-screen flex flex-col justify-between relative ${
      isLight ? 'bg-[#F7F4EE] text-[#1C1B18]' : 'bg-[#141210] text-[#F7F4EE]'
    }`} dir={isFa ? 'rtl' : 'ltr'}>

      {/* TOP HEADER & GALLERY URL BAR */}
      <header className={`px-4 py-3 border-b flex flex-col gap-3 sticky top-0 z-40 backdrop-blur-xl ${
        isLight ? 'border-[#E2DBD0] bg-[#F7F4EE]/95' : 'border-white/10 bg-[#181614]/95'
      }`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={onBackHome}
              className={`h-11 w-11 flex items-center justify-center rounded-full cursor-pointer transition active:scale-90 ${
                isLight ? 'hover:bg-[#EFEAE0] text-[#1C1B18]' : 'hover:bg-white/5 text-[#F7F4EE]/80'
              }`}
              title={isFa ? 'بازگشت به صفحه اصلی' : 'Back to Home'}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase text-[#9C7A54] tracking-wider">
                  {isFa ? 'گالری هنر dotVisionX' : 'dotVisionX Art Gallery'}
                </span>
              </div>
              <h1 className="text-sm md:text-base font-black tracking-tight flex items-center gap-2 mt-0.5">
                <span>{isFa ? 'انتخاب نهایی آثار' : 'Final curation'}</span>
                {activeBrandProfile && (
                  <ShieldCheck className="w-4 h-4 text-[#2F684E]" title={isFa ? 'نگارخانه تاییدشده' : 'Verified Gallery'} />
                )}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button type="button" onClick={handleCopyUrl} className={`sm:hidden min-h-11 px-2 text-[10px] font-bold rounded-xl ${isLight ? 'bg-white text-[#1C1B18] border border-[#E2DBD0]' : 'bg-white/10 text-[#F7F4EE]'}`}>{copiedUrl ? (isFa ? 'کپی شد' : 'Copied') : (isFa ? 'کپی نشانی' : 'Copy link')}</button>
            <button
              onClick={() => setLanguage(isFa ? 'en' : 'fa')}
              className={`px-3 py-1.5 text-[10.5px] font-black rounded-xl transition active:scale-95 cursor-pointer ${
                isLight ? 'bg-[#EFEAE0] hover:bg-[#E2DBD0] text-[#1C1B18]' : 'bg-white/5 hover:bg-white/10 text-[#F7F4EE]'
              }`}
            >
              {isFa ? 'English' : 'فارسی'}
            </button>
            <button
              onClick={() => setTheme(isLight ? 'dark' : 'light')}
              className={`p-2 rounded-xl transition active:scale-95 cursor-pointer ${
                isLight ? 'bg-[#EFEAE0] hover:bg-[#E2DBD0] text-[#1C1B18]' : 'bg-white/5 hover:bg-white/10 text-[#F7F4EE]'
              }`}
            >
              {isLight ? '🌙' : '☀️'}
            </button>
          </div>
        </div>

        {/* BROWSER STYLE URL BAR */}
        <div className={`p-2 rounded-xl border hidden sm:flex items-center justify-between text-xs ${
          isLight ? 'bg-white border-[#E2DBD0] text-[#6E675F]' : 'bg-black/40 border-white/10 text-[#F7F4EE]/80'
        }`}>
          <div className="flex items-center gap-2 overflow-hidden">
            <Globe className="w-3.5 h-3.5 text-[#9C7A54] shrink-0" />
            <span className="text-[10px] sm:text-xs font-mono font-bold text-[#9C7A54] truncate" dir="ltr">
              {companyWebsiteUrl}
            </span>
          </div>
          <button
            onClick={handleCopyUrl}
            className={`px-2.5 py-1 rounded-lg text-[9.5px] font-black flex items-center gap-1 transition cursor-pointer active:scale-95 shrink-0 ${
              copiedUrl 
                ? 'bg-[#2F684E] text-white' 
                : (isLight ? 'bg-[#EFEAE0] hover:bg-[#E2DBD0] text-[#1C1B18]' : 'bg-white/10 hover:bg-white/20 text-[#F7F4EE]')
            }`}
          >
            {copiedUrl ? (
              <>
                <Check className="w-3 h-3" />
                <span>{isFa ? 'کپی شد' : 'Copied'}</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>{isFa ? 'کپی نشانی' : 'Copy URL'}</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* MAIN CONTAINER */}
      <div className="flex-1 max-w-7xl mx-auto w-full px-4 pt-6 pb-48 md:p-6 md:pb-36 space-y-6">

        {/* HERO GALLERY BANNER */}
        <div className={`p-5 sm:p-7 rounded-3xl border relative overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
          isLight 
            ? 'bg-[#EFEAE0] border-[#E2DBD0]' 
            : 'bg-[#181614] border-white/10'
        }`}>
          <div className="max-w-xl space-y-2"><p className="text-xs font-bold text-[#9C7A54]">{isFa ? 'با اطمینان انتخاب کنید' : 'Curate with confidence'}</p><h2 className="text-xl sm:text-2xl font-black leading-relaxed">{isFa ? 'آثار دلخواهتان را کنار هم بررسی کنید' : 'Compare your favorite artworks'}</h2><p className={`text-xs sm:text-sm leading-7 ${isLight ? 'text-[#6E675F]' : 'text-[#F7F4EE]/75'}`}>{isFa ? 'تا ۵ اثر هنری از یک دسته انتخاب کنید و آن‌ها را پیش از تصمیم نهایی در فضای خود ببینید.' : 'Choose up to five artworks from one category and preview them in your space.'}</p></div>
          <div className="flex items-center gap-4 z-10">
            {activeBrandProfile?.companyLogo ? (
              <div className="h-16 min-w-[64px] max-w-[180px] px-3 py-1.5 rounded-2xl bg-white border border-[#D6CEC1] shadow-sm shrink-0 flex items-center justify-center">
                <img 
                  src={activeBrandProfile.companyLogo} 
                  alt={activeCompanyName} 
                  referrerPolicy="no-referrer"
                  className="max-h-full max-w-full w-auto h-auto object-contain" 
                />
              </div>
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-[#2B2623] text-[#C4A47C] flex items-center justify-center font-black text-2xl shadow-md shrink-0">
                <Building2 className="w-8 h-8" />
              </div>
            )}

            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h2 className="text-base md:text-lg font-black tracking-tight">
                  {brandFilter ? activeCompanyName : (isFa ? 'نگارخانه‌ها و هنرمندان همکار' : 'Partner Galleries')}
                </h2>
                {activeBrandProfile && <span className="px-2 py-0.5 rounded-full bg-[#EFE5D8] text-[#9C7A54] text-[9px] font-black uppercase">{isFa ? 'نگارخانه همکار' : 'Partner gallery'}</span>}
              </div>
              <p className={`text-xs font-medium leading-relaxed ${isLight ? 'text-[#6E675F]' : 'text-[#F7F4EE]/70'}`}>
                {brandFilter ? activeCompanySlogan : (isFa ? 'آثار برگزیده را از میان مجموعه نگارخانه‌های همکار انتخاب کنید.' : 'Select works from our partner galleries.')}
              </p>
              <div className={`flex items-center gap-4 text-[10px] font-bold pt-1 ${isLight ? 'text-[#8A8177]' : 'text-[#F7F4EE]/60'}`}>
                <span>{allCatalogItems.length} {isFa ? 'اثر هنری' : 'artworks'}</span>
                <span>{favoriteItemsCount} {isFa ? 'برگزیده در علاقه‌مندی‌ها' : 'Favorites'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* TABS & FILTERS BAR */}
        <div className="space-y-4">
          
          {/* Main Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 border-dashed border-[#E2DBD0] dark:border-white/10">
            <div className={`inline-flex p-1 rounded-2xl border text-xs font-bold ${
              isLight ? 'bg-[#EFEAE0] border-[#E2DBD0]' : 'bg-black/30 border-white/10'
            }`}>
              <button
                onClick={() => setActiveTab('company-all')}
                className={`px-5 py-2.5 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-2 ${
                  activeTab === 'company-all'
                    ? (isLight ? 'bg-white text-[#1C1B18] shadow-sm' : 'bg-[#2B2623] text-[#F7F4EE]')
                    : (isLight ? 'text-[#6E675F] hover:text-[#1C1B18]' : 'text-[#F7F4EE]/65 hover:text-[#F7F4EE]')
                }`}
              >
                <Building2 className="w-4 h-4 text-[#9C7A54]" />
                <span>{isFa ? `همه آثار (${allCatalogItems.length})` : `All artworks (${allCatalogItems.length})`}</span>
              </button>

              <button
                onClick={() => setActiveTab('favorites')}
                className={`px-5 py-2.5 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-2 ${
                  activeTab === 'favorites'
                    ? (isLight ? 'bg-white text-[#1C1B18] shadow-sm' : 'bg-[#2B2623] text-[#F7F4EE]')
                    : (isLight ? 'text-[#6E675F] hover:text-[#1C1B18]' : 'text-[#F7F4EE]/65 hover:text-[#F7F4EE]')
                }`}
              >
                <Heart className={`w-4 h-4 ${favoriteItemsCount > 0 ? 'fill-[#9E3333] text-[#9E3333]' : ''}`} />
                <span>{isFa ? `علاقه‌مندی‌ها (${favoriteItemsCount})` : `Favorites (${favoriteItemsCount})`}</span>
              </button>
            </div>

            {/* Search Input */}
            <div className="relative min-w-[240px]">
              <Search className="w-4 h-4 text-[#8A8177] absolute right-3 top-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isFa ? 'جستجو در نام آثار و سبک‌ها...' : 'Search artworks...'}
                className={`w-full py-2.5 pr-9 pl-4 text-xs rounded-xl border outline-none transition ${
                  isLight ? 'bg-white border-[#E2DBD0] text-[#1C1B18] focus:border-[#9C7A54]' : 'bg-black/40 border-white/10 text-[#F7F4EE] focus:border-[#C4A47C]/50'
                }`}
              />
            </div>
          </div>

          {/* Category Filter Pills & Lock Banner */}
          <div className="space-y-3">
            {lockedCategory && (
              <div className={`p-3 rounded-2xl border flex items-center justify-between text-xs font-bold transition-all shadow-sm ${
                isLight ? 'bg-[#FAF1E2] border-[#E2DBD0] text-[#1C1B18]' : 'bg-[#2B2623] border-[#C4A47C]/30 text-[#C4A47C]'
              }`}>
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#9C7A54] shrink-0" />
                  <span>
                    {isFa
                      ? `قفل هماهنگی دسته فعال است: فقط آثار «${getCategoryLabel(lockedCategory, true)}» قابل انتخاب هستند.`
                      : `Category Lock: Only "${getCategoryLabel(lockedCategory, false)}" artworks can be selected.`}
                  </span>
                </div>
                <button
                  onClick={() => setSelectedItems([])}
                  className="px-3 py-1 rounded-xl bg-[#9C7A54] text-white text-[10px] font-black cursor-pointer hover:bg-[#7D5F3E] transition active:scale-95 shadow-sm shrink-0"
                >
                  {isFa ? 'پاکسازی و لغو قفل' : 'Clear & Unlock'}
                </button>
              </div>
            )}

            <TouchScrollContainer className="gap-2 pb-1">
              {(() => {
                const catTabs = [
                  { id: 'all', nameFa: 'همه گروه‌ها', nameEn: 'All Categories', baseType: null as string | null },
                  ...activeCategories.map(c => ({
                    id: c.slug,
                    nameFa: c.nameFa,
                    nameEn: c.nameEn,
                    baseType: c.baseType,
                  })),
                  { id: 'premade-decor', nameFa: 'دیدن فرش در دکور آماده', nameEn: 'Premade Room Scenes', baseType: 'rug' },
                ];

                return catTabs.map(cat => {
                  const isCatLocked = lockedCategory !== null && cat.id !== 'all' && cat.baseType !== lockedCategory;
                  return (
                    <button
                      key={cat.id}
                      onClick={() => {
                        if (isCatLocked) {
                          showAppToast({
                            type: 'warning',
                            title: isFa ? `دسته‌بندی «${cat.nameFa}» قفل است` : `Category "${cat.nameEn}" is locked`,
                            message: isFa
                              ? 'برای استفاده از این دسته، ابتدا انتخاب‌های فعلی را پاک کنید.'
                              : 'Clear current selections first.',
                          });
                          return;
                        }
                        setSelectedCategory(cat.id);
                      }}
                      className={`px-3.5 py-1.5 rounded-xl text-[11px] font-black shrink-0 transition active:scale-95 cursor-pointer flex items-center gap-1.5 ${
                        isCatLocked
                          ? 'opacity-50 cursor-not-allowed bg-[#EFEAE0] text-[#8A8177] dark:bg-white/5 dark:text-[#8A8177]'
                          : selectedCategory === cat.id
                          ? 'bg-[#2B2623] text-[#F7F4EE] shadow-sm'
                          : isLight ? 'bg-white border border-[#E2DBD0] text-[#1C1B18] hover:bg-[#EFEAE0]' : 'bg-white/5 border border-white/10 text-[#F7F4EE]/80 hover:bg-white/10'
                      }`}
                    >
                      {isCatLocked && <Lock className="w-3 h-3 text-[#9C7A54]" />}
                      <span>{isFa ? cat.nameFa : cat.nameEn}</span>
                    </button>
                  );
                });
              })()}
            </TouchScrollContainer>

            {brandCollections.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[10.5px] font-bold text-[#8A8177]">
                  {isFa ? 'مجموعه‌های نگارخانه:' : 'Collections:'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedCollectionId('')}
                  className={`px-3 py-1 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                    selectedCollectionId === ''
                      ? 'bg-[#2B2623] text-[#F7F4EE]'
                      : isLight ? 'bg-white border border-[#E2DBD0] text-[#1C1B18]' : 'bg-white/5 border border-white/10 text-[#F7F4EE]/80'
                  }`}
                >
                  {isFa ? 'همه مجموعه‌ها' : 'All'}
                </button>
                {brandCollections.map(col => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => setSelectedCollectionId(selectedCollectionId === col.id ? '' : col.id)}
                    className={`px-3 py-1 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                      selectedCollectionId === col.id
                        ? 'bg-[#2B2623] text-[#F7F4EE]'
                        : isLight ? 'bg-white border border-[#E2DBD0] text-[#1C1B18]' : 'bg-white/5 border border-white/10 text-[#F7F4EE]/80'
                    }`}
                  >
                    {isFa ? col.nameFa : col.nameEn || col.nameFa}
                  </button>
                ))}
              </div>
            )}
          </div>

        </div>

        {/* ARTWORKS GRID DISPLAY */}
        {filteredDisplayItems.length === 0 ? (
          <div className={`p-16 rounded-3xl border border-dashed text-center flex flex-col items-center justify-center space-y-3 ${
            isLight ? 'bg-white border-[#E2DBD0] text-[#6E675F]' : 'bg-black/20 border-white/10 text-[#F7F4EE]/70'
          }`}>
            <Heart className="w-10 h-10 text-[#9C7A54]/50" />
            <div className="space-y-1">
              <h3 className="text-sm font-black">
                {activeTab === 'favorites' 
                  ? (isFa ? 'هیچ اثری در علاقه‌مندی‌های شما قرار ندارد.' : 'No favorited artworks yet.')
                  : (isFa ? 'هیچ اثری با این فیلتر یافت نشد.' : 'No artworks found matching filters.')}
              </h3>
              <p className="text-xs text-[#8A8177] max-w-sm">
                {activeTab === 'favorites'
                  ? (isFa ? 'برای افزودن آثار به فهرست برگزیده‌ها، روی نماد قلب در گالری کلیک کنید.' : 'Click the heart icon on any artwork to save it to your favorites.')
                  : (isFa ? 'می‌توانید واژه جستجو را تغییر داده یا تصویر جدید آپلود کنید.' : 'Try adjusting your search query or upload a custom artwork.')}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-6 pb-28">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {paginatedDisplayItems.map((item) => {
                const isSelected = selectedItems.some(i => i.id === item.id);
                const isFavorited = favorites.includes(item.id);
                const selectedIdx = selectedItems.findIndex(i => i.id === item.id);
                const itemCat = normalizeCategory(item.categorySlug || item.category);
                const isItemLocked = lockedCategory !== null && itemCat !== lockedCategory && !isSelected;

                return (
                  <div
                    key={item.id}
                    onClick={() => handleToggleSelect(item)}
                    className={`group relative rounded-2xl overflow-hidden border cursor-pointer transition-all flex flex-col justify-between p-3 shadow-sm ${
                      isItemLocked
                        ? 'border-[#E2DBD0] opacity-60'
                        : isSelected
                        ? isLight
                          ? 'ring-2 ring-[#9C7A54] border-[#9C7A54] bg-[#EFE5D8]'
                          : 'ring-2 ring-[#C4A47C] border-[#C4A47C] bg-[#2B2623]'
                        : isLight 
                        ? 'border-[#E2DBD0] hover:border-[#9C7A54] bg-white hover:shadow-md' 
                        : 'border-white/10 hover:border-white/25 bg-[#181614] hover:shadow-lg'
                    }`}
                  >
                    {/* Category Lock Overlay */}
                    {isItemLocked && (
                      <div className="absolute inset-0 bg-black/70 backdrop-blur-[1px] z-20 flex flex-col items-center justify-center p-2 text-center transition-all">
                        <Lock className="w-5 h-5 text-[#C4A47C] mb-1" />
                        <span className="text-[9.5px] font-black text-[#EFE5D8] leading-tight">
                          {isFa ? 'دسته غیر هم‌خوان' : 'Category Locked'}
                        </span>
                      </div>
                    )}

                    {/* Photo area */}
                    <div className="w-full aspect-[4/3] rounded-xl overflow-hidden relative shrink-0 bg-[#EFEAE0]">
                      {(item.imageUrl || item.customTextureUrl) ? (
                        <img 
                          src={item.customTextureUrl || item.imageUrl} 
                          alt={item.nameFa} 
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" 
                          referrerPolicy="no-referrer"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full" style={{ background: item.thumbnailGradient || item.baseColor }} />
                      )}

                      {/* Top Heart Favorite Button */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavorite(item.id);
                        }}
                        aria-label={isFa ? 'تغییر علاقه‌مندی' : 'Toggle favorite'}
                        aria-pressed={isFavorited}
                        className="absolute top-2 left-2 w-11 h-11 flex items-center justify-center rounded-full bg-black/60 hover:bg-black/90 border border-white/20 hover:scale-110 transition z-10 cursor-pointer"
                        title={isFa ? 'افزودن به علاقه‌مندی‌ها' : 'Toggle Favorite'}
                      >
                        <Heart className={`w-3.5 h-3.5 ${isFavorited ? 'fill-[#9E3333] text-[#9E3333]' : 'text-white'}`} />
                      </button>

                      {/* Selection Indicator */}
                      {isSelected && (
                        <div className="absolute top-2 right-2 px-2.5 py-1 rounded-full bg-[#2B2623] text-[#F7F4EE] text-[9.5px] font-black flex items-center gap-1 z-10 shadow-md">
                          <Check className="w-3 h-3" />
                          <span>{isFa ? `اثر ${selectedIdx + 1}` : `#${selectedIdx + 1}`}</span>
                        </div>
                      )}
                    </div>

                    {/* Bottom Artwork Info */}
                    <div className="mt-2.5 space-y-1 text-right flex-1 flex flex-col justify-between">
                      <div>
                        <span className="text-xs font-bold text-[#9C7A54] block">
                          {item.sellerName || activeCompanyName}
                        </span>
                        <h4 className={`text-sm font-black leading-5 mt-1 ${isLight ? 'text-[#1C1B18]' : 'text-[#F7F4EE]'}`}>
                          {isFa ? (item.nameFa || item.titleFa) : (item.nameEn || item.titleEn)}
                        </h4>
                        <p className="mt-1 text-xs font-bold tabular-nums">{(item as any).price != null ? `${Number((item as any).price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${isFa ? 'تومان' : 'tomans'}` : (isFa ? 'ارزش استعلامی' : 'Price on request')}</p>

                        <p className={`text-[9.5px] leading-relaxed mt-1 ${
                          isLight 
                            ? (isSelected ? 'font-medium bg-[#FAF8F4] p-2 rounded-xl border border-[#D6CEC1] text-[#1C1B18]' : 'text-[#6E675F] line-clamp-1')
                            : (isSelected ? 'font-medium bg-black/40 p-2 rounded-xl border border-white/10 text-[#F7F4EE]/85' : 'text-[#F7F4EE]/70 line-clamp-1')
                        }`}>
                          {(isFa ? item.descriptionFa : item.descriptionEn) || (isFa ? 'اثر هنری با جزئیات اصیل' : 'Curated artwork')}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredDisplayItems.length > 0 && <div className="flex flex-col items-center gap-3 py-3"><span className="text-xs text-[#8A8177]" aria-live="polite">{isFa ? `نمایش ${paginatedDisplayItems.length.toLocaleString('fa-IR')} از ${filteredDisplayItems.length.toLocaleString('fa-IR')} اثر` : `Showing ${paginatedDisplayItems.length} of ${filteredDisplayItems.length} artworks`}</span>{currentPage < totalPages && <button type="button" onClick={() => setCurrentPage(page => page + 1)} className="min-h-11 rounded-full border border-[#D6CEC1] px-7 text-sm font-bold text-[#1C1B18] hover:bg-[#EFEAE0] cursor-pointer">{isFa ? 'نمایش آثار بیشتر' : 'Show more artworks'}</button>}</div>}
          </div>
        )}

      </div>

      {/* FLOATING BOTTOM COMPARISON & SIMULATION TRAY */}
      <div className={`fixed bottom-0 inset-x-0 z-50 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t backdrop-blur-2xl transition-all ${
        isLight ? 'bg-[#F7F4EE]/95 border-[#E2DBD0] shadow-[0_-10px_30px_rgba(0,0,0,0.08)]' : 'bg-[#181614]/95 border-white/10 shadow-[0_-10px_30px_rgba(0,0,0,0.5)]'
      }`}>
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          
          {/* Selected thumbnails preview strip */}
          <div className="flex items-center gap-3 w-full md:w-auto overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            <span className="text-[10px] font-black uppercase text-[#8A8177] shrink-0">
              {isFa ? `انتخاب‌شده جهت مقایسه (${selectedItems.length}/5):` : `Selected for 3D Preview (${selectedItems.length}/5):`}
            </span>

            {selectedItems.length === 0 ? (
              <span className="text-[10.5px] font-bold text-[#9C7A54]">
                {isFa ? 'برای مقایسه، روی آثار بالا کلیک کنید' : 'Click on artworks above to select'}
              </span>
            ) : (
              <div className="flex items-center gap-2">
                {selectedItems.map((sItem, idx) => (
                  <div key={sItem.id} className="relative group shrink-0">
                    <img 
                      src={sItem.customTextureUrl || sItem.imageUrl} 
                      alt={sItem.nameFa || 'selected'} 
                      referrerPolicy="no-referrer"
                      className="w-10 h-8 rounded-lg object-cover border-2 border-[#9C7A54]" 
                    />
                    <span className="absolute -top-1 -right-1 w-4 h-4 bg-[#2B2623] text-[#F7F4EE] text-[8px] font-black rounded-full flex items-center justify-center border border-white">
                      {idx + 1}
                    </span>
                    <button
                      onClick={() => setSelectedItems(prev => prev.filter(i => i.id !== sItem.id))}
                      aria-label={isFa ? `حذف ${sItem.nameFa || 'اثر'} از انتخاب` : `Remove ${sItem.nameEn || 'artwork'}`}
                      className="absolute -top-2 -left-2 h-6 w-6 bg-[#2B2623] text-[#F7F4EE] rounded-full transition flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SIMULATION LAUNCH CTA */}
          <button
            disabled={isLaunchingSim}
            onClick={handleStartSim}
            className={`w-full md:w-auto min-h-12 px-8 py-3 rounded-2xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-black text-xs transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer ${
              isLaunchingSim ? 'opacity-80 cursor-wait' : ''
            }`}
          >
            {isLaunchingSim ? (
              <>
                <Loader2 className="w-4.5 h-4.5 animate-spin text-[#F7F4EE]" />
                <span>{isFa ? 'در حال آماده‌سازی تصاویر آثار برای آتلیه...' : 'Loading Artwork Textures...'}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4.5 h-4.5 text-[#C4A47C]" />
                <span>
                  {isFa 
                    ? (selectedItems.length ? 'ادامه و نمایش انتخاب‌ها در فضا' : 'ادامه با انتخاب خودکار آثار')
                    : (selectedItems.length ? 'Continue to preview' : 'Continue with automatic selection')}
                </span>
              </>
            )}
          </button>

        </div>
      </div>

    </div>
  );
}
