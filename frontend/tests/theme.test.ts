import { beforeEach, describe, expect, test } from 'bun:test';
import {
  resolveEffectiveTheme,
  resolveStoredThemeOverride,
  resolveThemeFromPreference,
  resolveThemePreference,
} from '@/hooks/useTheme';
import {
  THEME_SWEEP_CLASS,
  THEME_SWITCHING_CLASS,
  THEME_TRANSITION_DURATION_MS,
  getNextTheme,
  getThemeTransitionDirection,
  resetThemeTransitionController,
  runThemeTransition,
  shouldUseViewTransition,
  type ThemeTransitionDirection,
  type ThemeTransitionEnv,
} from '@/hooks/theme-transition';

interface Deferred<T> {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
  readonly reject: (reason?: unknown) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolveFn!: (value: T) => void;
  let rejectFn!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolve, reject) => {
    resolveFn = resolve;
    rejectFn = reject;
  });
  return { promise, resolve: resolveFn, reject: rejectFn };
}

function createFakeEnv(options?: {
  readonly reducedMotion?: boolean;
  readonly withStartViewTransition?: boolean;
}) {
  const classes = new Set<string>();
  const dataset: Record<string, string | undefined> = {};
  const sweeps: Array<{ direction: ThemeTransitionDirection; removed: boolean }> = [];
  const rafQueue: Array<() => void> = [];
  const skippedCalls: number[] = [];
  const transitions: Array<{ ready: Deferred<void>; finished: Deferred<void> }> = [];

  const env: ThemeTransitionEnv = {
    classList: {
      add: (token) => {
        classes.add(token);
      },
      remove: (token) => {
        classes.delete(token);
      },
      toggle: (token, force) => {
        const next = force ?? !classes.has(token);
        if (next) {
          classes.add(token);
        } else {
          classes.delete(token);
        }
      },
    },
    dataset,
    mountSweep: (direction) => {
      const record = { direction, removed: false };
      sweeps.push(record);
      return {
        remove: () => {
          record.removed = true;
        },
      };
    },
    ...(options?.withStartViewTransition
      ? {
          startViewTransition: (cb: () => void) => {
            cb();
            const ready = createDeferred<void>();
            const finished = createDeferred<void>();
            const idx = transitions.length;
            transitions.push({ ready, finished });
            return {
              ready: ready.promise,
              finished: finished.promise,
              skipTransition: () => {
                skippedCalls.push(idx);
                finished.reject(new Error('skipped'));
              },
            };
          },
        }
      : {}),
    prefersReducedMotion: () => options?.reducedMotion ?? false,
    requestAnimationFrame: (cb: () => void) => {
      rafQueue.push(cb);
      return rafQueue.length;
    },
    cancelAnimationFrame: () => {},
  };

  const flushRafs = () => {
    while (rafQueue.length > 0) {
      const next = rafQueue.shift();
      next?.();
    }
  };

  return {
    env,
    classes,
    dataset,
    sweeps,
    skippedCalls,
    transitions,
    flushRafs,
  };
}

