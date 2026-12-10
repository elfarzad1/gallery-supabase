import { HeroSlide } from '../types/database';

export function resolveHeroSlideImage(imageUrl?: string | null): string {
  const trimmed = (imageUrl || '').trim();
  if (!trimmed || trimmed.startsWith('preset:')) {
    return '';
  }
  return trimmed;
}

export function filterActiveHeroSlides(slides: HeroSlide[]): HeroSlide[] {
  return [...slides]
    .filter((slide) => slide.isActive !== false)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

export function buildHeroGradientOverlay(colorHex?: string): string {
  const clean = (colorHex || '#1C1B18').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(1, 3), 16);
    const g = parseInt(clean.slice(3, 5), 16);
    const b = parseInt(clean.slice(5, 7), 16);
    return `linear-gradient(to left, rgba(${r}, ${g}, ${b}, 0.97) 0%, rgba(${r}, ${g}, ${b}, 0.88) 42%, rgba(${r}, ${g}, ${b}, 0.54) 70%, rgba(${r}, ${g}, ${b}, 0.18) 100%)`;
  }
  return 'linear-gradient(to left, rgba(28, 27, 24, 0.97) 0%, rgba(28, 27, 24, 0.88) 42%, rgba(28, 27, 24, 0.54) 70%, rgba(28, 27, 24, 0.18) 100%)';
}

export function buildHeroMobileGradientOverlay(colorHex?: string): string {
  const clean = (colorHex || '#1C1B18').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(1, 3), 16);
    const g = parseInt(clean.slice(3, 5), 16);
    const b = parseInt(clean.slice(5, 7), 16);
    return `linear-gradient(to top, rgba(${r}, ${g}, ${b}, 0.94) 0%, rgba(${r}, ${g}, ${b}, 0.72) 42%, rgba(${r}, ${g}, ${b}, 0.22) 72%, rgba(${r}, ${g}, ${b}, 0.05) 100%)`;
  }
  return 'linear-gradient(to top, rgba(28, 27, 24, 0.94) 0%, rgba(28, 27, 24, 0.72) 42%, rgba(28, 27, 24, 0.22) 72%, rgba(28, 27, 24, 0.05) 100%)';
}

export const DEFAULT_MOBILE_HERO_ASPECT_RATIO = 16 / 9;
export const MIN_MOBILE_HERO_ASPECT_RATIO = 0.56;
export const MAX_MOBILE_HERO_ASPECT_RATIO = 2.8;

/**
 * Computes a safe CSS aspect-ratio number from the slide image's natural dimensions
 * so mobile renders the full uncropped banner proportionally without clipping edges.
 */
export function resolveMobileHeroAspectRatio(
  naturalWidth?: number | null,
  naturalHeight?: number | null
): number {
  const w = Number(naturalWidth);
  const h = Number(naturalHeight);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return DEFAULT_MOBILE_HERO_ASPECT_RATIO;
  }
  const ratio = w / h;
  return Math.max(MIN_MOBILE_HERO_ASPECT_RATIO, Math.min(MAX_MOBILE_HERO_ASPECT_RATIO, ratio));
}

