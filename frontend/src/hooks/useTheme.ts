import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import {
  getNextTheme,
  runThemeTransition,
  type ThemeMode,
} from '@/hooks/theme-transition';

export type { ThemeMode };
export type ThemePreference = 'system' | ThemeMode;

export interface UseThemeResult {
  readonly theme: ThemeMode;
  readonly systemTheme: ThemeMode;
  readonly preference: ThemePreference;
  readonly setThemePreference: (preference: ThemePreference) => void;
  readonly toggleTheme: () => void;
}

export const THEME_STORAGE_KEY = 'artha-theme-override';
const LEGACY_THEME_STORAGE_KEY = 'artha-theme';
const DARK_MEDIA_QUERY = '(prefers-color-scheme: dark)';
const THEME_CHANGE_EVENT = 'artha-theme-change';

let themeChangeSequence = 0;
let themePreferenceSyncWriter: ((preference: ThemePreference) => void) | null = null;

export function getThemeChangeSequence(): number {
  return themeChangeSequence;
}

export function resetThemeChangeSequenceForTests(): void {
  themeChangeSequence = 0;
}

export function setThemePreferenceSyncWriter(
  writer: ((preference: ThemePreference) => void) | null,
): void {
  themePreferenceSyncWriter = writer;
}

export function applySyncedThemePreference(
  preference: ThemePreference,
  expectedSequence: number,
): boolean {
  if (themeChangeSequence !== expectedSequence) {
    return false;
  }
  const nextOverride: ThemeMode | null = preference === 'system' ? null : preference;
  writeStoredThemeOverride(nextOverride);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }
  return true;
}

export function readStoredTheme(): ThemeMode | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    window.localStorage.removeItem(LEGACY_THEME_STORAGE_KEY);
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored === 'dark' || stored === 'light' ? stored : null;
  } catch {
    return null;
  }
}

export function resolveEffectiveTheme(
  storedTheme: ThemeMode | null,
  systemTheme: ThemeMode,
): ThemeMode {
  return storedTheme ?? systemTheme;
}

export function resolveStoredThemeOverride(
  nextTheme: ThemeMode,
  systemTheme: ThemeMode,
): ThemeMode | null {
  return nextTheme === systemTheme ? null : nextTheme;
}

export function resolveThemePreference(storedTheme: ThemeMode | null): ThemePreference {
  return storedTheme ?? 'system';
}

export function resolveThemeFromPreference(
  preference: ThemePreference,
  systemTheme: ThemeMode,
): { readonly nextTheme: ThemeMode; readonly nextOverride: ThemeMode | null } {
  if (preference === 'system') {
    return { nextTheme: systemTheme, nextOverride: null };
  }
  return { nextTheme: preference, nextOverride: preference };
}

function subscribeStoredTheme(callback: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === THEME_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener('storage', handleStorage);
  window.addEventListener(THEME_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, callback);
  };
}

function getStoredThemeServerSnapshot(): ThemeMode | null {
  return null;
}

function writeStoredThemeOverride(nextOverride: ThemeMode | null): void {
  try {
    if (nextOverride === null) {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextOverride);
    }
  } catch {
    void 0;
  }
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

export function useTheme(): UseThemeResult {
  const storedTheme = useSyncExternalStore(
    subscribeStoredTheme,
    readStoredTheme,
    getStoredThemeServerSnapshot,
  );
  const systemTheme = useSyncExternalStore(
    subscribeSystemTheme,
    getSystemThemeSnapshot,
    getSystemThemeServerSnapshot,
  );
  const theme = resolveEffectiveTheme(storedTheme, systemTheme);
  const preference = resolveThemePreference(storedTheme);
  const themeRef = useRef<ThemeMode>(theme);
  const systemThemeRef = useRef<ThemeMode>(systemTheme);

  useEffect(() => {
    themeRef.current = theme;
    systemThemeRef.current = systemTheme;
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme, systemTheme]);

  const applyThemeChange = useCallback(
    (nextTheme: ThemeMode, nextOverride: ThemeMode | null) => {
      const previousTheme = themeRef.current;
      themeRef.current = nextTheme;
      writeStoredThemeOverride(nextOverride);
      const notify = () => {
        window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
      };
      if (nextTheme === previousTheme) {
        notify();
        return;
      }
      runThemeTransition({
        nextTheme,
        applyReactState: () => {
          flushSync(notify);
        },
      });
    },
    [],
  );

  const setThemePreference = useCallback(
    (nextPreference: ThemePreference) => {
      themeChangeSequence += 1;
      const { nextTheme, nextOverride } = resolveThemeFromPreference(
        nextPreference,
        systemThemeRef.current,
      );
      applyThemeChange(nextTheme, nextOverride);
      themePreferenceSyncWriter?.(nextPreference);
    },
    [applyThemeChange],
  );

  const toggleTheme = useCallback(() => {
    themeChangeSequence += 1;
    const nextTheme = getNextTheme(themeRef.current);
    const nextOverride = resolveStoredThemeOverride(nextTheme, systemThemeRef.current);
    applyThemeChange(nextTheme, nextOverride);
    themePreferenceSyncWriter?.(nextOverride ?? 'system');
  }, [applyThemeChange]);

  return { theme, systemTheme, preference, setThemePreference, toggleTheme };
}
