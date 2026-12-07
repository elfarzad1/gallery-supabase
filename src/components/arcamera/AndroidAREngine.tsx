/**
 * Android AR Engine Component (Android Scene Viewer & WebXR)
 * Specialized execution engine for Android devices running Google ARCore, 
 * Scene Viewer Intents, and WebXR AR sessions.
 */

import React, { useState, useEffect, useRef } from 'react';
import { Camera } from 'lucide-react';
import { showAppToast } from '../common/Toast';
import { triggerAppleQuickLook } from '../../utils/quickLook';

export type ProductARCategory =
  | 'floor-non-repeatable'
  | 'wall-non-repeatable'
  | 'sculpture';

export interface AndroidAREngineProps {
  isLight: boolean;
  isFa: boolean;
  category?: ProductARCategory;
  placementMode?: 'floor' | 'wall';
  gltfUrl: string | null;
  usdzUrl?: string | null;
  modelViewerRef?: React.RefObject<any>;
  animationName?: string;
  arExposure?: number;
  arToneMapping?: string;
  arShadowIntensity?: number;
  arEnvironmentImage?: string;
  disableLighting?: boolean; // Fast unlit mode for 60fps performance without dynamic shadow calculations
  arScaleMode?: 'fixed' | 'auto';
  dimensions?: { widthMeters: number; heightMeters: number };
  title?: string;
  className?: string;
  onARLaunch?: () => void;
}

