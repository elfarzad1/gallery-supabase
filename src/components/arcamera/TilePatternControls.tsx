/**
 * Tile Pattern & Lighting Controls Settings Drawer
 * Renders tuning sliders for tile size, pattern layout, grout color, saturation, contrast,
 * glossiness, specular reflectivity, height offset, and viewport lighting environment.
 */

import React from 'react';
import { TileParams, Category } from '../../types';
import { 
  Sliders, 
  X, 
  Layout, 
  Wallpaper, 
  Sparkles, 
  Sun, 
  RotateCw 
} from 'lucide-react';

export interface TilePatternControlsProps {
  isOpen?: boolean;
  isSettingsOpen?: boolean;
  isLight: boolean;
  isFa: boolean;
  category: Category;
  isRepeating: boolean;
  placementMode: 'floor' | 'wall';
  slabSize: number;
  setSlabSize: (size: number) => void;
  params: TileParams;
  emissive: number;
  metallic: number;
  heightOffset: number;
  arExposure: number;
  arShadowIntensity: number;
  arToneMapping: string;
  arEnvironmentImage: string;
  defaultMetallic: number;
  defaultPattern: 'grid' | 'herringbone' | 'staggered' | 'basketweave' | 'random' | 'single';
  defaultGlossiness: number;
  onClose?: () => void;
  setIsSettingsOpen?: (open: boolean) => void;
  setPlacementMode: React.Dispatch<React.SetStateAction<'floor' | 'wall'>>;
  updateParam: (key: keyof TileParams, value: any) => void;
  setEmissive: (val: number) => void;
  setMetallic: (val: number) => void;
  setHeightOffset: (val: number) => void;
  setArExposure: (val: number) => void;
  setArShadowIntensity: (val: number) => void;
  setArToneMapping: (val: string) => void;
  setArEnvironmentImage: (val: string) => void;
  setParams: React.Dispatch<React.SetStateAction<TileParams>>;
}

