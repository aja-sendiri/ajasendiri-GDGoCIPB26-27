import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import {
  getNextTheme,
  runThemeTransition,
  type ThemeMode,
} from '@/hooks/theme-transition';

export type { ThemeMode };

export interface UseThemeOptions {
  readonly followSystem?: boolean;
}

export interface UseThemeResult {
  readonly theme: ThemeMode;
  readonly toggleTheme: () => void;
}

export const THEME_STORAGE_KEY = 'artha-theme';
const DARK_MEDIA_QUERY = '(prefers-color-scheme: dark)';

export function readStoredTheme(): ThemeMode | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored === 'dark' || stored === 'light' ? stored : null;
  } catch {
    return null;
  }
}

export function resolveEffectiveTheme(
  storedTheme: ThemeMode | null,
  systemTheme: ThemeMode,
  followSystemOnly = false,
): ThemeMode {
  if (followSystemOnly) {
    return systemTheme;
  }
  return storedTheme ?? systemTheme;
}

function subscribeSystemTheme(callback: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mediaQuery = window.matchMedia(DARK_MEDIA_QUERY);
  mediaQuery.addEventListener('change', callback);
  return () => {
    mediaQuery.removeEventListener('change', callback);
  };
}

function getSystemThemeSnapshot(): ThemeMode {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia(DARK_MEDIA_QUERY).matches ? 'dark' : 'light';
}

function getSystemThemeServerSnapshot(): ThemeMode {
  return 'light';
}

export function useTheme(options?: UseThemeOptions): UseThemeResult {
  const followSystem = options?.followSystem ?? false;
  const [storedTheme, setStoredTheme] = useState<ThemeMode | null>(readStoredTheme);
  const systemTheme = useSyncExternalStore(
    subscribeSystemTheme,
    getSystemThemeSnapshot,
    getSystemThemeServerSnapshot,
  );
  const theme = resolveEffectiveTheme(storedTheme, systemTheme, followSystem);
  const themeRef = useRef<ThemeMode>(theme);

  useEffect(() => {
    themeRef.current = theme;
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const toggleTheme = useCallback(() => {
    const nextTheme = getNextTheme(themeRef.current);
    themeRef.current = nextTheme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      void 0;
    }
    runThemeTransition({
      nextTheme,
      applyReactState: (resolvedTheme) => {
        flushSync(() => {
          setStoredTheme(resolvedTheme);
        });
      },
    });
  }, []);

  return { theme, toggleTheme };
}
