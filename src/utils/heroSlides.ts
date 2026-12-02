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
    return `linear-gradient(to left, rgba(${r}, ${g}, ${b}, 0.94) 0%, rgba(${r}, ${g}, ${b}, 0.72) 52%, rgba(${r}, ${g}, ${b}, 0.22) 100%)`;
  }
  return 'linear-gradient(to left, rgba(28, 27, 24, 0.94) 0%, rgba(28, 27, 24, 0.72) 52%, rgba(28, 27, 24, 0.22) 100%)';
}
