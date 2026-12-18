import React, { useRef, useState, useEffect, useCallback } from 'react';
import { CaretLeft, CaretRight } from '@phosphor-icons/react';

interface ScrollableChipRowProps {
  children: React.ReactNode;
  className?: string;
  ariaLabel?: string;
  prevAriaLabel?: string;
  nextAriaLabel?: string;
}

export const ScrollableChipRow: React.FC<ScrollableChipRowProps> = ({
  children,
  className = '',
  ariaLabel,
  prevAriaLabel = 'Scroll left',
  nextAriaLabel = 'Scroll right',
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(maxScroll > 6 && el.scrollLeft < maxScroll - 4);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    updateScrollState();
    const raf = window.requestAnimationFrame(updateScrollState);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateScrollState);
      ro.observe(el);
    }
    window.addEventListener('resize', updateScrollState);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateScrollState);
      ro?.disconnect();
    };
  }, [updateScrollState, children]);

  const scrollByAmount = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const delta = Math.max(180, Math.round(el.clientWidth * 0.6)) * direction;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <div className={`relative flex items-center min-w-0 ${className}`}>
      {canScrollLeft && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 bottom-1 w-10 bg-gradient-to-r from-surface via-surface/85 to-transparent z-10"
          />
          <button
            type="button"
            aria-label={prevAriaLabel}
            onClick={() => scrollByAmount(-1)}
            className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-full bg-surface border border-line-strong shadow-subtle text-ink hover:border-canopy hover:text-canopy dark:hover:text-canopy-bright z-20 shrink-0 mr-1.5 cursor-pointer"
          >
            <CaretLeft weight="bold" className="w-3.5 h-3.5" />
          </button>
        </>
      )}

      <div
        ref={scrollerRef}
        onScroll={updateScrollState}
        role={ariaLabel ? 'region' : undefined}
        aria-label={ariaLabel}
        className="flex-1 flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 select-none scrollbar-thin min-w-0"
      >
        {children}
      </div>

      {canScrollRight && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 sm:right-9 top-0 bottom-1 w-10 bg-gradient-to-l from-surface via-surface/85 to-transparent z-10"
          />
          <button
            type="button"
            aria-label={nextAriaLabel}
            onClick={() => scrollByAmount(1)}
            className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-full bg-surface border border-line-strong shadow-subtle text-ink hover:border-canopy hover:text-canopy dark:hover:text-canopy-bright z-20 shrink-0 ml-1.5 cursor-pointer"
          >
            <CaretRight weight="bold" className="w-3.5 h-3.5" />
          </button>
        </>
      )}
    </div>
  );
};
