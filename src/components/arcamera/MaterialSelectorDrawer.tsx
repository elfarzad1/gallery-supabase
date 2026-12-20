/**
 * Material Selector Drawer / Grid
 * Provides selection of available materials, upload custom pattern, favoriting, and trash actions.
 */

import React from 'react';
import { FlooringMaterial, Category } from '../../types';
import { Layers, Plus, Check, Heart, Trash2 } from 'lucide-react';

export interface MaterialSelectorDrawerProps {
  isFa: boolean;
  isLight: boolean;
  isAdmin: boolean;
  category: Category;
  allMaterials: FlooringMaterial[];
  selectedMaterial: FlooringMaterial;
  favorites: string[];
  fileInputRef: React.RefObject<HTMLInputElement>;
  onSelectMaterial: (material: FlooringMaterial) => void;
  onToggleFavorite: (id: string, e: React.MouseEvent) => void;
  onDeleteCustomMaterial: (id: string, e: React.MouseEvent) => void;
}

export const MaterialSelectorDrawer: React.FC<MaterialSelectorDrawerProps> = ({
  isFa,
  isLight,
  isAdmin,
  category,
  allMaterials,
  selectedMaterial,
  favorites,
  fileInputRef,
  onSelectMaterial,
  onToggleFavorite,
  onDeleteCustomMaterial,
}) => {
  if (!isAdmin) return null;

  return (
    <div className="space-y-2.5">
      <div className={`flex items-center justify-between text-xs font-bold ${isLight ? 'text-[#6E675F]' : 'text-[#B5AEA4]'}`}>
        <span className="flex items-center gap-1.5">
          <Layers className="w-4 h-4 text-[#9C7A54]" />
          {isFa ? (
            category === 'rug' ? 'انتخاب اثر دکوراتیو کف یا افزودن اثر:' :
            category === 'table-rug' ? 'انتخاب تابلو یا اثر هنری سفارشی:' :
            category === 'sculpture' ? 'انتخاب مجسمه سه‌بعدی:' :
            'انتخاب اثر کف یا افزودن نمونه:'
          ) : (
            category === 'rug' ? 'Select Rug or Upload Custom Artwork:' :
            category === 'table-rug' ? 'Select Wall Art or Upload Custom Artwork:' :
            category === 'sculpture' ? 'Select 3D Sculpture:' :
            'Select Floor Art or Upload Custom Pattern:'
          )}
        </span>
        <span className={`text-[10px] px-2 py-0.5 rounded-full ${isLight ? 'bg-[#EFEAE0] text-[#6E675F]' : 'bg-white/5 text-[#B5AEA4]'}`}>
          {isFa ? `${allMaterials.length} اثر موجود` : `${allMaterials.length} options`}
        </span>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-none snap-x">
        {/* "+" Add Custom Pattern Upload Card */}
        <button
          onClick={() => fileInputRef.current?.click()}
          className={`flex flex-col items-center justify-center p-3 w-20 h-22 rounded-2xl border-2 border-dashed transition-all duration-300 cursor-pointer shrink-0 snap-start space-y-2 group ${
            isLight 
              ? 'border-[#9C7A54]/35 hover:border-[#9C7A54] bg-[#EFE5D8]/50 hover:bg-[#EFE5D8] text-[#7D5F3E]' 
              : 'border-[#C4A47C]/35 hover:border-[#C4A47C] bg-[#C4A47C]/10 hover:bg-[#C4A47C]/15 text-[#C4A47C]'
          }`}
          title={isFa ? 'بارگذاری تصویر اثر از دستگاه یا دوربین (حداکثر ۵.۵ مگابایت با حفظ کیفیت کامل)' : 'Upload artwork photo from device or camera (max 5.5 MB, full quality preserved)'}
        >
          <div className={`w-8 h-8 rounded-full flex items-center justify-center group-hover:scale-110 transition-transform ${
            isLight ? 'bg-[#EFE5D8] text-[#7D5F3E]' : 'bg-[#C4A47C]/15 text-[#C4A47C]'
          }`}>
            <Plus className="w-4.5 h-4.5" />
          </div>
          <span className={`block text-[8.5px] font-black text-center leading-tight ${
            isLight ? 'text-[#7D5F3E]' : 'text-[#C4A47C]'
          }`}>
            {isFa ? 'افزودن اثر' : 'Add Artwork'}
          </span>
        </button>

        {/* Custom & Default Material List */}
        {allMaterials.map((mat, mIdx) => {
          const isSelected = selectedMaterial.id === mat.id;
          return (
            <div
              key={`${mat.id}-${mIdx}`}
              onClick={() => onSelectMaterial(mat)}
              className={`flex flex-col items-center justify-between p-2 w-20 h-22 rounded-2xl border transition-all duration-300 relative cursor-pointer shrink-0 snap-start ${
                isSelected
                  ? isLight 
                    ? 'bg-[#EFE5D8] border-[#9C7A54] shadow-sm scale-[1.02]'
                    : 'bg-[#C4A47C]/15 border-[#C4A47C] shadow-sm scale-[1.02]'
                  : isLight 
                    ? 'bg-[#FAF8F4] border-[#E2DBD0] hover:border-[#D6CEC1]' 
                    : 'bg-white/5 border-white/10 hover:border-white/20'
              }`}
            >
              <div 
                className="w-8.5 h-8.5 rounded-xl shadow-inner transition-transform duration-300 overflow-hidden flex items-center justify-center border border-black/5" 
                style={{ background: mat.thumbnailGradient || mat.baseColor }} 
              >
                {(mat.customTextureUrl || mat.imageUrl) ? (
                  <img 
                    src={mat.customTextureUrl || mat.imageUrl} 
                    alt={mat.nameEn} 
                    className="w-full h-full object-cover" 
                    referrerPolicy="no-referrer"
                  />
                ) : null}
              </div>
              <div className="text-center w-full">
                <span className={`block text-[8.5px] font-extrabold truncate ${
                  isSelected 
                    ? isLight ? 'text-[#7D5F3E]' : 'text-[#C4A47C]' 
                    : isLight ? 'text-[#1C1B18]' : 'text-[#EAE4DB]'
                }`}>
                  {isFa ? mat.nameFa : mat.nameEn}
                </span>
                <span className={`block text-[7px] truncate leading-none mt-0.5 ${
                  isLight ? 'text-[#8A8177]' : 'text-[#8A8177]'
                }`}>
                  {isFa ? mat.nameEn : mat.nameFa}
                </span>
              </div>
              
              {isSelected && (
                <div className="absolute top-1 right-1 w-3.5 h-3.5 bg-[#9C7A54] text-[#F7F4EE] rounded-full flex items-center justify-center shadow-md">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </div>
              )}

              {/* Favorite Button */}
              {!mat.id.startsWith('custom_') && (
                <button
                  onClick={(e) => onToggleFavorite(mat.id, e)}
                  className="absolute top-1 left-1 p-1 rounded-full bg-black/45 hover:bg-black/75 transition-all z-10"
                  title={isFa ? 'افزودن به آثار منتخب' : 'Add to Favorites'}
                >
                  <Heart className={`w-2.5 h-2.5 ${favorites.includes(mat.id) ? 'fill-[#9E3333] text-[#9E3333]' : 'text-[#D6CEC1]'}`} />
                </button>
              )}

              {/* Delete Custom Material Button */}
              {mat.id.startsWith('custom_') && (
                <button
                  onClick={(e) => onDeleteCustomMaterial(mat.id, e)}
                  className="absolute top-1 left-1 w-4.5 h-4.5 bg-[#9E3333]/85 hover:bg-[#9E3333] text-white rounded-full flex items-center justify-center transition-all opacity-100 md:opacity-0 md:group-hover:opacity-100 active:scale-90"
                  title={isFa ? 'حذف اثر' : 'Delete artwork'}
                >
                  <Trash2 className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
