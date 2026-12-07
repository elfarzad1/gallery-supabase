import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { uploadImageToStorage } from '../utils/storageUploader';
import { showAppToast } from './common/Toast';
import { 
  ArrowLeft, 
  ArrowRight,
  Sparkles, 
  Plus, 
  Trash2, 
  ArrowUp, 
  ArrowDown, 
  Download, 
  Upload, 
  Play, 
  Pause, 
  CheckCircle2, 
  AlertCircle,
  HelpCircle,
  Camera,
  Heart,
  ChevronLeft,
  ChevronRight,
  Search,
  Check,
  Lock
} from 'lucide-react';
import { FlooringMaterial, Language } from '../types';
import { RUG_MATERIALS, TABLO_RUG_MATERIALS } from '../data';
import { useAuth } from '../contexts/AuthContext';
import { isProductPubliclyVisible } from '../utils/productVisibility';
import AndroidAREngine from './arcamera/AndroidAREngine';
import { setMobileDockAction } from '../utils/mobileBottomDock';
// @ts-ignore
import dotVisionXLogo from '../assets/images/dotvisionx_logo_1795531797318.jpg';

// Horizontal Carousel Component with Lazy Loading, Drag-to-Scroll & Touch-Swipe
interface HorizontalCarouselProps {
  items: any[];
  selectedRugs: FlooringMaterial[];
  isLimitReached: boolean;
  activeFavorites: string[];
  isLight: boolean;
  isFa: boolean;
  handleAddRug: (rug: any) => void;
  toggleFavorite: (id: string, e?: React.MouseEvent) => void;
}

