import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { showAppToast, requestAppConfirm } from './common/Toast';
import { 
  Sparkles, 
  ChevronLeft, 
  ChevronRight, 
  Globe, 
  Layout, 
  Maximize2, 
  Copy, 
  Upload, 
  Check, 
  Plus, 
  Trash2, 
  Image as ImageIcon,
  Clock,
  Settings,
  Edit,
  Smartphone,
  AlertCircle,
  FolderHeart,
  Save,
  Grid,
  Heart,
  ImageOff
} from 'lucide-react';
import { FlooringMaterial, Language } from '../types';
import { RUG_MATERIALS } from '../data';
import { useAuth } from '../contexts/AuthContext';
import { sanitizeLegacyRemovedModelUrl } from '../utils/sculptureHelpers';
import { buildArtworkQrUrl } from '../utils/galleryFilters';
import { shouldOpenQrForLiveEnvironment } from '../utils/arLaunchHelpers';
import { setAppLanguage } from '../i18n';
import { INPUT_LIMITS, sanitizeTextInput } from '../utils/inputSanitizer';
import ARQrModal from './common/ARQrModal';
import { resolveSiteLogo } from '../utils/siteSettings';

// Import dotVisionX Logo
// @ts-ignore
import dotVisionXLogo from '../assets/images/dotvisionx_logo_1795531797318.jpg';

interface SmartExhibition {
  id: string;
  nameFa: string;
  nameEn: string;
  descriptionFa: string;
  descriptionEn: string;
  coverUrl: string;
  glbUrl: string;
  usdzUrl: string;
  includedRugs: string[]; // IDs of rugs included
}

interface RugExpoViewerProps {
  onBack: () => void;
  language: Language;
  setLanguage: React.Dispatch<React.SetStateAction<Language>>;
  theme: 'light' | 'dark';
  setTheme: React.Dispatch<React.SetStateAction<'light' | 'dark'>>;
  initialExpoId?: string;
}

const DEFAULT_EXHIBITIONS: SmartExhibition[] = [
  {
    id: 'expo_golden',
    nameFa: 'نمایشگاه طلایی آثار',
    nameEn: 'Golden Art Expo',
    descriptionFa: 'نمایشگاه طلایی با جلوه سه‌بعدی و شبیه‌سازی مشاهده زنده آثار منتخب گالری در فضا.',
    descriptionEn: 'Curated Golden Art Expo showcasing selected gallery pieces in high-fidelity 3D and live space view.',
    coverUrl: '',
    glbUrl: '',
    usdzUrl: '',
    includedRugs: []
  }
];

