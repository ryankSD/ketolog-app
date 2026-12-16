import { useCallback, useEffect, useRef, useState } from 'react';

const SHOW_MS = 2800;
const SHOW_WITH_UNDO_MS = 6000;

export interface Toast {
  text: string;
  undo?: () => void;
  open: boolean;
}

/** Shows a message and returns its id, for dismissing that one only. */
export type ShowToast = (text: string, undo?: () => void) => number;

/** One short confirmation at a time, optionally with Undo. */
export function useToast() {
  const [toast, setToast] = useState<Toast>({ text: '', open: false });
  const timer = useRef(0);
  const currentId = useRef(0);

  // Keeps the text while the message fades out
  const dismiss = useCallback((id?: number) => {
    if (id !== undefined && id !== currentId.current) return;
    window.clearTimeout(timer.current);
    setToast((prev) => ({ ...prev, open: false }));
  }, []);

  const show = useCallback<ShowToast>(
    (text, undo) => {
      window.clearTimeout(timer.current);
      setToast({ text, undo, open: true });
      timer.current = window.setTimeout(
        () => dismiss(),
        undo ? SHOW_WITH_UNDO_MS : SHOW_MS
      );
      return ++currentId.current;
    },
    [dismiss]
  );

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return { toast, show, dismiss };
}
