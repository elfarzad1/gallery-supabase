import { useEffect, useRef, useState, useCallback, type ReactNode, type MouseEvent } from 'react';
import { ChevronLeft, ChevronRight, Grid2X2, Pause, Play } from 'lucide-react';
import { useReducedMotion } from 'motion/react';

interface CategoryCarouselProps {
  children: ReactNode;
  count: number;
  onViewAllCategories?: () => void;
}

export default function CategoryCarousel({
  children,
  count,
  onViewAllCategories,
}: CategoryCarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [canScroll, setCanScroll] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const reducedMotion = useReducedMotion();

  const updateScrollMetrics = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    setCanScroll(maxScroll > 2);
    if (maxScroll <= 2) {
      setScrollProgress(0);
    } else {
      const ratio = Math.min(1, Math.max(0, Math.abs(track.scrollLeft) / maxScroll));
      setScrollProgress(ratio);
    }
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    updateScrollMetrics();
    const observer = new ResizeObserver(updateScrollMetrics);
    observer.observe(track);
    track.addEventListener('scroll', updateScrollMetrics, { passive: true });
    return () => {
      observer.disconnect();
      track.removeEventListener('scroll', updateScrollMetrics);
    };
  }, [count, updateScrollMetrics]);

  const move = useCallback(
    (direction: number) => {
      const track = trackRef.current;
      if (!track) return;
      const card = track.firstElementChild as HTMLElement | null;
      const gap = Number.parseFloat(window.getComputedStyle(track).columnGap) || 0;
      const step = (card?.offsetWidth || track.clientWidth / 2) + gap;
      const maxScroll = track.scrollWidth - track.clientWidth;
      if (direction > 0 && Math.abs(track.scrollLeft) >= maxScroll - 2) {
        track.scrollTo({ left: 0, behavior: reducedMotion ? 'instant' : 'smooth' });
      } else if (direction < 0 && Math.abs(track.scrollLeft) < 2) {
        track.scrollTo({ left: -maxScroll, behavior: reducedMotion ? 'instant' : 'smooth' });
      } else {
        track.scrollBy({
          left: -direction * step,
          behavior: reducedMotion ? 'instant' : 'smooth',
        });
      }
    },
    [reducedMotion]
  );

  const handleBarJump = (e: MouseEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    const bar = barRef.current;
    if (!track || !bar) return;
    const rect = bar.getBoundingClientRect();
    // RTL scroll progress from right edge
    const pct = Math.min(1, Math.max(0, (rect.right - e.clientX) / rect.width));
    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    track.scrollTo({ left: -pct * maxScroll, behavior: reducedMotion ? 'instant' : 'smooth' });
    setPaused(true);
  };

  useEffect(() => {
    if (!canScroll || paused || interacting || reducedMotion) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) move(1);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [canScroll, paused, interacting, reducedMotion, move]);

  return (
    <div
      onMouseEnter={() => setInteracting(true)}
      onMouseLeave={() => setInteracting(false)}
      onFocus={() => setInteracting(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setInteracting(false);
      }}
    >
      {/* Mobile: 2 rows flowing horizontally so 4 cards appear at once cleanly; Desktop: single 4-up scrollable row */}
      <div
        ref={trackRef}
        onTouchStart={() => setPaused(true)}
        aria-label="دسته‌های آثار هنری؛ برای دیدن دسته‌های بیشتر ورق بزنید"
        className="no-scrollbar mt-7 grid grid-rows-2 grid-flow-col auto-cols-[calc(50%-6px)] gap-3 overflow-x-auto overscroll-x-contain pb-2 snap-x snap-mandatory [scroll-behavior:smooth] sm:flex sm:flex-nowrap sm:gap-4"
      >
        {children}
      </div>

      {/* Prominent interactive scroll bar + centered "View All Categories" button */}
      <div className="mt-4 space-y-3">
        {canScroll && (
          <div className="flex items-center gap-3">
            <div
              ref={barRef}
              onClick={handleBarJump}
              role="slider"
              aria-label="نوار پیمایش دسته‌بندی‌ها"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(scrollProgress * 100)}
              tabIndex={0}
              className="relative h-3.5 flex-1 cursor-pointer overflow-hidden rounded-full border border-[#E2DBD0] bg-[#EFEAE0]"
            >
              <div
                className="absolute top-0 bottom-0 right-0 rounded-full bg-[#2B2623] transition-all duration-150"
                style={{
                  width: '34%',
                  transform: `translateX(${-scrollProgress * 194}%)`,
                }}
              />
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPaused((value) => !value)}
                aria-label={paused ? 'پخش خودکار دسته‌ها' : 'توقف چرخش دسته‌ها'}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E2DBD0] bg-white text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
              >
                {paused ? <Play size={15} /> : <Pause size={15} />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaused(true);
                  move(-1);
                }}
                aria-label="دسته قبلی"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E2DBD0] bg-white text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
              >
                <ChevronRight size={18} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaused(true);
                  move(1);
                }}
                aria-label="دسته بعدی"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E2DBD0] bg-white text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
              >
                <ChevronLeft size={18} />
              </button>
            </div>
          </div>
        )}

        {onViewAllCategories && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={onViewAllCategories}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#2B2623] bg-white px-6 py-2 text-xs font-black text-[#2B2623] shadow-xs hover:bg-[#2B2623] hover:text-[#F7F4EE] transition cursor-pointer"
            >
              <Grid2X2 size={15} />
              <span>مشاهده همه دسته‌های هنری ({count.toLocaleString('fa-IR')})</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
