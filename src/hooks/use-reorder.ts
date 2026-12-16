import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';

const EDGE = 64;
const MAX_SCROLL_PER_FRAME = 12;

interface Drag {
  id: string;
  from: number;
  to: number;
  offset: number;
  height: number;
}

function move(ids: string[], from: number, to: number): string[] {
  const next = [...ids];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/**
 * Reorders a list by dragging a handle or with its Up and Down arrow keys.
 *
 * While dragging, rows only shift visually; the new order is applied on
 * release. Moving the held row in the page mid-drag would drop the touch.
 *
 * Give the list `listRef`, each row `data-reorder-id` and `getRowStyle`, each
 * handle `getHandleProps`, and the scrolling container `data-scroll-area`.
 */
export function useReorder<T extends HTMLElement>(
  ids: string[],
  onReorder: (ids: string[]) => void
) {
  const listRef = useRef<T>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  /** Where the moved item ended up, for screen readers */
  const [announcement, setAnnouncement] = useState('');

  const session = useRef<{
    update: () => void;
    pointerY: number;
    frame: number;
  } | null>(null);
  const afterRender = useRef<(() => void) | null>(null);

  const findRow = (id: string) =>
    listRef.current?.querySelector<HTMLElement>(
      `[data-reorder-id="${CSS.escape(id)}"]`
    );

  useLayoutEffect(() => {
    afterRender.current?.();
    afterRender.current = null;
  });

  useEffect(
    () => () => {
      if (session.current) cancelAnimationFrame(session.current.frame);
    },
    []
  );

  const start = (id: string, e: PointerEvent<HTMLElement>) => {
    const list = listRef.current;
    if (!list || e.button !== 0 || session.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);

    const scroller = list.closest<HTMLElement>('[data-scroll-area]');
    const rows = ids.map((rowId) => {
      const row = findRow(rowId);
      return { top: row?.offsetTop ?? 0, height: row?.offsetHeight ?? 0 };
    });
    const from = ids.indexOf(id);
    const held = rows[from];
    const startY = e.clientY;
    const startScroll = scroller?.scrollTop ?? 0;

    const update = () => {
      const s = session.current;
      if (!s) return;
      const offset =
        s.pointerY - startY + (scroller?.scrollTop ?? 0) - startScroll;
      const center = held.top + held.height / 2 + offset;
      // The slot whose middle the held row's center has passed
      let to = from;
      rows.forEach((row, i) => {
        const middle = row.top + row.height / 2;
        if (i < from && center < middle) to = Math.min(to, i);
        if (i > from && center > middle) to = Math.max(to, i);
      });
      setDrag({ id, from, to, offset, height: held.height });
    };

    // Scrolls the list while the row is held near its top or bottom edge
    const tick = () => {
      const s = session.current;
      if (!s) return;
      if (scroller) {
        const box = scroller.getBoundingClientRect();
        const past =
          Math.min(0, s.pointerY - (box.top + EDGE)) +
          Math.max(0, s.pointerY - (box.bottom - EDGE));
        if (past) {
          const before = scroller.scrollTop;
          scroller.scrollTop +=
            Math.max(-1, Math.min(1, past / EDGE)) * MAX_SCROLL_PER_FRAME;
          if (scroller.scrollTop !== before) update();
        }
      }
      s.frame = requestAnimationFrame(tick);
    };

    session.current = {
      update,
      pointerY: startY,
      frame: requestAnimationFrame(tick),
    };
    update();
  };

  const end = (apply: boolean) => {
    if (!session.current || !drag) return;
    cancelAnimationFrame(session.current.frame);
    session.current = null;

    const { id, from, to } = drag;
    const row = findRow(id);
    const releasedAt = row?.getBoundingClientRect().top ?? 0;
    // Slide from where it was let go into its place
    afterRender.current = () => {
      const landed = findRow(id);
      if (!landed || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }
      const gap = releasedAt - landed.getBoundingClientRect().top;
      landed.animate(
        [{ transform: `translateY(${gap}px)` }, { transform: 'none' }],
        { duration: 200, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
      );
    };

    setDrag(null);
    if (apply && to !== from) onReorder(move(ids, from, to));
  };

  const handleKeyDown = (id: string, e: KeyboardEvent<HTMLElement>) => {
    const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (!step || drag) return;
    e.preventDefault();
    const from = ids.indexOf(id);
    const to = from + step;
    if (to < 0 || to >= ids.length) return;
    const handle = e.currentTarget;
    // Moving a row in the page takes focus off its handle
    afterRender.current = () => handle.focus();
    onReorder(move(ids, from, to));
    setAnnouncement(`Moved to ${to + 1} of ${ids.length}`);
  };

  const getRowStyle = (id: string): CSSProperties | undefined => {
    if (!drag) return undefined;
    if (id === drag.id) {
      return { transform: `translateY(${drag.offset}px)`, zIndex: 1 };
    }
    const index = ids.indexOf(id);
    let shift = 0;
    if (index > drag.from && index <= drag.to) shift = -drag.height;
    if (index < drag.from && index >= drag.to) shift = drag.height;
    return {
      transform: `translateY(${shift}px)`,
      transition: 'transform 0.2s var(--ease-settle)',
    };
  };

  const getHandleProps = (id: string) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => start(id, e),
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (!session.current) return;
      session.current.pointerY = e.clientY;
      session.current.update();
    },
    onPointerUp: () => end(true),
    onPointerCancel: () => end(false),
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => handleKeyDown(id, e),
  });

  return {
    listRef,
    draggingId: drag?.id ?? null,
    announcement,
    getRowStyle,
    getHandleProps,
  };
}
