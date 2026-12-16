import { useEffect, useRef } from 'react';

/**
 * Publishes the bottom area's height as --dock-h. It grows with photos, long
 * messages and notices, and the log and toast need to stay clear of it.
 */
export function useDockHeight() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dock = ref.current;
    if (!dock) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() =>
      root.style.setProperty('--dock-h', `${dock.offsetHeight}px`)
    );
    observer.observe(dock);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--dock-h');
    };
  }, []);

  return ref;
}
