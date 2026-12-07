/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type MaterialType = 'marble' | 'wood' | 'stone' | 'concrete' | 'clay' | 'granite' | 'carpet' | 'painting' | 'custom';

export interface FlooringMaterial {
  id: string;
  nameFa: string;
  nameEn: string;
  titleFa?: string;
  category?: string;
  type: MaterialType;
  descriptionFa: string;
  descriptionEn: string;
  baseColor: string;
  accentColor: string;
  thumbnailGradient: string;
  customTextureUrl?: string; // Base64 data URL for custom uploaded texture
  imageUrl?: string; // High-resolution image URL for presets (e.g., rugs/paintings)
  glbFileUrl?: string | null;
  glbFileSizeBytes?: number | null;
  width?: number; // Physical width in cm
  height?: number; // Physical height in cm
}

export interface TileParams {
  width: number; // in cm (e.g., 60)
  height: number; // in cm (e.g., 60)
  groutWidth: number; // in mm (e.g., 4)
  groutColor: string;
  rotation: number; // in degrees (e.g., 0, 45)
  pattern: 'grid' | 'herringbone' | 'staggered' | 'basketweave' | 'random' | 'single';
  isRandomRotation?: boolean; // چرخش درهم‌ریخته تایل‌ها با ضرایب ۹۰ درجه
  hasGrout?: boolean; // چسبیده و بدون درز (Seamless) یا با بندکشی
  disableBevel?: boolean; // غیرفعال کردن برجستگی و فیلتر تصویری (کیفیت صاف و بدون برجستگی HD)
  glossiness: number; // 0 (matte) to 1 (high gloss)
  opacity: number; // 0.1 to 1.0 for AR blending
  blendMode: 'normal' | 'multiply' | 'overlay' | 'soft-light';
  saturation?: number; // custom saturation
  contrast?: number; // custom contrast
}

export type Category = 'rug' | 'table-rug' | 'sculpture' | 'rug-expo' | 'final-selection-test' | 'premade-decor' | 'cart' | (string & {});

export type LightMode = 'day' | 'sunset' | 'night';

export interface Point2D {
  x: number;
  y: number;
}

export type Language = 'fa' | 'en';

export type { MagazineArticle } from './types/database';


