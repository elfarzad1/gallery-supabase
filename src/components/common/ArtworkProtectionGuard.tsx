import React, { useEffect, useState } from 'react';

interface ArtworkProtectionGuardProps {
  children: React.ReactNode;
  enableWatermark?: boolean;
  watermarkText?: string;
  viewerLabel?: string;
  className?: string;
}

/**
 * High-fidelity copy & capture deterrence wrapper:
 * - Preserves full original image sharpness (never downscales or blurs during normal viewing)
 * - Disables context menu (right-click save), drag-to-save, and text selection
 * - Temporarily obscures content when the browser tab/window loses focus
 * - Renders an optional dynamic watermark overlay only when explicitly enabled by the artist
 */
export default function ArtworkProtectionGuard({
  children,
  enableWatermark = false,
  watermarkText,
  viewerLabel,
  className = '',
}: ArtworkProtectionGuardProps) {
  const [obscured, setObscured] = useState(false);

  useEffect(() => {
    const handleVisibility = () => {
      setObscured(document.hidden);
    };
    const handleBlur = () => setObscured(true);
    const handleFocus = () => setObscured(false);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen') {
        setObscured(true);
        window.setTimeout(() => setObscured(false), 1800);
      }
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 's' || e.key.toLowerCase() === 'p')) {
        e.preventDefault();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const wmLine = [watermarkText?.trim() || 'dotVisionX Gallery', viewerLabel?.trim() || '']
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      className={`relative overflow-hidden select-none ${className}`}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
    >
      <div className={obscured ? 'blur-2xl scale-105 transition duration-150' : 'transition duration-150'}>
        {children}
      </div>

      {/* Transparent interaction shield prevents right-click/drag image saving while keeping visual clarity untouched */}
      <div
        aria-hidden="true"
        className="pointer-events-auto absolute inset-0 z-10 bg-transparent"
        onContextMenu={(e) => e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
      />

      {enableWatermark && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
        >
          <div className="grid h-[180%] w-[180%] -translate-x-[20%] -translate-y-[20%] -rotate-24 grid-cols-3 gap-12 items-center justify-items-center opacity-30">
            {Array.from({ length: 12 }).map((_, idx) => (
              <span
                key={idx}
                dir="ltr"
                className="whitespace-nowrap text-[11px] font-black tracking-[0.14em] text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
              >
                {wmLine}
              </span>
            ))}
          </div>
        </div>
      )}

      {obscured && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-[#1C1B18]/75 px-4 text-center">
          <p className="text-xs font-bold text-[#FAF8F4]">
            برای محافظت از حقوق اثر، تصویر در زمان خروج از صفحه موقتاً پوشانده شد.
          </p>
        </div>
      )}
    </div>
  );
}