export const TilePatternControls: React.FC<TilePatternControlsProps> = ({
  isOpen,
  isSettingsOpen,
  isLight,
  isFa,
  category,
  isRepeating,
  placementMode,
  slabSize,
  setSlabSize,
  params,
  emissive,
  metallic,
  heightOffset,
  arExposure,
  arShadowIntensity,
  arToneMapping,
  arEnvironmentImage,
  defaultMetallic,
  defaultPattern,
  defaultGlossiness,
  onClose,
  setIsSettingsOpen,
  setPlacementMode,
  updateParam,
  setEmissive,
  setMetallic,
  setHeightOffset,
  setArExposure,
  setArShadowIntensity,
  setArToneMapping,
  setArEnvironmentImage,
  setParams,
}) => {
  const panelOpen = isOpen !== undefined ? isOpen : (isSettingsOpen ?? false);
  const handlePanelClose = () => {
    if (onClose) onClose();
    if (setIsSettingsOpen) setIsSettingsOpen(false);
  };

  return (
    <div 
      className={`fixed inset-0 bg-black/60 backdrop-blur-xs z-[10000] transition-all duration-300 flex justify-end ${
        panelOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
      onClick={handlePanelClose}
    >
      <div 
        className={`w-full max-w-lg h-full p-6 space-y-5 overflow-y-auto overscroll-contain transition-all duration-300 ease-out transform ${
          isLight 
            ? 'bg-[#F7F4EE] border-l border-[#E2DBD0] shadow-[-10px_0_40px_rgba(28,27,24,0.08)] text-[#1C1B18] [&_.text-gray-300]:text-[#1C1B18] [&_.text-gray-400]:text-[#6E675F] [&_.text-gray-200]:text-[#1C1B18] [&_.text-gray-500]:text-[#8A8177] [&_.text-cyan-300]:text-[#7D5F3E] [&_.text-cyan-400]:text-[#9C7A54] [&_.text-emerald-400]:text-[#2F684E] [&_.text-amber-400]:text-[#9C7A54]' 
            : 'bg-[#181614] border-l border-white/10 shadow-[-10px_0_40px_rgba(0,0,0,0.35)] text-[#F7F4EE]'
        } ${
          panelOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className={`flex items-center justify-between pb-3 border-b ${isLight ? 'border-[#E2DBD0]' : 'border-white/10'}`}>
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-[#9C7A54]" />
            <div>
              <h3 className={`text-xs md:text-sm font-black ${isLight ? 'text-[#1C1B18]' : 'text-[#F7F4EE]'}`}>
                {isFa ? 'تنظیمات شبیه‌ساز و واقعیت افزوده' : 'Simulator & AR settings'}
              </h3>
              <p className="text-[9px] text-[#9C7A54] font-bold leading-none mt-0.5">
                {isFa ? 'اعمال آنی و زنده تغییرات روی اثر' : 'Live Auto-Applied Parameters'}
              </p>
            </div>
          </div>
          <button
            onClick={handlePanelClose}
            aria-label={isFa ? 'بستن تنظیمات' : 'Close settings'}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition cursor-pointer ${isLight ? 'bg-white text-[#1C1B18] border border-[#E2DBD0] hover:bg-[#EFEAE0]' : 'bg-white/5 text-[#EAE4DB] hover:bg-white/10'}`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Explanatory Banner */}
        <p className={`text-[10px] leading-relaxed p-3 rounded-xl border ${
          isLight 
            ? 'bg-[#EFE5D8]/60 border-[#E2DBD0] text-[#1C1B18] font-medium' 
            : 'bg-[#C4A47C]/10 border-[#C4A47C]/20 text-[#D6CEC1]'
        }`}>
          {isFa 
            ? 'ابعاد، رنگ و نور پیش‌نمایش اثر را متناسب با فضای خود تنظیم کنید.' 
            : 'Adjust the dimensions, color, and lighting for your space.'}
        </p>

        {/* 1. SECTION: PLACEMENT & PHYSICAL LAYOUT */}
        <div className="space-y-4">
          <div className={`flex items-center gap-1.5 pb-1 border-b border-dashed ${isLight ? 'border-[#E2DBD0]' : 'border-white/10'}`}>
            <Layout className="w-3.5 h-3.5 text-[#9C7A54]" />
            <span className="text-[10.5px] font-black uppercase text-gray-300">
              {isFa ? '۱. ابعاد فیزیکی و تراز چیدمان' : '1. Physical Layout & Alignment'}
            </span>
          </div>

          {/* Alignment Mode */}
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-gray-400 block">
              {isFa ? 'محل نصب در واقعیت افزوده:' : 'AR Placement Alignment Mode:'}
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setPlacementMode('floor')}
                className={`py-2 px-3 rounded-xl border flex items-center justify-center gap-2 text-[10px] font-black transition cursor-pointer ${
                  placementMode === 'floor'
                    ? isLight ? 'bg-[#EFE5D8] border-[#9C7A54] text-[#7D5F3E]' : 'bg-[#C4A47C]/15 border-[#C4A47C] text-[#C4A47C]'
                    : isLight ? 'bg-white border-[#E2DBD0] text-[#6E675F] hover:border-[#D6CEC1]' : 'bg-white/5 border-white/10 text-gray-400 hover:border-white/20'
                }`}
              >
                <Layout className="w-4 h-4" />
                <span>{isFa ? 'زمین (افقی)' : 'Floor Slab (Horizontal)'}</span>
              </button>
              <button
                onClick={() => setPlacementMode('wall')}
                className={`py-2 px-3 rounded-xl border flex items-center justify-center gap-2 text-[10px] font-black transition cursor-pointer ${
                  placementMode === 'wall'
                    ? isLight ? 'bg-[#EFE5D8] border-[#9C7A54] text-[#7D5F3E]' : 'bg-[#C4A47C]/15 border-[#C4A47C] text-[#C4A47C]'
                    : isLight ? 'bg-white border-[#E2DBD0] text-[#6E675F] hover:border-[#D6CEC1]' : 'bg-white/5 border-white/10 text-gray-400 hover:border-white/20'
                }`}
              >
                <Wallpaper className="w-4 h-4" />
                <span>{isFa ? 'دیوار (عمودی)' : 'Wall & Mural (Vertical)'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Length */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5">
              <div className="flex justify-between text-xs text-gray-300 font-semibold">
                <span>
                  {isFa ? 'طول فیزیکی (سانتی‌متر)' : 'Physical Length (cm)'}
                </span>
                <span className="font-mono text-cyan-400 font-bold">{params.width} cm</span>
              </div>
              <input
                type="range"
                min="50"
                max="400"
                step="10"
                value={params.width}
                onChange={(e) => updateParam('width', Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-[#9C7A54]"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>50 cm</span>
                <span>400 cm</span>
              </div>
            </div>

            {/* Width */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5">
              <div className="flex justify-between text-xs text-gray-300 font-semibold">
                <span>
                  {isFa ? 'عرض فیزیکی (سانتی‌متر)' : 'Physical Width (cm)'}
                </span>
                <span className="font-mono text-cyan-400 font-bold">{params.height} cm</span>
              </div>
              <input
                type="range"
                min="50"
                max="400"
                step="10"
                value={params.height}
                onChange={(e) => updateParam('height', Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-[#9C7A54]"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>50 cm</span>
                <span>400 cm</span>
              </div>
            </div>

            {/* Rotation Angle */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 col-span-1 md:col-span-2">
              <div className="flex justify-between text-xs text-gray-300 font-semibold">
                <span>{isFa ? 'زاویه چرخش کلی اثر' : 'Overall Artwork Rotation'}</span>
                <span className="font-mono text-cyan-400 font-bold">{params.rotation}°</span>
              </div>
              <input
                type="range"
                min="0"
                max="180"
                step="45"
                value={params.rotation}
                onChange={(e) => updateParam('rotation', Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-[#9C7A54]"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>0°</span>
                <span>90°</span>
                <span>180°</span>
              </div>
            </div>
          </div>
        </div>

        {/* 2. SECTION: COLOR, SHINE & CALIBRATION */}
        <div className="space-y-4">
          <div className={`flex items-center gap-1.5 pb-1 border-b border-dashed ${isLight ? 'border-[#E2DBD0]' : 'border-white/10'}`}>
            <Sparkles className="w-3.5 h-3.5 text-[#2F684E]" />
            <span className="text-[10.5px] font-black uppercase text-gray-300">
              {isFa ? '۲. کالیبراسیون رنگ و بافت سه‌بعدی' : '2. Color & Material Calibration'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Anti-Gray Color Boost */}
            <div className={`space-y-1.5 p-3 rounded-xl border col-span-1 md:col-span-2 relative overflow-hidden ${isLight ? 'bg-[#EFE5D8]/60 border-[#9C7A54]/30' : 'bg-[#C4A47C]/10 border-[#C4A47C]/20'}`}>
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-[#9C7A54]/15 border border-[#9C7A54]/30 px-1.5 py-0.5 rounded text-[8px] font-bold text-[#9C7A54]">
                <Sparkles className="w-2.5 h-2.5 text-[#9C7A54]" />
                <span>{isFa ? 'تکنولوژی خودتابشی رفع سفیدی مرده' : 'Self-Illumination Color Fidelity'}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-200 font-bold pt-4">
                <span>{isFa ? 'رفع لایه خاکستری و تطابق زنده رنگ (iOS/Android)' : 'Anti-Gray Color Boost (Fidelity)'}</span>
                <span className="font-mono text-[#9C7A54] font-black">{Math.round(emissive * 100)}%</span>
              </div>
              <p className="text-[9px] text-gray-400 leading-normal">
                {isFa 
                  ? 'موتور شبیه‌ساز با فعال‌سازی کانال خودتابشی (Emission) روی بافت PBR، لایه خاکستری iOS را خنثی می‌کند تا رنگ‌های تیره، عمیق بمانند و سفیدها کاملاً درخشان و زنده باشند.'
                  : 'Overrides iOS Quick Look grey shadows. Makes blacks stay true deep charcoal and whites remain pure bright white.'}
              </p>
              <input
                type="range"
                min="0.0"
                max="1.2"
                step="0.05"
                value={emissive}
                onChange={(e) => setEmissive(Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-[#9C7A54]"
              />
              <div className="flex justify-between text-[8px] text-gray-400">
                <span>0% ({isFa ? 'سایه طبیعی محیط' : 'Natural Shading'})</span>
                <span>90% ({isFa ? 'پیش‌فرض طلایی' : 'Golden Default'})</span>
                <span>120% ({isFa ? 'حداکثر درخشندگی' : 'Max Luminosity'})</span>
              </div>
            </div>

            {/* Texture Saturation */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 relative overflow-hidden">
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-[#E8F2EC] border border-[#2F684E]/25 px-1.5 py-0.5 rounded text-[8px] font-bold text-[#2F684E]">
                <span>{isFa ? 'Bake در فایل' : 'Baked Texture'}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-300 font-semibold pt-4">
                <span>{isFa ? 'غلظت رنگ طرح (سچوریشن)' : 'Color Saturation'}</span>
                <span className="font-mono text-[#2F684E] font-bold">{params.saturation ?? 1.55}</span>
              </div>
              <input
                type="range"
                min="1.0"
                max="2.5"
                step="0.05"
                value={params.saturation ?? 1.55}
                onChange={(e) => updateParam('saturation', Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-[#2F684E]"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>1.0 (ساده)</span>
                <span>1.55 (پیش‌فرض)</span>
                <span>2.5 (شدید)</span>
              </div>
            </div>

            {/* Texture Contrast */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 relative overflow-hidden">
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-[#E8F2EC] border border-[#2F684E]/25 px-1.5 py-0.5 rounded text-[8px] font-bold text-[#2F684E]">
                <span>{isFa ? 'Bake در فایل' : 'Baked Texture'}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-300 font-semibold pt-4">
                <span>{isFa ? 'تباین و کنتراست طرح' : 'Texture Contrast'}</span>
                <span className="font-mono text-[#2F684E] font-bold">{params.contrast ?? 1.08}</span>
              </div>
              <input
                type="range"
                min="0.8"
                max="1.5"
                step="0.02"
                value={params.contrast ?? 1.08}
                onChange={(e) => updateParam('contrast', Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-[#2F684E]"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>0.8 (نرم)</span>
                <span>1.08 (پیش‌فرض)</span>
                <span>1.5 (شدید)</span>
              </div>
            </div>

            {/* Glossiness Slider */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5">
              <div className="flex justify-between text-xs text-gray-300 font-semibold">
                <span>{isFa ? 'میزان براق بودن (جلا)' : 'Glossiness / Surface Shine'}</span>
                <span className="font-mono text-[#9C7A54] font-bold">
                  {params.glossiness === 0 ? (isFa ? 'مات' : 'Matte') : params.glossiness > 0.8 ? (isFa ? 'بسیار براق' : 'High Gloss') : `${Math.round(params.glossiness * 100)}%`}
                </span>
              </div>
              <input
                type="range"
                min="0.0"
                max="1.0"
                step="0.1"
                value={params.glossiness}
                onChange={(e) => updateParam('glossiness', Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-[#9C7A54]"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>{isFa ? 'مات کامل' : 'Matte (0)'}</span>
                <span>{isFa ? 'شیشه‌ای' : 'Glossy (1)'}</span>
              </div>
            </div>

            {/* Metallic Reflection */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5">
              <div className="flex justify-between text-xs text-gray-300 font-semibold">
                <span>{isFa ? 'شدت انعکاس و متالیک' : 'Specular Reflectivity'}</span>
                <span className="font-mono text-[#9C7A54] font-bold">
                  {metallic === 0 ? (isFa ? 'بدون انعکاس' : 'No Specular') : `${Math.round(metallic * 100)}%`}
                </span>
              </div>
              <input
                type="range"
                min="0.0"
                max="0.9"
                step="0.05"
                value={metallic}
                onChange={(e) => setMetallic(Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-[#9C7A54]"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>{isFa ? 'بدون انعکاس' : 'Off'}</span>
                <span>{isFa ? 'انعکاس زیاد' : 'High'}</span>
              </div>
            </div>

            {/* Opacity Blending */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5">
              <div className="flex justify-between text-xs text-gray-300 font-semibold">
                <span>{isFa ? 'شفافیت تلفیق با واقعیت' : 'AR Opacity blending'}</span>
                <span className="font-mono text-[#9C7A54] font-bold">{Math.round(params.opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.2"
                max="1.0"
                step="0.05"
                value={params.opacity}
                onChange={(e) => updateParam('opacity', Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-[#9C7A54]"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>20%</span>
                <span>100%</span>
              </div>
            </div>

            {/* Height Offset (Ground Clearance) */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 relative overflow-hidden">
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-[#E8F2EC] border border-[#2F684E]/25 px-1.5 py-0.5 rounded text-[8px] font-bold text-[#2F684E]">
                <span>{isFa ? 'حل مشکل سایه آیفون' : 'iOS Shadow Fix'}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-300 font-semibold pt-4">
                <span>{isFa ? 'فاصله از زمین (میلی‌متر)' : 'Ground Clearance (mm)'}</span>
                <span className="font-mono text-[#2F684E] font-bold">{(heightOffset * 1000).toFixed(0)} mm</span>
              </div>
              <input
                type="range"
                min="1"
                max="50"
                step="1"
                value={heightOffset * 1000}
                onChange={(e) => setHeightOffset(Number(e.target.value) / 1000)}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-[#2F684E]"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>1 mm</span>
                <span>8 mm (پیش‌فرض)</span>
                <span>50 mm</span>
              </div>
            </div>
          </div>
        </div>

        {/* 3. SECTION: WEB DESKTOP LIGHTING ENVIRONMENT */}
        <div className="space-y-4">
          <div className={`flex items-center gap-1.5 pb-1 border-b border-dashed ${isLight ? 'border-[#E2DBD0]' : 'border-white/10'}`}>
            <Sun className="w-3.5 h-3.5 text-[#9C7A54]" />
            <span className="text-[10.5px] font-black uppercase text-gray-300">
              {isFa ? '۳. نورپردازی پیش‌نمایش وب (کامپیوتر)' : '3. Web Preview Lighting (Viewport)'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Exposure */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 relative overflow-hidden">
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-[#FAF1E2] border border-[#A66E24]/25 px-1.5 py-0.5 rounded text-[8px] font-bold text-[#A66E24]">
                <span>{isFa ? 'فقط وب' : 'Web Only'}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-300 font-semibold pt-4">
                <span>{isFa ? 'روشنایی کلی پیش‌نمایش' : 'Preview Exposure'}</span>
                <span className="font-mono text-[#9C7A54] font-bold">{arExposure}</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="2.5"
                step="0.05"
                value={arExposure}
                onChange={(e) => setArExposure(Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-[#9C7A54]"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>0.5 (تیره)</span>
                <span>1.35 (پیش‌فرض)</span>
                <span>2.5 (روشن)</span>
              </div>
            </div>

            {/* Shadow Intensity */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 relative overflow-hidden">
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-[#FAF1E2] border border-[#A66E24]/25 px-1.5 py-0.5 rounded text-[8px] font-bold text-[#A66E24]">
                <span>{isFa ? 'فقط وب' : 'Web Only'}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-300 font-semibold pt-4">
                <span>{isFa ? 'شدت سایه زیر اثر' : 'Contact Shadow Intensity'}</span>
                <span className="font-mono text-[#9C7A54] font-bold">{arShadowIntensity}</span>
              </div>
              <input
                type="range"
                min="0"
                max="2"
                step="0.1"
                value={arShadowIntensity}
                onChange={(e) => setArShadowIntensity(Number(e.target.value))}
                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-[#9C7A54]"
              />
              <div className="flex justify-between text-[8px] text-gray-500">
                <span>0 (بدون سایه)</span>
                <span>1.0 (پیش‌فرض)</span>
                <span>2.0 (شدید)</span>
              </div>
            </div>

            {/* Tone Mapping */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 relative overflow-hidden col-span-1 md:col-span-2">
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-[#FAF1E2] border border-[#A66E24]/25 px-1.5 py-0.5 rounded text-[8px] font-bold text-[#A66E24]">
                <span>{isFa ? 'فقط وب' : 'Web Only'}</span>
              </div>
              <label className="text-xs text-gray-300 font-semibold block pt-4">
                {isFa ? 'نگاشت تن رنگ (Tone Mapping):' : 'Color Tone Mapping Style:'}
              </label>
              <div className="grid grid-cols-3 gap-1 pt-1">
                {['commerce', 'neutral', 'aces', 'linear', 'none'].map((tm) => {
                  const isSelected = arToneMapping === tm;
                  return (
                    <button
                      key={tm}
                      onClick={() => setArToneMapping(tm)}
                      className={`py-1 text-[9px] font-black rounded-lg border transition cursor-pointer text-center ${
                        isSelected 
                          ? 'bg-[#2B2623] text-[#F7F4EE] border-[#2B2623]' 
                          : 'bg-white/5 text-gray-300 border-white/10 hover:border-white/20'
                      }`}
                    >
                      {tm.toUpperCase()}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Environment Image */}
            <div className="space-y-1.5 bg-white/5 p-3 rounded-xl border border-white/5 relative overflow-hidden col-span-1 md:col-span-2">
              <div className="absolute top-2 right-2 flex items-center gap-1 bg-[#FAF1E2] border border-[#A66E24]/25 px-1.5 py-0.5 rounded text-[8px] font-bold text-[#A66E24]">
                <span>{isFa ? 'فقط وب' : 'Web Only'}</span>
              </div>
              <label className="text-xs text-gray-300 font-semibold block pt-4">
                {isFa ? 'منبع نورپردازی محیطی (Environment):' : 'Lighting Environment:'}
              </label>
              <div className="grid grid-cols-2 gap-2 pt-1">
                {['neutral', 'legacy'].map((env) => {
                  const isSelected = arEnvironmentImage === env;
                  return (
                    <button
                      key={env}
                      onClick={() => setArEnvironmentImage(env)}
                      className={`py-1.5 text-[10px] font-black rounded-lg border transition cursor-pointer text-center ${
                        isSelected 
                          ? 'bg-[#2B2623] text-[#F7F4EE] border-[#2B2623]' 
                          : 'bg-white/5 text-gray-300 border-white/10 hover:border-white/20'
                      }`}
                    >
                      {env === 'neutral' ? (isFa ? 'آتلیه خنثی (Neutral)' : 'Neutral Studio') : (isFa ? 'نورپردازی قدیمی (Legacy)' : 'Legacy')}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
        {/* Bottom Reset & Close buttons */}
        <div className={`space-y-2.5 pt-4 border-t ${isLight ? 'border-[#E2DBD0]' : 'border-white/10'}`}>
          <button
            onClick={() => {
              setArExposure(1.35);
              setMetallic(defaultMetallic);
              setHeightOffset(0.008);
              setArToneMapping('commerce');
              setArShadowIntensity(1.0);
              setArEnvironmentImage('neutral');
              setParams({
                width: defaultPattern === 'single' ? 150 : 100,
                height: defaultPattern === 'single' ? 220 : 150,
                groutWidth: 0,
                groutColor: '#101012',
                rotation: 0,
                pattern: defaultPattern,
                glossiness: defaultGlossiness,
                opacity: 0.95,
                blendMode: 'normal',
                saturation: 1.55,
                contrast: 1.08,
              });
            }}
            className={`w-full h-10 rounded-xl font-extrabold text-xs transition cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 border ${isLight ? 'bg-[#EFEAE0] hover:bg-[#E2DBD0] text-[#1C1B18] border-[#D6CEC1]' : 'bg-white/10 hover:bg-white/15 text-[#F7F4EE] border-white/10'}`}
          >
            <RotateCw className="w-3.5 h-3.5 text-[#9C7A54]" />
            <span>{isFa ? 'بازنشانی تمام مقادیر به پیش‌فرض' : 'Reset All to Defaults'}</span>
          </button>

          <button
            onClick={handlePanelClose}
            className="w-full h-11 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-black text-xs transition cursor-pointer active:scale-95 flex items-center justify-center shadow-sm"
          >
            {isFa ? 'بستن منوی تنظیمات' : 'Close Settings Panel'}
          </button>
        </div>

      </div>
    </div>
  );
};
