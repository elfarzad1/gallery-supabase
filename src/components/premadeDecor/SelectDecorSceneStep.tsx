/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion } from 'motion/react';
import { 
  ArrowRight, 
  ArrowLeft, 
  Sparkles, 
  Layout, 
  Layers, 
  Eye, 
  Palette,
  CheckCircle2
} from 'lucide-react';
import { Language } from '../../types';
import { PREMADE_DECOR_SCENES, PremadeDecorScene } from '../../data/premadeDecorScenes';

interface SelectDecorSceneStepProps {
  onBack: () => void;
  onSelectScene: (scene: PremadeDecorScene) => void;
  language: Language;
  theme: 'light' | 'dark';
  selectedRugsCount: number;
}

export default function SelectDecorSceneStep({
  onBack,
  onSelectScene,
  language,
  theme,
  selectedRugsCount
}: SelectDecorSceneStepProps) {
  const isFa = language === 'fa';
  const isLight = theme === 'light';

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className={`min-h-[100dvh] ${isLight ? 'bg-[#F7F4EE] text-[#1C1B18]' : 'bg-[#141210] text-[#F7F4EE]'} p-4 md:p-8 transition-colors`}>
      {/* Header */}
      <div className="max-w-6xl mx-auto mb-8">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <button
            onClick={onBack}
            className={`min-h-11 flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
              isLight ? 'bg-white hover:bg-[#EFEAE0] text-[#1C1B18] shadow-sm border border-[#E2DBD0]' : 'bg-[#181614] hover:bg-[#2B2623] text-[#EAE4DB] border border-white/10'
            }`}
          >
            {isFa ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
            <span>{isFa ? 'بازگشت به تغییر لیست آثار' : 'Back to Artwork Selection'}</span>
          </button>

          <div className={`px-3.5 py-1.5 rounded-full border text-xs font-semibold flex items-center gap-2 ${
            isLight ? 'bg-[#EFE5D8] border-[#9C7A54]/30 text-[#7D5F3E]' : 'bg-[#C4A47C]/15 border-[#C4A47C]/30 text-[#C4A47C]'
          }`}>
            <Sparkles className="w-3.5 h-3.5 text-[#9C7A54]" />
            <span>{isFa ? 'گام دوم: انتخاب تالار و فضای نمایش' : 'Step 2: Select Decor Room Scene'}</span>
          </div>
        </div>

        <div className="text-center max-w-2xl mx-auto">
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight mb-3">
            {isFa ? 'انتخاب فضای معماری برای چیدمان اثر' : 'Choose a Curated Room Scene'}
          </h1>
          <p className={`text-sm md:text-base ${isLight ? 'text-[#6E675F]' : 'text-[#B5AEA4]'}`}>
            {isFa 
              ? 'یکی از فضاهای معماری زیر را برگزینید تا ترکیب بافت مبلمان و فرش انتخابی شما در نور و پرسپکتیو واقعی بررسی شود.'
              : 'Select a premade room scene below. You can instantly switch sofa fabrics and artwork textures in the studio.'}
          </p>
        </div>
      </div>

      {/* Room Scenes Grid */}
      <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
        {PREMADE_DECOR_SCENES.map((scene) => {
          return (
            <motion.div
              key={scene.id}
              whileHover={{ scale: 1.015 }}
              whileTap={{ scale: 0.985 }}
              onClick={() => onSelectScene(scene)}
              onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelectScene(scene); } }}
              role="button"
              tabIndex={0}
              className={`rounded-3xl border overflow-hidden cursor-pointer transition-all shadow-lg group ${
                isLight 
                  ? 'bg-white border-[#E2DBD0] hover:border-[#9C7A54] hover:shadow-xl' 
                  : 'bg-[#181614] border-white/10 hover:border-[#C4A47C] hover:shadow-xl'
              }`}
            >
              {/* Room Image Banner */}
              <div className={`aspect-[16/9] relative overflow-hidden ${isLight ? 'bg-[#EFEAE0]' : 'bg-[#2B2623]'}`}>
                <img
                  src={scene.thumbnailUrl}
                  alt={isFa ? scene.titleFa : scene.titleEn}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                />

                <div className="absolute inset-0 bg-gradient-to-t from-[#141210]/80 via-transparent to-transparent opacity-80 group-hover:opacity-60 transition-opacity" />

                {/* Badge Top */}
                <div className="absolute top-4 right-4 bg-[#141210]/80 backdrop-blur-md border border-white/20 text-[#F7F4EE] text-xs px-3 py-1.5 rounded-full font-medium flex items-center gap-2">
                  <Layout className="w-3.5 h-3.5 text-[#C4A47C]" />
                  <span>{isFa ? `ابعاد اثر: ${scene.baseWidthMeters} × ${scene.baseHeightMeters} متر` : `${scene.baseWidthMeters}m × ${scene.baseHeightMeters}m Rug Zone`}</span>
                </div>

                {/* Fabrics Color Circles Preview */}
                <div className="absolute bottom-4 right-4 flex items-center gap-1.5 bg-[#141210]/65 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10">
                  <Palette className="w-3.5 h-3.5 text-[#C4A47C] ml-1" />
                  <span className="text-[11px] text-[#F7F4EE]/90 font-medium ml-1">
                    {isFa ? `${scene.sofaFabrics.length} طیف مبلمان` : `${scene.sofaFabrics.length} Fabrics`}
                  </span>
                  {scene.sofaFabrics.slice(0, 5).map((f) => (
                    <span
                      key={f.id}
                      className="w-3.5 h-3.5 rounded-full border border-white/40 shadow-sm"
                      style={{ backgroundColor: f.colorHex }}
                    />
                  ))}
                </div>
              </div>

              {/* Card Footer Info */}
              <div className="p-6">
                <h3 className={`text-lg font-bold mb-2 transition-colors ${isLight ? 'text-[#1C1B18] group-hover:text-[#9C7A54]' : 'text-[#F7F4EE] group-hover:text-[#C4A47C]'}`}>
                  {isFa ? scene.titleFa : scene.titleEn}
                </h3>
                <p className={`text-xs md:text-sm leading-relaxed mb-4 ${isLight ? 'text-[#6E675F]' : 'text-[#B5AEA4]'}`}>
                  {isFa ? scene.descriptionFa : scene.descriptionEn}
                </p>

                <div className={`flex items-center justify-between pt-4 border-t ${isLight ? 'border-[#E2DBD0]' : 'border-white/10'}`}>
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#2F684E]">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isFa ? 'آماده چیدمان در آتلیه' : 'Ready for Studio'}</span>
                  </div>

                  <span className="min-h-11 px-5 py-2 rounded-xl bg-[#2B2623] text-[#F7F4EE] font-bold text-xs flex items-center gap-2 group-hover:bg-[#171412] transition-colors">
                    <span>{isFa ? 'ورود به فضا' : 'Enter Studio'}</span>
                    {isFa ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                  </span>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
