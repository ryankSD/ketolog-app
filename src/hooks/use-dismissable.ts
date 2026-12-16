import { useEffect, useRef } from 'react';

interface Closeable {
  onclose: (() => void) | null;
  destroy: () => void;
}

/**
 * Closes a small menu on a press outside it, Escape, or Android Back.
 * Sheets don't need this; the native dialog already does it.
 */
export function useDismissable<T extends HTMLElement>(
  open: boolean,
  onDismiss: () => void
) {
  const ref = useRef<T>(null);
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  });

  useEffect(() => {
    if (!open) return;
    const dismiss = () => dismissRef.current();

    const handlePress = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) dismiss();
    };
    document.addEventListener('pointerdown', handlePress);

    // CloseWatcher covers both Escape and Android Back where it exists
    const { CloseWatcher } = window as Window & {
      CloseWatcher?: new () => Closeable;
    };
    const watcher = CloseWatcher ? new CloseWatcher() : null;
    if (watcher) watcher.onclose = dismiss;
    const handleKey = (e: KeyboardEvent) => {
      if (!watcher && e.key === 'Escape') dismiss();
    };
    document.addEventListener('keydown', handleKey);

    return () => {
      document.removeEventListener('pointerdown', handlePress);
      document.removeEventListener('keydown', handleKey);
      watcher?.destroy();
    };
  }, [open]);

  return ref;
}
