import { readStorage, writeStorage } from './storage';

export type Theme = 'system' | 'light' | 'dark';

const THEME_STORAGE_KEY = 'ketolog_theme_v1';

/** The phone's status bar. Matches --color-air, the top bar's color */
export const STATUS_BAR_COLORS = { light: '#c8dde0', dark: '#1c3742' };

export function loadTheme(): Theme {
  const saved = readStorage(THEME_STORAGE_KEY);
  return saved === 'light' || saved === 'dark' ? saved : 'system';
}

export function saveTheme(theme: Theme): void {
  writeStorage(THEME_STORAGE_KEY, theme);
}

/**
 * Switches the page's colors (see data-theme in globals.css) and the status
 * bar. Also sent to the browser as text by THEME_SCRIPT, so it can only use
 * its own arguments and browser features.
 */
function setPageTheme(theme: string | null, colors: typeof STATUS_BAR_COLORS) {
  const root = document.documentElement;
  document.getElementById('theme-status-bar')?.remove();
  if (theme !== 'light' && theme !== 'dark') {
    root.removeAttribute('data-theme');
    return;
  }
  root.setAttribute('data-theme', theme);
  // Browsers use the first match, so this wins over the system colors that
  // layout.tsx sets, without changing tags React manages
  const meta = document.createElement('meta');
  meta.id = 'theme-status-bar';
  meta.name = 'theme-color';
  meta.content = colors[theme];
  document.head.prepend(meta);
}

export function applyTheme(theme: Theme): void {
  setPageTheme(theme, STATUS_BAR_COLORS);
}

/**
 * Runs before the first paint, so a chosen theme doesn't flash the other one.
 * The app's code hasn't loaded by then, which is why this reads localStorage
 * itself instead of through storage.ts. It ignores demo mode's separate
 * storage; use-theme.ts corrects that once the app starts.
 */
export const THEME_SCRIPT = `try{(${setPageTheme.toString()})(localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)}),${JSON.stringify(STATUS_BAR_COLORS)})}catch{}`;
