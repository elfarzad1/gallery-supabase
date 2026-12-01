import { CategoryDefinition, ProductType } from '../types/database';
import { resolveBaseType, resolveCategoryDef } from './productCategories';

/**
 * Automatically generates a professional set of tags and hashtags based on product meta properties.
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

  // Base normalization
  const cleanFa = titleFa.trim();
  const cleanEn = titleEn.toLowerCase().trim();

  if (categoryDef && categoryDef.slug !== baseCategory) {
    tags.add(categoryDef.slug);
    if (categoryDef.nameFa) tags.add(categoryDef.nameFa.replace(/\s+/g, '_'));
  }

  // Add category tags based on core AR engine baseType
  if (baseCategory === 'rug') {
    tags.add('هنر_کف');
    tags.add('اثر_هنری');
    tags.add('floor_art');
    tags.add('artwork');
  } else if (baseCategory === 'table-rug') {
    tags.add('هنر_دیواری');
    tags.add('تابلوی_هنری');
    tags.add('wall_art');
    tags.add('framed_artwork');
  } else if (baseCategory === 'sculpture') {
    tags.add('مجسمه');
    tags.add('آثار_حجمی');
    tags.add('sculpture');
    tags.add('3d_art');
  }

  // Material tags
  if (material) {
    const matLow = material.toLowerCase();
    tags.add(matLow);
    if (matLow.includes('silk') || matLow.includes('ابریشم')) {
      tags.add('ابریشم');
      tags.add('silk');
      tags.add('لوکس');
      tags.add('luxury');
    }
    if (matLow.includes('wool') || matLow.includes('پشم')) {
      tags.add('پشم');
      tags.add('wool');
      tags.add('طبیعی');
    }
    if (matLow.includes('bronze') || matLow.includes('برنز')) {
      tags.add('برنز');
      tags.add('bronze');
      tags.add('فلز');
    }
    if (matLow.includes('ceramic') || matLow.includes('سرامیک') || matLow.includes('سفال')) {
      tags.add('سرامیک');
      tags.add('ceramic');
    }
    if (matLow.includes('stone') || matLow.includes('سنگ')) {
      tags.add('سنگ');
      tags.add('stone');
      tags.add('معدنی');
    }
    if (matLow.includes('wood') || matLow.includes('چوب')) {
      tags.add('چوب');
      tags.add('wood');
    }
  }

  // Color tags
  if (color) {
    const colLow = color.toLowerCase();
    tags.add(colLow);
    if (colLow === 'red' || colLow === 'سرخ' || colLow === 'قرمز') {
      tags.add('سرخ');
      tags.add('red');
      tags.add('گرم');
    }
    if (colLow === 'blue' || colLow === 'لاجوردی' || colLow === 'آبی') {
      tags.add('لاجوردی');
      tags.add('blue');
      tags.add('آرامش');
    }
    if (colLow === 'cream' || colLow === 'کرم') {
      tags.add('کرم');
      tags.add('cream');
      tags.add('کلاسیک');
    }
    if (colLow === 'gray' || colLow === 'خاکستری' || colLow === 'نقره') {
      tags.add('خاکستری');
      tags.add('gray');
      tags.add('مدرن');
    }
  }

  // Text keyword parsing
  if (cleanFa.includes('دستبافت') || cleanFa.includes('دستباف')) {
    tags.add('دستبافت');
    tags.add('premium');
  }
  if (cleanFa.includes('سلطنتی') || cleanEn.includes('royal') || cleanEn.includes('imperial')) {
    tags.add('سلطنتی');
    tags.add('royal');
    tags.add('luxury');
  }
  if (cleanFa.includes('مدرن') || cleanEn.includes('modern')) {
    tags.add('مدرن');
    tags.add('modern');
  }
  if (cleanFa.includes('عشایری') || cleanEn.includes('tribal')) {
    tags.add('عشایری');
    tags.add('tribal');
    tags.add('سنتی');
  }

  return Array.from(tags);
}
