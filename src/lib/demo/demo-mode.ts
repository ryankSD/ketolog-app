/**
 * Sample-data mode: `?demo=1` on the development server only.
 * Production builds always return false, so the demo code is never reachable.
 */
export function isDemoMode(): boolean {
  if (process.env.NODE_ENV !== 'development') return false;
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('demo') === '1';
}
