import { useCallback } from 'react';

/**
 * Publishes the bottom area's height as --dock-h. It grows with photos, long
 * messages and notices, and the log and toast need to stay clear of it.
 * A callback, since a screen can show its bottom area later.
 */
export function useDockHeight() {
  return useCallback((dock: HTMLDivElement | null) => {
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
}