const HorizontalCarousel: React.FC<HorizontalCarouselProps> = ({
  items,
  selectedRugs,
  isLimitReached,
  activeFavorites,
  isLight,
  isFa,
  handleAddRug,
  toggleFavorite,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  
  // Drag to scroll state
  const isDragging = useRef(false);
  const startX = useRef(0);
  const scrollLeft = useRef(0);
  const dragDistance = useRef(0);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!containerRef.current) return;
    isDragging.current = true;
    startX.current = e.pageX - containerRef.current.offsetLeft;
    scrollLeft.current = containerRef.current.scrollLeft;
    dragDistance.current = 0;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging.current || !containerRef.current) return;
    e.preventDefault();
    const x = e.pageX - containerRef.current.offsetLeft;
    const walk = (x - startX.current) * 1.5;
    dragDistance.current = Math.abs(x - startX.current);
    containerRef.current.scrollLeft = scrollLeft.current - walk;
  };

  const handleMouseUpOrLeave = () => {
    isDragging.current = false;
  };

  const scroll = (direction: 'left' | 'right') => {
    if (!containerRef.current) return;
    const scrollAmount = direction === 'left' ? -180 : 180;
    containerRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
  };

  return (
    <div className="relative group/carousel w-full">
      {/* Scrollable Container */}
      <div
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onMouseLeave={handleMouseUpOrLeave}
        className="flex flex-nowrap gap-2 overflow-x-auto scrollbar-none scroll-smooth py-1 select-none cursor-grab active:cursor-grabbing snap-x"
        style={{
          msOverflowStyle: 'none',
          scrollbarWidth: 'none',
        }}
      >
        {items.map((rug) => {
          const isSelected = selectedRugs.some(r => r.id === rug.id);
          const isCompatible = selectedRugs.length === 0 || ((selectedRugs[0] as any).category || 'rug') === (rug.category || 'rug');
          
          return (
            <div
              key={rug.id}
              onClick={() => {
                if (dragDistance.current > 5) return; // Ignore clicks that are actually drags
                !isSelected && !isLimitReached && isCompatible && handleAddRug(rug);
              }}
              className={`snap-start flex-shrink-0 w-[calc(33.33%-6px)] aspect-square rounded-xl overflow-hidden border transition text-right cursor-pointer flex flex-col justify-end p-1.5 outline-none relative ${
                isSelected 
                  ? 'border-[#2B2623] ring-2 ring-inset ring-[#9C7A54] cursor-not-allowed'
                  : isLimitReached
                  ? 'opacity-40 cursor-not-allowed border-transparent'
                  : !isCompatible
                  ? 'opacity-30 border-transparent hover:border-[#9E3333]/30'
                  : (isLight ? 'border-[#E2DBD0] hover:border-[#9C7A54] bg-[#FAF8F4]' : 'border-[#2E2924] hover:border-[#C4A47C]/50 bg-[#221F1C]')
              }`}
            >
              {/* Background thumbnail */}
              <div 
                className="absolute inset-0 z-0 pointer-events-none"
                style={{ background: rug.thumbnailGradient || rug.baseColor }}
              >
                {(rug.imageUrl || rug.customTextureUrl) && (
                  <img 
                    src={rug.customTextureUrl || rug.imageUrl} 
                    alt={rug.nameEn || rug.nameFa} 
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform" 
                    referrerPolicy="no-referrer"
                    loading="lazy"
                  />
                )}
              </div>

              {/* Cover overlay gradient */}
              <div className="absolute inset-0 bg-gradient-to-t from-[#141210]/95 via-[#141210]/30 to-transparent z-1 pointer-events-none" />

              {/* Favorite Button */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFavorite(rug.id, e);
                }}
                className="absolute top-1 left-1 p-1 rounded-full bg-[#141210]/65 hover:bg-[#141210]/90 transition z-10 cursor-pointer"
                title={isFa ? 'افزودن به آثار محبوب' : 'Add to Favorites'}
              >
                <Heart className={`w-2.5 h-2.5 ${activeFavorites.includes(rug.id) ? 'fill-[#9E3333] text-[#9E3333]' : 'text-[#E2DBD0]'}`} />
              </button>

              {/* Label & Details */}
              <div className="relative z-10 space-y-0.5 pointer-events-none">
                <div className="text-[8px] font-black text-[#F7F4EE] leading-tight">
                  {isFa ? rug.nameFa : rug.nameEn}
                </div>
              </div>

              {/* Small floating status icon */}
              {!isSelected && !isLimitReached && isCompatible && (
                <div className="absolute bottom-1 left-1 w-4 h-4 rounded-full bg-[#2B2623]/95 text-[#F7F4EE] flex items-center justify-center opacity-0 group-hover:opacity-100 transition shadow-md z-10 pointer-events-none">
                  <Plus className="w-3 h-3" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Side Navigation Arrows (Only shown when there are more than 3 items) */}
      {items.length > 3 && (
        <>
          <button
            onClick={() => scroll('left')}
            className={`absolute left-[-12px] top-1/2 -translate-y-1/2 z-20 w-6 h-6 rounded-full flex items-center justify-center shadow-lg border backdrop-blur transition cursor-pointer opacity-0 group-hover/carousel:opacity-100 ${
              isLight 
                ? 'bg-[#FFFFFF]/95 hover:bg-white text-[#1C1B18] border-[#E2DBD0]' 
                : 'bg-[#181614]/85 hover:bg-[#141210] text-[#F7F4EE] border-[#2E2924]'
            }`}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => scroll('right')}
            className={`absolute right-[-12px] top-1/2 -translate-y-1/2 z-20 w-6 h-6 rounded-full flex items-center justify-center shadow-lg border backdrop-blur transition cursor-pointer opacity-0 group-hover/carousel:opacity-100 ${
              isLight 
                ? 'bg-[#FFFFFF]/95 hover:bg-white text-[#1C1B18] border-[#E2DBD0]' 
                : 'bg-[#181614]/85 hover:bg-[#141210] text-[#F7F4EE] border-[#2E2924]'
            }`}
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </>
      )}
    </div>
  );
};

interface FinalSelectionTestProps {
  onBack: (selectedItems: any[]) => void;
  language: Language;
  setLanguage: React.Dispatch<React.SetStateAction<Language>>;
  theme: 'light' | 'dark';
  setTheme: React.Dispatch<React.SetStateAction<'light' | 'dark'>>;
  initialProductId?: string;
  initialSelectedRugs?: any[];
}

export default function FinalSelectionTest({
  onBack,
  language,
  setLanguage,
  theme,
  setTheme,
  initialProductId,
  initialSelectedRugs
}: FinalSelectionTestProps) {
  const isFa = language === 'fa';
  const isLight = theme === 'light';

  const authContext = useAuth();
  const { brandFilter, allUserProfiles, user } = authContext;

  useEffect(() => {
    import('@google/model-viewer').catch(() => {});
  }, []);

  // Active brand profile when on company URL path (www.dotvisionx.com/company-name)
  const activeCompanyProfile = useMemo(() => {
    if (!brandFilter || !allUserProfiles) return null;
    return allUserProfiles.find(
      u => u.displayName?.toLowerCase().trim() === brandFilter.toLowerCase().trim()
    );
  }, [brandFilter, allUserProfiles]);

  // Determine active logo image URL:
  // If on company page (brandFilter present): use activeCompanyProfile?.companyLogo if available, or dotVisionXLogo
  // If on main page (brandFilter is null): use user?.companyLogo if available, or dotVisionXLogo
  const activeLogoUrl = useMemo(() => {
    if (brandFilter) {
      return activeCompanyProfile?.companyLogo || dotVisionXLogo;
    }
    return user?.companyLogo || dotVisionXLogo;
  }, [brandFilter, activeCompanyProfile, user]);

  // Active brand display name
  const activeCompanyName = useMemo(() => {
    if (brandFilter) {
      return brandFilter;
    }
    return user?.displayName || (isFa ? 'گالری هنر dotVisionX' : 'dotVisionX Art Gallery');
  }, [brandFilter, user, isFa]);

  // Website path badge for context clarity
  const companyWebsiteUrl = useMemo(() => {
    const host = typeof window !== 'undefined' ? window.location.host : 'www.dotvisionx.com';
    return brandFilter ? `${host}/dotgallery/${encodeURIComponent(brandFilter)}` : `${host}/dotgallery`;
  }, [brandFilter]);

  // Categories helper
  const getCategoryName = (cat: string, isFaLang: boolean) => {
    switch (cat) {
      case 'rug':
        return isFaLang ? 'فرش و هنر کف تک' : 'Single Floor Artwork';
      case 'table-rug':
        return isFaLang ? 'تابلوفرش و اثر دیواری تک' : 'Single Wall Artwork';
      default:
        return isFaLang ? 'دسته نامشخص' : 'Unknown Category';
    }
  };

  // Category badge helper
  const getCategoryBadge = (cat: string, isFaLang: boolean) => {
    switch (cat) {
      case 'rug':
        return {
          text: isFaLang ? 'اثر کف تک' : 'Single Floor',
          style: 'bg-[#9C7A54]/20 text-[#C4A47C] border-[#9C7A54]/30'
        };
      case 'table-rug':
        return {
          text: isFaLang ? 'اثر دیواری تک' : 'Single Wall Art',
          style: 'bg-[#EFE5D8]/85 text-[#7D5F3E] border-[#9C7A54]/30'
        };
      default:
        return {
          text: isFaLang ? 'نامشخص' : 'Unknown',
          style: 'bg-[#6E675F]/20 text-[#8A8177] border-[#6E675F]/20'
        };
    }
  };

  // Helper to normalize category strings
  const normalizeCategory = (cat?: string): string => {
    if (!cat) return 'rug';
    const c = cat.toLowerCase().trim();
    if (c === 'table-rug' || c === 'tablo' || c === 'table_rug' || c === 'tablo-rug' || c === 'wall-art' || c === 'carpet-tablo') return 'table-rug';
    return 'rug';
  };

  // Compute precise 3D dimensions preserving true aspect ratios
  const computeMaterialDimensions = (
    rug: FlooringMaterial,
    itemCat: string,
    imgAspect: number
  ) => {
    const isItemWall = itemCat === 'table-rug';
    const aspect = (imgAspect && imgAspect > 0) ? imgAspect : (rug.width && rug.height ? rug.width / rug.height : 4 / 3);

    let widthM: number;
    let heightM: number;
    const repeatX = 1;
    const repeatY = 1;
    const wrapS: THREE.Wrapping = THREE.ClampToEdgeWrapping;
    const wrapT: THREE.Wrapping = THREE.ClampToEdgeWrapping;

    if (rug && rug.width && rug.height && rug.width > 0 && rug.height > 0) {
      widthM = rug.width / 100;
      heightM = rug.height / 100;
    } else if (rug && rug.width && rug.width > 0) {
      widthM = rug.width / 100;
      heightM = widthM / aspect;
    } else if (rug && rug.height && rug.height > 0) {
      heightM = rug.height / 100;
      widthM = heightM * aspect;
    } else if (itemCat === 'table-rug') {
      if (aspect >= 1) {
        widthM = 2.0;
        heightM = 2.0 / aspect;
      } else {
        heightM = 1.6;
        widthM = 1.6 * aspect;
      }
    } else {
      if (aspect >= 1) {
        widthM = 2.0;
        heightM = 2.0 / aspect;
      } else {
        heightM = 2.0;
        widthM = 2.0 * aspect;
      }
    }

    return {
      widthM,
      heightM,
      repeatX,
      repeatY,
      wrapS,
      wrapT,
      isItemWall
    };
  };

  const [customRugs, setCustomRugs] = useState<FlooringMaterial[]>([]);

  // Combine presets, DB/Uploaded products, and custom uploaded items
  const allAvailableItems = React.useMemo(() => {
    const presetRugs = RUG_MATERIALS.map(item => ({ ...item, category: 'rug' }));
    const presetTablos = TABLO_RUG_MATERIALS.map(item => ({ ...item, category: 'table-rug' }));

    let dbSource = authContext?.allProducts || authContext?.products || [];
    if (dbSource.length === 0 && typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('npv_demo_products');
        if (saved) {
          dbSource = JSON.parse(saved);
        }
      } catch (e) {}
    }

    const dbItems = dbSource
      .filter((p: any) => isProductPubliclyVisible(p) && p.category !== 'sculpture')
      .map((p: any) => ({
        id: p.id,
        nameFa: p.titleFa || p.nameFa || p.titleEn || p.nameEn || 'اثر هنری سفارشی',
        nameEn: p.titleEn || p.nameEn || p.titleFa || p.nameFa || 'Custom Artwork',
        type: p.material || 'custom',
        descriptionFa: p.descriptionFa || '',
        descriptionEn: p.descriptionEn || '',
        baseColor: p.color || '#ffffff',
        accentColor: '#888888',
        thumbnailGradient: 'linear-gradient(135deg, #221F1C 0%, #141210 100%)',
        imageUrl: p.imageUrl,
        price: p.price,
        customTextureUrl: p.imageUrl,
        width: p.width,
        height: p.height,
        category: normalizeCategory(p.category)
      }));

    const combined = [...presetRugs, ...presetTablos];
    const seenIds = new Set(combined.map(c => c.id));
    
    for (const dbItem of dbItems) {
      if (!seenIds.has(dbItem.id)) {
        combined.push(dbItem);
        seenIds.add(dbItem.id);
      } else {
        const idx = combined.findIndex(c => c.id === dbItem.id);
        if (idx !== -1) {
          combined[idx] = { ...combined[idx], ...dbItem };
        }
      }
    }

    for (const cRug of customRugs) {
      if (!seenIds.has(cRug.id)) {
        combined.push({
          ...cRug,
          category: normalizeCategory(cRug.category)
        });
        seenIds.add(cRug.id);
      }
    }

    return combined;
  }, [authContext?.products, authContext?.allProducts, customRugs]);

  // State management
  const [selectedRugs, setSelectedRugs] = useState<FlooringMaterial[]>(() => {
    if (initialSelectedRugs && initialSelectedRugs.length > 0) {
      return initialSelectedRugs;
    }
    if (initialProductId) {
      const allPresets = [
        ...RUG_MATERIALS.map(item => ({ ...item, category: 'rug' })),
        ...TABLO_RUG_MATERIALS.map(item => ({ ...item, category: 'table-rug' })),
      ];
      const matched = allPresets.find(m => m.id === initialProductId);
      if (matched) {
        return [matched];
      }
    }
    return RUG_MATERIALS.slice(0, 2).map(item => ({ ...item, category: 'rug' }));
  });

  useEffect(() => {
    if (initialSelectedRugs && initialSelectedRugs.length > 0) {
      setSelectedRugs(initialSelectedRugs);
    }
  }, [initialSelectedRugs]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(() => {
    if (initialProductId) {
      const allPresets = [
        ...RUG_MATERIALS.map(item => ({ ...item, category: 'rug' })),
        ...TABLO_RUG_MATERIALS.map(item => ({ ...item, category: 'table-rug' })),
      ];
      const matched = allPresets.find(m => m.id === initialProductId);
      if (matched) {
        return matched.category || 'rug';
      }
    }
    return 'rug';
  });

  const [wizardStep] = useState<'category' | 'select' | 'preview'>('preview');
  const [showItemPicker, setShowItemPicker] = useState<boolean>(false);
  const [pickerSearch, setPickerSearch] = useState<string>('');
  const [pickerCategory, setPickerCategory] = useState<string>('all');

  // Auto-sync initialProductId or favorites when allAvailableItems loads
  useEffect(() => {
    if (initialSelectedRugs && initialSelectedRugs.length > 0) return;
    if (initialProductId) {
      const matched = allAvailableItems.find(item => item.id === initialProductId);
      if (matched) {
        setSelectedRugs(prev => {
          if (prev.length === 0 || (prev.length === 1 && prev[0].id !== matched.id)) {
            return [matched];
          }
          return prev;
        });
        if (matched.category) {
          setSelectedCategory(matched.category);
        }
      }
      return;
    }

    // Auto-populate with user favorite rugs if available
    const favIds = authContext?.favorites || [];
    if (favIds.length > 0) {
      const favItems = allAvailableItems.filter(item => favIds.includes(item.id));
      if (favItems.length > 0) {
        const primaryCat = normalizeCategory(favItems[0].category);
        const sameCatFavs = favItems.filter(item => normalizeCategory(item.category) === primaryCat).slice(0, 5);
        if (sameCatFavs.length > 0) {
          setSelectedRugs(sameCatFavs);
          setSelectedCategory(primaryCat);
          return;
        }
      }
    }

    if (selectedRugs.length === 0 && allAvailableItems.length > 0) {
      setSelectedRugs(allAvailableItems.slice(0, 2));
    }
  }, [initialProductId, allAvailableItems, authContext?.favorites]);

  const activeCategory = selectedRugs.length > 0 ? (selectedRugs[0].category || 'rug') : selectedCategory;

  const CATEGORY_DEFS = [
    { id: 'rug', titleFa: 'فرش و هنر کف تک', titleEn: 'Single Floor Artwork', descFa: 'انواع فرش دستباف، قالیچه و گلیم هنری', descEn: 'Handcrafted rugs, carpets and floor art', gradient: 'from-[#9C7A54]/10 to-[#2B2623]/5', borderHover: 'hover:border-[#9C7A54]/30' },
    { id: 'table-rug', titleFa: 'تابلوفرش و اثر دیواری تک', titleEn: 'Single Wall Artwork', descFa: 'تابلوفرش، نقاشی و آثار دیواری شاخص', descEn: 'Tapestries, paintings and wall artworks', gradient: 'from-[#2B2623]/10 to-[#9C7A54]/5', borderHover: 'hover:border-[#9C7A54]/40' }
  ];
  const [activeTab, setActiveTab] = useState<'gallery' | 'favorites' | 'custom'>('gallery');
  const [isApple, setIsApple] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string>('');

  const activeFavorites = authContext?.favorites || [];

  const toggleFavorite = async (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    try {
      await authContext?.toggleFavorite(id);
    } catch {
      // Favorite toggle error
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const userAgent = navigator.userAgent || navigator.vendor || (window as any).opera;
      const isiOS = /iPad|iPhone|iPod/.test(userAgent) && !(window as any).MSStream;
      const isMac = /Macintosh/.test(userAgent) && 'ontouchend' in document;
      setIsApple(isiOS || isMac);
    }
  }, []);

  // Generation status states
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generationProgress, setGenerationProgress] = useState<number>(0);
  const [glbUrl, setGlbUrl] = useState<string>('');
  const [usdzUrl, setUsdzUrl] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [showAndroidARModal, setShowAndroidARModal] = useState<boolean>(false);

  const glbUrlRef = useRef<string>('');
  const usdzUrlRef = useRef<string>('');

  useEffect(() => {
    glbUrlRef.current = glbUrl;
  }, [glbUrl]);

  useEffect(() => {
    usdzUrlRef.current = usdzUrl;
  }, [usdzUrl]);

  useEffect(() => {
    return () => {
      if (glbUrlRef.current && glbUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(glbUrlRef.current);
      }
      if (usdzUrlRef.current && usdzUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(usdzUrlRef.current);
      }
    };
  }, []);

  // Auto reset generated URLs when selection changes
  useEffect(() => {
    setGlbUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return '';
    });
    setUsdzUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return '';
    });
  }, [selectedRugs]);

  // 3D Preview states & refs
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const hiddenModelViewerRef = useRef<any>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const clockRef = useRef<THREE.Clock>(new THREE.Clock());
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.Camera | null>(null);
  const previewMeshesRef = useRef<THREE.Group[]>([]);

  // Constants
  const STEP_DURATION = 5.0; // 5 seconds per rug
  const TRANSITION_DURATION = 0.5; // 0.5 seconds cross-fade

  // Mathematical interpolation function for scale/opacity
  const getScaleAtTime = (t: number, i: number, N: number, S: number, d: number): number => {
    const T = S * N;
    let normalizedT = ((t % T) + T) % T;

    const t_grow_start = S * i - d;
    const t_grow_end = S * i;
    const t_shrink_start = S * (i + 1) - d;
    const t_shrink_end = S * (i + 1);

    const inRange = (val: number, start: number, end: number) => {
      const s = ((start % T) + T) % T;
      const e = ((end % T) + T) % T;
      if (s < e) {
        return val >= s && val <= e;
      } else {
        return val >= s || val <= e;
      }
    };

    if (inRange(normalizedT, t_grow_start, t_grow_end)) {
      let fraction;
      if (t_grow_start < 0) {
        if (normalizedT >= T - d) {
          fraction = (normalizedT - (T - d)) / d;
        } else {
          fraction = (normalizedT + d) / d;
        }
      } else {
        fraction = (normalizedT - t_grow_start) / d;
      }
      return Math.min(1, Math.max(0.0001, fraction));
    }

    if (inRange(normalizedT, t_shrink_start, t_shrink_end)) {
      let fraction;
      if (t_shrink_start >= T) {
        const wrappedStart = t_shrink_start - T;
        fraction = (normalizedT - wrappedStart) / d;
      } else {
        fraction = (normalizedT - t_shrink_start) / d;
      }
      return Math.min(1, Math.max(0.0001, 1 - fraction));
    }

    if (inRange(normalizedT, t_grow_end, t_shrink_start)) {
      return 1.0;
    }

    return 0.0001;
  };

  // Preload logo and materials into textures safely using HTML Canvas
  const loadTextureAsync = async (url: string): Promise<THREE.Texture> => {
    if (!url || typeof url !== 'string') {
      const fallbackCanvas = document.createElement('canvas');
      fallbackCanvas.width = 512;
      fallbackCanvas.height = 512;
      const ctx = fallbackCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#221F1C';
        ctx.fillRect(0, 0, 512, 512);
      }
      const texture = new THREE.CanvasTexture(fallbackCanvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      return texture;
    }

    let src = url;
    let createdBlobUrl: string | null = null;
    const revokeCreatedBlobUrl = () => {
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
        createdBlobUrl = null;
      }
    };
    const isExternal = (url.startsWith('http://') || url.startsWith('https://')) && !url.includes(window.location.host);

    if (isExternal) {
      try {
        const directRes = await fetch(url, { mode: 'cors' });
        if (directRes.ok) {
          const blob = await directRes.blob();
          createdBlobUrl = URL.createObjectURL(blob);
          src = createdBlobUrl;
        } else {
          throw new Error(`Direct fetch status ${directRes.status}`);
        }
      } catch {
        try {
          const proxyRes = await fetch(`/api/proxy-image?url=${encodeURIComponent(url)}`);
          if (proxyRes.ok) {
            const blob = await proxyRes.blob();
            createdBlobUrl = URL.createObjectURL(blob);
            src = createdBlobUrl;
          } else {
            throw new Error(`Proxy fetch status ${proxyRes.status}`);
          }
        } catch {
          // Proxy fetch fallback
        }
      }
    }

    return new Promise((resolve) => {
      const img = new Image();
      if (src.startsWith('blob:') || isExternal) {
        img.crossOrigin = 'anonymous';
      }
      
      const makeCanvasTexture = (imageEl: HTMLImageElement) => {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(16, imageEl.naturalWidth || imageEl.width || 512);
        canvas.height = Math.max(16, imageEl.naturalHeight || imageEl.height || 512);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(imageEl, 0, 0, canvas.width, canvas.height);
        }
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.anisotropy = 16;
        texture.generateMipmaps = true;
        texture.needsUpdate = true;
        return texture;
      };

      img.onload = () => {
        try {
          const texture = makeCanvasTexture(img);
          revokeCreatedBlobUrl();
          resolve(texture);
        } catch {
          // Fallback to basic texture
          const texture = new THREE.Texture(img);
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.needsUpdate = true;
          revokeCreatedBlobUrl();
          resolve(texture);
        }
      };

      img.onerror = () => {
        revokeCreatedBlobUrl();
        const fallbackImg = new Image();
        fallbackImg.onload = () => {
          try {
            const texture = makeCanvasTexture(fallbackImg);
            resolve(texture);
          } catch {
            const texture = new THREE.Texture(fallbackImg);
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.needsUpdate = true;
            resolve(texture);
          }
        };
        fallbackImg.onerror = () => {
          const canvas = document.createElement('canvas');
          canvas.width = 512;
          canvas.height = 512;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#2B2623';
            ctx.fillRect(0, 0, 512, 512);
          }
          const texture = new THREE.CanvasTexture(canvas);
          texture.colorSpace = THREE.SRGBColorSpace;
          resolve(texture);
        };
        fallbackImg.src = url;
      };
      img.src = src;
    });
  };

  // Add rug to sequencer selection
  const handleAddRug = (rug: FlooringMaterial) => {
    if (selectedRugs.length >= 5) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'سقف انتخاب ۵ اثر هنری' : 'Maximum 5 artworks',
        message: isFa ? 'حداکثر ۵ اثر هنری می‌توانید انتخاب کنید' : 'You can select up to 5 artworks maximum.',
      });
      return;
    }

    if (selectedRugs.length > 0) {
      const firstCat = normalizeCategory((selectedRugs[0] as any).category);
      const itemCat = normalizeCategory((rug as any).category);

      if (firstCat !== itemCat) {
        const firstCatName = getCategoryName(firstCat, isFa);
        const itemCatName = getCategoryName(itemCat, isFa);
        const errMsg = isFa 
          ? `تمامی آثار چرخه نمایش باید از یک دسته‌بندی باشند. دسته فعال فعلی: «${firstCatName}» و انتخاب شما از دسته «${itemCatName}» بود.`
          : `All artworks in the exhibition loop must belong to the same category ("${firstCatName}").`;
        
        setValidationError(errMsg);
        showAppToast({
          type: 'warning',
          title: isFa ? 'قفل دسته‌بندی نمایشگاه' : 'Category Lock',
          message: errMsg,
        });
        setTimeout(() => setValidationError(''), 8000);
        return;
      }
    }

    // Clear error if success
    setValidationError('');
    setSelectedRugs(prev => [...prev, rug]);
  };

  // Remove rug from selection
  const handleRemoveRug = (index: number) => {
    setSelectedRugs(prev => prev.filter((_, idx) => idx !== index));
  };

  // Move item in sequencer order
  const handleMoveOrder = (index: number, direction: 'up' | 'down') => {
    const newIdx = direction === 'up' ? index - 1 : index + 1;
    if (newIdx < 0 || newIdx >= selectedRugs.length) return;

    setSelectedRugs(prev => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[newIdx];
      copy[newIdx] = temp;
      return copy;
    });
  };

  // Handle custom image uploads directly to Cloud Storage
  const handleCustomUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const url = await uploadImageToStorage(file);
        const targetCategory = activeCategory || 'rug';
        const newRug: FlooringMaterial & { category?: string } = {
          id: `custom_test_${Date.now()}`,
          nameFa: `اثر سفارشی ${customRugs.length + 1}`,
          nameEn: `Custom Artwork ${customRugs.length + 1}`,
          type: 'custom',
          descriptionFa: 'تصویر بارگذاری‌شده برای نمایش سه‌بعدی در گالری',
          descriptionEn: 'Custom uploaded artwork for 3D exhibition loop',
          baseColor: '#ffffff',
          accentColor: '#888888',
          thumbnailGradient: 'linear-gradient(135deg, #221F1C 0%, #141210 100%)',
          customTextureUrl: url,
          category: targetCategory
        };
        setCustomRugs(prev => [newRug, ...prev]);
        handleAddRug(newRug);
      } catch {
        // Custom rug upload error
      }
    }
  };

  // Build keyframe animation clip
  const buildSequencerClip = (N: number): THREE.AnimationClip => {
    const T = STEP_DURATION * N;
    const tracks: THREE.KeyframeTrack[] = [];

    for (let i = 0; i < N; i++) {
      const groupName = `RugGroup_${i}`;
      const times: number[] = [];
      const values: number[] = [];
      
      // Sample values at 0.25 second intervals
      const numSamples = Math.round(T / 0.25) + 1;
      for (let s = 0; s < numSamples; s++) {
        const t = Math.min(T, s * 0.25);
        times.push(t);
        const scaleVal = getScaleAtTime(t, i, N, STEP_DURATION, TRANSITION_DURATION);
        values.push(scaleVal, scaleVal, scaleVal);
      }

      const scaleTrack = new THREE.VectorKeyframeTrack(
        `${groupName}.scale`,
        new Float32Array(times),
        new Float32Array(values)
      );
      tracks.push(scaleTrack);
    }

    return new THREE.AnimationClip('NPV_Rug_Expo_Loop', T, tracks);
  };

  // Set up 3D Live Preview in the browser
  useEffect(() => {
    const container = previewContainerRef.current;
    if (!container) return;

    // Dimensions
    const width = container.clientWidth;
    const height = container.clientHeight || 320;

    // Scene setup
    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = isLight ? new THREE.Color('#EFEAE0') : new THREE.Color('#141210');

    // Camera
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    cameraRef.current = camera;

    // Determine active category mode
    const activeCat = selectedRugs.length > 0
      ? normalizeCategory((selectedRugs[0] as any).category)
      : normalizeCategory(activeCategory);
    const isWallCategory = activeCat === 'table-rug';

    // Position camera based on category (wall vs floor)
    if (isWallCategory) {
      camera.position.set(0, 1.2, 3.2);
    } else {
      camera.position.set(0, 2.5, 3.2);
    }

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    rendererRef.current = renderer;
    container.appendChild(renderer.domElement);

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2.1; // Don't allow camera to go below ground
    if (isWallCategory) {
      controls.target.set(0, 1.0, 0);
    } else {
      controls.target.set(0, 0, 0);
    }

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(5, 8, 5);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    scene.add(dirLight);

    // Floor Grid/Shadow Receiver
    const floorGeo = new THREE.PlaneGeometry(10, 10);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.15 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Add a beautiful grid helper to ground the visualization
    const gridHelper = new THREE.GridHelper(6, 12, isLight ? '#C4A47C' : '#6E675F', isLight ? '#E2DBD0' : '#2E2924');
    gridHelper.position.y = 0.001;
    scene.add(gridHelper);

    // Create Mixer & load textures for active selection
    const mixer = new THREE.AnimationMixer(scene);
    mixerRef.current = mixer;

    let isDestroyed = false;
    previewMeshesRef.current = [];

    const loadPreviewGroup = async () => {
      try {
        const N = selectedRugs.length;
        if (N === 0) return;
        const totalItems = N; // Directly animate selected products without logo slide

        if (isDestroyed) return;

        // Loop over items
        for (let i = 0; i < N; i++) {
          const rug = selectedRugs[i];
          const imgUrl = rug.customTextureUrl || rug.imageUrl;
          if (!imgUrl) continue;

          let rugTexture: THREE.Texture;
          try {
            rugTexture = await loadTextureAsync(imgUrl);
          } catch {
            // Create an ornamental fallback canvas matching the rug's colors
            const fallbackCanvas = document.createElement('canvas');
            fallbackCanvas.width = 512;
            fallbackCanvas.height = 512;
            const ctx = fallbackCanvas.getContext('2d');
            if (ctx) {
              ctx.fillStyle = rug.baseColor || '#9C7A54';
              ctx.fillRect(0, 0, 512, 512);
              
              // Draw some nice borders
              ctx.strokeStyle = rug.accentColor || '#2B2623';
              ctx.lineWidth = 12;
              ctx.strokeRect(30, 30, 452, 452);
              ctx.strokeRect(60, 60, 392, 392);
              ctx.strokeRect(90, 90, 332, 332);
              
              // Draw center medallion
              ctx.beginPath();
              ctx.arc(256, 256, 60, 0, 2 * Math.PI);
              ctx.fillStyle = rug.accentColor || '#2B2623';
              ctx.fill();
              ctx.stroke();
              
              // Draw corner brackets
              ctx.beginPath();
              ctx.moveTo(90, 90); ctx.lineTo(140, 90); ctx.lineTo(90, 140); ctx.closePath();
              ctx.moveTo(422, 90); ctx.lineTo(372, 90); ctx.lineTo(422, 140); ctx.closePath();
              ctx.moveTo(90, 422); ctx.lineTo(140, 422); ctx.lineTo(90, 372); ctx.closePath();
              ctx.moveTo(422, 422); ctx.lineTo(372, 422); ctx.lineTo(422, 372); ctx.closePath();
              ctx.fill();
            }
            rugTexture = new THREE.CanvasTexture(fallbackCanvas);
            rugTexture.colorSpace = THREE.SRGBColorSpace;
          }
          if (isDestroyed) return;

          const itemCat = normalizeCategory((rug as any).category || activeCat);
          const img: any = rugTexture.image;
          const imgAspect = img && img.height ? (img.width / img.height) : 4/3;

          const {
            widthM,
            heightM,
            repeatX,
            repeatY,
            wrapS,
            wrapT,
            isItemWall
          } = computeMaterialDimensions(rug, itemCat, imgAspect);

          rugTexture.wrapS = wrapS;
          rugTexture.wrapT = wrapT;
          rugTexture.repeat.set(repeatX, repeatY);

          // Main Group
          const group = new THREE.Group();
          group.name = `RugGroup_${i}`;
          group.position.z = (i - totalItems / 2) * 0.002;
          
          // Geometry based on wall vs floor category
          let carpetMesh: THREE.Mesh;
          if (isItemWall) {
            const thickness = 0.02;
            const carpetGeo = new THREE.BoxGeometry(widthM, heightM, thickness);
            const carpetMat = new THREE.MeshStandardMaterial({
              map: rugTexture,
              roughness: 0.85,
              metalness: 0.1,
              side: THREE.DoubleSide
            });
            carpetMesh = new THREE.Mesh(carpetGeo, carpetMat);
            carpetMesh.position.set(0, heightM / 2, 0);
          } else {
            const thickness = 0.01;
            const carpetGeo = new THREE.BoxGeometry(widthM, thickness, heightM);
            const carpetMat = new THREE.MeshStandardMaterial({
              map: rugTexture,
              roughness: 0.85,
              metalness: 0.1,
              side: THREE.DoubleSide
            });
            carpetMesh = new THREE.Mesh(carpetGeo, carpetMat);
            carpetMesh.position.set(0, thickness / 2, 0);
          }
          carpetMesh.castShadow = true;
          carpetMesh.receiveShadow = true;
          group.add(carpetMesh);

          // Initially scale to current timestamp using totalItems
          const initialScale = getScaleAtTime(0, i, totalItems, STEP_DURATION, TRANSITION_DURATION);
          group.scale.set(initialScale, initialScale, initialScale);

          scene.add(group);
          previewMeshesRef.current.push(group);
        }

        scene.updateMatrixWorld(true);

        // Clip & Action with totalItems (N selected products)
        const clip = buildSequencerClip(totalItems);
        const action = mixer.clipAction(clip);
        action.play();
      } catch {
        // Failed to prepare preview meshes
      }
    };

    loadPreviewGroup();

    // Render loop
    const clock = clockRef.current;
    let animId: number;

    const tick = () => {
      if (isDestroyed) return;

      const delta = clock.getDelta();
      if (isPlaying && mixerRef.current) {
        mixerRef.current.update(delta);
      }

      controls.update();
      renderer.render(scene, camera);
      animId = requestAnimationFrame(tick);
    };

    tick();

    // Handle resizing
    const handleResize = () => {
      if (!container || isDestroyed) return;
      const w = container.clientWidth;
      const h = container.clientHeight || 320;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    return () => {
      isDestroyed = true;
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      if (rendererRef.current && rendererRef.current.domElement) {
        container.removeChild(rendererRef.current.domElement);
      }
    };
  }, [selectedRugs, isPlaying, isLight]);

  // Generate GLB & USDZ dynamic assets on the fly
  const generateAnimatedFiles = async (): Promise<string | null> => {
    setIsGenerating(true);
    setGenerationProgress(10);
    setErrorMsg('');

    try {
      const N = selectedRugs.length;
      if (N === 0) {
        setIsGenerating(false);
        setErrorMsg(isFa ? 'لطفاً حداقل یک اثر هنری برای ساخت فایل نمایش انتخاب کنید.' : 'Please select at least one artwork.');
        return null;
      }

      const totalItems = N;
      const scene = new THREE.Scene();

      // Static environment light for natural reflections in GLTF and Quick Look USDZ
      const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
      scene.add(ambientLight);

      const dirLight = new THREE.DirectionalLight(0xffffff, 1.25);
      dirLight.position.set(4, 8, 4);
      scene.add(dirLight);

      setGenerationProgress(25);

      const activeCat = selectedRugs.length > 0
        ? normalizeCategory((selectedRugs[0] as any).category)
        : normalizeCategory(activeCategory);
      const isWallCategory = activeCat === 'table-rug';

      for (let i = 0; i < N; i++) {
        const rug = selectedRugs[i];
        const imgUrl = rug.customTextureUrl || rug.imageUrl;
        if (!imgUrl) continue;

        let rugTexture: THREE.Texture;
        try {
          rugTexture = await loadTextureAsync(imgUrl);
        } catch {
          const fallbackCanvas = document.createElement('canvas');
          fallbackCanvas.width = 512;
          fallbackCanvas.height = 512;
          const ctx = fallbackCanvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = rug.baseColor || '#9C7A54';
            ctx.fillRect(0, 0, 512, 512);
            
            ctx.strokeStyle = rug.accentColor || '#2B2623';
            ctx.lineWidth = 12;
            ctx.strokeRect(30, 30, 452, 452);
            ctx.strokeRect(60, 60, 392, 392);
            ctx.strokeRect(90, 90, 332, 332);
            
            ctx.beginPath();
            ctx.arc(256, 256, 60, 0, 2 * Math.PI);
            ctx.fillStyle = rug.accentColor || '#2B2623';
            ctx.fill();
            ctx.stroke();
          }
          rugTexture = new THREE.CanvasTexture(fallbackCanvas);
          rugTexture.colorSpace = THREE.SRGBColorSpace;
        }

        const itemCat = normalizeCategory((rug as any).category || activeCat);
        const img: any = rugTexture.image;
        const imgAspect = img && img.height ? (img.width / img.height) : 4/3;

        const {
          widthM,
          heightM,
          repeatX,
          repeatY,
          wrapS,
          wrapT,
          isItemWall
        } = computeMaterialDimensions(rug, itemCat, imgAspect);

        rugTexture.wrapS = wrapS;
        rugTexture.wrapT = wrapT;
        rugTexture.repeat.set(repeatX, repeatY);

        const group = new THREE.Group();
        group.name = `RugGroup_${i}`;
        // Slight Z-offset per layer eliminates z-fighting/flickering on mobile WebGL drivers
        group.position.z = (i - totalItems / 2) * 0.002;

        // Geometry based on wall vs floor category
        let carpetMesh: THREE.Mesh;
        if (isItemWall) {
          const thickness = 0.02;
          const carpetGeo = new THREE.BoxGeometry(widthM, heightM, thickness);
          const carpetMat = new THREE.MeshStandardMaterial({
            map: rugTexture,
            roughness: 0.8,
            metalness: 0.1,
            side: THREE.DoubleSide
          });
          carpetMesh = new THREE.Mesh(carpetGeo, carpetMat);
          carpetMesh.position.y = heightM / 2;
        } else {
          const thickness = 0.01;
          const carpetGeo = new THREE.BoxGeometry(widthM, thickness, heightM);
          const carpetMat = new THREE.MeshStandardMaterial({
            map: rugTexture,
            roughness: 0.8,
            metalness: 0.1,
            side: THREE.DoubleSide
          });
          carpetMesh = new THREE.Mesh(carpetGeo, carpetMat);
          carpetMesh.position.y = thickness / 2;
        }
        group.add(carpetMesh);

        scene.add(group);
      }

      setGenerationProgress(55);

      // CRITICAL: Force update local & world matrices for USDZExporter/GLTFExporter to output correct child positions
      scene.updateMatrixWorld(true);

      // Build animation clip using totalItems
      const clip = buildSequencerClip(totalItems);

      let createdUrl = '';

      if (!isApple) {
        // 2. Export GLB (Android & universal web)
        setGenerationProgress(75);
        const gltfExporter = new GLTFExporter();
        const glbBuffer: ArrayBuffer = await new Promise((resolve, reject) => {
          gltfExporter.parse(
            scene,
            (gltf) => {
              if (gltf instanceof ArrayBuffer) {
                resolve(gltf);
              } else {
                reject(new Error(isFa ? 'خطا در قالب باینری GLB' : 'Exporter returned non-binary output'));
              }
            },
            (err) => reject(err),
            {
              binary: true,
              animations: [clip]
            }
          );
        });

        const glbBlob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
        const newGlbUrl = URL.createObjectURL(glbBlob);
        setGlbUrl(prev => {
          if (prev) URL.revokeObjectURL(prev);
          return newGlbUrl;
        });
        createdUrl = newGlbUrl;
      } else {
        // 3. Export USDZ (iOS Apple Quick Look natively animated)
        setGenerationProgress(75);

        scene.updateMatrixWorld(true);

        const usdzExporter = new USDZExporter();
        const usdzBuffer = await usdzExporter.parseAsync(scene, {
          quickLookCompatible: true,
          includeAnchoringProperties: true,
          animations: [clip],
          ar: {
            anchoring: { type: (isWallCategory ? 'wall' : 'plane') as any },
            planeAnchoring: {
              alignment: isWallCategory ? 'vertical' : 'horizontal'
            }
          }
        });

        const usdzBlob = new Blob([usdzBuffer], { type: 'model/vnd.usdz+zip' });
        const newUsdzUrl = URL.createObjectURL(usdzBlob);
        setUsdzUrl(prev => {
          if (prev) URL.revokeObjectURL(prev);
          return newUsdzUrl;
        });
        createdUrl = newUsdzUrl;
      }

      setGenerationProgress(100);
      setIsGenerating(false);
      return createdUrl;
    } catch (err: any) {
      setErrorMsg(isFa ? 'خطا در کامپایل لایه‌ها و پویانمایی' : 'Compilation failed: ' + err.message);
      setIsGenerating(false);
      return null;
    }
  };

  // Helper trigger to launch native AR camera session depending on device OS
  const handleOpenAR = async () => {
    if (isGenerating) return;

    if (selectedRugs.length < 1) {
      setErrorMsg(isFa ? 'لطفاً حداقل یک اثر هنری برای مشاهده زنده در محیط انتخاب کنید.' : 'Please select at least one artwork.');
      return;
    }

    let activeUrl = isApple ? usdzUrl : glbUrl;

    if (!activeUrl) {
      activeUrl = (await generateAnimatedFiles()) || '';
    }

    if (!activeUrl) return;

    if (isApple) {
      const link = document.createElement('a');
      link.setAttribute('rel', 'ar');
      const img = document.createElement('img');
      img.src = activeLogoUrl;
      img.style.width = '0px';
      img.style.height = '0px';
      link.appendChild(img);
      link.href = activeUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      setShowAndroidARModal(true);
      setTimeout(() => {
        if (hiddenModelViewerRef.current && typeof hiddenModelViewerRef.current.activateAR === 'function') {
          try {
            hiddenModelViewerRef.current.activateAR();
          } catch (err) {
            console.warn('Direct activateAR call error safely caught:', err);
          }
        }
      }, 100);
    }
  };

  // Helper trigger to download USDZ
  const handleDownloadUsdz = () => {
    if (!usdzUrl) return;
    const link = document.createElement('a');
    link.href = usdzUrl;
    link.download = `dotvisionx_animated_expo_${selectedRugs.length}x.usdz`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleOpenARRef = useRef(handleOpenAR);
  handleOpenARRef.current = handleOpenAR;

  useEffect(() => {
    if (showAndroidARModal) {
      setMobileDockAction(null);
      return;
    }
    setMobileDockAction({
      id: 'final-selection-ar-camera',
      label: isGenerating
        ? isFa
          ? `آماده‌سازی AR (${generationProgress}٪)`
          : `AR (${generationProgress}%)`
        : isFa
        ? 'نمایش در فضا (AR)'
        : 'View in Space (AR)',
      loading: isGenerating,
      disabled: isGenerating || selectedRugs.length < 1,
      progress: generationProgress,
      variant: 'camera',
      onClick: () => handleOpenARRef.current(),
    });
    return () => setMobileDockAction(null);
  }, [isFa, isGenerating, generationProgress, selectedRugs.length, showAndroidARModal]);

  const filteredPickerItems = useMemo(() => {
    const items = allAvailableItems.filter(item => {
      const cat = normalizeCategory(item.category);
      if (pickerCategory === 'favorites') {
        if (!activeFavorites.includes(item.id)) return false;
      } else if (pickerCategory !== 'all' && cat !== pickerCategory) {
        return false;
      }
      if (pickerSearch.trim()) {
        const query = pickerSearch.toLowerCase();
        const nameFa = (item.nameFa || '').toLowerCase();
        const nameEn = (item.nameEn || '').toLowerCase();
        return nameFa.includes(query) || nameEn.includes(query);
      }
      return true;
    });

    const favSet = new Set(activeFavorites);
    const activeCat = selectedRugs.length > 0 ? normalizeCategory(selectedRugs[0]?.category) : null;
    return [...items].sort((a, b) => {
      if (activeCat) {
        const aCat = normalizeCategory(a.category);
        const bCat = normalizeCategory(b.category);
        const aUnlocked = aCat === activeCat || selectedRugs.some(r => r.id === a.id);
        const bUnlocked = bCat === activeCat || selectedRugs.some(r => r.id === b.id);
        if (aUnlocked !== bUnlocked) return aUnlocked ? -1 : 1;
      }
      const aFav = favSet.has(a.id);
      const bFav = favSet.has(b.id);
      if (aFav !== bFav) return aFav ? -1 : 1;
      return 0;
    });
  }, [allAvailableItems, pickerCategory, pickerSearch, selectedRugs, activeFavorites]);

  return (
    <div className={`w-full h-[100dvh] flex flex-col md:flex-row relative overflow-hidden ${
      isLight ? 'bg-[#F7F4EE] text-[#1C1B18]' : 'bg-[#141210] text-[#F7F4EE]'
    }`} dir={isFa ? 'rtl' : 'ltr'}>
      
      {/* LEFT SIDE: CONTROLS & SELECTION PANEL */}
      <div className={`w-full md:w-[480px] h-[54dvh] min-h-0 md:h-full shrink-0 flex flex-col ${isFa ? 'md:border-l' : 'md:border-r'} border-b md:border-b-0 transition-all duration-300 z-10 ${
        isLight ? 'border-[#E2DBD0] bg-[#F7F4EE]' : 'border-[#2E2924] bg-[#181614]'
      }`}>
        
        {/* HEADER */}
        <div className={`p-3.5 sm:p-4 border-b flex items-center justify-between gap-2 ${
          isLight ? 'border-[#E2DBD0] bg-[#F7F4EE]' : 'border-[#2E2924] bg-[#181614]'
        }`}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onBack(selectedRugs)}
              aria-label={isFa ? 'بازگشت به منوی گالری' : 'Back to gallery menu'}
              className={`h-11 w-11 flex items-center justify-center rounded-full cursor-pointer transition active:scale-90 ${
                isLight ? 'hover:bg-[#EFEAE0] text-[#1C1B18]' : 'hover:bg-white/5 text-[#8A8177]'
              }`}
              title={isFa ? 'بازگشت به منوی گالری' : 'Back to gallery menu'}
            >
              {isFa ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
            </button>
            <div className="flex items-center gap-2.5">
              <div className="h-9 min-w-[36px] max-w-[110px] px-2 py-0.5 rounded-xl bg-white border border-[#9C7A54]/30 shadow-sm flex items-center justify-center overflow-hidden shrink-0">
                <img src={activeLogoUrl} alt={activeCompanyName} referrerPolicy="no-referrer" className="max-h-full max-w-full w-auto h-auto object-contain" />
              </div>
              <div>
                <h2 className="text-xs font-black tracking-tight flex items-center gap-1.5">
                  <span>{isFa ? 'بررسی آثار منتخب' : 'Review Curated Selection'}</span>
                  {brandFilter ? (
                    <span className="px-1.5 py-0.2 bg-[#9C7A54]/20 text-[#9C7A54] dark:text-[#C4A47C] text-[8px] font-black rounded-full">
                      {isFa ? 'نگارخانه' : 'Gallery'}
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.2 bg-[#EFE5D8] text-[#7D5F3E] dark:bg-[#9C7A54]/20 dark:text-[#C4A47C] text-[8px] font-black rounded-full">
                      {isFa ? 'گالری اصلی' : 'Main Gallery'}
                    </span>
                  )}
                </h2>
                <p className="text-[9px] font-mono text-[#9C7A54] dark:text-[#C4A47C] font-bold">
                  {companyWebsiteUrl}
                </p>
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowItemPicker(prev => !prev)}
              className="md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EFE5D8] border border-[#D6CEC1] text-[10px] font-black text-[#2B2623] dark:bg-[#9C7A54]/15 dark:border-[#9C7A54]/30 dark:text-[#C4A47C] cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>{isFa ? `آثار (${selectedRugs.length}/5)` : `Works (${selectedRugs.length}/5)`}</span>
            </button>
            <div className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#9C7A54]/10 border border-[#9C7A54]/25 text-[8px] font-extrabold text-[#9C7A54] dark:text-[#C4A47C] uppercase">
              <span>{selectedRugs.length}/5</span>
            </div>
          </div>
        </div>

        {/* BODY (SCROLLABLE SELECTION) */}
        <div className="flex-1 overflow-y-auto p-4 pb-28 md:pb-6 space-y-4">
          
          {/* SECTION 1: SEQUENCE LIST (2 to 5 rugs) */}
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-black uppercase text-[#6E675F] dark:text-[#8A8177] tracking-wider">
                {isFa ? 'آثار انتخاب‌شده (حداکثر ۵ اثر)' : 'Selected artworks (up to 5)'}
              </span>
              <div className="flex items-center gap-2">
                {selectedRugs.length > 0 && (
                  <button
                    onClick={() => setSelectedRugs([])}
                    className="text-[9px] font-black px-2 py-0.5 rounded bg-[#9E3333]/10 hover:bg-[#9E3333]/20 text-[#9E3333] dark:text-[#E6A3A3] cursor-pointer transition active:scale-95"
                  >
                    {isFa ? 'پاکسازی همه' : 'Clear All'}
                  </button>
                )}
                <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded ${
                  selectedRugs.length >= 2 ? 'bg-[#2F684E]/15 text-[#2F684E] dark:text-[#A7D3BE]' : 'bg-[#A66E24]/15 text-[#A66E24] dark:text-[#D4A96A]'
                }`}>
                  {selectedRugs.length} {isFa ? 'اثر' : 'Selected'}
                </span>
              </div>
            </div>

            <div className={`p-3 rounded-2xl space-y-2.5 transition-colors ${
              isLight ? 'bg-[#FAF8F4] border border-[#E2DBD0]' : 'bg-[#141210]/60 border border-[#2E2924]'
            }`}>
              <AnimatePresence initial={false}>
                {selectedRugs.length === 0 ? (
                  <div className="text-center py-6 text-[#6E675F] dark:text-[#8A8177] text-[10px] font-bold">
                    {isFa ? 'هیچ اثری انتخاب نشده است. از مجموعه گالری انتخاب کنید.' : 'No artworks selected. Choose from the gallery below.'}
                  </div>
                ) : (
                  selectedRugs.map((rug, idx) => (
                    <motion.div
                      key={`${rug.id}-${idx}`}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      className={`flex items-center justify-between p-2 rounded-xl transition border ${
                        isLight 
                          ? 'bg-white border-[#E2DBD0] hover:border-[#9C7A54]/60 shadow-[0_1px_3px_rgba(28,27,24,0.04)]' 
                          : 'bg-[#221F1C] border-[#2E2924] hover:border-[#C4A47C]/40'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        {/* Thumbnail or colored representation */}
                        {(rug.customTextureUrl || rug.imageUrl) ? (
                          <img 
                            src={rug.customTextureUrl || rug.imageUrl} 
                            alt="Artwork preview" 
                            referrerPolicy="no-referrer"
                            className="w-10 h-8 rounded-lg object-cover border border-[#E2DBD0]/30 dark:border-[#2E2924]" 
                          />
                        ) : (
                          <div 
                            className="w-10 h-8 rounded-lg border border-[#E2DBD0]/30 dark:border-[#2E2924] flex items-center justify-center overflow-hidden"
                            style={{ background: rug.thumbnailGradient || rug.baseColor }}
                          />
                        )}
                        
                        <div>
                          <div className="text-[10.5px] font-extrabold flex items-center gap-1.5">
                            <span className="text-[9px] font-black w-4 h-4 rounded-full bg-[#9C7A54]/20 text-[#9C7A54] dark:text-[#C4A47C] flex items-center justify-center">
                              {idx + 1}
                            </span>
                            <span>{isFa ? rug.nameFa : rug.nameEn}</span>
                          </div>
                          {(rug as any).price != null && <div className="mt-1 text-xs font-bold">{Number((rug as any).price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}</div>}
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[8px] text-[#6E675F] dark:text-[#8A8177]">
                              {isFa ? `ثانیه ${idx * 5} الی ${(idx + 1) * 5}` : `${idx * 5}s to ${(idx + 1) * 5}s`}
                            </span>
                            <span className="text-[#8A8177] text-[8px]">•</span>
                            <span className="text-[#9C7A54] dark:text-[#C4A47C] text-[8px] font-black">
                              {getCategoryName((rug as any).category || 'rug', isFa)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Order & Remove Controls */}
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleMoveOrder(idx, 'up')}
                          disabled={idx === 0}
                          className={`p-1 rounded cursor-pointer disabled:opacity-30 disabled:pointer-events-none ${
                            isLight ? 'hover:bg-[#EFEAE0] text-[#6E675F]' : 'hover:bg-white/5 text-[#8A8177]'
                          }`}
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleMoveOrder(idx, 'down')}
                          disabled={idx === selectedRugs.length - 1}
                          className={`p-1 rounded cursor-pointer disabled:opacity-30 disabled:pointer-events-none ${
                            isLight ? 'hover:bg-[#EFEAE0] text-[#6E675F]' : 'hover:bg-white/5 text-[#8A8177]'
                          }`}
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleRemoveRug(idx)}
                          className="p-1 rounded cursor-pointer text-[#9E3333] dark:text-[#E6A3A3] hover:bg-[#9E3333]/10 transition active:scale-90"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </motion.div>
                  ))
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* SECTION 2: SIMULATION DETAILS & CAPABILITIES */}
          <div className={`p-4 rounded-2xl border space-y-3.5 transition-colors ${
            isLight ? 'bg-[#EFE5D8]/60 border-[#D6CEC1] text-[#2B2623]' : 'bg-[#221F1C] border-[#2E2924] text-[#F7F4EE]'
          }`}>
            <div className="font-extrabold flex items-center gap-1.5 text-[#7D5F3E] dark:text-[#C4A47C]">
              <HelpCircle className="w-4 h-4 shrink-0" />
              <span>{isFa ? 'آثار منتخب را در فضای خود ببینید' : 'See your selected works in your space'}</span>
            </div>
            
            <p className="text-[10px] leading-relaxed opacity-90">
              {isFa 
                ? 'آثار انتخابی به‌ترتیب در پیش‌نمایش نمایش داده می‌شوند. می‌توانید ترتیب نمایش آن‌ها را تغییر دهید یا اثر دیگری اضافه کنید.' 
                : 'Your selected artworks appear in sequence. You can reorder them or add another work.'}
            </p>

            <div className="pt-1.5">
              <button
                onClick={() => setShowItemPicker(prev => !prev)}
                className="w-full min-h-11 px-3 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-bold text-xs transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>
                  {showItemPicker 
                    ? (isFa ? 'بستن فهرست آثار' : 'Close artwork catalog') 
                    : (isFa ? 'افزودن یا تغییر آثار' : 'Add or change artworks')}
                </span>
              </button>
            </div>
          </div>

          {/* INLINE PATTERN PICKER GALLERY */}
          <AnimatePresence>
            {showItemPicker && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className={`p-4 rounded-2xl border space-y-3 transition-colors overflow-hidden ${
                  isLight ? 'bg-white border-[#D6CEC1] shadow-sm' : 'bg-[#221F1C] border-[#2E2924]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase text-[#9C7A54] dark:text-[#C4A47C] tracking-wider">
                    {isFa ? 'انتخاب آثار بیشتر برای مشاهده سه‌بعدی و در محیط:' : 'Select Artworks for 3D Live Sequence:'}
                  </span>
                </div>

                {/* Search box */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#8A8177] absolute right-3 top-2.5" />
                  <input
                    type="text"
                    maxLength={80}
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value.replace(/[\u0000-\u001F\u007F<>`]/g, '').slice(0, 80))}
                    placeholder={isFa ? 'جستجو در تمام آثار و مجموعه‌ها...' : 'Search all artworks...'}
                    className={`w-full py-2 pr-9 pl-3 text-[10px] rounded-xl border outline-none transition ${
                      isLight ? 'bg-[#FAF8F4] border-[#E2DBD0] text-[#1C1B18] focus:bg-white' : 'bg-[#141210]/70 border-[#2E2924] text-[#F7F4EE]'
                    }`}
                  />
                </div>

                {/* Category Lock Banner */}
                {selectedRugs.length > 0 && (
                  <div className={`p-2.5 rounded-xl border flex items-center justify-between text-[10px] font-bold ${
                    isLight ? 'bg-[#FAF1E2] border-[#A66E24]/30 text-[#1C1B18]' : 'bg-[#A66E24]/15 border-[#A66E24]/30 text-[#D4A96A]'
                  }`}>
                    <div className="flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-[#A66E24] shrink-0" />
                      <span>
                        {isFa
                          ? `دسته فعال نمایشگاه: «${getCategoryName(normalizeCategory(selectedRugs[0]?.category), true)}» (سایر دسته‌ها قفل هستند)`
                          : `Active Category: "${getCategoryName(normalizeCategory(selectedRugs[0]?.category), false)}"`}
                      </span>
                    </div>
                    <button
                      onClick={() => setSelectedRugs([])}
                      className="px-2 py-0.5 rounded-lg bg-[#A66E24] text-[#F7F4EE] text-[9px] font-black cursor-pointer hover:bg-[#8C5B1B] transition shrink-0"
                    >
                      {isFa ? 'حذف همه و لغو قفل' : 'Clear All'}
                    </button>
                  </div>
                )}

                {/* Category Filter Pills */}
                <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none">
                  {[
                    { id: 'all', labelFa: 'همه آثار', labelEn: 'All' },
                    { id: 'favorites', labelFa: `❤️ آثار محبوب (${activeFavorites.length})`, labelEn: `❤️ Favorites (${activeFavorites.length})` },
                    { id: 'rug', labelFa: 'فرش و قالیچه', labelEn: 'Rug' },
                    { id: 'table-rug', labelFa: 'تابلوفرش و دیواری', labelEn: 'Wall Art' }
                  ].map(cat => {
                    const activeCat = selectedRugs.length > 0 ? normalizeCategory(selectedRugs[0]?.category) : null;
                    const isCatLocked = activeCat !== null && cat.id !== 'all' && cat.id !== 'favorites' && cat.id !== activeCat;

                    return (
                      <button
                        key={cat.id}
                        onClick={() => {
                          if (isCatLocked) {
                            showAppToast({
                              type: 'warning',
                              title: isFa ? 'این دسته قفل است' : 'Category locked',
                              message: isFa
                                ? `تمام آثار چرخه نمایش باید از دسته «${getCategoryName(activeCat, true)}» باشند.`
                                : `All exhibition artworks must be "${getCategoryName(activeCat, false)}".`,
                            });
                            return;
                          }
                          setPickerCategory(cat.id);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[9px] font-black shrink-0 transition active:scale-95 cursor-pointer flex items-center gap-1 ${
                          isCatLocked
                            ? 'opacity-40 bg-[#EFEAE0] text-[#8A8177] cursor-not-allowed dark:bg-white/5 dark:text-[#6E675F]'
                            : pickerCategory === cat.id
                            ? 'bg-[#2B2623] text-[#F7F4EE]'
                            : isLight ? 'bg-[#EFEAE0] text-[#6E675F] hover:bg-[#E2DBD0]' : 'bg-white/5 text-[#8A8177] hover:bg-white/10'
                        }`}
                      >
                        {isCatLocked && <Lock className="w-2.5 h-2.5 text-[#A66E24]" />}
                        <span>{isFa ? cat.labelFa : cat.labelEn}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Product Grid */}
                <div className="grid grid-cols-3 gap-2 max-h-[220px] overflow-y-auto pr-1">
                  {filteredPickerItems.map((item) => {
                    const isSelected = selectedRugs.some(r => r.id === item.id);
                    const seqIdx = selectedRugs.findIndex(r => r.id === item.id);
                    const activeCat = selectedRugs.length > 0 ? normalizeCategory(selectedRugs[0]?.category) : null;
                    const itemCat = normalizeCategory(item.category);
                    const isItemLocked = activeCat !== null && itemCat !== activeCat && !isSelected;

                    return (
                      <div
                        key={item.id}
                        onClick={() => {
                          if (isItemLocked) {
                            showAppToast({
                              type: 'warning',
                              title: isFa ? 'قفل دسته‌بندی' : 'Category locked',
                              message: isFa
                                ? `برای چرخه انیمیشن، تمام فایل‌ها باید از دسته «${getCategoryName(activeCat, true)}» باشند.`
                                : `All animation files must be in "${getCategoryName(activeCat, false)}".`,
                            });
                            return;
                          }
                          if (isSelected) {
                            setSelectedRugs(prev => prev.filter(r => r.id !== item.id));
                          } else if (selectedRugs.length < 5) {
                            handleAddRug(item);
                          } else {
                            showAppToast({
                              type: 'warning',
                              title: isFa ? 'حداکثر ۵ اثر هنری قابل انتخاب است' : 'Maximum 5 artworks',
                            });
                          }
                        }}
                        className={`relative aspect-square rounded-xl overflow-hidden border cursor-pointer transition group shadow-sm ${
                          isItemLocked
                            ? 'border-[#A66E24]/30 opacity-50'
                            : isSelected
                            ? 'border-[#2B2623] ring-2 ring-inset ring-[#9C7A54]'
                            : isLight ? 'border-[#E2DBD0] bg-white hover:border-[#9C7A54]' : 'border-[#2E2924] bg-[#141210]/40 hover:border-[#C4A47C]/40'
                        }`}
                      >
                        {/* Lock Overlay */}
                        {isItemLocked && (
                          <div className="absolute inset-0 bg-[#141210]/75 backdrop-blur-[1px] z-20 flex flex-col items-center justify-center p-1 text-center">
                            <Lock className="w-4 h-4 text-[#D4A96A] mb-0.5" />
                            <span className="text-[7.5px] font-black text-[#D4A96A] leading-tight">
                              {isFa ? 'قفل دسته' : 'Locked'}
                            </span>
                          </div>
                        )}

                        {(item.customTextureUrl || item.imageUrl) ? (
                          <img
                            src={item.customTextureUrl || item.imageUrl}
                            alt={item.nameFa}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                            loading="lazy"
                          />
                        ) : (
                          <div
                            className="w-full h-full"
                            style={{ background: item.thumbnailGradient || item.baseColor }}
                          />
                        )}

                        {isSelected ? (
                          <div className="absolute top-1 right-1 px-1.5 py-0.5 rounded-full bg-[#2B2623] text-[#F7F4EE] text-[8px] font-black z-10 flex items-center gap-1 shadow-md">
                            <Check className="w-2.5 h-2.5" />
                            <span>{seqIdx + 1}</span>
                          </div>
                        ) : (
                          <div className="absolute top-1 right-1 p-1 rounded-full bg-[#141210]/60 text-[#F7F4EE] text-[8px] opacity-0 group-hover:opacity-100 transition">
                            <Plus className="w-3 h-3" />
                          </div>
                        )}

                        <div className="absolute inset-x-0 bottom-0 p-1 bg-gradient-to-t from-[#141210]/85 via-[#141210]/40 to-transparent">
                          <span className="text-[8px] font-black text-[#F7F4EE] block truncate text-right">
                            {isFa ? item.nameFa : item.nameEn}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
 
          {/* SECTION 3: INTEGRATED AR LAUNCHER */}
          <div className="pt-3 border-t border-dashed border-[#E2DBD0] dark:border-[#2E2924] space-y-3">
            <button
              onClick={handleOpenAR}
              disabled={isGenerating || selectedRugs.length < 1}
              className={`w-full py-3.5 px-4 rounded-xl font-extrabold text-xs sm:text-sm transition cursor-pointer active:scale-95 flex items-center justify-center gap-2.5 shadow-xl ${
                isGenerating 
                  ? 'bg-[#EFE5D8] text-[#7D5F3E] dark:bg-[#9C7A54]/20 dark:text-[#C4A47C] border border-[#9C7A54]/40' 
                  : 'bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE]'
              }`}
            >
              {isGenerating ? (
                <>
                  <div className="w-4 h-4 border-2 border-[#C4A47C] border-t-transparent rounded-full animate-spin" />
                  <span>
                    {isFa 
                      ? `در حال آماده‌سازی فایل سه‌بعدی ${isApple ? 'آیفون (USDZ)' : 'اندروید (GLB)'} (${generationProgress}٪)...` 
                      : `Generating ${isApple ? 'iOS USDZ' : 'Android GLB'} 3D File (${generationProgress}%)...`}
                  </span>
                </>
              ) : (
                <>
                  <Camera className="w-5 h-5 text-[#EFE5D8]" />
                  <span>
                    {isFa ? 'باز کردن دوربین برای مشاهده زنده در محیط' : 'Open Camera for Live Space Display'}
                  </span>
                </>
              )}
            </button>

            {/* Error dialog */}
            {errorMsg && (
              <div className="p-3 bg-[#9E3333]/10 border border-[#9E3333]/25 rounded-xl text-[#9E3333] dark:text-[#E6A3A3] flex items-start gap-2 text-[9.5px] leading-relaxed">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Direct download fallback option if already generated */}
            {(glbUrl || usdzUrl) && !isGenerating && (
              <div className="flex justify-center pt-1">
                {isApple && usdzUrl && (
                  <button
                    onClick={() => {
                      const link = document.createElement('a');
                      link.href = usdzUrl;
                      link.download = `dotvisionx_animated_expo_${selectedRugs.length}x.usdz`;
                      document.body.appendChild(link);
                      link.click();
                      document.body.removeChild(link);
                    }}
                    className="text-[10px] font-bold text-[#9C7A54] dark:text-[#C4A47C] hover:underline flex items-center gap-1.5 cursor-pointer opacity-90 hover:opacity-100"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isFa ? 'دریافت مستقیم فایل USDZ (جهت ذخیره)' : 'Direct download USDZ file'}</span>
                  </button>
                )}
                {!isApple && glbUrl && (
                  <button
                    onClick={() => {
                      const link = document.createElement('a');
                      link.href = glbUrl;
                      link.download = `dotvisionx_animated_expo_${selectedRugs.length}x.glb`;
                      document.body.appendChild(link);
                      link.click();
                      document.body.removeChild(link);
                    }}
                    className="text-[10px] font-bold text-[#2F684E] dark:text-[#A7D3BE] hover:underline flex items-center gap-1.5 cursor-pointer opacity-90 hover:opacity-100"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isFa ? 'دریافت مستقیم فایل GLB (جهت ذخیره)' : 'Direct download GLB file'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* BRUTALIST BRAND ACCENT RAIL */}
        <div className={`hidden md:block p-4 text-center text-[9px] font-bold border-t ${
          isLight ? 'bg-[#FAF8F4] border-[#E2DBD0] text-[#6E675F]' : 'bg-[#141210]/70 border-[#2E2924] text-[#8A8177]'
        }`}>
          <span>{isFa ? 'فرمت‌های بهینه با متادیتاهای انیمیشن محلی جهت سازگاری کامل در نمایشگاه' : 'Optimized formats with local animation metadata for complete cross-compatibility'}</span>
        </div>
      </div>

      {/* RIGHT SIDE: LIVE INTERACTIVE 3D ANIMATION PREVIEW */}
      <div className="relative h-[46dvh] min-h-[210px] md:h-full md:flex-1 pb-16 md:pb-0 flex flex-col justify-between overflow-hidden">
        
        {/* Floating Controls Overlay */}
        <div className="absolute top-4 left-4 z-20 flex items-center gap-2">
          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className="w-9 h-9 rounded-full bg-[#181614]/80 hover:bg-[#141210] border border-[#2E2924] text-[#F7F4EE] flex items-center justify-center transition active:scale-90 cursor-pointer"
            title={isPlaying ? 'توقف پیش‌نمایش انیمیشن' : 'پخش پیش‌نمایش انیمیشن'}
          >
            {isPlaying ? <Pause className="w-4 h-4 text-[#C4A47C]" /> : <Play className="w-4 h-4 fill-[#A7D3BE] text-[#A7D3BE]" />}
          </button>
          
          <div className="bg-[#181614]/80 border border-[#2E2924] px-3 py-1.5 rounded-full text-[9px] font-black text-[#F7F4EE] backdrop-blur flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#A7D3BE]" />
            <span>
              {isFa 
                ? `پیش‌نمایش نمایشگاه زنده (${selectedRugs.length} اثر منتخب • چرخه ${selectedRugs.length * 5} ثانیه)` 
                : `Live Preview Loop (${selectedRugs.length} Selected Artworks • ${selectedRugs.length * 5}s Cycle)`}
            </span>
          </div>
        </div>

        <div className="absolute top-4 right-4 z-20 hidden md:block">
          <div className="bg-[#181614]/80 border border-[#2E2924] p-2.5 rounded-xl text-[8.5px] font-bold text-[#E2DBD0] max-w-[200px] backdrop-blur leading-relaxed space-y-1">
            <div className="flex items-center gap-1 text-[#C4A47C] font-extrabold text-[9px]">
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{isFa ? 'راهنمای نمایش در فضا:' : 'Display Instructions:'}</span>
            </div>
            <p className="opacity-85">
              {isFa 
                ? 'فایل خروجی USDZ پس از انتقال به آیفون مستقیماً در دوربین AR باز شده و به صورت نمایش پیاپی ۵ ثانیه‌ای سه‌بعدی لود خواهد شد.' 
                : 'The downloaded USDZ will open natively in iOS Quick Look AR camera, showcasing the continuous 5-second automatic artwork transition.'}
            </p>
          </div>
        </div>

        {/* Canvas container */}
        <div ref={previewContainerRef} className="w-full h-full flex-1" />

        {/* BOTTOM BRAND FOOTER OVERLAY (desktop/tablet; on mobile keep clear of GlobalNavigation dock) */}
        <div className="hidden md:block absolute bottom-4 left-1/2 -translate-x-1/2 z-10 w-full max-w-md px-4">
          <div className="bg-[#181614]/85 border border-[#2E2924] p-3 rounded-2xl backdrop-blur-md flex items-center justify-between shadow-xl">
            <div className="flex items-center gap-2.5 text-right">
              <div className="h-9 min-w-[48px] max-w-[130px] px-2 py-0.5 rounded-lg bg-white flex items-center justify-center overflow-hidden shrink-0">
                <img src={activeLogoUrl} alt={activeCompanyName} referrerPolicy="no-referrer" className="max-h-full max-w-full w-auto h-auto object-contain" />
              </div>
              <div>
                <h4 className="text-[10px] font-black text-[#F7F4EE] flex items-center gap-1.5">
                  <span>{activeCompanyName}</span>
                  {brandFilter && (
                    <span className="px-1.5 py-0.2 bg-[#9C7A54]/30 text-[#C4A47C] text-[8px] font-black rounded-full">
                      {isFa ? 'آتلیه نگارخانه' : 'Atelier'}
                    </span>
                  )}
                </h4>
                <p className="text-[8.5px] text-[#C4A47C] font-bold font-mono">
                  {companyWebsiteUrl}
                </p>
              </div>
            </div>
            
            <div className="text-[7.5px] text-[#8A8177] font-black text-left uppercase space-y-0.5">
              <span className="block text-[#C4A47C]">Secured • WebGL</span>
              <span className="block text-[7px] text-[#8A8177] font-mono">
                {brandFilter ? `/dotgallery/${brandFilter}` : '/dotgallery'}
              </span>
            </div>
          </div>
        </div>
        {/* Safely rendered offscreen model-viewer element for WebXR AR activation without unmounted canvas crash */}
        {!isApple && glbUrl && (
          <div style={{ position: 'fixed', left: '-9999px', top: '-9999px', width: '1px', height: '1px', opacity: 0.001, pointerEvents: 'none' }}>
            {React.createElement('model-viewer', {
              ref: hiddenModelViewerRef,
              src: glbUrl,
              ar: true,
              autoplay: true,
              'animation-name': 'NPV_Rug_Expo_Loop',
              'ar-modes': glbUrl.startsWith('blob:') ? 'webxr quick-look' : 'webxr scene-viewer quick-look',
              style: { width: '1px', height: '1px' }
            } as any)}
          </div>
        )}

        {/* Full-screen Android 3D & AR Interactive Modal */}
        {showAndroidARModal && (
          <div className="fixed inset-0 z-[999] bg-[#141210]/95 backdrop-blur-xl flex flex-col p-3 md:p-6 animate-fadeIn">
            <div className="flex items-center justify-between pb-3 mb-2 border-b border-[#2E2924] text-[#F7F4EE]">
              <div className="flex items-center gap-2">
                <Camera className="w-5 h-5 text-[#C4A47C]" />
                <h3 className="text-sm font-black text-[#C4A47C]">
                  {isFa ? 'نمایشگاه سه‌بعدی و زنده در محیط dotVisionX' : 'dotVisionX 3D & Live Space Engine'}
                </h3>
              </div>
              <button
                onClick={() => setShowAndroidARModal(false)}
                className="px-3.5 py-1.5 bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] rounded-xl text-xs font-bold border border-[#2E2924] transition cursor-pointer"
              >
                {isFa ? 'بستن' : 'Close'}
              </button>
            </div>
            <div className="flex-1 w-full rounded-2xl overflow-hidden border border-[#2E2924] relative bg-[#181614] shadow-2xl">
              <AndroidAREngine
                isLight={isLight}
                isFa={isFa}
                category={selectedRugs[0]?.category as any || 'floor-non-repeatable'}
                placementMode={selectedRugs[0]?.category?.includes('wall') ? 'wall' : 'floor'}
                gltfUrl={glbUrl}
                usdzUrl={usdzUrl}
                modelViewerRef={hiddenModelViewerRef}
                animationName="NPV_Rug_Expo_Loop"
                title={selectedRugs[0]?.titleFa || (isFa ? 'اثر هنری dotVisionX' : 'dotVisionX Artwork')}
                className="w-full h-full"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
