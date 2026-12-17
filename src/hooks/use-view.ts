import { useCallback, useEffect, useLayoutEffect, useState } from 'react';

const SCREENS = ['insights', 'recipes', 'recipe'] as const;

type Screen = (typeof SCREENS)[number];
export type View = 'log' | Screen;

function readView(): View {
  const state = window.history.state as { view?: unknown } | null;
  return SCREENS.find((screen) => screen === state?.view) ?? 'log';
}

/** Which screen is showing. The others open over the log, so Back closes them. */
export function useView() {
  const [view, setView] = useState<View>('log');

  useEffect(() => {
    const update = () => setView(readView());
    update();
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, []);

  // In braces because newer browsers return a promise from scrollTo, which
  // React would take for a cleanup function
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  const openScreen = useCallback((screen: Screen) => {
    window.history.pushState({ view: screen }, '');
    setView(screen);
  }, []);

  const closeScreen = useCallback(() => window.history.back(), []);

  return { view, openScreen, closeScreen };
}
