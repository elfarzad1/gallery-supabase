import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { Category } from '../types';
import { useAuth } from '../contexts/AuthContext';
import {
  buildHeroGradientOverlay,
  buildHeroMobileGradientOverlay,
  resolveHeroSlideImage,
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
  const move = (direction: number) =>
    setActive(current => (slides.length > 0 ? (current + direction + slides.length) % slides.length : 0));

  if (!slide) {
    if (heroSlidesLoading) {
      return (
        <section
          aria-label="برگزیده گالری"
          aria-busy="true"
          className="relative isolate min-h-[420px] overflow-hidden rounded-[24px] bg-[#2B2623] sm:min-h-[440px] sm:rounded-[28px]"
        />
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
      className="relative isolate min-h-[420px] overflow-hidden rounded-[24px] bg-[#2B2623] sm:min-h-[440px] sm:rounded-[28px]"
    >
      <AnimatePresence initial={false} mode="sync">
        <motion.div
          key={slide.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.65 }}
          className="absolute inset-0 -z-10"
        >
          {slideImageSrc && (
            <img
              src={slideImageSrc}
              alt={slide.title || ''}
              referrerPolicy="no-referrer"
              onError={() =>
                console.warn('[NPV image] Poster failed to load', {
                  slide: slide.title,
                  source: slideImageSrc,
                })
              }
              className="h-full w-full object-cover object-top sm:object-center"
            />
          )}
          {slide.overlayEnabled !== false && (
            <>
              <div
                className="absolute inset-0 sm:hidden"
                style={{ background: buildHeroMobileGradientOverlay(slide.overlayColor) }}
              />
              <div
                className="absolute inset-0 hidden sm:block backdrop-blur-[1px]"
                style={{ background: buildHeroGradientOverlay(slide.overlayColor) }}
              />
            </>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="relative flex min-h-[420px] flex-col justify-end px-6 pb-16 pt-28 text-white sm:min-h-[440px] sm:justify-center sm:px-12 sm:pb-24 sm:pt-14">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={slide.id}
            initial={{ opacity: 0, y: reducedMotion ? 0 : 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.3 }}
            className="max-w-xl"
          >
            <h1 className="max-w-lg text-2xl font-black leading-[1.5] drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)] sm:text-4xl sm:leading-[1.55]">
              {slide.title}
            </h1>
            {slide.description && (
              <p className="mt-2.5 max-w-md text-xs leading-7 text-white/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)] line-clamp-3 sm:mt-3 sm:text-sm sm:leading-8 sm:line-clamp-none">
                {slide.description}
              </p>
            )}
            {slide.showCta !== false && (
              slide.targetType === 'category' &&
              (!slide.targetValue || slide.targetValue === 'categories' || slide.targetValue === '#categories') ? (
                <a
                  href={`#${categoriesSectionId}`}
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#F7F4EE] px-5 py-2.5 text-xs font-bold text-[#2B2623] hover:bg-[#EFE5D8] sm:mt-6 sm:px-6 sm:py-3"
                >
                  {slide.actionLabel || 'مشاهده'}
                  <ArrowLeft size={16} aria-hidden="true" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={handleSlideAction}
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#F7F4EE] px-5 py-2.5 text-xs font-bold text-[#2B2623] hover:bg-[#EFE5D8] cursor-pointer sm:mt-6 sm:px-6 sm:py-3"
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
        <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between gap-4 sm:bottom-7 sm:left-10 sm:right-12">
          <div className="flex items-center gap-2" aria-label="انتخاب اسلاید">
            {slides.map((item, index) => (
              <button
                type="button"
                key={item.id}
                onClick={() => setActive(index)}
                aria-label={`نمایش اسلاید ${index + 1}: ${item.title || ''}`}
                aria-current={index === safeActive ? 'true' : undefined}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  index === safeActive ? 'w-8 bg-white' : 'w-2 bg-white/45 hover:bg-white/75'
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => move(-1)}
              aria-label="اسلاید قبلی"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-black/20 text-white hover:bg-white/20 cursor-pointer"
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => move(1)}
              aria-label="اسلاید بعدی"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-black/20 text-white hover:bg-white/20 cursor-pointer"
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
