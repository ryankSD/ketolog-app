import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Collapses the waterline to a strip of compact numbers as the page scrolls,
 * and keeps it that way when the day or the log changes.
 *
 * Writes styles directly instead of through React state, so scrolling never
 * waits for a render. On wide screens nothing collapses and this does nothing.
 */
export function useWaterlineScroll(
  dayKey: string,
  entries: unknown,
  openMeals: unknown
) {
  const screenRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLElement>(null);
  const waterlineRef = useRef<HTMLElement>(null);
  const compactRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLElement>(null);

  // The last position the user chose, before shorter content can clamp it
  const scrollY = useRef(0);
  const lastDayKey = useRef(dayKey);

  /** How far the page scrolls before the waterline is fully collapsed. */
  const getSpan = useCallback(() => {
    const waterline = waterlineRef.current;
    const compact = compactRef.current;
    const bar = barRef.current;
    if (!waterline || !compact?.offsetHeight || !bar) return 0;
    return waterline.offsetHeight - compact.offsetHeight - bar.offsetHeight;
  }, []);

  const paint = useCallback(() => {
    const span = getSpan();
    const progress = span ? window.scrollY / span : 0;
    const compactOpacity = clamp01((progress - 0.42) / 0.16);
    const compact = compactRef.current;
    if (compact) {
      compact.style.opacity = String(compactOpacity);
      compact.style.visibility = compactOpacity ? 'visible' : 'hidden';
    }
    waterlineRef.current?.style.setProperty(
      '--numbers',
      String(1 - clamp01((progress - 0.26) / 0.16))
    );
    screenRef.current?.toggleAttribute(
      'data-scrolled',
      span > 0 && window.scrollY > span + 2
    );
  }, [getSpan]);

  /** On days with little to scroll, leaves just enough room to collapse. */
  const makeRoom = useCallback(
    (y: number) => {
      const list = listRef.current;
      if (!list) return;
      const span = getSpan();
      list.style.minHeight = '';
      const extra =
        list.getBoundingClientRect().bottom + window.scrollY - window.innerHeight;
      if (span && extra < span && (extra > 0 || y > 1)) {
        list.style.minHeight = `${list.offsetHeight + span - extra}px`;
      }
    },
    [getSpan]
  );

  const moveTo = useCallback(
    (y: number) => {
      makeRoom(y);
      if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
      scrollY.current = window.scrollY;
      paint();
    },
    [makeRoom, paint]
  );

  // Before the browser paints, so the pinned areas never jump under a finger
  useLayoutEffect(() => {
    const isNewDay = lastDayKey.current !== dayKey;
    lastDayKey.current = dayKey;
    moveTo(isNewDay ? Math.min(scrollY.current, getSpan()) : scrollY.current);
  }, [dayKey, entries, openMeals, getSpan, moveTo]);

  useEffect(() => {
    let span = getSpan();

    const handleScroll = () => {
      scrollY.current = window.scrollY;
      paint();
    };

    // Never rest half collapsed: settle open or closed
    const settle = () => {
      const y = window.scrollY;
      const full = getSpan();
      if (!full || y <= 1 || y >= full - 1) return;
      window.scrollTo({
        top: y < full / 2 ? 0 : full,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
    };

    // The keyboard opening also lands here. Stay collapsed if we were.
    const handleResize = () => {
      const wasCollapsed = span > 0 && scrollY.current >= span - 1;
      span = getSpan();
      moveTo(wasCollapsed ? Math.max(scrollY.current, span) : scrollY.current);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize);

    // Older iPhones have no scrollend event: wait for a pause with no finger down
    let stopSettling: () => void;
    if ('onscrollend' in window) {
      window.addEventListener('scrollend', settle);
      stopSettling = () => window.removeEventListener('scrollend', settle);
    } else {
      const page: Window = window;
      let timer = 0;
      let touching = false;
      const restart = () => {
        page.clearTimeout(timer);
        if (!touching) timer = page.setTimeout(settle, 140);
      };
      const handleTouch = (e: TouchEvent) => {
        touching = e.touches.length > 0;
        restart();
      };
      const touchEvents = ['touchstart', 'touchend', 'touchcancel'] as const;
      page.addEventListener('scroll', restart, { passive: true });
      for (const type of touchEvents) {
        page.addEventListener(type, handleTouch, { passive: true });
      }
      stopSettling = () => {
        page.clearTimeout(timer);
        page.removeEventListener('scroll', restart);
        for (const type of touchEvents) {
          page.removeEventListener(type, handleTouch);
        }
      };
    }

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
      stopSettling();
    };
  }, [getSpan, moveTo, paint]);

  const expand = useCallback(() => {
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  }, []);

  return { screenRef, barRef, waterlineRef, compactRef, listRef, expand };
}