export const AndroidAREngine: React.FC<AndroidAREngineProps> = ({
  isLight,
  isFa,
  category = 'floor-non-repeatable',
  placementMode: explicitPlacement,
  gltfUrl,
  usdzUrl,
  modelViewerRef,
  animationName,
  arExposure = 1.08,
  arToneMapping = 'neutral',
  arShadowIntensity = 1.15,
  arEnvironmentImage = 'neutral',
  disableLighting = false,
  arScaleMode = 'auto',
  dimensions = { widthMeters: 2.0, heightMeters: 3.0 },
  title = 'dotVisionX 3D/AR Artwork',
  className = '',
  onARLaunch,
}) => {
  const localModelViewerRef = useRef<any>(null);
  const effectiveModelViewerRef = modelViewerRef || localModelViewerRef;
  const [isWebXRSupported, setIsWebXRSupported] = useState<boolean | null>(null);
  const [isUnlitMode, setIsUnlitMode] = useState<boolean>(disableLighting);
  const [currentScaleMode, setCurrentScaleMode] = useState<'fixed' | 'auto'>(arScaleMode);
  const [autoUsdzUrl, setAutoUsdzUrl] = useState<string | null>(null);
  const [isPreparingIosUsdz, setIsPreparingIosUsdz] = useState(false);

  const isAppleDevice =
    typeof navigator !== 'undefined' &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

  // Derive target surface placement from category or explicit prop
  const placementMode = explicitPlacement || (category === 'wall-non-repeatable' ? 'wall' : 'floor');
  const isSculpture = category === 'sculpture';

  useEffect(() => {
    if (gltfUrl) {
      import('@google/model-viewer').catch(() => {});
    }
  }, [gltfUrl]);

  useEffect(() => {
    if (navigator.xr && typeof navigator.xr.isSessionSupported === 'function') {
      navigator.xr
        .isSessionSupported('immersive-ar')
        .then((supported) => setIsWebXRSupported(supported))
        .catch(() => setIsWebXRSupported(false));
    } else {
      setIsWebXRSupported(false);
    }
  }, []);

  // Pre-convert GLB -> USDZ once model-viewer finishes loading on iOS so Apple Quick Look
  // launches synchronously inside the tap gesture without expiring Safari user activation.
  useEffect(() => {
    if (!isAppleDevice || !gltfUrl || usdzUrl) {
      setAutoUsdzUrl(null);
      setIsPreparingIosUsdz(false);
      return;
    }

    const mv = effectiveModelViewerRef.current;
    if (!mv) return;

    let cancelled = false;
    let generatedBlobUrl: string | null = null;

    const prepareForIos = async () => {
      if (cancelled || typeof mv.prepareUSDZ !== 'function') return;
      setIsPreparingIosUsdz(true);
      try {
        const prepared = await mv.prepareUSDZ();
        if (cancelled) {
          if (prepared && prepared.startsWith('blob:')) URL.revokeObjectURL(prepared);
          return;
        }
        if (prepared) {
          generatedBlobUrl = prepared;
          setAutoUsdzUrl(prepared);
        }
      } catch (err) {
        console.warn('iOS USDZ pre-conversion failed:', err);
      } finally {
        if (!cancelled) setIsPreparingIosUsdz(false);
      }
    };

    if (mv.loaded) {
      void prepareForIos();
    } else {
      mv.addEventListener('load', prepareForIos, { once: true });
    }

    return () => {
      cancelled = true;
      mv.removeEventListener?.('load', prepareForIos);
      if (generatedBlobUrl && generatedBlobUrl.startsWith('blob:')) {
        URL.revokeObjectURL(generatedBlobUrl);
      }
      setAutoUsdzUrl(null);
      setIsPreparingIosUsdz(false);
    };
  }, [gltfUrl, usdzUrl, isAppleDevice, effectiveModelViewerRef]);

  // Build Android Scene Viewer Intent Link for ARCore Native App
  const buildAndroidSceneViewerIntent = (fileUrl: string) => {
    if (!fileUrl || fileUrl.startsWith('blob:')) return '#';
    const absoluteUrl = fileUrl.startsWith('http') ? fileUrl : `${window.location.origin}${fileUrl}`;
    const titleEncoded = encodeURIComponent(`${title} (${dimensions.widthMeters}×${dimensions.heightMeters}m)`);
    const mode = placementMode === 'wall' ? 'vertical' : 'ar_only';

    return `intent://arvr.google.com/scene-viewer/1.0?file=${encodeURIComponent(
      absoluteUrl
    )}&title=${titleEncoded}&mode=${mode}&resizable=true#Intent;scheme=https;package=com.google.ar.core;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(
      absoluteUrl
    )};end;`;
  };

  const handleLaunchSceneViewer = () => {
    if (!gltfUrl) return;
    if (onARLaunch) onARLaunch();

    const readyIosSrc = usdzUrl || autoUsdzUrl;
    if (isAppleDevice && readyIosSrc) {
      triggerAppleQuickLook(readyIosSrc);
      return;
    }

    if (effectiveModelViewerRef?.current && typeof effectiveModelViewerRef.current.activateAR === 'function') {
      try {
        if (isAppleDevice && effectiveModelViewerRef.current.canActivateAR === false) {
          showAppToast({
            type: 'warning',
            title: isFa ? 'نیازمند مرورگر Safari در آیفون/آیپد' : 'Safari Required on iOS',
            message: isFa
              ? isPreparingIosUsdz
                ? 'مدل سه‌بعدی در حال آماده‌سازی برای آیفون است؛ چند لحظه دیگر دوباره لمس کنید.'
                : 'برای نمایش زنده در فضا روی آیفون و آیپد، صفحه را در مرورگر Safari باز کنید.'
              : isPreparingIosUsdz
              ? 'Preparing 3D model for iOS Quick Look. Please tap again in a moment.'
              : 'Please open this page in Safari on iPhone or iPad to launch Apple Quick Look.',
          });
          return;
        }
        effectiveModelViewerRef.current.activateAR();
        return;
      } catch (err) {
        console.warn('Direct activateAR failed', err);
      }
    }

    if (isAppleDevice) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'عدم دسترسی به Quick Look' : 'Quick Look Unavailable',
        message: isFa
          ? 'برای مشاهده زنده در محیط در دستگاه‌های اپل، لینک را در مرورگر Safari آیفون یا آیپد باز کنید.'
          : 'Open this page in Safari on iPhone or iPad for Quick Look.',
      });
      return;
    }

    if (!gltfUrl.startsWith('blob:')) {
      const intent = buildAndroidSceneViewerIntent(gltfUrl);
      if (intent !== '#') {
        window.location.href = intent;
        return;
      }
    }

    showAppToast({
      type: 'warning',
      title: isFa ? 'عدم پشتیبانی نمایش زنده' : 'Live camera preview not supported',
      message: isFa
        ? 'دستگاه شما از نمایش دوربین در فضا پشتیبانی نمی‌کند یا دسترسی به دوربین مسدود شده است.'
        : 'Your device does not support live camera space preview or camera access was blocked.',
    });
  };

  // Category Translation Helper
  const getCategoryLabel = (cat: ProductARCategory | string) => {
    switch (cat) {
      case 'sculpture':
        return isFa ? 'مجسمه سه‌بعدی و اثر حجمی (GLB)' : '3D Sculpture & Volume Work (GLB)';
      case 'wall-non-repeatable':
        return isFa ? 'تابلو دیواری و اثر تک‌قطعه (تابلو/پوستر)' : 'Single Wall Artwork (Painting/Frame)';
      case 'floor-non-repeatable':
      default:
        return isFa ? 'اثر و فرش تک‌قطعه (فرش دست‌بافت/اثر کف)' : 'Single Floor Artwork (Rug/Carpet)';
    }
  };

  return (
    <div className={`android-ar-engine relative w-full h-full min-h-0 flex flex-col overflow-hidden border ${
      isLight ? 'bg-[#EFEAE0] border-[#E2DBD0] text-[#1C1B18]' : 'bg-[#141210] border-white/10 text-[#F7F4EE]'
    } ${className}`}>
      
      {/* TOP CONFIG BAR FOR 4 CATEGORIES & ENGINE CONTROL */}
      <div className={`px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 z-20 ${isLight ? 'bg-[#FAF8F4] border-[#E2DBD0]' : 'bg-[#181614] border-white/10'}`}>
        <div className="flex items-center gap-2">
          <span className={`text-xs font-bold ${isLight ? 'text-[#1C1B18]' : 'text-[#EAE4DB]'}`}>
            {getCategoryLabel(category)}
          </span>
          <span className={`text-[10px] px-2 py-1 rounded-full border ${isLight ? 'bg-white border-[#E2DBD0] text-[#6E675F]' : 'bg-white/5 border-white/10 text-[#B5AEA4]'}`}>
            {placementMode === 'wall' ? (isFa ? 'سطح عمودی (دیوار)' : 'Vertical Wall') : (isFa ? 'سطح افقی (کف)' : 'Horizontal Floor')}
          </span>
        </div>

        {/* PERFORMANCE & LIGHTING TOGGLES */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => setIsUnlitMode(!isUnlitMode)}
            title={isFa ? 'غیرفعال کردن محاسبه نورهای سه‌بعدی برای حداکثر سرعت 60fps' : 'Disable 3D dynamic lights for 60fps performance boost'}
            className={`min-h-9 px-2.5 py-1 rounded-full border font-medium transition-all cursor-pointer ${
              isUnlitMode 
                ? 'bg-[#EFE5D8] text-[#2B2623] border-[#9C7A54]/50' 
                : isLight ? 'bg-white text-[#6E675F] border-[#E2DBD0]' : 'bg-white/5 text-[#B5AEA4] border-white/10'
            }`}
          >
            {isUnlitMode ? (isFa ? 'نور ثابت' : 'Baked Light') : (isFa ? 'نور طبیعی' : 'Dynamic Lights')}
          </button>

          <button
            type="button"
            onClick={() => setCurrentScaleMode(currentScaleMode === 'fixed' ? 'auto' : 'fixed')}
            className={`min-h-9 px-2.5 py-1 rounded-full border font-medium transition-all cursor-pointer ${
              currentScaleMode === 'fixed'
                ? 'bg-[#EFE5D8] text-[#2B2623] border-[#9C7A54]/50'
                : isLight ? 'bg-white text-[#6E675F] border-[#E2DBD0]' : 'bg-white/5 text-[#B5AEA4] border-white/10'
            }`}
          >
            {currentScaleMode === 'fixed' ? (isFa ? 'مقیاس واقعی ۱:۱' : 'Real 1:1') : (isFa ? 'قابل مقیاس' : 'Resizable')}
          </button>

          {gltfUrl && (
            <button
              type="button"
              onClick={handleLaunchSceneViewer}
              className="min-h-9 inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-black shadow-sm transition cursor-pointer"
            >
              <Camera size={14} className="text-[#C4A47C] shrink-0" />
              <span>{isFa ? 'مشاهده زنده در محیط' : 'Live Space View'}</span>
            </button>
          )}
        </div>
      </div>

      {/* MODEL-VIEWER CANVAS RENDERING WITH ANDROID AR CORE COMPATIBILITY */}
      <div className={`relative flex-1 w-full min-h-0 ${isLight ? 'bg-[#EFEAE0]' : 'bg-[#141210]'}`}>
        {gltfUrl ? (
          React.createElement('model-viewer', {
            ref: effectiveModelViewerRef,
            src: gltfUrl,
            'ios-src': usdzUrl || autoUsdzUrl || undefined,
            ar: true,
            autoplay: Boolean(animationName),
            ...(animationName ? { 'animation-name': animationName } : {}),
            'ar-modes': gltfUrl.startsWith('blob:') ? 'webxr quick-look' : 'webxr scene-viewer quick-look',
            'ar-scale': currentScaleMode,
            'ar-placement': placementMode,
            'camera-controls': true,
            'touch-action': 'pan-y pan-x',
            'auto-rotate': false,
            'shadow-softness': isUnlitMode ? '0' : '0.85',
            loading: 'eager',
            exposure: isUnlitMode ? '1.05' : arExposure.toString(),
            'tone-mapping': isUnlitMode ? 'commerce' : arToneMapping,
            'shadow-intensity': isUnlitMode ? '0' : arShadowIntensity.toString(),
            'environment-image': arEnvironmentImage,
            style: { width: '100%', height: '100%', outline: 'none' }
          })
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-3">
            <div className="w-10 h-10 border-3 border-[#9C7A54] border-t-transparent rounded-full animate-spin" />
            <span className={`text-xs font-bold ${isLight ? 'text-[#6E675F]' : 'text-[#B5AEA4]'}`} role="status">
              {isFa ? 'در حال آماده‌سازی پیش‌نمایش اثر...' : 'Preparing artwork preview...'}
            </span>
          </div>
        )}

        {/* DIMENSION & ACCURACY BADGE */}
        <div className={`absolute top-4 left-4 z-20 backdrop-blur-md px-3 py-1.5 rounded-xl border text-[11px] font-mono tabular-nums pointer-events-none ${isLight ? 'bg-[#FAF8F4]/90 border-[#E2DBD0] text-[#1C1B18]' : 'bg-[#181614]/90 border-white/10 text-[#F7F4EE]'}`}>
          {isSculpture ? (isFa ? 'مجسمه ۳بعدی (GLB)' : '3D GLB Sculpture') : `${dimensions.widthMeters}m × ${dimensions.heightMeters}m`}
        </div>
      </div>

      {/* DEVICE CAPABILITY STATUS BAR */}
      <div className={`px-4 py-2 text-[11px] border-t flex items-center justify-between gap-2 z-20 ${isLight ? 'bg-[#FAF8F4] border-[#E2DBD0] text-[#6E675F]' : 'bg-[#181614] border-white/10 text-[#B5AEA4]'}`}>
        <span>{isFa ? 'برای چرخاندن و بررسی بافت و جزئیات اثر، روی تصویر بکشید.' : 'Drag to rotate and inspect artwork detail.'}</span>
        {isWebXRSupported === true && <span className="shrink-0 font-mono">WebXR</span>}
      </div>
    </div>
  );
};

export default AndroidAREngine;
