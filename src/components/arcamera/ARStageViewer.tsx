/**
 * AR Stage Viewport Component
 * Renders model-viewer WebGL element, floor/wall placement indicators,
 * AR launch overlay, and quick view settings buttons.
 */

import React from 'react';
import { Layout, Wallpaper, Sliders } from 'lucide-react';
import AndroidAREngine, { ProductARCategory } from './AndroidAREngine';
import { TileParams } from '../../types';

export interface ARStageViewerProps {
  isLight: boolean;
  isFa: boolean;
  category?: ProductARCategory;
  isRepeating?: boolean;
  params?: TileParams;
  updateParam?: (key: keyof TileParams, value: any) => void;
  placementMode: 'floor' | 'wall';
  gltfUrl: string | null;
  usdzUrl: string | null;
  modelViewerRef: React.RefObject<any>;
  arExposure: number;
  arToneMapping: string;
  arShadowIntensity: number;
  arEnvironmentImage: string;
  isSettingsOpen: boolean;
  setIsSettingsOpen: (open: boolean) => void;
  setPlacementMode: React.Dispatch<React.SetStateAction<'floor' | 'wall'>>;
  dimensions?: { widthMeters: number; heightMeters: number };
  productTitle?: string;
}

export const ARStageViewer: React.FC<ARStageViewerProps> = ({
  isLight,
  isFa,
  category = 'floor-non-repeatable',
  placementMode,
  gltfUrl,
  usdzUrl,
  modelViewerRef,
  arExposure,
  arToneMapping,
  arShadowIntensity,
  arEnvironmentImage,
  isSettingsOpen,
  setIsSettingsOpen,
  setPlacementMode,
  dimensions = { widthMeters: 1.5, heightMeters: 2.2 },
  productTitle = 'dotVisionX 3D/AR',
}) => {
  return (
    <div className="flex-1 relative w-full h-full flex flex-col items-center justify-center overflow-hidden">
      <AndroidAREngine
        isLight={isLight}
        isFa={isFa}
        category={category}
        placementMode={placementMode}
        gltfUrl={gltfUrl}
        usdzUrl={usdzUrl}
        modelViewerRef={modelViewerRef}
        arExposure={arExposure}
        arToneMapping={arToneMapping}
        arShadowIntensity={arShadowIntensity}
        arEnvironmentImage={arEnvironmentImage}
        dimensions={dimensions}
        title={productTitle}
        className="w-full h-full"
      />

      {/* FLOATING ACTION TOGGLES */}
      <div className="absolute top-20 right-3 flex flex-col gap-2 z-[150]">
        {/* Main Settings Opener */}
        <button
          onClick={() => setIsSettingsOpen(!isSettingsOpen)}
          aria-label={isFa ? 'تنظیمات پیشرفته نمایش' : 'Advanced display settings'}
          aria-expanded={isSettingsOpen}
          className={`w-11 h-11 rounded-full flex flex-col items-center justify-center shadow-2xl active:scale-95 transition cursor-pointer ${
            isSettingsOpen 
              ? 'bg-[#2B2623] text-[#F7F4EE]' 
              : isLight 
                ? 'bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE]' 
                : 'bg-[#EFE5D8] text-[#1C1B18]'
          }`}
          title={isFa ? 'تنظیمات پیشرفته و کالیبره کیفیت رنگ' : 'Advanced Settings & Color Calibration'}
        >
          <Sliders className="w-4 h-4" />
          <span className="text-[8px] font-black leading-none mt-0.5">
            {isFa ? 'تنظیمات' : 'SETTINGS'}
          </span>
        </button>

        {/* Vertical/Horizontal Alignment Toggle */}
        <button
          onClick={() => setPlacementMode(prev => prev === 'floor' ? 'wall' : 'floor')}
          aria-label={isFa ? 'تغییر محل نمایش روی زمین یا دیوار' : 'Switch floor or wall placement'}
          className={`w-11 h-11 rounded-full flex flex-col items-center justify-center shadow-2xl active:scale-95 transition cursor-pointer ${
            placementMode === 'wall' 
              ? 'bg-[#9C7A54] text-[#F7F4EE]' 
              : isLight 
                ? 'bg-white/95 hover:bg-white text-[#1C1B18] border border-[#E2DBD0]' 
                : 'bg-white/10 hover:bg-white/15 border border-white/10 text-[#F7F4EE]'
          }`}
          title={isFa ? 'تغییر وضعیت بین افقی (زمین) و عمودی (دیوار)' : 'Switch Floor/Wall Alignment'}
        >
          {placementMode === 'wall' ? (
            <Wallpaper className="w-4 h-4" />
          ) : (
            <Layout className="w-4 h-4" />
          )}
          <span className="text-[8px] font-black leading-none mt-0.5">
            {isFa ? (placementMode === 'wall' ? 'دیوار' : 'زمین') : (placementMode === 'wall' ? 'WALL' : 'FLOOR')}
          </span>
        </button>
      </div>
    </div>
  );
};
