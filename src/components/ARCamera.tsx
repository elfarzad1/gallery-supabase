/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { FlooringMaterial, TileParams, Language, Category } from '../types';
import { buildGltfBlobUrl, buildUsdzBlobUrl } from '../utils/glbUsdzEngine';
import { MaterialSelectorDrawer } from './arcamera/MaterialSelectorDrawer';
import { TilePatternControls } from './arcamera/TilePatternControls';
import { ARStageViewer } from './arcamera/ARStageViewer';
import { ProductARCategory } from './arcamera/AndroidAREngine';
import { useAuth } from '../contexts/AuthContext';
import { uploadImageToStorage, MAX_UPLOAD_FILE_SIZE_BYTES } from '../utils/storageUploader';
import { createSlug } from '../utils/seo';
import { productPath } from '../utils/productPath';
import { isProductPubliclyVisible } from '../utils/productVisibility';
import { showAppToast } from './common/Toast';

import { 
  Camera, 
  Layers, 
  Globe, 
  Check, 
  Maximize2,
  Copy,
  Plus,
  Sliders,
  X,
  RotateCw,
  Trash2,
  Settings,
  Activity,
  Gauge,
  Sparkles,
  Layout,
  Wallpaper,
  Sun,
  Eye,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  ChevronLeft,
  Download,
  Smartphone,
  Heart,
  Share2,
  Link,
  QrCode
} from 'lucide-react';

interface ARCameraProps {
  category: Category;
  initialMaterials: FlooringMaterial[];
  defaultPlacementMode: 'floor' | 'wall';
  defaultPattern: 'grid' | 'herringbone' | 'staggered' | 'single';
  defaultGlossiness: number;
  defaultMetallic: number;
  isRepeating: boolean;
  onBackToMenu: () => void;
  language: Language;
  setLanguage: React.Dispatch<React.SetStateAction<Language>>;
  theme: 'light' | 'dark';
  setTheme: React.Dispatch<React.SetStateAction<'light' | 'dark'>>;
  defaultWidth?: number;
  defaultHeight?: number;
  initialProductId?: string;
}

