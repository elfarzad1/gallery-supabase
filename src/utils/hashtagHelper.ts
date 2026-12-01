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
        { value: 'carpet', labelFa: 'الیاف و بافت', labelEn: 'Fiber & Weave' },
        { value: 'silk', labelFa: 'ابریشم خالص دوشس', labelEn: 'Pure Duchess Silk' },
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
      return [{ value: 'carpet', labelFa: 'بافت و متریال هنری', labelEn: 'Artistic Medium' }];
  }
}

/**
 * Generates predefined hashtags tailored to the active category (dynamic admin hashtags first)
 * and material selection.
 */
export function getPredefinedTags(
  category: ProductType,
  material: string,
  categories?: CategoryDefinition[]
): HashtagOption[] {
  const def = categories ? resolveCategoryDef(category, categories) : undefined;
  if (def && Array.isArray(def.hashtags) && def.hashtags.length > 0) {
    const seenCustom = new Set<string>();
    return def.hashtags.filter(tag => {
      const key = `${tag.en}|${tag.fa}`;
      if (seenCustom.has(key) || (!tag.en && !tag.fa)) return false;
      seenCustom.add(key);
      return true;
    });
  }

  const base = resolveBaseType(category, categories);
  const commonTags: HashtagOption[] = [
    { en: 'modern', fa: 'مدرن' },
    { en: 'classic', fa: 'کلاسیک' },
    { en: 'traditional', fa: 'سنتی' },
    { en: 'minimal', fa: 'مینیمال' },
    { en: 'luxury', fa: 'کلکسیونی' },
    { en: 'premium', fa: 'نفیس' },
    { en: 'design', fa: 'چیدمان_هنری' },
    { en: 'handcrafted', fa: 'هنر_دست' },
  ];

  let specificTags: HashtagOption[] = [];

  if (base === 'rug') {
    specificTags = [
      { en: 'handwoven', fa: 'دست‌ساز' },
      { en: 'persian_art', fa: 'هنر_ایرانی' },
      { en: 'floor_art', fa: 'هنر_کف' },
      { en: 'handmade_art', fa: 'اثر_دست‌ساز' },
      { en: 'original_art', fa: 'اثر_اصیل' },
      { en: 'antique_look', fa: 'الهام_تاریخی' },
      { en: 'oriental_decor', fa: 'هنر_شرقی' },
      { en: 'collectible_art', fa: 'اثر_کلکسیونی' },
    ];
    if (material === 'silk') {
      specificTags.push(
        { en: 'pure_silk', fa: 'ابریشم_طبیعی' },
        { en: 'silk_art', fa: 'اثر_ابریشمی' },
        { en: 'high_detail', fa: 'جزئیات_ظریف' },
        { en: 'museum_grade', fa: 'سطح_موزه‌ای' },
        { en: 'collector_edition', fa: 'نسخه_کلکسیونی' }
      );
    } else {
      specificTags.push(
        { en: 'wool_art', fa: 'بافت_پشمی' },
        { en: 'tribal_pattern', fa: 'نقش_بومی' },
        { en: 'authentic_weaving', fa: 'بافت_اصیل' }
      );
    }
  } else if (base === 'table-rug') {
    specificTags = [
      { en: 'artwork', fa: 'اثر_هنری' },
      { en: 'wall_art', fa: 'هنر_دیواری' },
      { en: 'gallery_frame', fa: 'قاب_گالری' },
      { en: 'miniature_art', fa: 'نگارگری' },
      { en: 'persian_miniature', fa: 'نگارگری_ایرانی' },
      { en: 'masterpiece', fa: 'شاهکار_گالری' },
      { en: 'scenery_art', fa: 'طرح_منظره' },
    ];
    if (material === 'silk') {
      specificTags.push(
        { en: 'silk_wall_art', fa: 'اثر_دیواری_ابریشمی' },
        { en: 'shimmering_threads', fa: 'تاروپود_درخشان' },
        { en: 'museum_quality', fa: 'کیفیت_موزه‌ای' }
      );
    } else {
      specificTags.push(
        { en: 'canvas_wall_art', fa: 'تابلوی_هنری' },
        { en: 'traditional_frame', fa: 'قاب_سنتی' }
      );
    }
  } else if (base === 'sculpture') {
    specificTags = [
      { en: 'sculpture', fa: 'مجسمه' },
      { en: '3d_art', fa: 'آثار_حجمی' },
      { en: 'ar_sculpture', fa: 'واقعیت_افزوده' },
      { en: 'contemporary_sculpture', fa: 'تندیس_معاصر' },
      { en: 'collectible_sculpture', fa: 'مجسمه_کلکسیونی' },
    ];
    if (material === 'bronze') {
      specificTags.push(
        { en: 'bronze_sculpture', fa: 'مجسمه_برنزی' },
        { en: 'patina_finish', fa: 'پتینه_برنز' }
      );
    } else if (material === 'stone') {
      specificTags.push(
        { en: 'stone_carving', fa: 'سنگ_تراشیده' },
        { en: 'travertine_art', fa: 'سنگ_طبیعی' }
      );
    }
  }

  const combined = [...commonTags, ...specificTags];
  const seen = new Set<string>();
  return combined.filter(item => {
    if (seen.has(item.en)) return false;
    seen.add(item.en);
    return true;
  });
}
