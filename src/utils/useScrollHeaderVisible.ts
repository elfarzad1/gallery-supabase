import { useEffect, useState } from 'react';

export function useScrollHeaderVisible(resetKey?: string | boolean | number | null): boolean {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const scrollPositions = new WeakMap<EventTarget, number>();
    scrollPositions.set(window, window.scrollY || document.documentElement.scrollTop || 0);
    scrollPositions.set(document, window.scrollY || document.documentElement.scrollTop || 0);

    const handleScroll = (e: Event) => {
      const target = e.target;
      if (!target) return;
      const isDocScroll = target === document || target === window;
      if (!isDocScroll) {
        const el = target as HTMLElement;
        if (!el || typeof el.scrollTop !== 'number' || el.scrollHeight <= el.clientHeight + 24) {
          return;
        }
        // Ignore scrolling inside modal dialogs when controlling page header visibility
        if (typeof el.closest === 'function' && el.closest('[role="dialog"]')) {
          return;
        }
      }

      const currentTop = isDocScroll
        ? window.scrollY || document.documentElement.scrollTop || 0
        : (target as HTMLElement).scrollTop;

      const prevTop = scrollPositions.get(target);
      scrollPositions.set(target, currentTop);
      if (prevTop === undefined) {
        return;
      }

      const delta = currentTop - prevTop;
      if (currentTop <= 36) {
        setIsVisible(true);
      } else if (delta > 6 && currentTop > 64) {
        setIsVisible(false);
      } else if (delta < -5) {
        setIsVisible(true);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true, capture: true });
    return () => window.removeEventListener('scroll', handleScroll, true);
  }, []);

  useEffect(() => {
    setIsVisible(true);
  }, [resetKey]);

  return isVisible;
}

export function getScrollHeaderClass(isVisible: boolean): string {
  return `transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform focus-within:translate-y-0 focus-within:opacity-100 focus-within:pointer-events-auto ${
    isVisible ? 'translate-y-0 opacity-100' : '-translate-y-full opacity-0 pointer-events-none'
  }`;
}