export default function RugExpoViewer({
  onBack,
  language,
  setLanguage,
  theme,
  setTheme,
  initialExpoId
}: RugExpoViewerProps) {
  const isFa = language === 'fa';
  const isLight = theme === 'light';

  let authContext: any = null;
  try {
    authContext = useAuth();
  } catch (err) {
    // Auth context wrapper boundary fallback
  }

  // 1. STATE & STORAGE
  const [exhibitions, setExhibitions] = useState<SmartExhibition[]>(() => {
    const saved = localStorage.getItem('npv_smart_exhibitions');
    let loaded: SmartExhibition[] = [];
    if (saved) {
      try {
        loaded = JSON.parse(saved);
      } catch {
        // Ignore parse error
      }
    }

    const defaultGolden = DEFAULT_EXHIBITIONS.find(e => e.id === 'expo_golden')!;
    if (loaded.length > 0) {
      loaded = loaded.map((e) => ({
        ...e,
        glbUrl: sanitizeLegacyRemovedModelUrl(e.glbUrl) || '',
        usdzUrl: sanitizeLegacyRemovedModelUrl(e.usdzUrl) || '',
      }));
      const hasGolden = loaded.some(e => e.id === 'expo_golden');
      if (!hasGolden) {
        // Prepend Golden Expo to preserve it at the top
        loaded = [defaultGolden, ...loaded];
      }
      // Filter out deleted exhibitions from cached local storage list
      loaded = loaded.filter(e => e.id !== 'expo_royal_isfahan' && e.id !== 'expo_nomadic_heritage');
      return loaded;
    }
    return DEFAULT_EXHIBITIONS;
  });

  const [selectedExpoId, setSelectedExpoId] = useState<string>(() => {
    if (initialExpoId) {
      return initialExpoId;
    }
    const saved = localStorage.getItem('npv_smart_exhibitions');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.length > 0) {
          const hasGolden = parsed.some((e: any) => e.id === 'expo_golden');
          if (hasGolden) {
            return 'expo_golden';
          }
          return parsed[0].id;
        }
      } catch {}
    }
    return 'expo_golden';
  });

  const isAdmin = authContext?.user?.role === 'admin';
  const [isAdminMode, setIsAdminMode] = useState<boolean>(false);
  const [isQrOpen, setIsQrOpen] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [isInIframe, setIsInIframe] = useState<boolean>(false);
  const [isApple, setIsApple] = useState<boolean>(false);

  const selectedExpo = exhibitions.find(e => e.id === selectedExpoId) || exhibitions[0] || DEFAULT_EXHIBITIONS[0];

  useEffect(() => {
    if (selectedExpo?.glbUrl?.trim()) {
      import('@google/model-viewer').catch(() => {});
    }
  }, [selectedExpo?.glbUrl]);

  const favorites = authContext?.favorites || [];

  const toggleFavorite = async (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    try {
      await authContext?.toggleFavorite(id);
    } catch {
      // Favorite toggle error
    }
  };

  // Admin Form State
  const [formId, setFormId] = useState<string>('');
  const [formNameFa, setFormNameFa] = useState<string>('');
  const [formNameEn, setFormNameEn] = useState<string>('');
  const [formDescFa, setFormDescFa] = useState<string>('');
  const [formDescEn, setFormDescEn] = useState<string>('');
  const [formCoverUrl, setFormCoverUrl] = useState<string>('');
  const [formGlbUrl, setFormGlbUrl] = useState<string>('');
  const [formUsdzUrl, setFormUsdzUrl] = useState<string>('');
  const [formIncludedRugs, setFormIncludedRugs] = useState<string[]>([]);

  // Refs
  const modelViewerRef = useRef<any>(null);

  // Save to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('npv_smart_exhibitions', JSON.stringify(exhibitions));
    } catch {
      // localStorage quota limit reached
    }
  }, [exhibitions]);

  // Detect Device OS and Iframe Context
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsInIframe(window.self !== window.top);
      const userAgent = navigator.userAgent || navigator.vendor || (window as any).opera;
      const isiOS = /iPad|iPhone|iPod/.test(userAgent) && !(window as any).MSStream;
      const isMac = /Macintosh/.test(userAgent) && 'ontouchend' in document;
      setIsApple(isiOS || isMac);
    }
  }, []);

  const handleCopyLink = () => {
    if (typeof window !== 'undefined') {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleExpoAction = (expo: SmartExhibition, e: React.MouseEvent) => {
    e.stopPropagation(); // Stop click from propagating to the parent div selection
    
    if (isApple) {
      if (!expo.usdzUrl?.trim()) {
        showAppToast({
          type: 'info',
          title: isFa ? 'فایل USDZ ثبت نشده است' : 'No USDZ model attached',
          message: isFa ? 'برای این نمایشگاه هنوز مدل USDZ بارگذاری نشده است.' : 'No USDZ file is attached to this exhibition yet.',
        });
        return;
      }
      // iOS / Apple: trigger direct USDZ viewing in Quick Look
      const link = document.createElement('a');
      link.setAttribute('rel', 'ar');
      link.setAttribute('href', expo.usdzUrl);
      
      // Some versions of iOS need an img inside to trigger AR natively
      const img = document.createElement('img');
      img.src = expo.coverUrl;
      img.alt = expo.nameEn;
      img.style.display = 'none';
      link.appendChild(img);
      
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      if (!expo.glbUrl?.trim()) {
        showAppToast({
          type: 'info',
          title: isFa ? 'فایل GLB ثبت نشده است' : 'No GLB model attached',
          message: isFa ? 'برای این نمایشگاه هنوز مدل سه‌بعدی GLB بارگذاری نشده است.' : 'No 3D GLB file is attached to this exhibition yet.',
        });
        return;
      }
      // Android / Other: direct download of GLB file
      const link = document.createElement('a');
      link.setAttribute('href', expo.glbUrl);
      link.setAttribute('download', `${expo.nameEn}.glb`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  // Get currently active exhibition
  const activeExpo = exhibitions.find(e => e.id === selectedExpoId) || exhibitions[0] || DEFAULT_EXHIBITIONS[0];

  // Map included rugs
  const activeRugs = RUG_MATERIALS.filter(rug => activeExpo.includedRugs.includes(rug.id));

  // Trigger Live Space View
  const startARSession = () => {
    if (shouldOpenQrForLiveEnvironment()) {
      setIsQrOpen(true);
      return;
    }
    if (!activeExpo?.glbUrl?.trim()) {
      showAppToast({
        type: 'info',
        title: isFa ? 'مدل سه‌بعدی بارگذاری نشده است' : '3D model not attached',
        message: isFa
          ? 'ابتدا یک فایل .glb معتبر برای این نمایشگاه در بخش مدیریت ثبت کنید.'
          : 'Please attach a valid .glb model for this exhibition first.',
      });
      return;
    }
    if (modelViewerRef.current) {
      try {
        modelViewerRef.current.activateAR();
      } catch {
        showAppToast({
          type: 'warning',
          title: isFa ? 'عدم پشتیبانی نمایش دوربین' : 'Live camera preview unavailable',
          message: isFa
            ? 'دستگاه یا مرورگر شما از نمایش دوربین در این حالت پشتیبانی نمی‌کند یا دسترسی به دوربین مسدود شده است.'
            : 'Your device does not support WebXR or access was blocked.',
        });
      }
    }
  };

  // Admin Form Handlers
  const handleEditExhibition = (expo: SmartExhibition) => {
    setFormId(expo.id);
    setFormNameFa(expo.nameFa);
    setFormNameEn(expo.nameEn);
    setFormDescFa(expo.descriptionFa);
    setFormDescEn(expo.descriptionEn);
    setFormCoverUrl(expo.coverUrl);
    setFormGlbUrl(expo.glbUrl);
    setFormUsdzUrl(expo.usdzUrl);
    setFormIncludedRugs(expo.includedRugs);
  };

  const handleSaveExhibition = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formNameFa || !formNameEn || !formGlbUrl || !formUsdzUrl) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'فیلدهای اجباری ناقص است' : 'Missing required fields',
        message: isFa ? 'لطفاً تمامی فیلدهای اجباری را پر کنید.' : 'Please fill all required fields.',
      });
      return;
    }

    if (formId) {
      // Update existing
      setExhibitions(prev => prev.map(item => item.id === formId ? {
        ...item,
        nameFa: formNameFa,
        nameEn: formNameEn,
        descriptionFa: formDescFa,
        descriptionEn: formDescEn,
        coverUrl: formCoverUrl || '',
        glbUrl: formGlbUrl,
        usdzUrl: formUsdzUrl,
        includedRugs: formIncludedRugs
      } : item));
    } else {
      // Create new
      const newExpo: SmartExhibition = {
        id: `expo_${Date.now()}`,
        nameFa: formNameFa,
        nameEn: formNameEn,
        descriptionFa: formDescFa,
        descriptionEn: formDescEn,
        coverUrl: formCoverUrl || '',
        glbUrl: formGlbUrl,
        usdzUrl: formUsdzUrl,
        includedRugs: formIncludedRugs
      };
      setExhibitions(prev => [...prev, newExpo]);
      setSelectedExpoId(newExpo.id);
    }

    // Reset Form
    setFormId('');
    setFormNameFa('');
    setFormNameEn('');
    setFormDescFa('');
    setFormDescEn('');
    setFormCoverUrl('');
    setFormGlbUrl('');
    setFormUsdzUrl('');
    setFormIncludedRugs([]);
    showAppToast({
      type: 'success',
      title: isFa ? 'نمایشگاه با موفقیت ذخیره شد' : 'Exhibition saved successfully!',
    });
  };

  const handleDeleteExhibition = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const ok = await requestAppConfirm({
      title: isFa ? 'حذف نمایشگاه' : 'Delete Exhibition',
      message: isFa ? 'آیا از حذف این نمایشگاه مطمئن هستید؟' : 'Are you sure you want to delete this exhibition?',
      isDanger: true,
      isFa,
    });
    if (ok) {
      const remaining = exhibitions.filter(item => item.id !== id);
      setExhibitions(remaining);
      if (selectedExpoId === id && remaining.length > 0) {
        setSelectedExpoId(remaining[0].id);
      }
      showAppToast({
        type: 'success',
        title: isFa ? 'نمایشگاه حذف شد' : 'Exhibition deleted',
      });
    }
  };

  const handleToggleRugSelection = (rugId: string) => {
    setFormIncludedRugs(prev => 
      prev.includes(rugId) ? prev.filter(id => id !== rugId) : [...prev, rugId]
    );
  };

  const resetToDefaultExhibitions = async () => {
    const ok = await requestAppConfirm({
      title: isFa ? 'بازنشانی نمایشگاه‌ها' : 'Reset Exhibitions',
      message: isFa ? 'آیا مایلید تمام نمایشگاه‌ها به حالت پیش‌فرض برگردند؟' : 'Reset all exhibitions to default?',
      isDanger: true,
      isFa,
    });
    if (ok) {
      setExhibitions(DEFAULT_EXHIBITIONS);
      setSelectedExpoId(DEFAULT_EXHIBITIONS[0].id);
      showAppToast({
        type: 'info',
        title: isFa ? 'نمایشگاه‌ها به حالت پیش‌فرض بازگشتند' : 'Reset to default exhibitions',
      });
    }
  };

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className={`w-full h-[100dvh] flex flex-col ${isLight ? 'bg-[#F7F4EE] text-[#1C1B18]' : 'bg-[#141210] text-[#F7F4EE]'} font-sans overflow-hidden relative`}>
      
      {/* 1. HEADER */}
      <header className={`px-3 sm:px-5 py-3 flex flex-wrap gap-2 items-center justify-between border-b shrink-0 z-[50] backdrop-blur-md transition-colors duration-300 ${
        isLight ? 'border-[#E2DBD0] bg-[#FAF8F4]/95 text-[#1C1B18]' : 'border-[#2E2924] bg-[#181614]/95 text-[#F7F4EE]'
      }`}>
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className={`flex min-h-11 items-center gap-1.5 py-1.5 px-3 rounded-xl border text-xs font-bold transition cursor-pointer active:scale-95 ${
              isLight ? 'bg-[#EFEAE0] hover:bg-[#E2DBD0] border-[#D6CEC1] text-[#1C1B18]' : 'bg-[#2B2623] hover:bg-[#38322E] border-[#38322E] text-[#F7F4EE]'
            }`}
          >
            {isFa ? (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-[#9C7A54]" />
                <span>بازگشت به گالری</span>
              </>
            ) : (
              <>
                <ChevronLeft className="w-3.5 h-3.5 text-[#C4A47C]" />
                <span>Back</span>
              </>
            )}
          </button>
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#9C7A54]" />
            <h1 className="text-xs sm:text-sm font-black tracking-tight">
              {isFa ? 'نمایشگاه سه‌بعدی آثار' : '3D Art Exhibition'}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setIsAdminMode(prev => !prev)}
              className={`flex min-h-11 items-center gap-1 px-3 py-1.5 border rounded-xl text-xs font-bold transition cursor-pointer active:scale-95 ${
                isAdminMode 
                  ? 'bg-[#9C7A54] text-white border-[#9C7A54]' 
                  : isLight 
                    ? 'bg-[#EFEAE0] hover:bg-[#E2DBD0] border-[#D6CEC1] text-[#1C1B18]' 
                    : 'bg-[#2B2623] hover:bg-[#38322E] border-[#38322E] text-[#F7F4EE]'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{isFa ? (isAdminMode ? 'خروج از پنل مدیریت' : 'مدیریت نمایشگاه') : (isAdminMode ? 'Exit Admin' : 'Admin Panel')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const nextLang: Language = language === 'fa' ? 'en' : 'fa';
              setAppLanguage(nextLang);
              setLanguage(nextLang);
            }}
            className={`flex min-h-11 items-center gap-1.5 px-3 py-1.5 border rounded-xl text-xs font-bold transition cursor-pointer active:scale-95 ${
              isLight ? 'bg-[#EFEAE0] hover:bg-[#E2DBD0] border-[#D6CEC1] text-[#1C1B18]' : 'bg-[#2B2623] hover:bg-[#38322E] border-[#38322E] text-[#F7F4EE]'
            }`}
          >
            <Globe className="w-3 h-3 text-[#9C7A54]" />
            <span>{isFa ? 'English' : 'فارسی'}</span>
          </button>
        </div>
      </header>

      {/* Main Grid Content */}
      <div className="flex-1 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden">
        
        {/* LEFT: 3D Previewer / AR Camera Panel */}
        <div className={`w-full h-[52dvh] min-h-[320px] md:h-full md:flex-1 relative overflow-hidden flex flex-col items-center justify-center shrink-0 border-b md:border-b-0 ${
          isFa ? 'md:border-l' : 'md:border-r'
        } ${isLight ? 'border-[#E2DBD0] bg-[#EFEAE0]' : 'border-[#2E2924] bg-[#181614]'}`}>

          {/* Iframe Sandbox Helper */}
          {isInIframe && (
            <div className={`absolute top-16 left-4 right-4 p-3.5 rounded-2xl backdrop-blur-xl text-center z-[60] space-y-2.5 max-w-sm mx-auto shadow-xl border ${
              isLight 
                ? 'bg-[#FAF1E2]/95 border-[#A66E24]/30 text-[#1C1B18]' 
                : 'bg-[#221D17]/95 border-[#C4A47C]/30 text-[#EFE5D8]'
            }`}>
              <p className="text-[11px] leading-relaxed font-bold font-sans">
                {isFa 
                  ? 'برای باز شدن دوربین و مشاهده زنده اثر روی سطح فضا، لطفاً برنامه را در مرورگر مستقل گوشی باز کنید.'
                  : 'Camera access is sandboxed inside the iframe. Please open this app directly in a mobile web browser.'}
              </p>
              <button
                onClick={handleCopyLink}
                className="w-full py-1.5 px-3 bg-[#9C7A54] hover:bg-[#7D5F3E] text-white text-[10px] font-black rounded-xl transition active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copied ? (isFa ? 'کپی شد!' : 'Link Copied!') : (isFa ? 'کپی لینک مستقیم برنامه برای موبایل' : 'Copy Direct Mobile Link')}</span>
              </button>
            </div>
          )}

          {activeExpo ? (
            <div className="w-full h-full relative flex items-center justify-center">
              {activeExpo.glbUrl?.trim() ? (
                React.createElement('model-viewer', {
                  ref: modelViewerRef,
                  src: activeExpo.glbUrl,
                  'ios-src': activeExpo.usdzUrl || undefined,
                  ar: true,
                  'ar-modes': 'quick-look webxr scene-viewer',
                  'ar-placement': 'floor',
                  'camera-controls': true,
                  'touch-action': 'none',
                  autoplay: true,
                  alt: activeExpo.nameEn,
                  loading: 'eager',
                  exposure: '1.35',
                  'tone-mapping': 'commerce',
                  'shadow-intensity': '1',
                  'environment-image': 'neutral',
                  style: { width: '100%', height: '100%', outline: 'none' }
                }, (
                  <div className={`absolute top-4 left-4 right-4 border p-3.5 rounded-2xl backdrop-blur-md text-center pointer-events-none space-y-1 ${
                    isLight ? 'bg-[#FFFFFF]/90 border-[#E2DBD0] shadow-sm text-[#1C1B18]' : 'bg-[#141210]/75 border-[#2E2924] text-[#F7F4EE]'
                  }`}>
                    <h3 className="text-xs font-black flex items-center justify-center gap-1">
                      <Layout className="w-3.5 h-3.5 text-[#9C7A54]" />
                      {isFa ? activeExpo.nameFa : activeExpo.nameEn}
                    </h3>
                    <p className={`text-[10px] font-medium ${isLight ? 'text-[#6E675F]' : 'text-[#A8A096]'}`}>
                      {isFa 
                        ? 'مدل سه‌بعدی با جزئیات بافت و نورپردازی نمایشگاهی آماده نمایش در فضا است.' 
                        : '3D artwork model loaded with museum lighting and ready for AR simulation.'}
                    </p>
                  </div>
                ))
              ) : (
                <div className="w-full h-full relative flex items-center justify-center p-6">
                  {activeExpo.coverUrl && (
                    <img
                      src={activeExpo.coverUrl}
                      alt={isFa ? activeExpo.nameFa : activeExpo.nameEn}
                      className="absolute inset-0 w-full h-full object-cover opacity-35"
                    />
                  )}
                  <div className={`relative z-10 max-w-sm p-5 rounded-2xl border backdrop-blur-md text-center space-y-2 ${
                    isLight ? 'bg-[#FFFFFF]/92 border-[#E2DBD0] text-[#1C1B18]' : 'bg-[#141210]/85 border-[#2E2924] text-[#F7F4EE]'
                  }`}>
                    <h3 className="text-sm font-black flex items-center justify-center gap-1.5">
                      <Layout className="w-4 h-4 text-[#9C7A54]" />
                      {isFa ? activeExpo.nameFa : activeExpo.nameEn}
                    </h3>
                    <p className={`text-xs leading-relaxed ${isLight ? 'text-[#6E675F]' : 'text-[#A8A096]'}`}>
                      {isFa
                        ? 'فایل سه‌بعدی (.glb) برای این نمایشگاه هنوز بارگذاری نشده است؛ از طریق بخش مدیریت می‌توانید فایل .glb آپلودشده در Supabase را متصل کنید.'
                        : 'No 3D .glb model is attached to this exhibition yet. Attach a .glb URL from Supabase Storage in the management panel.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Device OS Detection Status Overlay */}
              <div className="absolute bottom-3 left-3 right-3 sm:bottom-6 sm:left-6 sm:right-6 flex flex-col gap-2 pointer-events-none">
                <div className={`hidden sm:flex p-4 rounded-2xl backdrop-blur-xl border flex-col gap-2.5 ${
                  isLight ? 'bg-[#FFFFFF]/92 border-[#E2DBD0] shadow-lg text-[#1C1B18]' : 'bg-[#181614]/88 border-[#2E2924] text-[#F7F4EE]'
                }`}>
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <Smartphone className="w-3.5 h-3.5 text-[#9C7A54]" />
                      <span className="text-[10px] font-black">
                        {isFa ? 'سیستم عامل شما:' : 'Detected System:'}
                      </span>
                    </div>
                    <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-[#EFE5D8] text-[#7D5F3E]">
                      {isApple ? 'iOS (Apple)' : 'Android / WebGL'}
                    </span>
                  </div>

                  <div className="text-[11px] leading-relaxed font-bold">
                    {isApple 
                      ? (isFa 
                        ? 'فرمت رندر سه‌بعدی در محیط: USDZ اختصاصی اپل با نرخ فریم پایدار' 
                        : 'Live Format: Apple-optimized USDZ animated loop (maximum stability)')
                      : (isFa 
                        ? 'فرمت رندر سه‌بعدی در محیط: GLB تعاملی (مخصوص اندروید و وب)' 
                        : 'Live Format: GLB animated sequence (for Android Scene Viewer)')}
                  </div>

                  <div className={`text-[9px] leading-relaxed font-medium ${isLight ? 'text-[#6E675F]' : 'text-[#A8A096]'}`}>
                    {isFa 
                      ? 'آثار در مقیاس واقعی، با جزئیات بافت اصیل و انعکاس نور طبیعی بازآفرینی شده‌اند.'
                      : 'All artworks are calibrated to real-world scales with authentic texture depth and lighting.'}
                  </div>
                </div>

                {/* Live Space View Action (Desktop opens QR scan modal; Mobile/Tablet opens live camera directly) */}
                <div className="flex items-center gap-2 pointer-events-auto">
                  <button
                    type="button"
                    onClick={startARSession}
                    className="min-h-12 flex-1 py-3 px-4 bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] text-xs sm:text-sm font-bold rounded-2xl transition active:scale-95 flex items-center justify-center gap-2 cursor-pointer shadow-lg"
                  >
                    <Maximize2 className="w-4 h-4 text-[#C4A47C]" />
                    <span>{isFa ? 'مشاهده زنده در محیط' : 'Live Space View'}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center p-6 space-y-4 max-w-sm">
              <div className="w-16 h-16 rounded-full bg-[#EFE5D8] border border-[#9C7A54]/30 flex items-center justify-center mx-auto text-[#9C7A54]">
                <ImageIcon className="w-8 h-8" />
              </div>
              <h2 className="text-sm font-black">
                {isFa ? 'نمایشگاهی یافت نشد' : 'No Exhibition Selected'}
              </h2>
            </div>
          )}
        </div>

        {/* RIGHT: Exhibition Controller and Catalog / Admin Editor */}
        <div className={`w-full md:w-[420px] shrink-0 md:h-full md:overflow-y-auto flex flex-col p-4 pb-20 sm:p-6 space-y-6 ${
          isLight ? 'bg-[#F7F4EE]' : 'bg-[#141210]'
        }`}>
          
          <AnimatePresence mode="wait">
            {!(isAdmin && isAdminMode) ? (
              // ==================== USER CATALOG VIEW ====================
              <motion.div
                key="catalog-view"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                {/* Header Description */}
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#EFE5D8] border border-[#D6CEC1] text-[9px] font-black text-[#7D5F3E]">
                    <Grid className="w-3 h-3" />
                    <span>{isFa ? 'کاتالوگ نمایشگاه‌های سه‌بعدی گالری dotVisionX' : 'DOTVISIONX 3D GALLERY SHOWROOMS'}</span>
                  </div>
                  <h2 className="text-xl font-black tracking-tight">
                    {isFa ? 'فهرست نمایشگاه‌های کیوریت‌شده' : 'Curated 3D Exhibitions'}
                  </h2>
                  <p className={`text-sm leading-7 ${isLight ? 'text-[#6E675F]' : 'text-[#A8A096]'}`}>
                    {isFa 
                      ? 'نمایشگاه مورد نظر را انتخاب کنید و اثر سه‌بعدی را از زوایای مختلف بررسی نمایید.'
                      : 'Select an exhibition and explore its 3D model from every angle.'}
                  </p>
                </div>

                {/* EXHIBITIONS LIST */}
                <div className="space-y-3">
                  <h3 className="text-xs font-black">
                    {isFa ? 'نمایشگاه‌های در دسترس' : 'Available Collections'}
                  </h3>
                  
                  <div className="space-y-3 md:max-h-[350px] md:overflow-y-auto">
                    {exhibitions.map((expo) => {
                      const isSelected = expo.id === selectedExpoId;
                      return (
                        <div
                          key={expo.id}
                          onClick={() => setSelectedExpoId(expo.id)}
                          onKeyDown={(event) => {
                            if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                              event.preventDefault();
                              setSelectedExpoId(expo.id);
                            }
                          }}
                          role="button"
                          tabIndex={0}
                          aria-pressed={isSelected}
                          className={`group relative flex flex-col p-3.5 rounded-2xl border transition-all duration-300 cursor-pointer ${
                            isSelected 
                              ? isLight 
                                ? 'bg-[#EFE5D8]/70 border-[#9C7A54]' 
                                : 'bg-[#221D17] border-[#C4A47C]/60'
                              : isLight 
                                ? 'bg-[#FFFFFF] border-[#E2DBD0] hover:border-[#9C7A54]/50' 
                                : 'bg-[#181614] border-[#2E2924] hover:border-[#38322E]'
                          }`}
                        >
                          <div className="flex gap-4">
                            {/* Cover image */}
                            <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-[#E2DBD0] dark:border-[#2E2924] relative bg-[#EFEAE0] flex items-center justify-center">
                              {expo.coverUrl ? (
                                <img src={expo.coverUrl} alt={expo.nameEn} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                              ) : (
                                <ImageOff size={20} className="text-[#8A8177]" aria-hidden="true" />
                              )}
                              
                              {/* Favorite Button */}
                              <button
                                onClick={(e) => toggleFavorite(expo.id, e)}
                                className="absolute top-1 left-1 p-1 rounded-full bg-black/55 hover:bg-black/85 transition z-10 cursor-pointer"
                                title={isFa ? 'افزودن به آثار منتخب' : 'Add to Favorites'}
                              >
                                <Heart className={`w-2.5 h-2.5 ${favorites.includes(expo.id) ? 'fill-[#9E3333] text-[#9E3333]' : 'text-[#F7F4EE]'}`} />
                              </button>

                              {isSelected && (
                                <div className="absolute inset-0 bg-[#9C7A54]/20 flex items-center justify-center">
                                  <div className="w-5 h-5 rounded-full bg-[#9C7A54] text-white flex items-center justify-center">
                                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                                  </div>
                                </div>
                              )}
                            </div>

                            <div className="flex-1 text-start">
                              <h4 className="text-sm font-black flex items-center justify-between">
                                <span>{isFa ? expo.nameFa : expo.nameEn}</span>
                              </h4>
                              <p className={`text-xs mt-1 line-clamp-2 leading-6 ${isLight ? 'text-[#6E675F]' : 'text-[#A8A096]'}`}>
                                {isFa ? expo.descriptionFa : expo.descriptionEn}
                              </p>
                            </div>
                          </div>

                          {/* Direct Platform-Specific Action Button */}
                          <button
                            onClick={(e) => handleExpoAction(expo, e)}
                            className={`mt-2.5 min-h-11 w-full py-2.5 px-3 rounded-xl text-xs font-bold transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer ${
                              isSelected
                                ? 'bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] shadow-sm'
                                : isLight
                                  ? 'bg-[#EFEAE0] hover:bg-[#E2DBD0] text-[#1C1B18]'
                                  : 'bg-[#2B2623] hover:bg-[#38322E] text-[#F7F4EE]'
                            }`}
                          >
                            {isApple ? (
                              <>
                                <Smartphone className="w-3.5 h-3.5 text-[#C4A47C]" />
                                <span>{isFa ? 'مشاهده زنده در آیفون (USDZ)' : 'View iOS Quick Look (USDZ)'}</span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-3.5 h-3.5 rotate-180 text-[#C4A47C]" />
                                <span>{isFa ? 'دریافت فایل سه‌بعدی (GLB)' : 'Download GLB Model'}</span>
                              </>
                            )}
                          </button>

                          {/* Footer details of cards */}
                          <div className="mt-3 pt-2.5 border-t border-dashed border-[#D6CEC1]/40 flex items-center justify-between text-[9px] font-black">
                            <span className={isLight ? 'text-[#6E675F]' : 'text-[#A8A096]'}>
                              {isFa ? `شامل ${expo.includedRugs.length} اثر نفیس` : `Includes ${expo.includedRugs.length} Curated Works`}
                            </span>
                            <div className="flex gap-2">
                              <span className="bg-[#EFEAE0] text-[#1C1B18] px-2 py-0.5 rounded-md">GLB</span>
                              <span className="bg-[#EFE5D8] text-[#7D5F3E] px-2 py-0.5 rounded-md">USDZ</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* EXPO FOOTER COMPOSER INFO */}
                <div className={`p-4 rounded-2xl border flex items-center justify-between ${
                  isLight ? 'bg-[#FAF8F4] border-[#E2DBD0]' : 'bg-[#181614] border-[#2E2924]'
                }`}>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl overflow-hidden bg-white flex items-center justify-center border border-[#E2DBD0]">
                      <img src={resolveSiteLogo(authContext?.siteSettings, dotVisionXLogo)} alt={authContext?.siteSettings?.brand?.nameEn || 'dotVisionX Logo'} referrerPolicy="no-referrer" className="w-full h-full object-contain" />
                    </div>
                    <div className="text-start">
                      <span className="text-[8px] font-extrabold uppercase tracking-widest text-[#9C7A54]">
                        {isFa ? 'اصالت اثر و شناسنامه دیجیتال' : 'DOTVISIONX OFFICIAL SIGNATURE'}
                      </span>
                      <h4 className="text-xs font-black mt-0.5">
                        {isFa ? 'نشان اصالت گالری dotVisionX' : 'dotVisionX Brand Signature'}
                      </h4>
                    </div>
                  </div>
                  <div className="text-[9px] font-black text-[#7D5F3E] bg-[#EFE5D8] px-2.5 py-0.5 rounded-md">
                    {isFa ? 'ثبت اصالت' : 'Authenticated'}
                  </div>
                </div>

              </motion.div>
            ) : (
              // ==================== ADMIN PANEL EDIT VIEW ====================
              <motion.div
                key="admin-view"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#EFE5D8] border border-[#D6CEC1] text-[9px] font-black text-[#7D5F3E]">
                    <Settings className="w-3 h-3" />
                    <span>{isFa ? 'پنل مدیریت نمایشگاه - فایل‌های سه‌بعدی' : 'CURATOR CONTROL PANEL & 3D EXPORTS'}</span>
                  </div>
                  <h2 className="text-sm font-black tracking-tight">
                    {isFa ? 'مدیریت فایل‌های سه‌بعدی نمایشگاه' : 'Configure Custom GLB & USDZ Models'}
                  </h2>
                  <p className={`text-[10px] leading-relaxed ${isLight ? 'text-[#6E675F]' : 'text-[#A8A096]'}`}>
                    {isFa 
                      ? 'مدل‌های سه‌بعدی نمایشگاهی را آماده کرده و نشانی فایل‌های GLB و USDZ را وارد کنید تا مستقیماً روی دستگاه مخاطب اجرا شود.' 
                      : 'Upload customized 3D exhibition files and paste their URLs below for direct, native viewing.'}
                  </p>
                </div>

                {/* FORM */}
                <form onSubmit={handleSaveExhibition} className={`space-y-4 p-4 rounded-2xl border ${isLight ? 'border-[#E2DBD0] bg-[#FAF8F4]' : 'border-[#2E2924] bg-[#181614]'}`}>
                  <h3 className="text-xs font-black flex items-center justify-between">
                    <span>{formId ? (isFa ? 'ویرایش نمایشگاه' : 'Edit Showroom') : (isFa ? 'ایجاد نمایشگاه هوشمند جدید' : 'Create New Showroom')}</span>
                    {formId && (
                      <button 
                        type="button"
                        onClick={() => {
                          setFormId('');
                          setFormNameFa('');
                          setFormNameEn('');
                          setFormDescFa('');
                          setFormDescEn('');
                          setFormCoverUrl('');
                          setFormGlbUrl('');
                          setFormUsdzUrl('');
                          setFormIncludedRugs([]);
                        }}
                        className="text-[9px] font-black text-red-400 hover:underline"
                      >
                        {isFa ? 'لغو ویرایش' : 'Cancel Edit'}
                      </button>
                    )}
                  </h3>

                  {/* Title Fa & En */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-gray-400">{isFa ? 'عنوان فارسی (اجباری)' : 'Persian Title (Req)'}</label>
                      <input 
                        type="text"
                        maxLength={INPUT_LIMITS.title}
                        value={formNameFa}
                        onChange={(e) => setFormNameFa(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.title }))}
                        placeholder="مثلا: نمایشگاه کلاسیک ترنج"
                        className="w-full text-xs p-2 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-gray-500/20 outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-gray-400">{isFa ? 'عنوان انگلیسی (اجباری)' : 'English Title (Req)'}</label>
                      <input 
                        type="text"
                        maxLength={INPUT_LIMITS.title}
                        value={formNameEn}
                        onChange={(e) => setFormNameEn(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.title }))}
                        placeholder="e.g. Medallion Classic Expo"
                        className="w-full text-xs p-2 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-gray-500/20 outline-none"
                      />
                    </div>
                  </div>

                  {/* Description Fa & En */}
                  <div className="space-y-2">
                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-gray-400">{isFa ? 'توضیحات فارسی' : 'Persian Description'}</label>
                      <textarea 
                        rows={2}
                        maxLength={INPUT_LIMITS.description}
                        value={formDescFa}
                        onChange={(e) => setFormDescFa(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.description, multiline: true }))}
                        placeholder="توضیحاتی برای کاربر درباره طرح‌های موجود..."
                        className="w-full text-xs p-2 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-gray-500/20 outline-none resize-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-gray-400">{isFa ? 'توضیحات انگلیسی' : 'English Description'}</label>
                      <textarea 
                        rows={2}
                        maxLength={INPUT_LIMITS.description}
                        value={formDescEn}
                        onChange={(e) => setFormDescEn(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.description, multiline: true }))}
                        placeholder="Showroom detail description..."
                        className="w-full text-xs p-2 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-gray-500/20 outline-none resize-none"
                      />
                    </div>
                  </div>

                  {/* Cover Image URL */}
                  <div className="space-y-1">
                    <label className="text-[9px] font-bold text-gray-400">{isFa ? 'آدرس تصویر کاور (URL)' : 'Cover Image URL'}</label>
                    <input 
                      type="url"
                      maxLength={INPUT_LIMITS.shortText}
                      value={formCoverUrl}
                      onChange={(e) => setFormCoverUrl(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText }))}
                      placeholder="https://example.com/cover.jpg"
                      className="w-full text-xs p-2 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-gray-500/20 outline-none"
                    />
                  </div>

                  {/* Model URLs */}
                  <div className="space-y-1.5 p-3 rounded-xl bg-amber-500/5 border border-amber-500/10 space-y-3">
                    <div className="flex items-center gap-1.5 text-[9px] font-black text-amber-500">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>{isFa ? 'تنظیم فایل‌های سه بعدی اختصاصی:' : '3D Models Mapping:'}</span>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-gray-300">{isFa ? 'آدرس فایل GLB اندروید/وب (اجباری)' : 'Android / Web GLB URL (Req)'}</label>
                      <input 
                        type="url"
                        maxLength={INPUT_LIMITS.shortText}
                        value={formGlbUrl}
                        onChange={(e) => setFormGlbUrl(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText }))}
                        placeholder="https://yourserver.com/models/expo.glb"
                        className="w-full text-xs p-2 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-gray-500/20 outline-none font-mono text-[10px]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-bold text-gray-300">{isFa ? 'آدرس فایل USDZ اپل/آیفون (اجباری)' : 'iOS / Apple USDZ URL (Req)'}</label>
                      <input 
                        type="url"
                        maxLength={INPUT_LIMITS.shortText}
                        value={formUsdzUrl}
                        onChange={(e) => setFormUsdzUrl(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.shortText }))}
                        placeholder="https://yourserver.com/models/expo.usdz"
                        className="w-full text-xs p-2 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-gray-500/20 outline-none font-mono text-[10px]"
                      />
                    </div>
                  </div>

                  {/* Which Artworks to Select */}
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-bold text-[#6E675F]">{isFa ? 'انتخاب آثار موجود در این مجموعه:' : 'Select Included Artworks in this Collection:'}</label>
                    <div className="grid grid-cols-1 gap-1.5 max-h-[120px] overflow-y-auto pr-1">
                      {RUG_MATERIALS.map(rug => {
                        const isChecked = formIncludedRugs.includes(rug.id);
                        return (
                          <div 
                            key={rug.id}
                            onClick={() => handleToggleRugSelection(rug.id)}
                            className="flex items-center justify-between p-2 rounded-xl bg-white/5 border border-white/10 hover:border-[#9C7A54]/40 cursor-pointer text-[10px] font-bold"
                          >
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded overflow-hidden">
                                <img src={rug.imageUrl} alt={rug.nameEn} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                              </div>
                              <span>{isFa ? rug.nameFa : rug.nameEn}</span>
                            </div>
                            <div className={`w-4 h-4 rounded border flex items-center justify-center ${
                              isChecked ? 'bg-[#9C7A54] border-[#9C7A54] text-white' : 'border-[#8A8177]/45'
                            }`}>
                              {isChecked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Save Action */}
                  <button
                    type="submit"
                    className="w-full py-2.5 bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] text-xs font-black rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <Save className="w-4 h-4" />
                    <span>{formId ? (isFa ? 'بروزرسانی نمایشگاه' : 'Update Showroom') : (isFa ? 'ذخیره و ثبت نمایشگاه' : 'Save Exhibition')}</span>
                  </button>
                </form>

                {/* EXISTING EXPO LISTINGS IN ADMIN PANEL */}
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <h3 className="text-xs font-black">
                      {isFa ? 'نمایشگاه‌های تعریف‌شده' : 'Defined Showrooms'}
                    </h3>
                    <button
                      type="button"
                      onClick={resetToDefaultExhibitions}
                      className="text-[9px] font-black text-[#9C7A54] hover:underline cursor-pointer"
                    >
                      {isFa ? 'بازنشانی پیش‌فرض‌ها' : 'Reset to Defaults'}
                    </button>
                  </div>

                  <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                    {exhibitions.map((expo) => (
                      <div 
                        key={expo.id}
                        className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-white/10 bg-[#2B2623] flex items-center justify-center">
                            {expo.coverUrl ? (
                              <img src={expo.coverUrl} alt={expo.nameEn} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                            ) : (
                              <ImageOff size={16} className="text-[#8A8177]" aria-hidden="true" />
                            )}
                          </div>
                          <div className="text-start">
                            <h4 className="text-[11px] font-black">{isFa ? expo.nameFa : expo.nameEn}</h4>
                            <p className="text-[9px] text-[#8A8177] truncate max-w-[180px]">GLB: {expo.glbUrl}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEditExhibition(expo)}
                            className="p-1.5 rounded-full hover:bg-[#9C7A54]/20 text-[#C4A47C] transition cursor-pointer"
                            title={isFa ? 'ویرایش' : 'Edit'}
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteExhibition(expo.id, e)}
                            className="p-1.5 rounded-full hover:bg-[#9E3333]/20 text-[#E6A3A3] transition cursor-pointer"
                            title={isFa ? 'حذف' : 'Delete'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

              </motion.div>
            )}
          </AnimatePresence>

        </div>
      </div>

      <ARQrModal
        isOpen={isQrOpen}
        onClose={() => setIsQrOpen(false)}
        title={activeExpo ? (isFa ? activeExpo.nameFa : activeExpo.nameEn) : ''}
        sellerName="dotVisionX"
        imageUrl={activeExpo?.coverUrl}
        qrUrl={buildArtworkQrUrl(
          typeof window !== 'undefined' ? window.location.origin : '',
          typeof window !== 'undefined' ? window.location.pathname : '/dotgallery/studio/exhibition',
          false
        )}
        language={language}
      />
    </div>
  );
}
