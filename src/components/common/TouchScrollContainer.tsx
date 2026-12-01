import React, { useRef, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface TouchScrollContainerProps {
  children: React.ReactNode;
  className?: string;
  containerClassName?: string;
  showArrows?: boolean;
  arrowClassName?: string;
}

export const TouchScrollContainer: React.FC<TouchScrollContainerProps> = ({
  children,
  className = '',
  containerClassName = '',
  showArrows = true,
  arrowClassName = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const isMouseDown = useRef(false);
  const startX = useRef(0);
  const scrollLeftPos = useRef(0);
  const isDragging = useRef(false);
  const [showLeftArrow, setShowLeftArrow] = useState(true);
  const [showRightArrow, setShowRightArrow] = useState(true);

  const checkScrollState = () => {
    const el = containerRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    const canScroll = scrollWidth > clientWidth + 2;
    setShowLeftArrow(canScroll);
    setShowRightArrow(canScroll);
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    checkScrollState();
    window.addEventListener('resize', checkScrollState);

    // Mouse drag scrolling
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') {
        return;
      }
      isMouseDown.current = true;
      isDragging.current = false;
      startX.current = e.pageX - el.offsetLeft;
      scrollLeftPos.current = el.scrollLeft;
    };

    const handleMouseLeave = () => {
      isMouseDown.current = false;
      isDragging.current = false;
    };

    const handleMouseUp = () => {
      isMouseDown.current = false;
      setTimeout(() => {
        isDragging.current = false;
      }, 50);
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!isMouseDown.current) return;
      const x = e.pageX - el.offsetLeft;
      const walk = (x - startX.current) * 1.5;
      if (Math.abs(walk) > 4) {
        isDragging.current = true;
        el.scrollLeft = scrollLeftPos.current - walk;
        checkScrollState();
      }
    };

    // Touch drag handling for touch devices
    let touchStartX = 0;
    let touchStartScrollLeft = 0;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        touchStartX = e.touches[0].pageX - el.offsetLeft;
        touchStartScrollLeft = el.scrollLeft;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        const x = e.touches[0].pageX - el.offsetLeft;
        const walk = (x - touchStartX) * 1.2;
        el.scrollLeft = touchStartScrollLeft - walk;
        checkScrollState();
      }
    };

    // Prevent accidental button click when dragging
    const handleClickCapture = (e: MouseEvent) => {
      if (isDragging.current) {
        e.stopPropagation();
        e.preventDefault();
      }
    };

    // Handle mouse wheel for horizontal scroll
    const handleWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        el.scrollLeft += e.deltaY;
        checkScrollState();
      }
    };

    el.addEventListener('mousedown', handleMouseDown);
    el.addEventListener('mouseleave', handleMouseLeave);
    el.addEventListener('mouseup', handleMouseUp);
    el.addEventListener('mousemove', handleMouseMove);
    el.addEventListener('click', handleClickCapture, true);
    el.addEventListener('wheel', handleWheel, { passive: true });

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: true });
    el.addEventListener('scroll', checkScrollState, { passive: true });

    return () => {
      window.removeEventListener('resize', checkScrollState);
      el.removeEventListener('mousedown', handleMouseDown);
      el.removeEventListener('mouseleave', handleMouseLeave);
      el.removeEventListener('mouseup', handleMouseUp);
      el.removeEventListener('mousemove', handleMouseMove);
      el.removeEventListener('click', handleClickCapture, true);
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('scroll', checkScrollState);
    };
  }, []);

  const scrollByAmount = (direction: 'left' | 'right') => {
    const el = containerRef.current;
    if (!el) return;
    const amount = direction === 'left' ? -220 : 220;
    el.scrollBy({ left: amount, behavior: 'smooth' });
    setTimeout(checkScrollState, 300);
  };

  return (
    <div className={`relative flex items-center w-full min-w-0 ${containerClassName}`}>
      {showArrows && showRightArrow && (
        <button
          type="button"
          onClick={() => scrollByAmount('right')}
          className={`flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#9C7A54] hover:bg-[#7D5F3E] text-[#F7F4EE] shadow-lg shrink-0 z-10 border border-[#C4A47C]/40 font-black transition-all cursor-pointer hover:scale-105 active:scale-90 ${arrowClassName}`}
          title="Scroll Right"
        >
          <ChevronRight className="w-4 h-4 stroke-[2.5]" />
        </button>
      )}

      <div
        ref={containerRef}
        className={`flex-1 flex items-center overflow-x-auto no-scrollbar whitespace-nowrap touch-pan-x cursor-grab active:cursor-grabbing select-none ${className}`}
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {children}
      </div>

      {showArrows && showLeftArrow && (
        <button
          type="button"
          onClick={() => scrollByAmount('left')}
          className={`flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#9C7A54] hover:bg-[#7D5F3E] text-[#F7F4EE] shadow-lg shrink-0 z-10 border border-[#C4A47C]/40 font-black transition-all cursor-pointer hover:scale-105 active:scale-90 ${arrowClassName}`}
          title="Scroll Left"
        >
          <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
        </button>
      )}
    </div>
  );
};
