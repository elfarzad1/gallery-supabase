import beigeRoom from '../assets/images/decor_room_beige.webp';
import ivoryRoom from '../assets/images/decor_room_ivory.webp';
import tealRoom from '../assets/images/decor_room_teal.webp';
import { HeroSlide } from '../types/database';

export const HERO_PRESET_IMAGES: Record<string, string> = {
  'preset:beige': beigeRoom,
  'preset:ivory': ivoryRoom,
  'preset:teal': tealRoom,
};

export function resolveHeroSlideImage(imageUrl?: string | null): string {
  if (!imageUrl) return beigeRoom;
  if (HERO_PRESET_IMAGES[imageUrl]) {
    return HERO_PRESET_IMAGES[imageUrl];
  }
  return imageUrl;
}

export function buildHeroGradientOverlay(colorHex?: string): string {
  const clean = (colorHex || '#1C1B18').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(1, 3), 16);
    const g = parseInt(clean.slice(3, 5), 16);
    const b = parseInt(clean.slice(5, 7), 16);
    return `linear-gradient(to left, rgba(${r}, ${g}, ${b}, 0.94) 0%, rgba(${r}, ${g}, ${b}, 0.72) 52%, rgba(${r}, ${g}, ${b}, 0.22) 100%)`;
  }
  return 'linear-gradient(to left, rgba(28, 27, 24, 0.94) 0%, rgba(28, 27, 24, 0.72) 52%, rgba(28, 27, 24, 0.22) 100%)';
}

export const DEFAULT_HERO_SLIDES: HeroSlide[] = [
  {
    id: 'slide-default-1',
    label: 'گالری هنر dotVisionX',
    title: 'کلکسیونی از آثار اصیل، برای فضای زندگی شما',
    description: 'آثار هنری و هنرمندان معاصر گالری را کشف کنید و هر اثر را پیش از انتخاب در ابعاد واقعی ببینید.',
    actionLabel: 'دیدن آثار و دسته‌ها',
    targetType: 'category',
    targetValue: 'categories',
    imageUrl: 'preset:beige',
    overlayEnabled: true,
    overlayColor: '#1C1B18',
    sortOrder: 1,
    isActive: true,
    createdAt: 1700000000001,
  },
  {
    id: 'slide-default-2',
    label: 'پیش‌نمایش در فضا',
    title: 'هر اثر را پیش از انتخاب در فضای واقعی ببینید',
    description: 'آثار منتخب گالری را در فضاهای آماده با نورپردازی و چیدمان‌های گوناگون کنار هم مقایسه کنید.',
    actionLabel: 'ورود به پیش‌نمایش فضا',
    targetType: 'premade-decor',
    targetValue: 'premade-decor',
    imageUrl: 'preset:ivory',
    overlayEnabled: true,
    overlayColor: '#2B2623',
    sortOrder: 2,
    isActive: true,
    createdAt: 1700000000002,
  },
  {
    id: 'slide-default-3',
    label: 'انتخاب هوشمند گالری',
    title: 'تماشای اثر با واقعیت افزوده روی دیوار یا کف خانه',
    description: 'آثار برگزیده را هم‌زمان مقایسه کنید یا با دوربین موبایل، مقیاس دقیق اثر را در منزل خود بررسی کنید.',
    actionLabel: 'ورود به استودیو نمایش',
    targetType: 'studio',
    targetValue: 'studio',
    imageUrl: 'preset:teal',
    overlayEnabled: true,
    overlayColor: '#1C1B18',
    sortOrder: 3,
    isActive: true,
    createdAt: 1700000000003,
  },
];
