import { useCallback, useEffect, useState } from 'react';
import { applyTheme, loadTheme, saveTheme, type Theme } from '@/lib/theme';

/** Light, dark, or the phone's own setting. Remembered on this device. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>('system');

  // Loaded after mount because storage isn't available while server rendering
  useEffect(() => {
    const saved = loadTheme();
    setTheme(saved);
    applyTheme(saved);
  }, []);

  const changeTheme = useCallback((next: Theme) => {
    setTheme(next);
    saveTheme(next);
    applyTheme(next);
  }, []);

  return { theme, changeTheme };
}