export default function ARCamera({
  category,
  initialMaterials,
  defaultPlacementMode,
  defaultPattern,
  defaultGlossiness,
  defaultMetallic,
  isRepeating,
  onBackToMenu,
  language,
  setLanguage,
  theme,
  setTheme,
  defaultWidth,
  defaultHeight,
  initialProductId
}: ARCameraProps) {
  let authContext: any = null;
  try {
    authContext = useAuth();
  } catch (err) {
    // Auth context wrapper boundary
  }

  const isPreviewMode = authContext ? authContext.isPreviewMode : true;
  void isPreviewMode;

  const dbMaterials = React.useMemo(() => {
    const activePresetId = initialProductId || (typeof window !== 'undefined' ? localStorage.getItem('npv_active_preset_id') : null);
    
    let rawList: any[] = [];
    if (authContext?.allProducts && authContext.allProducts.length > 0) {
      rawList = authContext.allProducts;
    } else if (authContext?.products && authContext.products.length > 0) {
      rawList = authContext.products;
    } else if (typeof window !== 'undefined') {
      try {
        const savedDemo = localStorage.getItem('npv_demo_products');
        if (savedDemo) {
          rawList = JSON.parse(savedDemo);
        }
      } catch {
        // demo products parse fallback
      }
    }

    const filtered = rawList
      .filter((p: any) => {
        if (!p) return false;
        // CRITICAL: If this item is the user-selected activePresetId, ALWAYS match it regardless of category/approval!
        const isRequested = p.id === activePresetId;
        if (isRequested) return true;

        const isCategoryMatch = p.category === category;
        const isApprovedOrOwned = isProductPubliclyVisible(p) || (authContext?.user?.uid && p.sellerId === authContext.user.uid);
        return isCategoryMatch && isApprovedOrOwned;
      })
      .map((p: any) => ({
        id: p.id,
        nameFa: p.titleFa || p.title || p.nameFa || 'اثر هنری',
        nameEn: p.titleEn || p.nameEn || 'Artwork',
        sellerName: p.sellerName || p.seller_name || '',
        sellerNameEn: p.sellerNameEn || p.seller_name_en || '',
        type: p.material || 'custom',
        descriptionFa: p.descriptionFa || '',
        descriptionEn: p.descriptionEn || '',
        baseColor: p.color || '#ffffff',
        accentColor: '#888888',
        thumbnailGradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
        imageUrl: p.imageUrl || p.image || '',
        width: p.width,
        height: p.height,
      }));

    return filtered;
  }, [authContext?.products, authContext?.allProducts, category, initialProductId, authContext?.user?.uid]);

  const [customMaterials, setCustomMaterials] = useState<FlooringMaterial[]>([]);
  const allMaterials = React.useMemo(() => {
    const combined = [...initialMaterials, ...dbMaterials, ...customMaterials];
    const seen = new Set<string>();
    return combined.filter(item => {
      if (!item.id) return true;
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [initialMaterials, dbMaterials, customMaterials]);

  const [selectedMaterial, setSelectedMaterial] = useState<FlooringMaterial>(() => {
    // Try to pre-initialize with requested preset from dashboard selection
    if (typeof window !== 'undefined') {
      const activePresetId = initialProductId || localStorage.getItem('npv_active_preset_id');
      if (activePresetId) {
        const found = [...initialMaterials, ...dbMaterials, ...customMaterials].find(m => m.id === activePresetId);
        if (found) {
          return found;
        }
      }
    }
    return initialMaterials[0] || {
      id: 'placeholder',
      nameFa: 'در حال بارگذاری...',
      nameEn: 'Loading...',
      type: 'custom',
      descriptionFa: '',
      descriptionEn: '',
      baseColor: '#cccccc',
      accentColor: '#888888',
      thumbnailGradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
      imageUrl: '',
    };
  });

  const favorites = authContext?.favorites || [];

  const toggleFavorite = React.useCallback(async (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    try {
      await authContext?.toggleFavorite(id);
    } catch {
      // toggle favorite error ignored
    }
  }, [authContext]);

  // Track simulate action on active load
  const lastTrackedMaterialIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (selectedMaterial && selectedMaterial.id !== 'placeholder' && authContext?.trackInteraction) {
      if (lastTrackedMaterialIdRef.current !== selectedMaterial.id) {
        lastTrackedMaterialIdRef.current = selectedMaterial.id;
        authContext.trackInteraction(selectedMaterial.id, 'simulate');
      }
    }
  }, [selectedMaterial, authContext]);

  // Maintain a ref of allMaterials to avoid breaking the dependency chain and causing infinite render loops
  const allMaterialsRef = useRef(allMaterials);
  useEffect(() => {
    allMaterialsRef.current = allMaterials;
  }, [allMaterials]);

  // Effect to handle dynamic selection of presets while the view is active and auto-load from database
  useEffect(() => {
    const handleCheckActivePreset = () => {
      const activePresetId = initialProductId || localStorage.getItem('npv_active_preset_id');
      if (activePresetId) {
        const found = allMaterials.find(m => m.id === activePresetId);
        if (found) {
          setSelectedMaterial(found);
          localStorage.removeItem('npv_active_preset_id');
          return;
        }
      }

      // If we don't have an active preset and we are displaying the placeholder, but now we have materials loaded
      if (selectedMaterial.id === 'placeholder' && allMaterials.length > 0) {
        const firstReal = allMaterials.find(m => m.id !== 'placeholder');
        if (firstReal) {
          setSelectedMaterial(firstReal);
        }
      }
    };
    handleCheckActivePreset();
    window.addEventListener('storage', handleCheckActivePreset);
    return () => window.removeEventListener('storage', handleCheckActivePreset);
  }, [allMaterials, initialProductId, selectedMaterial.id]);


  // Dynamic placement mode: 'floor' (horizontal floor slab) or 'wall' (vertical wallpaper/wall tiles)
  const [placementMode, setPlacementMode] = useState<'floor' | 'wall'>(defaultPlacementMode);

  // Derived category classification for Android AR Engine
  const arCategory: ProductARCategory = React.useMemo(() => {
    if (category === 'sculpture') {
      return 'sculpture';
    } else if (category === 'table-rug') {
      return 'wall-non-repeatable';
    }
    return 'floor-non-repeatable';
  }, [category]);

  // Stateful artwork visualizer parameters
  const [params, setParams] = useState<TileParams>(() => {
    const isSingle = defaultPattern === 'single';
    return {
      width: defaultWidth !== undefined ? defaultWidth : (isSingle ? 150 : 100),
      height: defaultHeight !== undefined ? defaultHeight : (isSingle ? 220 : 150),
      groutWidth: 0,
      groutColor: '#101012', // Charcoal
      rotation: 0,
      pattern: defaultPattern,
      glossiness: defaultGlossiness,
      opacity: 0.4,
      blendMode: 'normal',
      saturation: 1.0,
      contrast: 1.0,
    };
  });

  // Metallic factor extension state (0 to 1) for extra premium reflection customization
  const [metallic, setMetallic] = useState<number>(defaultMetallic);

  // Emissive / Self-Illumination state (0.0 to 1.2) to compensate for iOS Quick Look's grey shade and restore original whites/blacks
  const [emissive, setEmissive] = useState<number>(0.9);

  // AR Quality & Calibration States
  const [arExposure, setArExposure] = useState<number>(1.0);
  const [arToneMapping, setArToneMapping] = useState<string>('commerce');
  const [arShadowIntensity, setArShadowIntensity] = useState<number>(1.0);
  const [arEnvironmentImage, setArEnvironmentImage] = useState<string>('neutral');
  const [heightOffset, setHeightOffset] = useState<number>(0.001); // 1mm offset

  // Collapsible settings drawer state
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);

  // Collapsible bottom panel state
  const [isBottomPanelExpanded, setIsBottomPanelExpanded] = useState<boolean>(false);

  // Performance and physical slab coverage settings
  const [slabSize, setSlabSize] = useState<number>(5.0); // Physical floor slab width/length in meters (2.5, 5.0, 8.0)
  const [textureSize, setTextureSize] = useState<number>(1024); // Set to 1024 (high quality) by default as requested
  const [preloadedImage, setPreloadedImage] = useState<HTMLImageElement | null>(null);

  const userRole = authContext?.user?.role || 'visitor';
  const isAdmin = userRole === 'admin';

  const isFa = language === 'fa';
  const toggleLanguage = () => {
    setLanguage(prev => (prev === 'fa' ? 'en' : 'fa'));
  };

  const modelViewerRef = useRef<any>(null);
  const generatorCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [gltfUrl, setGltfUrl] = useState<string>('');
  const [usdzUrl, setUsdzUrl] = useState<string | null>(null);
  const [isGeneratingUsdz, setIsGeneratingUsdz] = useState<boolean>(false);

  const [isInIframe, setIsInIframe] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [isApple, setIsApple] = useState<boolean>(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState<boolean>(false);

  const isMobileDevice = React.useMemo(() => {
    if (typeof window === 'undefined') return false;
    const userAgent = navigator.userAgent || navigator.vendor || (window as any).opera;
    return /android|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(userAgent.toLowerCase());
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsInIframe(window.self !== window.top);
      const userAgent = navigator.userAgent || navigator.vendor || (window as any).opera;
      const isiOS = /iPad|iPhone|iPod/.test(userAgent) && !(window as any).MSStream;
      const isMac = /Macintosh/.test(userAgent) && 'ontouchend' in document;
      setIsApple(isiOS || isMac);
    }
  }, []);

  const getProductUniqueUrl = React.useCallback((mat: any) => {
    if (typeof window === 'undefined' || !mat) return '';
    const domain = window.location.origin;

    if (mat.id === 'placeholder') return `${domain}/dotgallery`;

    const allProds = authContext?.allProducts?.length ? authContext.allProducts : (authContext?.products || []);
    const rawProduct = allProds.find((p: any) => p.id === mat.id);
    if (rawProduct) {
      return `${domain}${productPath(rawProduct, authContext?.allUserProfiles || [], allProds)}`;
    }

    const sellerNameEn = mat.sellerNameEn || '';
    const sellerNameFa = mat.sellerName || '';
    const sellerSlug = createSlug(sellerNameEn || sellerNameFa || '') || 'dotvisionx';

    const prodTitleEn = mat.nameEn || '';
    const prodTitleFa = mat.nameFa || '';
    const prodSlug = createSlug(prodTitleEn || prodTitleFa || mat.id);
    const catSlug = encodeURIComponent(category || 'rug');

    if (prodSlug) {
      return `${domain}/dotgallery/${sellerSlug}/${catSlug}/${prodSlug}`;
    }
    return `${domain}/dotgallery/studio?productId=${encodeURIComponent(mat.id)}`;
  }, [authContext, category]);

  // Dynamically sync URL in browser bar to unique product URL
  useEffect(() => {
    if (selectedMaterial && selectedMaterial.id !== 'placeholder' && typeof window !== 'undefined') {
      const uniqueUrl = getProductUniqueUrl(selectedMaterial);
      if (uniqueUrl) {
        try {
          const urlObj = new URL(uniqueUrl);
          window.history.replaceState(null, '', urlObj.pathname + urlObj.search);
        } catch {
          // ignore invalid url parse
        }
      }
    }
  }, [selectedMaterial, getProductUniqueUrl]);

  const handleCopyLink = () => {
    if (typeof window !== 'undefined') {
      const urlToCopy = getProductUniqueUrl(selectedMaterial) || window.location.href;
      navigator.clipboard.writeText(urlToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Triggers browser download of the self-contained GLTF file for conversion in USDZMaker
  const downloadGltfModel = () => {
    if (!gltfUrl) return;
    const link = document.createElement('a');
    link.href = gltfUrl;
    link.download = `npv_floor_${selectedMaterial.id}.gltf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Triggers browser download of the on-the-fly generated USDZ file for Apple AR Quick Look
  const downloadUsdzModel = () => {
    if (!usdzUrl) return;
    const link = document.createElement('a');
    link.href = usdzUrl;
    link.download = `npv_floor_${selectedMaterial.id}.usdz`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Preload custom texture or preset image safely on the client side with proxy fallback
  useEffect(() => {
    if (!selectedMaterial) {
      setPreloadedImage(null);
      return;
    }
    const url = selectedMaterial.customTextureUrl || selectedMaterial.imageUrl;
    if (!url) {
      setPreloadedImage(null);
      return;
    }

    let isCancelled = false;

    const tryLoad = (srcUrl: string, corsMode?: string): Promise<HTMLImageElement> => {
      return new Promise((resolve, reject) => {
        const img = new Image();
        if (corsMode) {
          img.crossOrigin = corsMode;
        }
        img.onload = () => resolve(img);
        img.onerror = (e) => reject(e);
        img.src = srcUrl;
      });
    };

    const loadImage = async () => {
      // Step 1: Direct load with anonymous CORS (fastest, standard for Unsplash, S3, data URIs)
      try {
        const directImg = await tryLoad(url, 'anonymous');
        if (!isCancelled) {
          setPreloadedImage(directImg);
          return;
        }
      } catch {
        // Direct anonymous load fallback
      }

      // Step 2: Try proxy (if running in backend server environment)
      const isExternal = (url.startsWith('http://') || url.startsWith('https://')) && !url.includes(window.location.host);
      if (isExternal) {
        try {
          const proxyUrl = `/api/proxy-image?url=${encodeURIComponent(url)}`;
          const proxyImg = await tryLoad(proxyUrl, 'anonymous');
          if (!isCancelled) {
            setPreloadedImage(proxyImg);
            return;
          }
        } catch {
          // Proxy load fallback
        }
      }

      // Step 3: Direct load without crossOrigin attribute (allows canvas/DOM rendering even if CORS headers omitted on CDN)
      try {
        const noCorsImg = await tryLoad(url);
        if (!isCancelled) {
          setPreloadedImage(noCorsImg);
          return;
        }
      } catch {
        if (!isCancelled) setPreloadedImage(null);
      }
    };

    loadImage();

    return () => {
      isCancelled = true;
    };
  }, [selectedMaterial]);

  // Update tile params when a material with specific dimensions is selected
  useEffect(() => {
    if (selectedMaterial) {
      if (selectedMaterial.width !== undefined && selectedMaterial.height !== undefined) {
        setParams(prev => ({
          ...prev,
          width: selectedMaterial.width!,
          height: selectedMaterial.height!
        }));
      }
    }
  }, [selectedMaterial]);

  // Handle local image uploads from device gallery or camera directly to Cloud Storage
  const handleCustomUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
        const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
        showAppToast({
          type: 'warning',
          title: language === 'fa' ? 'حجم فایل زیاد است' : 'File too large',
          message:
            language === 'fa'
              ? `حجم فایل انتخابی (${sizeMb} مگابایت) بیشتر از سقف مجاز ۵.۵ مگابایت است.`
              : `File size (${sizeMb} MB) exceeds maximum allowed 5.5 MB.`,
        });
        return;
      }
      try {
        const url = await uploadImageToStorage(file);
        const labelFa = category === 'rug' ? 'هنر کف' : category === 'table-rug' ? 'هنر دیواری' : 'اثر هنری';
        const labelEn = category === 'rug' ? 'Floor Art' : category === 'table-rug' ? 'Wall Art' : 'Artwork';
        const typeVal = category === 'rug' ? 'carpet' : category === 'table-rug' ? 'painting' : 'custom';
        const newMat: FlooringMaterial = {
          id: `custom_${Date.now()}`,
          nameFa: `${labelFa} سفارشی ${customMaterials.length + 1}`,
          nameEn: `Custom ${labelEn} ${customMaterials.length + 1}`,
          type: typeVal,
          descriptionFa: `تصویر انتخاب‌شده ${labelFa} از دستگاه شما`,
          descriptionEn: `Your custom uploaded ${labelEn.toLowerCase()} artwork`,
          baseColor: '#ffffff',
          accentColor: '#888888',
          thumbnailGradient: 'linear-gradient(135deg, #2B2623 0%, #181614 100%)',
          customTextureUrl: url,
        };
        setCustomMaterials(prev => [newMat, ...prev]);
        setSelectedMaterial(newMat);
      } catch {
        // Upload error handling
      }
    }
  };

  // Delete a custom uploaded material
  const handleDeleteCustomMaterial = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCustomMaterials(prev => prev.filter(m => m.id !== id));
    if (selectedMaterial.id === id) {
      const fallback = allMaterials.find(m => m.id !== id) || {
        id: 'placeholder',
        nameFa: 'در حال بارگذاری...',
        nameEn: 'Loading...',
        type: 'custom',
        descriptionFa: '',
        descriptionEn: '',
        baseColor: '#cccccc',
        accentColor: '#888888',
        thumbnailGradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
        imageUrl: '',
      };
      setSelectedMaterial(fallback);
    }
  };

  // Dynamic parameter updater helper
  const updateParam = (key: keyof TileParams, value: any) => {
    setParams(prev => ({
      ...prev,
      [key]: value
    }));
  };

  // Generate dynamic tiled canvas texture, convert to glTF model, and update model-viewer source
  useEffect(() => {
    const canvas = generatorCanvasRef.current;
    if (!canvas) return;

    const newGltfUrl = buildGltfBlobUrl(canvas, {
      selectedMaterial,
      params,
      preloadedImage,
      placementMode,
      metallic,
      emissive,
      heightOffset,
      slabSize,
      textureSize,
      isRepeating
    });

    setGltfUrl(newGltfUrl);

    return () => {
      URL.revokeObjectURL(newGltfUrl);
    };
  }, [selectedMaterial, preloadedImage, slabSize, textureSize, params, placementMode, metallic, emissive, heightOffset, isRepeating]);

  // Generate dynamic USDZ file on the fly for Apple iOS Quick Look
  useEffect(() => {
    const canvas = generatorCanvasRef.current;
    if (!canvas || !gltfUrl) return;

    let isCancelled = false;
    setIsGeneratingUsdz(true);

    const generate = async () => {
      try {
        await new Promise(resolve => setTimeout(resolve, 250));
        if (isCancelled) return;

        const newUsdzUrl = await buildUsdzBlobUrl({
          canvas,
          selectedMaterial,
          params,
          placementMode,
          metallic,
          heightOffset,
          slabSize,
          isRepeating
        });

        if (isCancelled) {
          URL.revokeObjectURL(newUsdzUrl);
          return;
        }

        setUsdzUrl(prev => {
          if (prev) URL.revokeObjectURL(prev);
          return newUsdzUrl;
        });
        setIsGeneratingUsdz(false);
      } catch {
        if (!isCancelled) {
          setIsGeneratingUsdz(false);
        }
      }
    };

    generate();

    return () => {
      isCancelled = true;
    };
  }, [gltfUrl, selectedMaterial, preloadedImage, slabSize, params, placementMode, metallic, heightOffset, isRepeating]);

  // Directly launches the device native Augmented Reality camera session
  const startARSession = () => {
    // If running on a desktop/laptop computer, open QR Code modal for mobile scanning
    if (!isMobileDevice) {
      setIsQrModalOpen(true);
      return;
    }

    if (modelViewerRef.current && typeof modelViewerRef.current.activateAR === 'function') {
      try {
        modelViewerRef.current.activateAR();
        return;
      } catch (err) {
        console.warn('Direct activateAR failed, attempting intent fallback', err);
      }
    }

    // Fallback for Android Google Scene Viewer Intent if WebXR directly inside Chrome iframe or browser fails
    if (gltfUrl) {
      const absoluteUrl = gltfUrl.startsWith('http') ? gltfUrl : `${window.location.origin}${gltfUrl}`;
      const titleEncoded = encodeURIComponent(selectedMaterial?.nameFa || 'اثر هنری dotVisionX');
      const mode = placementMode === 'wall' ? 'vertical' : 'ar_only';
      const intentUrl = `intent://arvr.google.com/scene-viewer/1.0?file=${encodeURIComponent(
        absoluteUrl
      )}&title=${titleEncoded}&mode=${mode}&resizable=true#Intent;scheme=https;package=com.google.ar.core;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(
        absoluteUrl
      )};end;`;
      window.location.href = intentUrl;
    } else {
      setIsQrModalOpen(true);
    }
  };

  const isLight = theme === 'light';

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className={`w-full h-[100dvh] flex flex-col ${isLight ? 'bg-[#F7F4EE] text-[#1C1B18]' : 'bg-[#141210] text-[#F7F4EE]'} font-sans overflow-hidden relative`}>
      {/* Offscreen Canvas Generator */}
      <canvas ref={generatorCanvasRef} className="hidden" />
      <input 
        type="file" 
        ref={fileInputRef} 
        accept="image/*" 
        onChange={handleCustomUpload} 
        className="hidden" 
      />

      {/* 1. MINIMALIST HEADER */}
      <header className={`flex shrink-0 items-center justify-between gap-2 border-b px-3 py-3 sm:px-6 ${isLight ? 'border-[#E2DBD0] bg-[#FAF8F4]' : 'border-white/10 bg-[#181614]'}`}>
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" onClick={onBackToMenu} aria-label={isFa ? 'بازگشت' : 'Back'} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border cursor-pointer ${isLight ? 'border-[#E2DBD0] bg-white text-[#1C1B18]' : 'border-white/10 bg-white/5 text-[#F7F4EE]'}`}>{isFa ? <ChevronRight size={19} /> : <ChevronLeft size={19} />}</button>
          <div className="min-w-0"><p className={`text-[10px] font-bold ${isLight ? 'text-[#8A8177]' : 'text-[#B5AEA4]'}`}>{isFa ? 'نمایش در فضای شما' : 'View in your space'}</p><h1 className="mt-1 truncate text-sm font-black">{selectedMaterial?.id !== 'placeholder' ? (isFa ? selectedMaterial?.nameFa : selectedMaterial?.nameEn) : (isFa ? 'پیش‌نمایش اثر هنری' : 'Artwork preview')}</h1></div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" onClick={() => setIsQrModalOpen(true)} aria-label={isFa ? 'نمایش کد QR' : 'Show QR code'} title={isFa ? 'نمایش کد QR' : 'Show QR code'} className={`flex h-11 w-11 items-center justify-center rounded-full border cursor-pointer ${isLight ? 'border-[#E2DBD0] bg-white text-[#1C1B18]' : 'border-white/10 bg-white/5 text-[#F7F4EE]'}`}><QrCode size={17} /></button>
          <button type="button" onClick={handleCopyLink} aria-label={copied ? (isFa ? 'لینک کپی شد' : 'Link copied') : (isFa ? 'کپی لینک' : 'Copy link')} title={isFa ? 'کپی لینک' : 'Copy link'} className={`flex h-11 w-11 items-center justify-center rounded-full border cursor-pointer ${isLight ? 'border-[#E2DBD0] bg-white text-[#1C1B18]' : 'border-white/10 bg-white/5 text-[#F7F4EE]'}`}>{copied ? <Check size={17} /> : <Share2 size={17} />}</button>
          <button type="button" onClick={toggleLanguage} aria-label={isFa ? 'Switch to English' : 'تغییر به فارسی'} className={`flex h-11 min-w-11 items-center justify-center rounded-full border px-2 text-xs font-bold cursor-pointer ${isLight ? 'border-[#E2DBD0] bg-white text-[#1C1B18]' : 'border-white/10 bg-white/5 text-[#F7F4EE]'}`}>{isFa ? 'EN' : 'فا'}</button>
        </div>
      </header>

      {/* 2. LIVE INTERACTIVE 3D PLATFORM */}
      <div className={`flex-1 min-h-0 relative w-full overflow-hidden flex flex-col items-center justify-center transition-colors duration-300 ${
        isLight 
          ? 'bg-[#EFEAE0]' 
          : 'bg-[#141210]'
      }`}>
        
        {/* Iframe Sandbox Helper: Displays URL copy tools if loaded inside AI Studio sandbox */}
        {isInIframe && (
          <div className={`absolute top-4 left-4 right-4 p-3.5 rounded-2xl backdrop-blur-xl text-center z-20 space-y-2.5 max-w-sm mx-auto shadow-2xl border ${
            isLight 
              ? 'bg-[#FAF1E2]/95 border-[#A66E24]/30 text-[#1C1B18] shadow-md' 
              : 'bg-[#2B2623]/90 border-[#C4A47C]/30 text-[#EAE4DB]'
          }`}>
            <p className="text-[11px] leading-relaxed font-bold">
              {isFa 
                ? 'برای باز شدن دوربین و اجرای واقعیت افزوده روی سطح اتاق، لطفاً برنامه را در مرورگر مستقل گوشی باز کنید.'
                : 'Camera access is sandboxed inside the iframe. Please open this app directly in a mobile web browser.'}
            </p>
            <button
              onClick={handleCopyLink}
              className="w-full py-1.5 px-3 bg-[#9C7A54] hover:bg-[#7D5F3E] text-[#F7F4EE] text-[10px] font-black rounded-xl transition active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copied ? (isFa ? 'کپی شد!' : 'Link Copied!') : (isFa ? 'کپی لینک مستقیم برنامه برای موبایل' : 'Copy Direct Mobile Link')}</span>
            </button>
          </div>
        )}

        {/* Dynamic AR Stage Viewport Component */}
        <ARStageViewer
          isLight={isLight}
          isFa={isFa}
          category={arCategory}
          isRepeating={isRepeating}
          params={params}
          updateParam={updateParam}
          placementMode={placementMode}
          gltfUrl={gltfUrl}
          usdzUrl={usdzUrl}
          modelViewerRef={modelViewerRef}
          arExposure={arExposure}
          arToneMapping={arToneMapping}
          arShadowIntensity={arShadowIntensity}
          arEnvironmentImage={arEnvironmentImage}
          isSettingsOpen={isSettingsOpen}
          setIsSettingsOpen={setIsSettingsOpen}
          setPlacementMode={setPlacementMode}
          dimensions={{ widthMeters: (params.width || 100) / 100, heightMeters: (params.height || 100) / 100 }}
          productTitle={selectedMaterial?.nameFa || selectedMaterial?.name || 'اثر هنری dotVisionX'}
        />

        {/* UNIFIED COLLAPSIBLE SETTINGS & COLOR CALIBRATION PANEL OVERLAY */}
        <TilePatternControls
          isSettingsOpen={isSettingsOpen}
          setIsSettingsOpen={setIsSettingsOpen}
          isLight={isLight}
          isFa={isFa}
          placementMode={placementMode}
          setPlacementMode={setPlacementMode}
          slabSize={slabSize}
          setSlabSize={setSlabSize}
          params={params}
          updateParam={updateParam}
          isRepeating={isRepeating}
          emissive={emissive}
          setEmissive={setEmissive}
          metallic={metallic}
          setMetallic={setMetallic}
          heightOffset={heightOffset}
          setHeightOffset={setHeightOffset}
          arExposure={arExposure}
          setArExposure={setArExposure}
          arShadowIntensity={arShadowIntensity}
          setArShadowIntensity={setArShadowIntensity}
          arToneMapping={arToneMapping}
          setArToneMapping={setArToneMapping}
          arEnvironmentImage={arEnvironmentImage}
          setArEnvironmentImage={setArEnvironmentImage}
          defaultMetallic={defaultMetallic}
          defaultPattern={defaultPattern}
          defaultGlossiness={defaultGlossiness}
          category={category}
          setParams={setParams}
        />

      </div>

      {/* 3. CORE BOTTOM NAVIGATION PANEL (COMPACT & HIGHLY ACCESSIBLE) */}
      <div className={`px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 shrink-0 z-[999] transition-all duration-300 border-t ${
        isLight 
          ? 'bg-[#FAF8F4] border-[#E2DBD0] shadow-[0_-8px_30px_rgba(28,27,24,0.06)] text-[#1C1B18]' 
          : 'bg-[#181614] border-white/10 text-[#F7F4EE]'
      }`}>
        
        {/* Toggle Collapse Bar */}
        <button
          onClick={() => setIsBottomPanelExpanded(!isBottomPanelExpanded)}
          aria-expanded={isBottomPanelExpanded}
          aria-controls="ar-display-options"
          className={`w-full min-h-11 mb-3 active:scale-[0.99] rounded-xl border flex items-center justify-center gap-1.5 text-xs font-bold transition cursor-pointer select-none ${
            isLight 
              ? 'bg-white hover:bg-[#EFEAE0] border-[#E2DBD0] text-[#1C1B18]' 
              : 'bg-white/5 hover:bg-white/10 border-white/10 text-[#EAE4DB]'
          }`}
        >
          {isBottomPanelExpanded ? (
            <>
              <ChevronDown className="w-4 h-4" />
              <span>{isFa ? 'بستن تنظیمات نمایش' : 'Hide display options'}</span>
            </>
          ) : (
            <>
              <ChevronUp className="w-4 h-4" />
              <span>{isFa ? 'تنظیمات نمایش' : 'Display options'}</span>
            </>
          )}
        </button>

        {isBottomPanelExpanded && (
          <div id="ar-display-options" className="max-h-[35dvh] space-y-4 overflow-y-auto pb-3 overscroll-contain">
            {/* Dynamic & Built-in Stone Selection Grid */}
            <MaterialSelectorDrawer
              isAdmin={isAdmin}
              isLight={isLight}
              isFa={isFa}
              category={category}
              allMaterials={allMaterials}
              selectedMaterial={selectedMaterial}
              onSelectMaterial={setSelectedMaterial}
              fileInputRef={fileInputRef}
              onToggleFavorite={toggleFavorite}
              favorites={favorites}
              onDeleteCustomMaterial={handleDeleteCustomMaterial}
            />

        {/* COMPACT INTUITIVE SCAN & CPU PERFORMANCE CONFIG */}
        <div className={`p-3 rounded-xl space-y-2 border transition-colors duration-300 ${
          isLight ? 'bg-[#F7F4EE] border-[#E2DBD0]' : 'bg-[#141210] border border-white/10'
        }`}>
          
          <div className={`flex items-center justify-between text-[10px] ${isLight ? 'text-[#6E675F] font-bold' : 'text-[#B5AEA4]'}`}>
            <span className="flex items-center gap-1 font-bold">
              <Gauge className="w-3.5 h-3.5 text-[#9C7A54]" />
              {isFa ? 'تنظیم اندازه و کیفیت نمایش' : 'Display size and quality'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-0.5">
            
            {/* 1. Slab Coverage size (Adjusts physical grid coverage) */}
            <div className="space-y-1">
              <div className={`flex justify-between items-center text-[9px] ${isLight ? 'text-[#6E675F]' : 'text-[#8A8177]'}`}>
                <span>{isFa ? 'پوشش کل سطح فضا:' : 'Total Space Coverage:'}</span>
                <span className={`font-mono font-extrabold ${isLight ? 'text-[#7D5F3E]' : 'text-[#C4A47C]'}`}>{slabSize}m</span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {[2.5, 5.0, 8.0].map((size) => {
                  const isSizeSelected = slabSize === size;
                  let sizeLabel = size === 2.5 ? (isFa ? 'کوچک' : 'Spot') : size === 5.0 ? (isFa ? 'متوسط' : 'Room') : (isFa ? 'کل فضا' : 'Whole');
                  return (
                    <button
                      key={size}
                      onClick={() => setSlabSize(size)}
                      className={`min-h-10 text-xs font-bold rounded-md border transition cursor-pointer text-center ${
                        isSizeSelected 
                          ? isLight 
                            ? 'bg-[#2B2623] text-[#F7F4EE] border-[#2B2623]' 
                            : 'bg-[#C4A47C] text-[#141210] border-[#C4A47C]' 
                          : isLight 
                            ? 'bg-white text-[#1C1B18] border-[#E2DBD0] hover:border-[#D6CEC1]' 
                            : 'bg-white/5 text-[#EAE4DB] border-white/10 hover:border-white/20'
                      }`}
                    >
                      {sizeLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. CPU load resolution (Smooth/Quality) */}
            <div className="space-y-1">
              <div className="flex justify-between items-center text-[9px] text-[#8A8177]">
                <span>{isFa ? 'پردازش پردازنده موبایل:' : 'Mobile Processor Load:'}</span>
                <span className={`font-semibold text-[8px] ${textureSize === 512 ? 'text-[#2F684E]' : 'text-[#9C7A54]'}`}>
                  {textureSize === 512 ? (isFa ? 'بسیار روان' : 'Light CPU') : (isFa ? 'کیفیت عالی' : 'Ultra HD')}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1">
                <button
                  onClick={() => setTextureSize(512)}
                  className={`min-h-10 text-xs font-bold rounded-md border transition cursor-pointer text-center ${
                    textureSize === 512 
                      ? 'bg-[#2F684E] text-[#F7F4EE] border-[#2F684E]' 
                      : isLight
                        ? 'bg-white text-[#1C1B18] border-[#E2DBD0] hover:border-[#D6CEC1]'
                        : 'bg-white/5 text-[#EAE4DB] border-white/10 hover:border-white/20'
                  }`}
                >
                  {isFa ? 'روان (سبک)' : 'Light (512px)'}
                </button>
                <button
                  onClick={() => setTextureSize(1024)}
                  className={`min-h-10 text-xs font-bold rounded-md border transition cursor-pointer text-center ${
                    textureSize === 1024 
                      ? isLight 
                        ? 'bg-[#2B2623] text-[#F7F4EE] border-[#2B2623]' 
                        : 'bg-[#C4A47C] text-[#141210] border-[#C4A47C]' 
                      : isLight
                        ? 'bg-white text-[#1C1B18] border-[#E2DBD0] hover:border-[#D6CEC1]'
                        : 'bg-white/5 text-[#EAE4DB] border-white/10 hover:border-white/20'
                  }`}
                >
                  {isFa ? 'کیفیت بالا' : 'HD (1024px)'}
                </button>
              </div>
            </div>

          </div>

          <p className="text-[8px] text-[#8A8177] leading-tight text-center">
            {isFa 
              ? `محل نمایش: ${placementMode === 'floor' ? 'روی زمین' : 'روی دیوار'}.`
              : `Placement: ${placementMode === 'floor' ? 'Floor' : 'Wall'}.`}
          </p>

        </div>
          </div>
        )}

        {/* 4. MAIN PROMINENT CAMERA LAUNCH BUTTON - Elevated safely to prevent Safari overlapping */}
        <div className="pt-1">
          <button
            onClick={startARSession}
            className="w-full min-h-14 rounded-2xl bg-[#2B2623] hover:bg-[#171412] active:scale-[0.98] transition-all duration-300 flex items-center justify-center gap-3 font-black tracking-tight text-sm text-[#F7F4EE] cursor-pointer group"
          >
            <Camera className="w-5 h-5 text-[#C4A47C] transition-transform" />
            <span className="font-extrabold">
              {isFa ? 'دیدن اثر در فضای من با دوربین' : 'View artwork in my space'}
            </span>
          </button>
        </div>

      </div>

      {/* QR CODE MODAL FOR MOBILE SCANNING ON DESKTOP */}
      {isQrModalOpen && (
        <div className="fixed inset-0 z-[1000] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className={`relative w-full max-w-sm rounded-3xl p-6 border shadow-2xl space-y-4 animate-in fade-in zoom-in duration-200 ${
            isLight ? 'bg-white border-[#E2DBD0] text-[#1C1B18]' : 'bg-[#181614] border-white/10 text-[#F7F4EE]'
          }`}>
            {/* Close Button */}
            <button
              onClick={() => setIsQrModalOpen(false)}
              aria-label={isFa ? 'بستن' : 'Close'}
              className="absolute top-4 left-4 p-2 rounded-full bg-black/10 hover:bg-black/20 text-[#8A8177] hover:text-[#1C1B18] transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header Info */}
            <div className="text-center space-y-1.5 pt-1">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#EFE5D8] border border-[#9C7A54]/30 flex items-center justify-center text-[#9C7A54]">
                <QrCode className="w-6 h-6" />
              </div>
              <h3 className="text-base font-extrabold leading-tight">
                {isFa ? 'اسکن با دوربین گوشی برای واقعیت افزوده (AR)' : 'Scan with Phone for AR Experience'}
              </h3>
              <p className="text-xs text-[#6E675F] font-medium leading-relaxed">
                {isFa
                  ? 'برای مشاهده مستقیم این اثر هنری با دوربین گوشی در فضای خود، کد زیر را اسکن کنید:'
                  : 'Scan this QR code with your smartphone camera to view this artwork directly in AR:'}
              </p>
            </div>

            {/* Product Summary Tag */}
            {selectedMaterial && (
              <div className={`p-2.5 rounded-xl border flex items-center gap-3 ${
                isLight ? 'bg-[#FAF8F4] border-[#E2DBD0]' : 'bg-[#141210] border-white/10'
              }`}>
                {(selectedMaterial.imageUrl || selectedMaterial.customTextureUrl) && (
                  <img 
                    src={selectedMaterial.customTextureUrl || selectedMaterial.imageUrl} 
                    alt={selectedMaterial.nameFa}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-lg object-cover border border-[#E2DBD0] shrink-0"
                  />
                )}
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-bold truncate">
                    {isFa ? selectedMaterial.nameFa : selectedMaterial.nameEn}
                  </h4>
                  <p className="text-[10px] text-[#9C7A54] font-mono truncate dir-ltr text-right">
                    {getProductUniqueUrl(selectedMaterial)}
                  </p>
                </div>
              </div>
            )}

            {/* QR Code Canvas/SVG */}
            <div className="flex flex-col items-center justify-center bg-white p-5 rounded-2xl border border-[#E2DBD0] shadow-inner">
              <QRCodeSVG 
                value={getProductUniqueUrl(selectedMaterial) || (typeof window !== 'undefined' ? window.location.href : '')} 
                size={200}
                level="M"
                includeMargin={true}
              />
              <span className="text-[9px] text-[#8A8177] font-mono mt-2 font-bold tracking-tight">
                DOTVISIONX SMART AR LINK
              </span>
            </div>

            {/* Instruction Steps */}
            <div className="space-y-1.5 text-[10px] text-[#6E675F] font-medium">
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#EFE5D8] text-[#7D5F3E] font-black flex items-center justify-center text-[9px] shrink-0">1</span>
                <span>{isFa ? 'دوربین گوشی (یا نرم‌افزار اسکن QR) را باز کنید' : 'Open smartphone camera app'}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#EFE5D8] text-[#7D5F3E] font-black flex items-center justify-center text-[9px] shrink-0">2</span>
                <span>{isFa ? 'کد بالا را اسکن کرده و روی لینک کلیک کنید' : 'Scan code and open link'}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-[#EFE5D8] text-[#7D5F3E] font-black flex items-center justify-center text-[9px] shrink-0">3</span>
                <span>{isFa ? 'اثر مستقیماً با دوربین روی زمین یا دیوار اجرا می‌شود' : 'Artwork opens directly in AR camera'}</span>
              </div>
            </div>

            {/* Copy link button */}
            <button
              onClick={handleCopyLink}
              className="w-full py-2.5 px-4 bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-extrabold text-xs rounded-xl transition active:scale-95 flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              <Copy className="w-4 h-4" />
              <span>{copied ? (isFa ? 'لینک کپی شد!' : 'Link Copied!') : (isFa ? 'کپی لینک مستقیم برای ارسال به گوشی' : 'Copy Direct Link for Mobile')}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
