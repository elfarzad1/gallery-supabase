import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Box,
  FileText,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import { Language } from '../../types';
import { RUG_MATERIALS, SCULPTURE_MATERIALS, TABLO_RUG_MATERIALS } from '../../data';
import { useAuth } from '../../contexts/AuthContext';
import { AndroidAREngine } from '../arcamera/AndroidAREngine';
import {
  InPlaceArMode,
  resolveInitialInPlaceArMode,
  resolveProductArConfig,
  resolveProductTitle,
} from '../../utils/arLaunchHelpers';

const ARCamera = lazy(() => import('../ARCamera'));

export interface InPlaceARModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: any | null;
  initialMode?: 'ar' | 'camera';
  language: Language;
  setLanguage: React.Dispatch<React.SetStateAction<Language>>;
  theme: 'light' | 'dark';
  setTheme: React.Dispatch<React.SetStateAction<'light' | 'dark'>>;
  onOpenDetails?: (product: any) => void;
}

export default function InPlaceARModal({
  isOpen,
  onClose,
  product,
  initialMode = 'ar',
  language,
  setLanguage,
  theme,
  setTheme,
  onOpenDetails,
}: InPlaceARModalProps) {
  const { categories } = useAuth();
  const isFa = language !== 'en';
  const isLight = theme === 'light';

  const config = useMemo(
    () => resolveProductArConfig(product, categories),
    [product, categories]
  );

  const [mode, setMode] = useState<InPlaceArMode>(() =>
    resolveInitialInPlaceArMode(config, initialMode)
  );
  const [glbUrl, setGlbUrl] = useState<string | null>(null);
  const [usdzUrl, setUsdzUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generationFailed, setGenerationFailed] = useState<boolean>(false);

  // Sync mode when product or requested initialMode changes while opening
  useEffect(() => {
    if (!isOpen || !product) return;
    setMode(resolveInitialInPlaceArMode(config, initialMode));
  }, [isOpen, product?.id, initialMode, config]);

  // Close with Escape without mutating URL history
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Generate single-artwork GLB/USDZ in-place when product is 2D, or bind native GLB for 3D sculptures
  useEffect(() => {
    if (!isOpen || !product) {
      return;
    }

    let cancelled = false;
    let generatedGlbBlob: string | null = null;
    let generatedUsdzBlob: string | null = null;

    setGenerationFailed(false);

    if (config.hasNativeGlb && product.glbFileUrl) {
      setGlbUrl(product.glbFileUrl);
      setUsdzUrl(product.usdzFileUrl || null);
      setIsGenerating(false);
      return;
    }

    const imageSrc = product.customTextureUrl || product.imageUrl || '';
    if (!imageSrc) {
      setGlbUrl(null);
      setUsdzUrl(null);
      setIsGenerating(false);
      setGenerationFailed(true);
      return;
    }

    setGlbUrl(null);
    setUsdzUrl(null);
    setIsGenerating(true);

    const title = resolveProductTitle(product, language);

    import('../../utils/singleProductARExporter')
      .then(({ generateSingleProductAR }) =>
        generateSingleProductAR({
          ...product,
          width: config.defaultWidthCm,
          height: config.defaultHeightCm,
          title,
          imageUrl: imageSrc,
          placementMode: config.placementMode,
        })
      )
      .then((result) => {
        if (cancelled) {
          if (result.glbUrl?.startsWith('blob:')) URL.revokeObjectURL(result.glbUrl);
          if (result.usdzUrl?.startsWith('blob:')) URL.revokeObjectURL(result.usdzUrl);
          return;
        }
        if (result.glbUrl) {
          generatedGlbBlob = result.glbUrl;
          setGlbUrl(result.glbUrl);
        } else {
          setGenerationFailed(true);
        }
        if (result.usdzUrl) {
          generatedUsdzBlob = result.usdzUrl;
          setUsdzUrl(result.usdzUrl);
        }
        setIsGenerating(false);
      })
      .catch(() => {
        if (!cancelled) {
          setIsGenerating(false);
          setGenerationFailed(true);
        }
      });

    return () => {
      cancelled = true;
      if (generatedGlbBlob && generatedGlbBlob.startsWith('blob:')) {
        URL.revokeObjectURL(generatedGlbBlob);
      }
      if (generatedUsdzBlob && generatedUsdzBlob.startsWith('blob:')) {
        URL.revokeObjectURL(generatedUsdzBlob);
      }
    };
  }, [
    isOpen,
    product?.id,
    product?.glbFileUrl,
    product?.usdzFileUrl,
    product?.imageUrl,
    product?.customTextureUrl,
    config.hasNativeGlb,
    config.defaultWidthCm,
    config.defaultHeightCm,
    config.placementMode,
    language,
  ]);

  const title = useMemo(() => resolveProductTitle(product, language), [product, language]);

  const initialMaterials = useMemo(() => {
    if (config.presetKey === 'table-rug') return TABLO_RUG_MATERIALS;
    if (config.presetKey === 'sculpture') return SCULPTURE_MATERIALS;
    return RUG_MATERIALS;
  }, [config.presetKey]);

  if (!isOpen || !product) return null;

  return (
    <div
      className="fixed inset-0 z-[999] flex flex-col bg-black/75 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isFa ? `مشاهده زنده در محیط: ${title}` : `Live Space Preview: ${title}`}
      dir={isFa ? 'rtl' : 'ltr'}
      onClick={onClose}
    >
      <div
        className={`flex h-full w-full flex-col overflow-hidden sm:mx-auto sm:max-w-6xl sm:rounded-3xl border shadow-2xl ${
          isLight
            ? 'border-[#E2DBD0] bg-[#FAF8F4] text-[#1C1B18]'
            : 'border-[#2B2623] bg-[#141210] text-[#F7F4EE]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Navigation & Mode Switcher */}
        <header
          className={`flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b px-3 py-2.5 sm:px-5 ${
            isLight
              ? 'border-[#E2DBD0] bg-[#FAF8F4]'
              : 'border-white/10 bg-[#181614]'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              aria-label={isFa ? 'بستن پنجره مشاهده زنده' : 'Close live preview'}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition cursor-pointer ${
                isLight
                  ? 'border-[#E2DBD0] bg-white text-[#1C1B18] hover:bg-[#EFEAE0]'
                  : 'border-white/15 bg-white/5 text-[#F7F4EE] hover:bg-white/10'
              }`}
            >
              <X size={18} />
            </button>

            <div className="min-w-0">
              <p className="text-[10px] font-bold text-[#9C7A54]">
                {isFa ? 'مشاهده زنده در فضای واقعی' : 'In-Place 3D & Live Space Preview'}
              </p>
              <h2 className="truncate text-sm font-black">{title}</h2>
            </div>
          </div>

          {/* Mode Tabs & Optional Details Link (Zero QR tab on mobile/tablet) */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setMode('ar')}
              aria-pressed={mode === 'ar'}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition cursor-pointer ${
                mode === 'ar'
                  ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE]'
                  : isLight
                  ? 'border-[#E2DBD0] bg-white text-[#2B2623] hover:border-[#9C7A54]'
                  : 'border-white/10 bg-white/5 text-[#EAE4DB] hover:border-[#9C7A54]'
              }`}
            >
              {config.hasNativeGlb ? <Box size={14} /> : <Sparkles size={14} />}
              <span>{isFa ? 'مشاهده زنده در محیط' : 'Live View in Space'}</span>
            </button>

            {config.supportsCameraSpaceMode && (
              <button
                type="button"
                onClick={() => setMode('camera')}
                aria-pressed={mode === 'camera'}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition cursor-pointer ${
                  mode === 'camera'
                    ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE]'
                    : isLight
                    ? 'border-[#E2DBD0] bg-white text-[#2B2623] hover:border-[#9C7A54]'
                    : 'border-white/10 bg-white/5 text-[#EAE4DB] hover:border-[#9C7A54]'
                }`}
              >
                <Sliders size={14} />
                <span>{isFa ? 'شبیه‌ساز و تنظیم ابعاد' : 'Studio & Dimensions'}</span>
              </button>
            )}

            {onOpenDetails && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDetails(product);
                }}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition cursor-pointer ${
                  isLight
                    ? 'border-[#9C7A54]/40 bg-[#EFE5D8] text-[#2B2623] hover:bg-[#E2DBD0]'
                    : 'border-[#9C7A54]/40 bg-[#9C7A54]/20 text-[#EFE5D8] hover:bg-[#9C7A54]/30'
                }`}
              >
                <FileText size={14} className="text-[#9C7A54]" />
                <span>{isFa ? 'شناسنامه اثر' : 'Artwork Details'}</span>
                <ArrowLeft size={13} className={isFa ? '' : 'rotate-180'} />
              </button>
            )}
          </div>
        </header>

        {/* Active Preview Body */}
        <div className="relative flex-1 min-h-0 overflow-hidden">
          {mode !== 'camera' && (
            <div className="h-full w-full flex flex-col">
              {generationFailed && !glbUrl ? (
                <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
                  {product.imageUrl && (
                    <img
                      src={product.imageUrl}
                      alt={title}
                      referrerPolicy="no-referrer"
                      className="max-h-56 rounded-2xl border border-[#E2DBD0] object-contain shadow-md"
                    />
                  )}
                  <p className="max-w-md text-xs leading-6 text-[#6E675F]">
                    {isFa
                      ? 'ساخت خودکار مدل سه‌بعدی با تصویر مستقیم امکان‌پذیر نشد؛ می‌توانید از شبیه‌ساز محیط و تنظیم ابعاد برای بررسی اثر استفاده کنید.'
                      : 'Direct 3D model generation was unavailable for this image. You can inspect it using the Studio Simulator.'}
                  </p>
                  {config.supportsCameraSpaceMode && (
                    <button
                      type="button"
                      onClick={() => setMode('camera')}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#2B2623] px-4 text-xs font-bold text-[#F7F4EE] cursor-pointer"
                    >
                      <Sliders size={14} />
                      <span>{isFa ? 'باز کردن شبیه‌ساز محیط' : 'Open Studio Simulator'}</span>
                    </button>
                  )}
                </div>
              ) : (
                <AndroidAREngine
                  isLight={isLight}
                  isFa={isFa}
                  category={config.arCategory}
                  placementMode={config.placementMode}
                  gltfUrl={isGenerating ? null : glbUrl}
                  usdzUrl={usdzUrl}
                  dimensions={{
                    widthMeters: Number((config.defaultWidthCm / 100).toFixed(2)),
                    heightMeters: Number((config.defaultHeightCm / 100).toFixed(2)),
                  }}
                  title={title}
                  className="border-0 rounded-none"
                />
              )}
            </div>
          )}

          {mode === 'camera' && (
            <Suspense
              fallback={
                <div role="status" className="flex h-full items-center justify-center text-xs font-bold text-[#6E675F]">
                  {isFa ? 'در حال آماده‌سازی شبیه‌ساز سه‌بعدی و ابعاد...' : 'Preparing 3D studio simulator...'}
                </div>
              }
            >
              <ARCamera
                category={config.presetKey}
                initialMaterials={initialMaterials}
                defaultPlacementMode={config.placementMode}
                defaultPattern="single"
                defaultGlossiness={config.defaultGlossiness}
                defaultMetallic={config.defaultMetallic}
                isRepeating={false}
                onBackToMenu={onClose}
                language={language}
                setLanguage={setLanguage}
                theme={theme}
                setTheme={setTheme}
                defaultWidth={config.defaultWidthCm}
                defaultHeight={config.defaultHeightCm}
                initialProductId={product.id}
                preserveUrl={true}
                embedded={true}
              />
            </Suspense>
          )}
        </div>
      </div>
    </div>
  );
}
