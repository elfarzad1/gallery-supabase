/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import imgTeal from '../assets/images/decor_room_teal.webp';
import imgCream from '../assets/images/decor_room_cream.webp';
import imgIvory from '../assets/images/decor_room_ivory.webp';
import imgBlack from '../assets/images/decor_room_black.webp';
import imgRed from '../assets/images/decor_room_red.webp';
import imgBeige from '../assets/images/decor_room_beige.webp';

import { Point2D } from '../utils/perspectiveWarp';

export interface SofaFabricOption {
  id: string;
  nameFa: string;
  nameEn: string;
  colorHex: string;
  textureType: string;
  imageUrl: string;
}

export interface PremadeDecorScene {
  id: string;
  titleFa: string;
  titleEn: string;
  descriptionFa: string;
  descriptionEn: string;
  baseWidthMeters: number;  // Real floor rug width in meters (e.g. 3.0)
  baseHeightMeters: number; // Real floor rug depth in meters (e.g. 4.0)
  // Default perspective quad percentage coordinates [x%, y%] relative to image dimensions (0..100)
  defaultPerspectivePoints: {
    p0: Point2D; // Top-Left
    p1: Point2D; // Top-Right
    p2: Point2D; // Bottom-Right
    p3: Point2D; // Bottom-Left
  };
  defaultMaskPolygons?: Point2D[][]; // Array of polygon masks (each mask is an array of Point2D percentage coords)
  sofaFabrics: SofaFabricOption[];
  thumbnailUrl: string;
}

export const PREMADE_DECOR_SCENES: PremadeDecorScene[] = [
  {
    id: 'modern-curved-living-room',
    titleFa: 'سالن پذیرایی لوکس مدرن - چیدمان مبل منحنی',
    titleEn: 'Modern Luxury Living Room - Curved Sofa Set',
    descriptionFa: 'طراحی نئوکلاسیک با پنجره‌های عریض تا سقف، کف‌پوش پارکت چوب طبیعی و نورپردازی ملایم',
    descriptionEn: 'Neoclassical layout featuring floor-to-ceiling glass, natural wood parquet, and soft cove illumination.',
    baseWidthMeters: 3.0,
    baseHeightMeters: 4.0,
    defaultPerspectivePoints: {
      p0: { x: 12.37, y: 94.06 },
      p1: { x: 30.95, y: 49.31 },
      p2: { x: 72.96, y: 48.69 },
      p3: { x: 90.58, y: 93.75 },
    },
    // Pre-configured sofa base/cushion occlusion mask polygon so rug goes under front sofa edge naturally
    defaultMaskPolygons: [
      [
        { x: 21.3, y: 51.5 },
        { x: 23.5, y: 46.5 },
        { x: 27.2, y: 43 },
        { x: 35.5, y: 42.2 },
        { x: 41.71, y: 46.53 },
        { x: 42.9, y: 52.8 },
        { x: 40.5, y: 57 },
        { x: 37.37, y: 58.41 },
        { x: 32.77, y: 60.42 },
        { x: 26.5, y: 57.8 },
        { x: 21.05, y: 56.4 },
        { x: 21.06, y: 54.47 }
      ],
      [
        { x: 38, y: 43.8 },
        { x: 42.1, y: 43.8 },
        { x: 41.19, y: 47.3 },
        { x: 38, y: 46.8 }
      ],
      [
        { x: 21.4, y: 56.4 },
        { x: 34.07, y: 57.02 },
        { x: 30.34, y: 64.74 },
        { x: 21.4, y: 61.2 }
      ],
      [
        { x: 8.4, y: 71 },
        { x: 8.4, y: 54.2 },
        { x: 22, y: 60.5 },
        { x: 31, y: 61.2 },
        { x: 30.2, y: 67.5 },
        { x: 27.6, y: 76.5 },
        { x: 25, y: 83 },
        { x: 22.8, y: 86.4 },
        { x: 18, y: 89.7 },
        { x: 12, y: 89.5 },
        { x: 8.8, y: 85 }
      ],
      [
        { x: 67.5, y: 53 },
        { x: 72.2, y: 47.2 },
        { x: 78, y: 47.8 },
        { x: 79.4, y: 53.5 },
        { x: 79.2, y: 61.2 },
        { x: 76.5, y: 66 },
        { x: 71.5, y: 66.8 },
        { x: 68.53, y: 63.81 },
        { x: 66.88, y: 57.48 }
      ],
      [
        { x: 73.5, y: 60.5 },
        { x: 78.5, y: 58.9 },
        { x: 78.8, y: 66.5 },
        { x: 74.09, y: 66.59 }
      ],
      [
        { x: 75.04, y: 63.5 },
        { x: 80.5, y: 59.2 },
        { x: 88.5, y: 60.8 },
        { x: 92.2, y: 69 },
        { x: 92, y: 78.2 },
        { x: 88.2, y: 86.5 },
        { x: 81.2, y: 88.2 },
        { x: 77.47, y: 85.73 },
        { x: 73.83, y: 76.31 },
        { x: 73.74, y: 69.37 }
      ]
    ],
    thumbnailUrl: imgTeal,
    sofaFabrics: [
      {
        id: 'teal-cyan',
        nameFa: 'فیروزه‌ای',
        nameEn: 'Cyan Teal',
        colorHex: '#0891b2',
        textureType: 'پارچه بافت‌دار گرم',
        imageUrl: imgTeal,
      },
      {
        id: 'cream-velvet',
        nameFa: 'کرم',
        nameEn: 'Cream',
        colorHex: '#fef08a',
        textureType: 'مخمل نرم صیقلی',
        imageUrl: imgCream,
      },
      {
        id: 'ivory-leather',
        nameFa: 'عاجی',
        nameEn: 'Ivory',
        colorHex: '#fef3c7',
        textureType: 'چرم طبيعی عاجی',
        imageUrl: imgIvory,
      },
      {
        id: 'black-leather',
        nameFa: 'مشکی',
        nameEn: 'Black',
        colorHex: '#18181b',
        textureType: 'چرم صیقلی لوکس',
        imageUrl: imgBlack,
      },
      {
        id: 'crimson-red',
        nameFa: 'قرمز شرابی',
        nameEn: 'Crimson',
        colorHex: '#9f1239',
        textureType: 'پارچه بوکله برجسته',
        imageUrl: imgRed,
      },
      {
        id: 'warm-beige',
        nameFa: 'بژ',
        nameEn: 'Beige',
        colorHex: '#d97706',
        textureType: 'پارچه گندمی مدرن',
        imageUrl: imgBeige,
      },
    ],
  },
];
