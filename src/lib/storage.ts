import { isDemoMode } from './demo/demo-mode';

/**
 * The only place that touches localStorage. Failures (private mode, quota) are
 * ignored because every stored value has a default.
 *
 * Demo mode uses separate keys so sample favorites and targets can never
 * replace real ones, or be pushed to the real Drive backup later.
 */
function storageKey(key: string): string {
  return isDemoMode() ? `demo:${key}` : key;
}

export function readStorage(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(storageKey(key));
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(key), value);
  } catch {
    // Ignore storage quota errors
  }
}

export function removeStorage(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(storageKey(key));
  } catch {
    // Ignore unavailable storage
  }
}
