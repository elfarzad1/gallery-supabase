import { CategoryDefinition, ProductType } from '../types/database';
import { resolveBaseType, resolveCategoryDef } from './productCategories';
import { normalizeHexToCanonicalColor } from './colorPalette';

/**
 * Automatically generates artistic hashtags (category, medium/tool, normalized color, keywords)
 * based on artwork metadata.
 */
export function generateAutoTags(
  titleFa: string,
  titleEn: string,
  category: ProductType,
  color: string,
  material: string,
  categories?: CategoryDefinition[]
): string[] {
  const tags = new Set<string>();
  const baseCategory = resolveBaseType(category, categories);
  const categoryDef = categories ? resolveCategoryDef(category, categories) : undefined;

  const cleanFa = titleFa.trim();
  const cleanEn = titleEn.toLowerCase().trim();

  if (categoryDef && categoryDef.slug !== baseCategory && categoryDef.nameFa) {
    tags.add(categoryDef.nameFa.replace(/\s+/g, '_'));
  }

  if (baseCategory === 'rug') {
    tags.add('هنر_کف');
  } else if (baseCategory === 'table-rug') {
    tags.add('هنر_دیواری');
  } else if (baseCategory === 'sculpture') {
    tags.add('مجسمه');
    tags.add('آثار_حجمی');
  }

  if (material) {
    const matLow = material.toLowerCase();
    if (matLow.includes('canvas') || matLow.includes('بوم')) {
      tags.add('بوم');
      tags.add('رنگ_روغن');
    } else if (matLow.includes('silk') || matLow.includes('ابریشم')) {
      tags.add('ظرافت_ابریشم');
    } else if (matLow.includes('bronze') || matLow.includes('برنز')) {
      tags.add('ریخته‌گری_برنز');
    } else if (matLow.includes('stone') || matLow.includes('سنگ')) {
      tags.add('تراش_سنگ');
    } else if (matLow.includes('ceramic') || matLow.includes('سرامیک')) {
      tags.add('سرامیک_هنری');
    } else if (matLow.includes('wood') || matLow.includes('چوب')) {
      tags.add('چوب_دست‌تراش');
    }
  }

  // Normalize color into the 14 canonical palette tags when valid hex
  const canonicalColor = normalizeHexToCanonicalColor(color);
  if (canonicalColor) {
    tags.add(canonicalColor.tagFa);
  }

  if (cleanFa.includes('امپرسیونیسم') || cleanEn.includes('impression')) {
    tags.add('امپرسیونیسم');
  }
  if (cleanFa.includes('رئال') || cleanEn.includes('realism')) {
    tags.add('رئالیسم');
  }
  if (cleanFa.includes('انتزاع') || cleanEn.includes('abstract')) {
    tags.add('انتزاعی');
  }
  if (cleanFa.includes('پرتره') || cleanEn.includes('portrait')) {
    tags.add('پرتره');
  }

  return Array.from(tags);
}
