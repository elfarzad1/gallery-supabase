import React from 'react';
import { Palette, Sparkles } from 'lucide-react';
import { CuratedHashtagGroups, HashtagOption } from '../../utils/hashtagHelper';
import { DetectedColorSwatch } from '../../utils/colorPalette';

interface CuratedHashtagGroupsPickerProps {
  isFa: boolean;
  groups: CuratedHashtagGroups;
  selectedTags: string[];
  onToggleTag: (tagLabel: string) => void;
  detectedColors?: DetectedColorSwatch[];
  disabled?: boolean;
  theme?: 'light' | 'dark';
  compact?: boolean;
}

export const CuratedHashtagGroupsPicker: React.FC<CuratedHashtagGroupsPickerProps> = ({
  isFa,
  groups,
  selectedTags,
  onToggleTag,
  detectedColors,
  disabled = false,
  theme = 'light',
  compact = false,
}) => {
  const resolveLabel = (tag: HashtagOption) =>
    (isFa ? tag.fa?.trim() || tag.en?.trim() : tag.en?.trim() || tag.fa?.trim()) || '';

  const isSelected = (label: string) =>
    selectedTags.some((t) => t.trim().toLowerCase() === label.toLowerCase());

  const isDark = theme === 'dark';

  const sections: Array<{ key: string; title: string; items: HashtagOption[] }> = [
    {
      key: 'movements',
      title: isFa ? 'مکاتب هنری' : 'Art Movements',
      items: groups.movements,
    },
    {
      key: 'tools',
      title: isFa ? 'ابزار و متریال خلق اثر' : 'Creation Tools & Mediums',
      items: groups.tools,
    },
    {
      key: 'category',
      title: isFa ? 'موضوع و دسته‌بندی' : 'Subject & Category',
      items: groups.categorySpecific,
    },
  ].filter((sec) => sec.items.length > 0);

  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      {detectedColors && detectedColors.length > 0 && (
        <div
          className={`flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 ${
            isDark
              ? 'border-[#9C7A54]/35 bg-[#181614]'
              : 'border-[#9C7A54]/30 bg-white'
          }`}
        >
          <span
            className={`text-[11px] font-bold flex items-center gap-1.5 ${
              isDark ? 'text-[#C4A47C]' : 'text-[#7D5F3E]'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>
              {isFa ? '۲ رنگ غالب نرمال‌شده (۱۴ رنگ مرجع):' : '2 Normalized Dominant Colors (14-Palette):'}
            </span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {detectedColors.map((swatch) => {
              const tagName = isFa ? swatch.tagFa : swatch.tagEn;
              const active = isSelected(tagName);
              return (
                <button
                  key={swatch.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onToggleTag(tagName)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                    active
                      ? isDark
                        ? 'border-[#9C7A54] bg-[#9C7A54] text-[#F7F4EE]'
                        : 'border-[#2B2623] bg-[#2B2623] text-white'
                      : isDark
                      ? 'border-[#2E2924] bg-[#141210] text-[#D6CEC1]'
                      : 'border-[#E2DBD0] bg-[#F7F4EE] text-[#4E4841]'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-sm border border-black/20 shrink-0"
                    style={{ backgroundColor: swatch.hex }}
                  />
                  <span>#{tagName}</span>
                  <span className="opacity-70 text-[10px] tabular-nums">({swatch.sharePct}٪)</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {sections.map((section) => (
        <div key={section.key} className="space-y-1.5">
          <div
            className={`text-[11px] font-bold flex items-center gap-1 ${
              isDark ? 'text-[#C4A47C]' : 'text-[#5D564F]'
            }`}
          >
            <Sparkles className="w-3 h-3 opacity-80" />
            <span>{section.title}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {section.items.map((tag, idx) => {
              const label = resolveLabel(tag);
              if (!label) return null;
              const active = isSelected(label);
              return (
                <button
                  key={`${section.key}-${tag.en}-${tag.fa}-${idx}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => onToggleTag(label)}
                  className={`${
                    compact ? 'px-2 py-0.5 text-[10px] rounded-md' : 'px-2.5 py-1 text-xs rounded-lg'
                  } font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                    active
                      ? isDark
                        ? 'bg-[#9C7A54] text-[#F7F4EE] border-[#9C7A54]'
                        : 'bg-[#2B2623] text-white border-[#2B2623]'
                      : isDark
                      ? 'bg-[#141210] text-[#D6CEC1] border-[#2E2924] hover:border-[#C4A47C]/60'
                      : 'bg-white text-[#6E675F] border-[#E2DBD0] hover:text-[#1C1B18]'
                  }`}
                >
                  #{label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};