describe('theme transition helpers', () => {
  beforeEach(() => {
    resetThemeTransitionController();
  });

  test('exports 1250ms duration and pure direction helpers', () => {
    expect(THEME_TRANSITION_DURATION_MS).toBe(1250);
    expect(getNextTheme('light')).toBe('dark');
    expect(getNextTheme('dark')).toBe('light');
    expect(getThemeTransitionDirection('dark')).toBe('to-dark');
    expect(getThemeTransitionDirection('light')).toBe('to-light');
    expect(shouldUseViewTransition(true, false)).toBe(true);
    expect(shouldUseViewTransition(true, true)).toBe(false);
    expect(shouldUseViewTransition(false, false)).toBe(false);
  });

  test('falls back to instant switch with theme-switching class when startViewTransition is unavailable', () => {
    const fake = createFakeEnv({ withStartViewTransition: false });
    const applied: string[] = [];

    const mode = runThemeTransition({
      nextTheme: 'dark',
      applyReactState: (next) => {
        applied.push(next);
      },
      env: fake.env,
    });

    expect(mode).toBe('instant');
    expect(applied).toEqual(['dark']);
    expect(fake.classes.has('dark')).toBe(true);
    expect(fake.classes.has(THEME_SWITCHING_CLASS)).toBe(true);
    expect(fake.dataset.themeTransition).toBeUndefined();
    expect(fake.sweeps).toHaveLength(0);

    fake.flushRafs();
    expect(fake.classes.has(THEME_SWITCHING_CLASS)).toBe(false);
  });

  test('respects prefers-reduced-motion without creating view transition or sweep overlay', () => {
    const fake = createFakeEnv({ withStartViewTransition: true, reducedMotion: true });

    const mode = runThemeTransition({
      nextTheme: 'light',
      applyReactState: () => {},
      env: fake.env,
    });

    expect(mode).toBe('instant');
    expect(fake.transitions).toHaveLength(0);
    expect(fake.sweeps).toHaveLength(0);
    expect(fake.classes.has(THEME_SWITCHING_CLASS)).toBe(true);
    fake.flushRafs();
    expect(fake.classes.has(THEME_SWITCHING_CLASS)).toBe(false);
  });

  test('runs view transition with brand sweep and cleans up on ready and finished', async () => {
    expect(THEME_SWEEP_CLASS).toBe('theme-brand-sweep');
    const fake = createFakeEnv({ withStartViewTransition: true, reducedMotion: false });

    const mode = runThemeTransition({
      nextTheme: 'dark',
      applyReactState: () => {},
      env: fake.env,
    });

    expect(mode).toBe('view-transition');
    expect(fake.dataset.themeTransition).toBe('to-dark');
    expect(fake.classes.has('dark')).toBe(true);
    expect(fake.classes.has(THEME_SWITCHING_CLASS)).toBe(true);
    expect(fake.sweeps).toEqual([{ direction: 'to-dark', removed: false }]);

    fake.transitions[0]?.ready.resolve();
    await Promise.resolve();
    expect(fake.classes.has(THEME_SWITCHING_CLASS)).toBe(false);
    expect(fake.sweeps[0]?.removed).toBe(false);

    fake.transitions[0]?.finished.resolve();
    await Promise.resolve();
    expect(fake.sweeps[0]?.removed).toBe(true);
    expect(fake.dataset.themeTransition).toBeUndefined();
  });

  test('skips previous transition and prevents stale cleanup on rapid double toggle', async () => {
    const fake = createFakeEnv({ withStartViewTransition: true, reducedMotion: false });

    runThemeTransition({
      nextTheme: 'dark',
      applyReactState: () => {},
      env: fake.env,
    });
    runThemeTransition({
      nextTheme: 'light',
      applyReactState: () => {},
      env: fake.env,
    });

    expect(fake.skippedCalls).toEqual([0]);
    expect(fake.sweeps[0]?.removed).toBe(true);
    expect(fake.sweeps[1]?.removed).toBe(false);
    expect(fake.dataset.themeTransition).toBe('to-light');

    await Promise.resolve();
    expect(fake.dataset.themeTransition).toBe('to-light');
    expect(fake.sweeps[1]?.removed).toBe(false);

    fake.transitions[1]?.finished.resolve();
    await Promise.resolve();
    expect(fake.sweeps[1]?.removed).toBe(true);
    expect(fake.dataset.themeTransition).toBeUndefined();
  });

  test('follows system theme initially and preserves explicit user override', () => {
    expect(resolveEffectiveTheme(null, 'dark')).toBe('dark');
    expect(resolveEffectiveTheme(null, 'light')).toBe('light');
    expect(resolveEffectiveTheme('light', 'dark')).toBe('light');
    expect(resolveEffectiveTheme('dark', 'light')).toBe('dark');
  });

  test('clears stored override when toggled back to match system theme', () => {
    expect(resolveStoredThemeOverride('dark', 'dark')).toBeNull();
    expect(resolveStoredThemeOverride('light', 'light')).toBeNull();
    expect(resolveStoredThemeOverride('light', 'dark')).toBe('light');
    expect(resolveStoredThemeOverride('dark', 'light')).toBe('dark');
  });

  test('resolves three-state theme preference between system, light, and dark', () => {
    expect(resolveThemePreference(null)).toBe('system');
    expect(resolveThemePreference('light')).toBe('light');
    expect(resolveThemePreference('dark')).toBe('dark');
    expect(resolveThemeFromPreference('system', 'dark')).toEqual({
      nextTheme: 'dark',
      nextOverride: null,
    });
    expect(resolveThemeFromPreference('system', 'light')).toEqual({
      nextTheme: 'light',
      nextOverride: null,
    });
    expect(resolveThemeFromPreference('light', 'light')).toEqual({
      nextTheme: 'light',
      nextOverride: 'light',
    });
    expect(resolveThemeFromPreference('dark', 'dark')).toEqual({
      nextTheme: 'dark',
      nextOverride: 'dark',
    });
  });
});
