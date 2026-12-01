/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Check, 
  Sparkles, 
  Search, 
  ArrowRight, 
  ArrowLeft, 
  Trash2, 
  Layers, 
  Info,
  CheckCircle2
} from 'lucide-react';
import { Language } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { RUG_MATERIALS } from '../../data';
import { isProductPubliclyVisible } from '../../utils/productVisibility';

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

  const { products, allProducts, brandFilter, favorites } = useAuth();
  const [selectedRugs, setSelectedRugs] = useState<any[]>(() => initialSelectedRugs.slice(0, 5));
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'persian' | 'modern' | 'handwoven'>('all');

  // Build active list of available rugs/floorings
  const catalogItems = useMemo(() => {
    const rawList = ((allProducts && allProducts.length > 0) ? allProducts : products).filter(
      item => isProductPubliclyVisible(item)
    );
    
    // Filter by brand if active
    let list = rawList.filter(item => ['rug', 'carpet', 'premade-decor', ''].includes((item.category || '').toLowerCase().trim()));
    if (brandFilter) {
      const brandMatches = list.filter(
        p => p.sellerName?.toLowerCase().trim() === brandFilter.toLowerCase().trim()
      );
      if (brandMatches.length > 0) list = brandMatches;
    }

    // Combine database products with built-in presets
    const combined = [...list];
    
    // Fallback preset rugs if list is empty
    if (combined.length === 0) {
      return RUG_MATERIALS;
    }

    return combined;
  }, [allProducts, products, brandFilter]);

  // Filtered by search and tabs (favorites sorted first)
  const filteredItems = useMemo(() => {
    const matched = catalogItems.filter(item => {
      const title = (item.titleFa || item.title || item.nameFa || '').toLowerCase();
      const code = (item.id || item.code || '').toLowerCase();
      const query = searchQuery.toLowerCase();
      const matchesSearch = title.includes(query) || code.includes(query);

      if (!matchesSearch) return false;
      return true;
    });
    if (!favorites || favorites.length === 0) return matched;
    return [...matched].sort((a, b) => {
      const aFav = favorites.includes(a.id) ? 1 : 0;
      const bFav = favorites.includes(b.id) ? 1 : 0;
      return bFav - aFav;
    });
  }, [catalogItems, searchQuery, favorites]);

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
              <span>{isFa ? 'گام نخست: انتخاب ۱ تا ۵ فرش و اثر' : 'Step 1: Select 1 to 5 Artworks'}</span>
            </div>
          </div>
        </div>

        {/* Title & Description */}
        <div className="text-center max-w-2xl mx-auto mb-8">
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight mb-3">
            {isFa ? 'انتخاب فرش و آثار برای چیدمان در فضا' : 'Select Rugs to Test in Curated Rooms'}
          </h1>
          <p className={`text-sm md:text-base ${isLight ? 'text-[#6E675F]' : 'text-[#B5AEA4]'}`}>
            {isFa 
              ? 'بین ۱ تا ۵ اثر و فرش دست‌بافت را انتخاب کنید تا در آتلیه فضاسازی کنار مبلمان بررسی شوند.'
              : 'Choose between 1 and 5 rug models to test in the decor visualizer with sofa fabric switching.'}
          </p>
        </div>

        {/* Search & Counter Bar */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-6">
          <div className="relative w-full md:w-96">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A8177]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isFa ? 'جستجو بر اساس عنوان یا شناسنامه اثر...' : 'Search by artwork title or code...'}
              className={`w-full pl-10 pr-4 py-2.5 rounded-xl text-sm transition-all outline-none ${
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
      <div className="max-w-7xl mx-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 mb-48 md:mb-28">
        {filteredItems.map((item, idx) => {
          const isSelected = selectedRugs.some(r => r.id === item.id);
          const rugTitle = item.titleFa || item.title || item.nameFa || (isFa ? `فرش کد ${item.id}` : `Rug #${item.id}`);
          const imgUrl = item.imageUrl || item.customTextureUrl || 'https://images.unsplash.com/photo-1600121848594-d8644e57abab?auto=format&fit=crop&w=600&q=80';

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
              <div className={`aspect-[3/4] relative overflow-hidden ${isLight ? 'bg-[#EFEAE0]' : 'bg-[#2B2623]'}`}>
                <img
                  src={imgUrl}
                  alt={rugTitle}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />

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
                {item.price != null && <p className="mt-1 text-xs font-bold">{Number(item.price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}</p>}
                <p className="text-[11px] text-[#8A8177] mt-0.5 truncate">
                  {item.code ? `کد: ${item.code}` : (isFa ? 'اثر برگزیده گالری' : 'Curated Artwork')}
                </p>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Floating Bottom Action Drawer */}
      <div className={`fixed bottom-0 left-0 right-0 z-40 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t backdrop-blur-xl shadow-2xl transition-colors ${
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
