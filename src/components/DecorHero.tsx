import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ChevronLeft, ChevronRight, Pause, Play, Sparkles } from 'lucide-react';
import { Category } from '../types';
import { useAuth } from '../contexts/AuthContext';
import {
  buildHeroGradientOverlay,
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
  const [paused, setPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const reducedMotion = useReducedMotion();

  const safeActive = slides.length > 0 ? active % slides.length : 0;

  useEffect(() => {
    if (paused || interacting || reducedMotion || slides.length <= 1) return;
    const timer = window.setInterval(
      () => setActive(current => (current + 1) % slides.length),
      7000
    );
    return () => window.clearInterval(timer);
  }, [paused, interacting, reducedMotion, slides.length]);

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
          className="relative isolate min-h-[390px] overflow-hidden rounded-[28px] bg-[#2B2623] sm:min-h-[430px]"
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
      if (!val) return;
      if (val.startsWith('#')) {
        document.getElementById(val.slice(1))?.scrollIntoView({ behavior: 'smooth' });
      } else if (val.startsWith('/')) {
        window.history.pushState({ npvNavigation: true }, '', val);
        window.dispatchEvent(new PopStateEvent('popstate'));
      } else {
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
      className="relative isolate min-h-[390px] overflow-hidden rounded-[28px] bg-[#2B2623] sm:min-h-[430px]"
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
              alt=""
              referrerPolicy="no-referrer"
              onError={() =>
                console.warn('[NPV image] Poster failed to load', {
                  slide: slide.label || slide.title,
                  source: slideImageSrc,
                })
              }
              className="h-full w-full object-cover"
            />
          )}
          {slide.overlayEnabled !== false && (
            <div
              className="absolute inset-0"
              style={{ background: buildHeroGradientOverlay(slide.overlayColor) }}
            />
          )}
        </motion.div>
      </AnimatePresence>

      <div className="relative flex min-h-[390px] flex-col justify-center px-7 pb-24 pt-10 text-white sm:min-h-[430px] sm:px-12 sm:pb-24 sm:pt-14">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={slide.id}
            initial={{ opacity: 0, y: reducedMotion ? 0 : 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.3 }}
            className="max-w-xl"
          >
            {slide.label && (
              <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold backdrop-blur">
                <Sparkles size={14} aria-hidden="true" /> {slide.label}
              </span>
            )}
            <h1 className="mt-5 max-w-lg text-3xl font-black leading-[1.6] sm:text-4xl">
              {slide.title}
            </h1>
            {slide.description && (
              <p className="mt-3 max-w-md text-sm leading-8 text-white/85">
                {slide.description}
              </p>
            )}
            {slide.targetType === 'category' &&
            (!slide.targetValue || slide.targetValue === 'categories' || slide.targetValue === '#categories') ? (
              <a
                href={`#${categoriesSectionId}`}
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#F7F4EE] px-6 py-3 text-xs font-bold text-[#2B2623] hover:bg-[#EFE5D8]"
              >
                {slide.actionLabel || 'مشاهده'}
                <ArrowLeft size={16} aria-hidden="true" />
              </a>
            ) : (
              <button
                type="button"
                onClick={handleSlideAction}
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#F7F4EE] px-6 py-3 text-xs font-bold text-[#2B2623] hover:bg-[#EFE5D8] cursor-pointer"
              >
                {slide.actionLabel || 'مشاهده'}
                <ArrowLeft size={16} aria-hidden="true" />
              </button>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {slides.length > 1 && (
        <div className="absolute bottom-5 left-6 right-6 flex items-center justify-between gap-4 sm:bottom-7 sm:left-10 sm:right-12">
          <div className="flex items-center gap-2" aria-label="انتخاب اسلاید">
            {slides.map((item, index) => (
              <button
                type="button"
                key={item.id}
                onClick={() => setActive(index)}
                aria-label={`نمایش اسلاید ${index + 1}: ${item.label || item.title}`}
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
              onClick={() => setPaused(value => !value)}
              aria-label={paused ? 'پخش خودکار اسلایدر' : 'توقف پخش خودکار اسلایدر'}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-black/15 text-white hover:bg-white/20 cursor-pointer"
            >
              {paused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
            </button>
            <button
              type="button"
              onClick={() => move(-1)}
              aria-label="اسلاید قبلی"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-black/15 text-white hover:bg-white/20 cursor-pointer"
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => move(1)}
              aria-label="اسلاید بعدی"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-black/15 text-white hover:bg-white/20 cursor-pointer"
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

