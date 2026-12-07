import { CategoryDefinition, ProductType } from '../types/database';
import { resolveBaseType, resolveCategoryDef } from './productCategories';

export interface MaterialOption {
  value: string;
  labelFa: string;
  labelEn: string;
}

export interface HashtagOption {
  en: string;
  fa: string;
}

export interface CuratedHashtagGroups {
  movements: HashtagOption[];
  tools: HashtagOption[];
  categorySpecific: HashtagOption[];
}

/**
 * Curated artistic movements & schools (مکاتب هنری)
 */
export const ART_MOVEMENT_HASHTAGS: HashtagOption[] = [
  { fa: 'رئالیسم', en: 'Realism' },
  { fa: 'امپرسیونیسم', en: 'Impressionism' },
  { fa: 'پست_امپرسیونیسم', en: 'PostImpressionism' },
  { fa: 'اکسپرسیونیسم', en: 'Expressionism' },
  { fa: 'کوبیسم', en: 'Cubism' },
  { fa: 'سوررئالیسم', en: 'Surrealism' },
  { fa: 'انتزاعی', en: 'Abstract' },
  { fa: 'باروک', en: 'Baroque' },
  { fa: 'رنسانس', en: 'Renaissance' },
  { fa: 'نگارگری_ایرانی', en: 'PersianMiniature' },
  { fa: 'هنر_معاصر', en: 'ContemporaryArt' },
  { fa: 'مینیمالیسم', en: 'Minimalism' },
  { fa: 'تومپ_لوی', en: 'TrompeLOeil' },
];

/**
 * Curated artistic mediums, tools & execution techniques (ابزار و متریال خلق اثر)
 */
export const ART_TOOL_HASHTAGS: HashtagOption[] = [
  { fa: 'رنگ_روغن', en: 'OilPaint' },
  { fa: 'اکریلیک', en: 'Acrylic' },
  { fa: 'آبرنگ', en: 'Watercolor' },
  { fa: 'گواش', en: 'Gouache' },
  { fa: 'پاستل', en: 'Pastel' },
  { fa: 'مدادرنگی', en: 'ColoredPencil' },
  { fa: 'ذغال', en: 'Charcoal' },
  { fa: 'مرکب', en: 'Ink' },
  { fa: 'کاردک', en: 'PaletteKnife' },
  { fa: 'قلم‌مو', en: 'Brushwork' },
  { fa: 'تکنیک_ترکیبی', en: 'MixedMedia' },
  { fa: 'کلاژ', en: 'Collage' },
  { fa: 'چاپ_دستی', en: 'Printmaking' },
  { fa: 'هنر_دیجیتال', en: 'DigitalArt' },
  { fa: 'تراش_سنگ', en: 'StoneCarving' },
  { fa: 'ریخته‌گری_برنز', en: 'BronzeCasting' },
  { fa: 'بوم', en: 'Canvas' },
];

/**
 * Returns compatible material options based on the selected product category.
 * Uses dynamic admin-configured category materials when defined, falling back to base engine defaults.
 */
export function getMaterialsForCategory(
  category: ProductType,
  categories?: CategoryDefinition[]
): MaterialOption[] {
  const def = categories ? resolveCategoryDef(category, categories) : undefined;
  if (def && Array.isArray(def.materialsConfig) && def.materialsConfig.length > 0) {
    return def.materialsConfig;
  }

  const base = resolveBaseType(category, categories);
  switch (base) {
    case 'rug':
      return [
        { value: 'carpet', labelFa: 'الیاف و بافت', labelEn: 'Fiber & Weave' },
        { value: 'silk', labelFa: 'ابریشم خالص دوشس', labelEn: 'Pure Duchess Silk' },
      ];
    case 'table-rug':
      return [
        { value: 'canvas', labelFa: 'بوم و رنگ روغن / اکریلیک', labelEn: 'Canvas & Paint' },
        { value: 'silk', labelFa: 'ابریشم و تاروپود هنری', labelEn: 'Silk & Fine Thread' },
        { value: 'carpet', labelFa: 'الیاف طبیعی و ابریشم', labelEn: 'Natural Fiber & Silk' },
      ];
    case 'sculpture':
      return [
        { value: 'bronze', labelFa: 'برنز', labelEn: 'Bronze' },
        { value: 'stone', labelFa: 'سنگ طبیعی و تراورتن', labelEn: 'Natural Stone & Travertine' },
        { value: 'ceramic', labelFa: 'سرامیک و سفال هنری', labelEn: 'Art Ceramic' },
        { value: 'wood', labelFa: 'چوب دست‌تراش', labelEn: 'Carved Wood' },
        { value: 'mixed-media', labelFa: 'میکسدمدیا و فلز', labelEn: 'Mixed Media & Metal' },
      ];
    default:
      return [{ value: 'canvas', labelFa: 'بوم و متریال هنری', labelEn: 'Artistic Medium' }];
  }
}

