import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

/** Movement before a touch counts as a swipe rather than a tap or scroll */
const SLOP = 10;
/** How far to swipe before letting go does something */
const ARM_AT = 88;

interface UseSwipeOptions {
  onSwipeLeft: () => void;
  onSwipeRight: () => void;
  disabled?: boolean;
}

interface Swipe {
  pointerId: number;
  startX: number;
  startY: number;
  active: boolean;
  offset: number;
}

/**
 * Swiping a row left or right. The row follows the finger, and the action runs
 * on release once it has moved far enough; otherwise it slides back.
 *
 * Touch and pen only, so every swipe also needs a button. Anything inside with
 * `data-no-swipe`, such as a drag handle, keeps its own gesture. Writes to the
 * page directly so following the finger never waits for a render: `rootRef`
 * gets `data-swipe="left|right"` and `data-armed`.
 */
export function useSwipe({
  onSwipeLeft,
  onSwipeRight,
  disabled = false,
}: UseSwipeOptions) {
  const rootRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const swipe = useRef<Swipe | null>(null);
  const returning = useRef<Animation | null>(null);
  const justSwiped = useRef(false);

  useEffect(() => () => returning.current?.cancel(), []);

  const follow = (dx: number) => {
    const root = rootRef.current;
    const surface = surfaceRef.current;
    if (!root || !surface) return;
    const distance = Math.abs(dx);
    // Moves less for each step once armed, so it feels like it has caught
    const shown = Math.min(distance, ARM_AT) + Math.max(0, distance - ARM_AT) / 3;
    surface.style.transform = `translateX(${Math.sign(dx) * shown}px)`;
    root.dataset.swipe = dx < 0 ? 'left' : 'right';

    const isArmed = distance >= ARM_AT;
    if (isArmed && !root.hasAttribute('data-armed')) navigator.vibrate?.(8);
    root.toggleAttribute('data-armed', isArmed);
  };

  const slideBack = () => {
    const root = rootRef.current;
    const surface = surfaceRef.current;
    if (!root || !surface) return;
    const from = surface.style.transform;
    const reset = () => {
      delete root.dataset.swipe;
      root.removeAttribute('data-armed');
    };
    surface.style.transform = '';
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      reset();
      return;
    }
    returning.current = surface.animate(
      [{ transform: from }, { transform: 'none' }],
      { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
    );
    returning.current.onfinish = reset;
  };

  const handlers = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      justSwiped.current = false;
      if (disabled || e.pointerType === 'mouse' || !e.isPrimary) return;
      if ((e.target as Element).closest('[data-no-swipe]')) return;
      swipe.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        active: false,
        offset: 0,
      };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const s = swipe.current;
      if (!s || e.pointerId !== s.pointerId) return;
      const dx = e.clientX - s.startX;
      const dy = e.clientY - s.startY;
      if (!s.active) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < SLOP) return;
        if (Math.abs(dx) < Math.abs(dy) * 1.2) {
          swipe.current = null;
          return;
        }
        s.active = true;
        // Start from here, so the row doesn't jump by the distance so far
        s.startX = e.clientX;
        justSwiped.current = true;
        returning.current?.cancel();
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      s.offset = dx;
      follow(dx);
    },
    onPointerUp: () => {
      const s = swipe.current;
      swipe.current = null;
      if (!s?.active) return;
      slideBack();
      if (s.offset <= -ARM_AT) onSwipeLeft();
      else if (s.offset >= ARM_AT) onSwipeRight();
    },
    onPointerCancel: () => {
      const wasActive = swipe.current?.active;
      swipe.current = null;
      if (wasActive) slideBack();
    },
    // Letting go over a button must not also press it
    onClickCapture: (e: MouseEvent<HTMLElement>) => {
      if (!justSwiped.current) return;
      justSwiped.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };

  return { rootRef, surfaceRef, handlers };
}
