/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import { 
  Check, 
  Sparkles, 
  Search, 
  ArrowRight, 
  ArrowLeft, 
  Layers, 
  ImageOff,
  CheckCircle2
} from 'lucide-react';
import { Language } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { RUG_MATERIALS } from '../../data';
import { isProductPubliclyVisible } from '../../utils/productVisibility';
import { getEffectiveProductCategorySlug, resolveBaseType } from '../../utils/productCategories';
import { resolveProductDescription } from '../../utils/galleryFilters';

interface Select5RugsStepProps {
  onBack: () => void;
  onProceedToDecor: (selectedRugs: any[]) => void;
  language: Language;
  theme: 'light' | 'dark';
  initialSelectedRugs?: any[];
}

export default function Select5RugsStep({
  onBack,
  onProceedToDecor,
  language,
  theme,
  initialSelectedRugs = [],
}: Select5RugsStepProps) {
  const isFa = language === 'fa';
  const isLight = theme === 'light';

  const { products, allProducts, brandFilter, favorites, categories } = useAuth();
  const [selectedRugs, setSelectedRugs] = useState<any[]>(() => initialSelectedRugs.slice(0, 5));
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'rug' | 'table-rug' | 'favorites'>('all');

  // Build active list of available artworks for curated room fitting (floor rugs + wall/panel art)
  const catalogItems = useMemo<any[]>(() => {
    const rawList = ((allProducts && allProducts.length > 0) ? allProducts : products).filter(
      item => isProductPubliclyVisible(item)
    );

    let list: any[] = rawList.filter(item => {
      const slug = getEffectiveProductCategorySlug(item, categories);
      const base = resolveBaseType(slug, categories);
      return base === 'rug' || base === 'table-rug' || !item.category;
    });

    if (brandFilter) {
      const brandMatches = list.filter(
        p => p.sellerName?.toLowerCase().trim() === brandFilter.toLowerCase().trim()
      );
      if (brandMatches.length > 0) list = brandMatches;
    }

    if (list.length === 0) {
      return RUG_MATERIALS as any[];
    }

    return list;
  }, [allProducts, products, brandFilter, categories]);

  // Filtered by search and activeTab (favorites sorted first)
  const filteredItems = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    const matched = catalogItems.filter((item: any) => {
      const title = String(item.titleFa || item.title || item.nameFa || '').toLowerCase();
      const code = String(item.id || item.code || '').toLowerCase();
      const desc = resolveProductDescription(item, isFa ? 'fa' : 'en').toLowerCase();
      const matchesSearch = !query || title.includes(query) || code.includes(query) || desc.includes(query);
      if (!matchesSearch) return false;

      if (activeTab === 'favorites') {
        return Boolean(favorites?.includes(item.id));
      }
      if (activeTab === 'rug' || activeTab === 'table-rug') {
        const slug = item.category ? getEffectiveProductCategorySlug(item, categories) : 'rug';
        return resolveBaseType(slug, categories) === activeTab;
      }
      return true;
    });

    if (!favorites || favorites.length === 0) return matched;
    return [...matched].sort((a, b) => {
      const aFav = favorites.includes(a.id) ? 1 : 0;
      const bFav = favorites.includes(b.id) ? 1 : 0;
      return bFav - aFav;
    });
  }, [catalogItems, searchQuery, activeTab, favorites, categories, isFa]);

  const toggleSelectRug = (rug: any) => {
    const exists = selectedRugs.some(r => r.id === rug.id);
    if (exists) {
      setSelectedRugs(prev => prev.filter(r => r.id !== rug.id));
    } else {
      if (selectedRugs.length >= 5) {
        return; // Max 5 items reached
      }
      setSelectedRugs(prev => [...prev, rug]);
    }
  };

  const isReady = selectedRugs.length >= 1 && selectedRugs.length <= 5;

  const tabs: { id: typeof activeTab; labelFa: string; labelEn: string }[] = [
    { id: 'all', labelFa: 'همه آثار', labelEn: 'All Artworks' },
    { id: 'rug', labelFa: 'فرش و هنر کف', labelEn: 'Rugs & Floor Art' },
    { id: 'table-rug', labelFa: 'تابلو و دیوار', labelEn: 'Wall Art' },
    { id: 'favorites', labelFa: 'علاقه‌مندی‌ها', labelEn: 'Favorites' },
  ];

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className={`min-h-[100dvh] ${isLight ? 'bg-[#F7F4EE] text-[#1C1B18]' : 'bg-[#141210] text-[#F7F4EE]'} p-4 md:p-8 transition-colors`}>
      {/* Top Header */}
      <div className="max-w-7xl mx-auto mb-8">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <button
            onClick={onBack}
            className={`min-h-11 flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
              isLight ? 'bg-white hover:bg-[#EFEAE0] text-[#1C1B18] shadow-sm border border-[#E2DBD0]' : 'bg-[#181614] hover:bg-[#2B2623] text-[#EAE4DB] border border-white/10'
            }`}
          >
            {isFa ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
            <span>{isFa ? 'بازگشت به استودیو' : 'Back to Studio'}</span>
          </button>

          <div className="flex items-center gap-3">
            <div className={`px-3.5 py-1.5 rounded-full border text-xs font-semibold flex items-center gap-2 ${
              isLight ? 'bg-[#EFE5D8] border-[#9C7A54]/30 text-[#7D5F3E]' : 'bg-[#C4A47C]/15 border-[#C4A47C]/30 text-[#C4A47C]'
            }`}>
              <Sparkles className="w-3.5 h-3.5 text-[#9C7A54]" />
              <span>{isFa ? 'گام نخست: انتخاب ۱ تا ۵ اثر' : 'Step 1: Select 1 to 5 Artworks'}</span>
            </div>
          </div>
        </div>

        {/* Title & Description */}
        <div className="text-center max-w-2xl mx-auto mb-8">
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight mb-3">
            {isFa ? 'انتخاب فرش و آثار برای چیدمان در فضا' : 'Select Artworks to Test in Curated Rooms'}
          </h1>
          <p className={`text-sm md:text-base ${isLight ? 'text-[#6E675F]' : 'text-[#B5AEA4]'}`}>
            {isFa 
              ? 'بین ۱ تا ۵ اثر و فرش دست‌بافت را انتخاب کنید تا در آتلیه فضاسازی کنار مبلمان بررسی شوند.'
              : 'Choose between 1 and 5 artworks to test in the decor visualizer with sofa fabric switching.'}
          </p>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-5">
          {tabs.map(tab => {
            const isTabActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-10 rounded-xl border px-3.5 text-xs font-bold transition cursor-pointer ${
                  isTabActive
                    ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE]'
                    : isLight
                      ? 'border-[#E2DBD0] bg-white text-[#6E675F] hover:border-[#9C7A54]'
                      : 'border-white/10 bg-[#181614] text-[#B5AEA4] hover:border-[#C4A47C]'
                }`}
              >
                {isFa ? tab.labelFa : tab.labelEn}
              </button>
            );
          })}
        </div>

        {/* Search & Counter Bar */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-6">
          <div className="relative w-full md:w-96">
            <Search className="w-4 h-4 absolute start-3.5 top-1/2 -translate-y-1/2 text-[#8A8177]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isFa ? 'جستجو بر اساس عنوان یا شناسنامه اثر...' : 'Search by artwork title or code...'}
              className={`w-full ps-10 pe-4 py-2.5 rounded-xl text-sm transition-all outline-none ${
                isLight 
                  ? 'bg-white border border-[#E2DBD0] focus:border-[#9C7A54] shadow-sm text-[#1C1B18]' 
                  : 'bg-[#181614] border border-white/10 focus:border-[#C4A47C] text-[#F7F4EE]'
              }`}
            />
          </div>

          {/* Progress Indicator Badge */}
          <div className={`px-4 py-2 rounded-xl border text-sm font-semibold flex items-center gap-3 ${
            isReady 
              ? 'bg-[#E8F2EC] border-[#2F684E]/30 text-[#2F684E]' 
              : 'bg-[#FAF1E2] border-[#A66E24]/30 text-[#A66E24]'
          }`}>
            <Layers className="w-4 h-4" />
            <span>
              {isFa 
                ? `${selectedRugs.length} از ۵ اثر انتخاب شده`
                : `${selectedRugs.length} of 5 Selected`}
            </span>
            {isReady && <CheckCircle2 className="w-4 h-4 text-[#2F684E]" />}
          </div>
        </div>
      </div>

      {/* Rug Grid */}
      {filteredItems.length === 0 ? (
        <div className="max-w-xl mx-auto mb-48 md:mb-28 rounded-2xl border border-dashed border-[#D6CEC1] bg-white/80 p-8 text-center">
          <p className="text-sm font-bold text-[#1C1B18]">
            {isFa ? 'اثری در این بخش یافت نشد.' : 'No artworks matched this filter.'}
          </p>
        </div>
      ) : (
      <div className="max-w-7xl mx-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 mb-48 md:mb-28">
        {filteredItems.map((item, idx) => {
          const isSelected = selectedRugs.some(r => r.id === item.id);
          const rugTitle = item.titleFa || item.title || item.nameFa || (isFa ? `اثر کد ${item.id}` : `Artwork #${item.id}`);
          const rugDesc = resolveProductDescription(item, isFa ? 'fa' : 'en');
          const imgUrl = item.imageUrl || item.customTextureUrl || '';

          return (
            <motion.div
              key={item.id || idx}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => toggleSelectRug(item)}
              onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleSelectRug(item); } }}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              className={`relative rounded-2xl overflow-hidden cursor-pointer border-2 transition-all shadow-sm group ${
                isSelected 
                  ? 'border-[#9C7A54] ring-2 ring-[#9C7A54]/30'
                  : isLight 
                    ? 'border-[#E2DBD0] bg-white hover:border-[#9C7A54]/60' 
                    : 'border-white/10 bg-[#181614] hover:border-[#C4A47C]/50'
              }`}
            >
              <div className={`aspect-[3/4] relative overflow-hidden flex items-center justify-center ${isLight ? 'bg-[#EFEAE0]' : 'bg-[#2B2623]'}`}>
                {imgUrl ? (
                  <img
                    src={imgUrl}
                    alt={rugTitle}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <ImageOff size={28} className="text-[#8A8177]" aria-hidden="true" />
                )}

                {/* Overlay Selection Checkmark Badge */}
                <div className={`absolute top-2.5 left-2.5 transition-all duration-200 ${
                  isSelected ? 'scale-100 opacity-100' : 'scale-75 opacity-0 group-hover:opacity-100 group-hover:scale-90'
                }`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center shadow-md border border-white/40 ${
                    isSelected ? 'bg-[#9C7A54] text-[#F7F4EE] font-black' : 'bg-[#181614]/80 text-[#F7F4EE] backdrop-blur-md'
                  }`}>
                    <Check className="w-5 h-5 stroke-[3]" />
                  </div>
                </div>

                {/* Badge Number when selected */}
                {isSelected && (
                  <div className="absolute top-2.5 right-2.5 bg-[#2B2623] text-[#F7F4EE] font-black text-xs px-2.5 py-1 rounded-full shadow-md border border-[#9C7A54]/40">
                    #{selectedRugs.findIndex(r => r.id === item.id) + 1}
                  </div>
                )}
              </div>

              {/* Title & Subtitle */}
              <div className="p-3">
                <h3 className="font-bold text-xs md:text-sm line-clamp-1 truncate">
                  {rugTitle}
                </h3>
                {rugDesc && (
                  <p className="text-[11px] text-[#6E675F] mt-0.5 line-clamp-1">{rugDesc}</p>
                )}
                {item.price != null && <p className="mt-1 text-xs font-bold">{Number(item.price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}</p>}
                <p className="text-[11px] text-[#8A8177] mt-0.5 truncate">
                  {item.code ? `کد: ${item.code}` : (item.sellerName || (isFa ? 'اثر برگزیده گالری' : 'Curated Artwork'))}
                </p>
              </div>
            </motion.div>
          );
        })}
      </div>
      )}

      {/* Floating Bottom Action Drawer */}
      <div className={`fixed bottom-0 left-0 right-0 z-50 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t backdrop-blur-xl shadow-2xl transition-colors ${
        isLight ? 'bg-[#FAF8F4]/95 border-[#E2DBD0]' : 'bg-[#181614]/95 border-white/10'
      }`}>
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          {/* Selected Slots Thumbnails */}
          <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
            <span className={`text-xs font-semibold whitespace-nowrap ml-2 ${isLight ? 'text-[#6E675F]' : 'text-[#B5AEA4]'}`}>
              {isFa ? 'آثار انتخابی:' : 'Selected:'}
            </span>

            {[0, 1, 2, 3, 4].map((slotIdx) => {
              const item = selectedRugs[slotIdx];
              return (
                <div
                  key={slotIdx}
                  className={`w-12 h-14 rounded-xl border-2 overflow-hidden relative flex-shrink-0 flex items-center justify-center text-xs font-bold transition-all ${
                    item 
                      ? `border-[#9C7A54] shadow-sm ${isLight ? 'bg-[#EFEAE0]' : 'bg-[#2B2623]'}` 
                      : isLight ? 'border-dashed border-[#D6CEC1] text-[#8A8177]' : 'border-dashed border-white/15 text-[#8A8177]'
                  }`}
                >
                  {item ? (
                    <>
                      <img
                        src={item.imageUrl || item.customTextureUrl}
                        alt="selected"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedRugs(prev => prev.filter(r => r.id !== item.id));
                        }}
                        aria-label={isFa ? 'حذف اثر از انتخاب' : 'Remove selected artwork'}
                        className="absolute top-0 right-0 w-7 h-7 rounded-full bg-[#2B2623] text-[#F7F4EE] flex items-center justify-center text-base shadow cursor-pointer"
                      >
                        ×
                      </button>
                    </>
                  ) : (
                    <span>{slotIdx + 1}</span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Next Button */}
          <button
            disabled={!isReady}
            onClick={() => isReady && onProceedToDecor(selectedRugs)}
            className={`w-full md:w-auto px-8 py-3.5 rounded-2xl text-sm font-bold flex items-center justify-center gap-3 transition-all shadow-sm ${
              isReady 
                ? 'bg-[#2B2623] text-[#F7F4EE] hover:bg-[#171412] cursor-pointer' 
                : isLight ? 'bg-[#EFEAE0] text-[#8A8177] cursor-not-allowed opacity-70' : 'bg-white/10 text-[#8A8177] cursor-not-allowed opacity-70'
            }`}
          >
            <span>
              {isFa 
                ? isReady ? 'گام بعد: انتخاب فضای نمایش' : 'لطفاً حداقل ۱ اثر انتخاب کنید'
                : isReady ? 'Proceed to Room Selection' : 'Select at least 1 artwork'}
            </span>
            {isFa ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
