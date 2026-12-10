import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { Category } from '../types';
import { useAuth } from '../contexts/AuthContext';
import {
  buildHeroGradientOverlay,
  DEFAULT_MOBILE_HERO_ASPECT_RATIO,
  resolveHeroSlideImage,
  resolveMobileHeroAspectRatio,
} from '../utils/heroSlides';

interface DecorHeroProps {
  onSelectCategory: (category: Category) => void;
  onOpenStudio: () => void;
  categoriesSectionId?: string;
}

export default function DecorHero({ onSelectCategory, onOpenStudio, categoriesSectionId = 'categories' }: DecorHeroProps) {
  const { activeHeroSlides, heroSlidesLoading } = useAuth();
  const slides = activeHeroSlides;

  const [active, setActive] = useState(0);
  const [interacting, setInteracting] = useState(false);
  const [slideRatios, setSlideRatios] = useState<Record<string, number>>({});
  const activeImgRef = useRef<HTMLImageElement | null>(null);
  const reducedMotion = useReducedMotion();

  const safeActive = slides.length > 0 ? active % slides.length : 0;

  useEffect(() => {
    if (interacting || reducedMotion || slides.length <= 1) return;
    const timer = window.setInterval(
      () => setActive(current => (current + 1) % slides.length),
      7000
    );
    return () => window.clearInterval(timer);
  }, [interacting, reducedMotion, slides.length]);

  const slide = slides[safeActive] || null;
  const slideImageSrc = slide ? resolveHeroSlideImage(slide.imageUrl) : '';
  const mobileAspectRatio = slide ? (slideRatios[slide.id] ?? DEFAULT_MOBILE_HERO_ASPECT_RATIO) : DEFAULT_MOBILE_HERO_ASPECT_RATIO;

  const handleSlideImageLoad = useCallback((slideId: string, img: HTMLImageElement) => {
    if (!img.naturalWidth || !img.naturalHeight) return;
    const nextRatio = resolveMobileHeroAspectRatio(img.naturalWidth, img.naturalHeight);
    setSlideRatios((prev) => {
      if (prev[slideId] !== undefined && Math.abs(prev[slideId] - nextRatio) < 0.005) {
        return prev;
      }
      return { ...prev, [slideId]: nextRatio };
    });
  }, []);

  useEffect(() => {
    if (!slide || !activeImgRef.current) return;
    const img = activeImgRef.current;
    if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      handleSlideImageLoad(slide.id, img);
    }
  }, [slide?.id, slideImageSrc, handleSlideImageLoad]);

  useEffect(() => {
    if (slides.length <= 1) return;
    let cancelled = false;
    slides.forEach((item) => {
      const src = resolveHeroSlideImage(item.imageUrl);
      if (!src) return;
      const probe = new window.Image();
      probe.referrerPolicy = 'no-referrer';
      probe.onload = () => {
        if (!cancelled) handleSlideImageLoad(item.id, probe);
      };
      probe.src = src;
    });
    return () => {
      cancelled = true;
    };
  }, [slides, handleSlideImageLoad]);

  const move = (direction: number) =>
    setActive(current => (slides.length > 0 ? (current + direction + slides.length) % slides.length : 0));

  if (!slide) {
    if (heroSlidesLoading) {
      return (
        <section
          aria-label="برگزیده گالری"
          aria-busy="true"
          className="relative isolate overflow-hidden rounded-[24px] border border-[#E2DBD0] bg-[#FAF7F2] sm:min-h-[440px] sm:rounded-[28px] sm:border-0 sm:bg-[#2B2623]"
        >
          <div className="aspect-[16/9] w-full bg-[#EFE5D8]/60 sm:hidden" />
          <div className="h-32 w-full bg-[#FAF7F2] sm:h-0 sm:bg-transparent" />
        </section>
      );
    }
    return null;
  }

  const handleSlideAction = () => {
    if (slide.targetType === 'studio') {
      onOpenStudio();
      return;
    }
    if (slide.targetType === 'premade-decor') {
      onSelectCategory('premade-decor');
      return;
    }
    if (slide.targetType === 'category') {
      const val = (slide.targetValue || '').trim();
      if (!val || val === 'categories' || val === '#categories') {
        document.getElementById(categoriesSectionId)?.scrollIntoView({ behavior: 'smooth' });
      } else {
        onSelectCategory(val as Category);
      }
      return;
    }
    if (slide.targetType === 'url') {
      const val = (slide.targetValue || '').trim();
      if (!val || /^(javascript|data|blob|vbscript):/i.test(val)) return;
      if (val.startsWith('#')) {
        document.getElementById(val.slice(1))?.scrollIntoView({ behavior: 'smooth' });
      } else if (val.startsWith('/')) {
        const [pathPart, hashPart] = val.split('#');
        const targetPath = pathPart || '/';
        if (window.location.pathname !== targetPath) {
          window.history.pushState({ npvNavigation: true }, '', val);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }
        if (hashPart) {
          window.setTimeout(() => {
            document.getElementById(hashPart)?.scrollIntoView({ behavior: 'smooth' });
          }, 80);
        }
      } else if (/^https?:\/\//i.test(val)) {
        window.location.assign(val);
      }
    }
  };

  return (
    <section
      aria-label="برگزیده گالری"
      aria-roledescription="اسلایدر"
      onMouseEnter={() => setInteracting(true)}
      onMouseLeave={() => setInteracting(false)}
      onFocus={() => setInteracting(true)}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setInteracting(false);
      }}
      className="relative isolate overflow-hidden rounded-[24px] border border-[#E2DBD0] bg-[#FAF7F2] shadow-[0_12px_32px_rgba(28,27,24,0.05)] sm:min-h-[440px] sm:rounded-[28px] sm:border-0 sm:bg-[#2B2623] sm:shadow-none"
    >
      {/* Mobile: full uncropped aspect-ratio image stage; Desktop/Tablet: absolute full-bleed background */}
      <div
        style={{ ['--mobile-hero-aspect' as string]: String(mobileAspectRatio) }}
        className="relative w-full overflow-hidden border-b border-[#E2DBD0] bg-[#FAF7F2] aspect-[var(--mobile-hero-aspect)] transition-[aspect-ratio] duration-200 sm:aspect-auto sm:absolute sm:inset-0 sm:-z-10 sm:border-b-0 sm:bg-transparent"
      >
        <AnimatePresence initial={false} mode="sync">
          <motion.div
            key={slide.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.65 }}
            className="absolute inset-0"
          >
            {slideImageSrc && (
              <img
                ref={activeImgRef}
                src={slideImageSrc}
                alt={slide.title || ''}
                referrerPolicy="no-referrer"
                onLoad={(e) => handleSlideImageLoad(slide.id, e.currentTarget)}
                onError={() =>
                  console.warn('[NPV image] Poster failed to load', {
                    slide: slide.title,
                    source: slideImageSrc,
                  })
                }
                className="h-full w-full object-contain sm:object-cover sm:object-center"
              />
            )}
            {slide.overlayEnabled !== false && (
              <div
                className="absolute inset-0 hidden sm:block backdrop-blur-[1px]"
                style={{ background: buildHeroGradientOverlay(slide.overlayColor) }}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Editorial copy + CTA: stacked cleanly below the artwork on mobile, overlaid on desktop/tablet */}
      <div className="relative flex flex-col justify-start bg-[#FAF7F2] px-5 pt-4 pb-5 text-[#1C1B18] sm:min-h-[440px] sm:justify-center sm:bg-transparent sm:px-12 sm:pb-24 sm:pt-14 sm:text-white">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={slide.id}
            initial={{ opacity: 0, y: reducedMotion ? 0 : 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.3 }}
            className="max-w-xl"
          >
            <h1 className="max-w-lg text-xl font-black leading-[1.5] sm:text-4xl sm:leading-[1.55] sm:drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)]">
              {slide.title}
            </h1>
            {slide.description && (
              <p className="mt-1.5 max-w-md text-xs leading-6 text-[#6E675F] line-clamp-3 sm:mt-3 sm:text-sm sm:leading-8 sm:text-white/90 sm:drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)] sm:line-clamp-none">
                {slide.description}
              </p>
            )}
            {slide.showCta !== false && (
              slide.targetType === 'category' &&
              (!slide.targetValue || slide.targetValue === 'categories' || slide.targetValue === '#categories') ? (
                <a
                  href={`#${categoriesSectionId}`}
                  className="mt-3.5 inline-flex items-center gap-2 rounded-full bg-[#2B2623] px-5 py-2.5 text-xs font-bold text-[#F7F4EE] transition hover:bg-[#1C1B18] sm:mt-6 sm:bg-[#F7F4EE] sm:px-6 sm:py-3 sm:text-[#2B2623] sm:hover:bg-[#EFE5D8]"
                >
                  {slide.actionLabel || 'مشاهده'}
                  <ArrowLeft size={16} aria-hidden="true" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={handleSlideAction}
                  className="mt-3.5 inline-flex items-center gap-2 rounded-full bg-[#2B2623] px-5 py-2.5 text-xs font-bold text-[#F7F4EE] transition hover:bg-[#1C1B18] cursor-pointer sm:mt-6 sm:bg-[#F7F4EE] sm:px-6 sm:py-3 sm:text-[#2B2623] sm:hover:bg-[#EFE5D8]"
                >
                  {slide.actionLabel || 'مشاهده'}
                  <ArrowLeft size={16} aria-hidden="true" />
                </button>
              )
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {slides.length > 1 && (
        <div className="flex items-center justify-between gap-4 border-t border-[#E2DBD0] bg-[#FAF7F2] px-5 py-3 sm:border-t-0 sm:bg-transparent sm:p-0 sm:absolute sm:bottom-7 sm:left-10 sm:right-12">
          <div className="flex items-center gap-2" aria-label="انتخاب اسلاید">
            {slides.map((item, index) => (
              <button
                type="button"
                key={item.id}
                onClick={() => setActive(index)}
                aria-label={`نمایش اسلاید ${index + 1}: ${item.title || ''}`}
                aria-current={index === safeActive ? 'true' : undefined}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  index === safeActive
                    ? 'w-8 bg-[#2B2623] sm:bg-white'
                    : 'w-2 bg-[#D6CEC1] hover:bg-[#9C7A54] sm:bg-white/45 sm:hover:bg-white/75'
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => move(-1)}
              aria-label="اسلاید قبلی"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D6CEC1] bg-white text-[#2B2623] transition hover:bg-[#EFEAE0] cursor-pointer sm:border-white/30 sm:bg-black/20 sm:text-white sm:hover:bg-white/20"
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => move(1)}
              aria-label="اسلاید بعدی"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D6CEC1] bg-white text-[#2B2623] transition hover:bg-[#EFEAE0] cursor-pointer sm:border-white/30 sm:bg-black/20 sm:text-white sm:hover:bg-white/20"
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

