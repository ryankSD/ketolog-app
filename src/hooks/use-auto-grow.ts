import { useEffect, useRef } from 'react';

const MAX_TEXT_HEIGHT = 120;

/** A text box that grows with its message, up to a limit. */
export function useAutoGrow(value: string) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = '';
    el.style.height = `${Math.min(el.scrollHeight, MAX_TEXT_HEIGHT)}px`;
  }, [value]);
  return ref;
}
