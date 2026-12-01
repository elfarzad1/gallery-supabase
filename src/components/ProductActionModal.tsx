import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Camera, 
  Sparkles, 
  Layers, 
  Maximize2, 
  Ruler, 
  Building2, 
  Heart, 
  Share2, 
  ChevronLeft, 
  ChevronRight,
  Palette,
  Tag,
  CheckCircle2
} from 'lucide-react';
import { Language } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { showAppToast } from './common/Toast';

interface ProductActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: any | null;
  language: Language;
  theme: 'light' | 'dark';
  onLaunchAR: (product: any) => void;
  onLaunchDecor: (product: any) => void;
  onLaunchAtelier: (product: any) => void;
  onLaunch3DSim: (product: any) => void;
  onViewSellerBoutique?: (sellerName: string) => void;
}

export default function ProductActionModal({
  isOpen,
  onClose,
  product,
  language,
  theme,
  onLaunchAR,
  onLaunchDecor,
  onLaunchAtelier,
  onLaunch3DSim,
  onViewSellerBoutique
}: ProductActionModalProps) {
  const isFa = language === 'fa';
  const isLight = theme === 'light';
  const { favorites, toggleFavorite, allUserProfiles } = useAuth();

  if (!isOpen || !product) return null;

  const isFavorited = favorites.includes(product.id);

  // Find seller details
  const sellerProfile = allUserProfiles?.find(
    u => u.displayName?.toLowerCase().trim() === (product.sellerName || product.seller_name || '').toLowerCase().trim()
  );

  const sellerLogo = sellerProfile?.companyLogo || product.sellerLogo;
  const sellerName = product.sellerName || product.seller_name || sellerProfile?.displayName || (isFa ? 'گالری هنر dotVisionX' : 'dotVisionX Art Gallery');

  const getCategoryTitle = (cat?: string) => {
    switch (cat) {
      case 'rug':
        return isFa ? 'آثار کف و بافت‌های دست‌ساز' : 'Handwoven Rugs & Floor Art';
      case 'table-rug':
        return isFa ? 'تابلو، نقاشی و قاب‌های هنری' : 'Paintings & Wall Artworks';
      case 'sculpture':
        return isFa ? 'مجسمه و آثار حجمی (۳بعدی و AR)' : 'Sculptures & 3D Works';
      default:
        return isFa ? 'اثر هنری' : 'Artwork';
    }
  };

  const handleCopyLink = () => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('productId', product.id);
      navigator.clipboard.writeText(url.toString());
      showAppToast({
        type: 'success',
        title: isFa ? 'پیوند مستقیم اثر کپی شد' : 'Artwork link copied!',
      });
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
        {/* Backdrop blur */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/75 backdrop-blur-md"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 20 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className={`relative w-full max-w-4xl max-h-[92vh] rounded-3xl border shadow-2xl overflow-hidden flex flex-col z-10 ${
            isLight ? 'bg-[#F7F4EE] border-[#E2DBD0] text-[#1C1B18]' : 'bg-[#181614] border-[#2B2623] text-[#F7F4EE]'
          }`}
          dir={isFa ? 'rtl' : 'ltr'}
        >
          {/* Header */}
          <div className={`p-4 sm:p-5 border-b flex items-center justify-between gap-3 ${
            isLight ? 'border-[#E2DBD0] bg-[#FAF8F4]' : 'border-[#2B2623] bg-[#141210]'
          }`}>
            <div className="flex items-center gap-3">
              {sellerLogo ? (
                <div className="h-10 min-w-[40px] max-w-[120px] px-2 py-1 rounded-xl bg-white border border-[#9C7A54]/30 shadow-sm flex items-center justify-center overflow-hidden">
                  <img src={sellerLogo} alt={sellerName} referrerPolicy="no-referrer" className="max-h-full max-w-full object-contain" />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-xl bg-[#EFE5D8] text-[#9C7A54] flex items-center justify-center font-bold">
                  <Building2 className="w-5 h-5" />
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase text-[#9C7A54] tracking-wider">
                    {getCategoryTitle(product.category)}
                  </span>
                </div>
                <h3 className="text-sm font-black tracking-tight">{sellerName}</h3>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={handleCopyLink}
                className={`p-2 rounded-xl border transition active:scale-95 cursor-pointer ${
                  isLight ? 'border-[#E2DBD0] hover:bg-[#EFEAE0] text-[#6E675F]' : 'border-[#2B2623] hover:bg-[#2B2623] text-[#C4A47C]'
                }`}
                title={isFa ? 'کپی پیوند مستقیم اثر' : 'Copy link'}
              >
                <Share2 className="w-4 h-4" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFavorite(product.id);
                }}
                className={`p-2 rounded-xl border transition active:scale-95 cursor-pointer ${
                  isFavorited
                    ? 'border-[#9E3333]/30 bg-[#FAEAEA] text-[#9E3333]'
                    : isLight ? 'border-[#E2DBD0] hover:bg-[#EFEAE0] text-[#6E675F]' : 'border-[#2B2623] hover:bg-[#2B2623] text-[#C4A47C]'
                }`}
                title={isFa ? 'افزودن به آثار نشان‌شده' : 'Favorite'}
              >
                <Heart className={`w-4 h-4 ${isFavorited ? 'fill-[#9E3333]' : ''}`} />
              </button>
              <button
                onClick={onClose}
                className={`p-2 rounded-xl border transition active:scale-95 cursor-pointer ${
                  isLight ? 'border-[#E2DBD0] hover:bg-[#EFEAE0] text-[#6E675F]' : 'border-[#2B2623] hover:bg-[#2B2623] text-[#C4A47C]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Modal Content Scroll Area */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              
              {/* Product Photo & Badges (5 cols) */}
              <div className="md:col-span-5 space-y-3">
                <div className={`relative aspect-square rounded-2xl overflow-hidden border shadow-inner ${
                  isLight ? 'border-[#E2DBD0] bg-[#EFEAE0]' : 'border-[#2B2623] bg-[#141210]'
                }`}>
                  <img
                    src={product.customTextureUrl || product.imageUrl}
                    alt={product.titleFa || product.title}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent pointer-events-none" />
                  
                  {/* Floating Badges */}
                  <div className="absolute bottom-3 inset-x-3 flex items-center justify-between text-[#F7F4EE] text-[11px] font-bold">
                    {product.width && product.height && <span className="flex items-center gap-1.5 bg-black/65 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/10">
                      <Ruler className="w-3.5 h-3.5 text-[#C4A47C]" />
                      <span>{product.width} × {product.height} {isFa ? 'سانتی‌متر' : 'cm'}</span>
                    </span>}
                    {product.material && (
                      <span className="flex items-center gap-1 bg-black/65 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/10">
                        <Tag className="w-3 h-3 text-[#C4A47C]" />
                        <span>{product.material}</span>
                      </span>
                    )}
                  </div>
                </div>

                {onViewSellerBoutique && (
                  <button
                    onClick={() => {
                      onClose();
                      onViewSellerBoutique(sellerName);
                    }}
                    className={`w-full py-2.5 px-4 rounded-xl text-xs font-black border transition active:scale-95 flex items-center justify-center gap-2 cursor-pointer ${
                      isLight 
                        ? 'bg-[#EFE5D8] border-[#9C7A54]/30 text-[#7D5F3E] hover:bg-[#E2DBD0]' 
                        : 'bg-[#9C7A54]/15 border-[#9C7A54]/30 text-[#C4A47C] hover:bg-[#9C7A54]/25'
                    }`}
                  >
                    <Building2 className="w-4 h-4" />
                    <span>{isFa ? `مشاهده مجموعه آثار ${sellerName}` : `Visit ${sellerName} Gallery`}</span>
                  </button>
                )}
              </div>

              {/* Product Info & Action Triggers (7 cols) */}
              <div className="md:col-span-7 space-y-5">
                <div>
                  <h2 className="text-xl sm:text-2xl font-black tracking-tight leading-snug">
                    {isFa ? (product.titleFa || product.title) : (product.titleEn || product.titleFa || product.title)}
                  </h2>
                  {product.descriptionFa && (
                    <p className={`text-xs leading-relaxed mt-2 font-medium ${isLight ? 'text-[#6E675F]' : 'text-[#A89F94]'}`}>
                      {isFa ? product.descriptionFa : (product.descriptionEn || product.descriptionFa)}
                    </p>
                  )}
                </div>

                {/* THE 4 SIMULATION ACTION TRIGGERS */}
                <div className="space-y-2.5 pt-2">
                  <div className="flex items-center gap-2 text-xs font-black text-[#9C7A54] uppercase tracking-wider">
                    <Sparkles className="w-4 h-4" />
                    <span>{isFa ? 'انتخاب حالت نمایش اثر در فضای واقعی (۴ شیوه هوشمند):' : 'Select Artwork Preview Mode (4 Smart Modes):'}</span>
                  </div>

                  {/* ACTION 1: AR CAMERA */}
                  <button
                    onClick={() => {
                      onClose();
                      onLaunchAR(product);
                    }}
                    className="group w-full p-4 rounded-2xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] shadow-md border border-[#9C7A54]/30 transition-all active:scale-[0.98] text-right flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center shrink-0 shadow-inner">
                        <Camera className="w-6 h-6 text-[#EFE5D8]" />
                      </div>
                      <div>
                        <div className="text-sm font-black flex items-center gap-2">
                          <span>{isFa ? 'نمایش زنده با دوربین واقعی (AR Camera)' : 'Live Mobile AR Camera'}</span>
                          <span className="px-1.5 py-0.5 rounded bg-white/15 text-[9px] font-black uppercase">
                            {isFa ? 'پیشنهادی' : 'Instant'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#E2DBD0] font-medium mt-0.5">
                          {isFa 
                            ? 'جانمایی زنده و خودکار ابعاد اثر روی دیوار یا کف فضای واقعی شما با دوربین موبایل' 
                            : 'Project live onto your wall/floor using mobile WebAR'}
                        </p>
                      </div>
                    </div>
                    {isFa ? <ChevronLeft className="w-5 h-5 text-white/70 group-hover:text-white transition-transform group-hover:-translate-x-1" /> : <ChevronRight className="w-5 h-5 text-white/70 group-hover:text-white transition-transform group-hover:translate-x-1" />}
                  </button>

                  {/* ACTION 2: PREMADE DECOR */}
                  <button
                    onClick={() => {
                      onClose();
                      onLaunchDecor(product);
                    }}
                    className="group w-full p-4 rounded-2xl bg-[#9C7A54] hover:bg-[#7D5F3E] text-white shadow-md border border-white/10 transition-all active:scale-[0.98] text-right flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0 shadow-inner">
                        <Palette className="w-6 h-6 text-white" />
                      </div>
                      <div>
                        <div className="text-sm font-black">
                          {isFa ? 'مشاهده اثر در تالار و دکور آماده' : 'View in 3D Curated Gallery Room'}
                        </div>
                        <p className="text-[11px] text-[#EFE5D8] font-medium mt-0.5">
                          {isFa 
                            ? 'نمایش اثر در چیدمان سه‌بعدی فضا با امکان تنظیم نور و رنگ محیط' 
                            : 'Simulate inside furnished gallery lighting scenes'}
                        </p>
                      </div>
                    </div>
                    {isFa ? <ChevronLeft className="w-5 h-5 text-white/70 group-hover:text-white transition-transform group-hover:-translate-x-1" /> : <ChevronRight className="w-5 h-5 text-white/70 group-hover:text-white transition-transform group-hover:translate-x-1" />}
                  </button>

                  {/* ACTION 3: FINAL ATELIER MULTI-SELECTION */}
                  <button
                    onClick={() => {
                      onClose();
                      onLaunchAtelier(product);
                    }}
                    className="group w-full p-4 rounded-2xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] shadow-md border border-white/10 transition-all active:scale-[0.98] text-right flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center shrink-0 shadow-inner">
                        <Layers className="w-6 h-6 text-[#C4A47C]" />
                      </div>
                      <div>
                        <div className="text-sm font-black">
                          {isFa ? 'آتلیه مقایسه چند اثر همزمان (چرخه ۵ ثانیه‌ای)' : 'Multi-Artwork Atelier Sequencer'}
                        </div>
                        <p className="text-[11px] text-[#E2DBD0] font-medium mt-0.5">
                          {isFa 
                            ? 'مقایسه این اثر با سایر آثار گالری در چیدمان متحرک سه‌بعدی' 
                            : 'Cross-fade animation comparison with up to 5 artworks'}
                        </p>
                      </div>
                    </div>
                    {isFa ? <ChevronLeft className="w-5 h-5 text-white/70 group-hover:text-white transition-transform group-hover:-translate-x-1" /> : <ChevronRight className="w-5 h-5 text-white/70 group-hover:text-white transition-transform group-hover:translate-x-1" />}
                  </button>

                  {/* ACTION 4: 3D SIMULATOR WITH SMART RULER */}
                  <button
                    onClick={() => {
                      onClose();
                      onLaunch3DSim(product);
                    }}
                    className={`group w-full p-3.5 rounded-2xl border transition-all active:scale-[0.98] text-right flex items-center justify-between cursor-pointer ${
                      isLight 
                        ? 'bg-white hover:bg-[#EFEAE0] border-[#E2DBD0] text-[#1C1B18]' 
                        : 'bg-white/5 hover:bg-white/10 border-[#2B2623] text-[#F7F4EE]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isLight ? 'bg-[#EFEAE0] text-[#2B2623]' : 'bg-black/40 text-[#C4A47C]'
                      }`}>
                        <Maximize2 className="w-4.5 h-4.5" />
                      </div>
                      <div>
                        <div className="text-xs font-black">
                          {isFa ? 'استودیو سه‌بعدی ابعاد با خط‌کش هوشمند' : 'Interactive 3D Dimensional Studio'}
                        </div>
                        <p className={`text-[10px] font-medium ${isLight ? 'text-[#6E675F]' : 'text-[#A89F94]'}`}>
                          {isFa ? 'بررسی بافت و جزئیات اثر در نور روز، غروب و شب و تنظیم ابعاد به سانتی‌متر' : 'Inspect artwork fine details under custom day/sunset/night lighting'}
                        </p>
                      </div>
                    </div>
                    {isFa ? <ChevronLeft className="w-4 h-4 text-[#8A8177] group-hover:text-[#9C7A54] transition-transform group-hover:-translate-x-1" /> : <ChevronRight className="w-4 h-4 text-[#8A8177] group-hover:text-[#9C7A54] transition-transform group-hover:translate-x-1" />}
                  </button>
                </div>
              </div>

            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
