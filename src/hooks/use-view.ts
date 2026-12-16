import { useCallback, useEffect, useLayoutEffect, useState } from 'react';

export type View = 'log' | 'insights';

function readView(): View {
  const state: unknown = window.history.state;
  return typeof state === 'object' &&
    state !== null &&
    (state as { view?: unknown }).view === 'insights'
    ? 'insights'
    : 'log';
}

/** Which screen is showing. Insights opens over the log, so Back closes it. */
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

  const openInsights = useCallback(() => {
    window.history.pushState({ view: 'insights' }, '');
    setView('insights');
  }, []);

  const closeInsights = useCallback(() => window.history.back(), []);

  return { view, openInsights, closeInsights };
}
