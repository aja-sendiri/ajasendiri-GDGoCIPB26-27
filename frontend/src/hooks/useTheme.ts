import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  getNextTheme,
  runThemeTransition,
  type ThemeMode,
} from '@/hooks/theme-transition';

export type { ThemeMode };

export interface UseThemeResult {
  readonly theme: ThemeMode;
  readonly toggleTheme: () => void;
}

const STORAGE_KEY = 'artha-theme';

function readInitialTheme(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') {
      return stored;
    }
  } catch {
    return 'light';
  }

  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function useTheme(): UseThemeResult {
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const themeRef = useRef<ThemeMode>(theme);

  useEffect(() => {
    themeRef.current = theme;
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      return;
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    const nextTheme = getNextTheme(themeRef.current);
    themeRef.current = nextTheme;
    runThemeTransition({
      nextTheme,
      applyReactState: (resolvedTheme) => {
        flushSync(() => {
          setTheme(resolvedTheme);
        });
      },
    });
  }, []);

  return { theme, toggleTheme };
}