/**
 * Groups default curated hashtags cleanly into Art Movements, Creation Tools/Mediums,
 * and category-specific tags (prioritizing Admin category tags when customized).
 */
export function getCuratedHashtagGroups(
  category: ProductType,
  material: string,
  categories?: CategoryDefinition[]
): CuratedHashtagGroups {
  const base = resolveBaseType(category, categories);
  const def = categories ? resolveCategoryDef(category, categories) : undefined;

  const toolSubset =
    base === 'sculpture'
      ? ART_TOOL_HASHTAGS.filter((t) =>
          ['BronzeCasting', 'StoneCarving', 'MixedMedia', 'Collage', 'PaletteKnife'].includes(t.en)
        )
      : base === 'rug'
      ? ART_TOOL_HASHTAGS.filter((t) =>
          ['Pastel', 'Acrylic', 'MixedMedia', 'Charcoal', 'Brushwork'].includes(t.en)
        )
      : ART_TOOL_HASHTAGS.filter(
          (t) => !['BronzeCasting', 'StoneCarving'].includes(t.en)
        );

  const categorySpecific: HashtagOption[] = [];
  if (def && Array.isArray(def.hashtags) && def.hashtags.length > 0) {
    categorySpecific.push(...def.hashtags);
  } else if (base === 'sculpture') {
    categorySpecific.push(
      { fa: 'مجسمه', en: 'sculpture' },
      { fa: 'آثار_حجمی', en: '3d_art' },
      { fa: 'تندیس_معاصر', en: 'ContemporarySculpture' }
    );
  } else if (base === 'rug') {
    categorySpecific.push(
      { fa: 'هنر_کف', en: 'FloorArt' },
      { fa: 'هنر_خیابانی', en: 'StreetArt' },
      { fa: 'اثر_دست‌ساز', en: 'HandmadeArt' }
    );
  } else {
    categorySpecific.push(
      { fa: 'هنر_دیواری', en: 'WallArt' },
      { fa: 'تابلوی_نقاشی', en: 'Painting' },
      { fa: 'پرتره', en: 'Portrait' },
      { fa: 'طرح_منظره', en: 'Landscape' }
    );
  }

  if (material === 'bronze') {
    categorySpecific.push({ fa: 'پتینه_برنز', en: 'BronzePatina' });
  } else if (material === 'silk') {
    categorySpecific.push({ fa: 'ظرافت_ابریشم', en: 'SilkDetail' });
  }

  const dedup = (items: HashtagOption[]) => {
    const seen = new Set<string>();
    return items.filter((item) => {
      const key = (item.fa || item.en).toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  return {
    movements: ART_MOVEMENT_HASHTAGS,
    tools: toolSubset,
    categorySpecific: dedup(categorySpecific),
  };
}

/**
 * Returns flattened predefined hashtags combining category-specific tags, art movements,
 * and artistic tools/mediums (no duplicate labels).
 */
export function getPredefinedTags(
  category: ProductType,
  material: string,
  categories?: CategoryDefinition[]
): HashtagOption[] {
  const groups = getCuratedHashtagGroups(category, material, categories);
  const combined = [...groups.movements, ...groups.tools, ...groups.categorySpecific];
  const seen = new Set<string>();
  return combined.filter((item) => {
    const key = `${item.fa}|${item.en}`.toLowerCase();
    if (seen.has(key) || (!item.en && !item.fa)) return false;
    seen.add(key);
    return true;
  });
}
