export type ThemeMode = 'light' | 'dark';
export type ThemeTransitionDirection = 'to-dark' | 'to-light';

export const THEME_TRANSITION_DURATION_MS = 1250;
export const THEME_SWITCHING_CLASS = 'theme-switching';
export const THEME_SWEEP_CLASS = 'theme-emerald-sweep';
export const THEME_TRANSITION_DATA_ATTR = 'themeTransition';

export interface ThemeClassListLike {
  add(token: string): void;
  remove(token: string): void;
  toggle(token: string, force?: boolean): void;
}

export interface ThemeSweepHandle {
  remove(): void;
}

export interface ViewTransitionLike {
  readonly ready: Promise<void>;
  readonly finished: Promise<void>;
  readonly skipTransition?: () => void;
}

export interface ThemeTransitionEnv {
  readonly classList: ThemeClassListLike;
  readonly dataset: Record<string, string | undefined>;
  readonly mountSweep: (direction: ThemeTransitionDirection) => ThemeSweepHandle;
  readonly startViewTransition?: (updateCallback: () => void) => ViewTransitionLike;
  readonly prefersReducedMotion: () => boolean;
  readonly requestAnimationFrame?: (callback: () => void) => number;
  readonly cancelAnimationFrame?: (id: number) => void;
}

interface TransitionControllerState {
  activeToken: number;
  activeTransition: ViewTransitionLike | null;
  sweepHandle: ThemeSweepHandle | null;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
  rafId1: number | null;
  rafId2: number | null;
}

const controllerState: TransitionControllerState = {
  activeToken: 0,
  activeTransition: null,
  sweepHandle: null,
  cleanupTimer: null,
  rafId1: null,
  rafId2: null,
};

export function getNextTheme(current: ThemeMode): ThemeMode {
  return current === 'dark' ? 'light' : 'dark';
}

export function getThemeTransitionDirection(
  nextTheme: ThemeMode,
): ThemeTransitionDirection {
  return nextTheme === 'dark' ? 'to-dark' : 'to-light';
}

export function shouldUseViewTransition(
  hasStartViewTransition: boolean,
  prefersReducedMotion: boolean,
): boolean {
  return hasStartViewTransition && !prefersReducedMotion;
}

function createBrowserThemeEnv(): ThemeTransitionEnv {
  const startViewTransition =
    typeof document.startViewTransition === 'function'
      ? (updateCallback: () => void): ViewTransitionLike =>
          document.startViewTransition(updateCallback)
      : undefined;

  return {
    classList: document.documentElement.classList,
    dataset: document.documentElement.dataset,
    mountSweep: (direction) => {
      const element = document.createElement('div');
      element.className = THEME_SWEEP_CLASS;
      element.setAttribute('aria-hidden', 'true');
      element.dataset.direction = direction;
      document.body.appendChild(element);
      return element;
    },
    ...(startViewTransition !== undefined ? { startViewTransition } : {}),
    prefersReducedMotion: () =>
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    ...(typeof window.requestAnimationFrame === 'function'
      ? {
          requestAnimationFrame: (callback: () => void) =>
            window.requestAnimationFrame(callback),
        }
      : {}),
    ...(typeof window.cancelAnimationFrame === 'function'
      ? {
          cancelAnimationFrame: (id: number) => {
            window.cancelAnimationFrame(id);
          },
        }
      : {}),
  };
}

function cancelPendingRafs(env: ThemeTransitionEnv): void {
  const cancelRaf = env.cancelAnimationFrame;
  if (typeof cancelRaf === 'function') {
    if (controllerState.rafId1 !== null) {
      cancelRaf(controllerState.rafId1);
    }
    if (controllerState.rafId2 !== null) {
      cancelRaf(controllerState.rafId2);
    }
  }
  controllerState.rafId1 = null;
  controllerState.rafId2 = null;
}

function clearSweepHandle(): void {
  if (controllerState.sweepHandle !== null) {
    controllerState.sweepHandle.remove();
    controllerState.sweepHandle = null;
  }
}

function clearCleanupTimer(): void {
  if (controllerState.cleanupTimer !== null) {
    clearTimeout(controllerState.cleanupTimer);
    controllerState.cleanupTimer = null;
  }
}

function finalizeTransition(env: ThemeTransitionEnv, token: number): void {
  if (controllerState.activeToken !== token) {
    return;
  }
  cancelPendingRafs(env);
  clearCleanupTimer();
  clearSweepHandle();
  env.classList.remove(THEME_SWITCHING_CLASS);
  delete env.dataset[THEME_TRANSITION_DATA_ATTR];
  controllerState.activeTransition = null;
}

function scheduleRemoveSwitchingClass(env: ThemeTransitionEnv, token: number): void {
  cancelPendingRafs(env);
  const requestRaf = env.requestAnimationFrame;
  if (typeof requestRaf !== 'function') {
    if (controllerState.activeToken === token) {
      env.classList.remove(THEME_SWITCHING_CLASS);
    }
    return;
  }

  controllerState.rafId1 = requestRaf(() => {
    controllerState.rafId1 = null;
    if (controllerState.activeToken !== token) {
      return;
    }
    controllerState.rafId2 = requestRaf(() => {
      controllerState.rafId2 = null;
      if (controllerState.activeToken === token) {
        env.classList.remove(THEME_SWITCHING_CLASS);
      }
    });
  });
}

export function resetThemeTransitionController(env?: ThemeTransitionEnv): void {
  controllerState.activeToken += 1;
  clearCleanupTimer();
  clearSweepHandle();
  if (env !== undefined) {
    cancelPendingRafs(env);
    env.classList.remove(THEME_SWITCHING_CLASS);
    delete env.dataset[THEME_TRANSITION_DATA_ATTR];
  }
  controllerState.activeTransition = null;
}

export interface RunThemeTransitionOptions {
  readonly nextTheme: ThemeMode;
  readonly applyReactState: (nextTheme: ThemeMode) => void;
  readonly env?: ThemeTransitionEnv;
}

export function runThemeTransition({
  nextTheme,
  applyReactState,
  env,
}: RunThemeTransitionOptions): 'view-transition' | 'instant' {
  const activeEnv = env ?? createBrowserThemeEnv();

  if (controllerState.activeTransition !== null) {
    const previous = controllerState.activeTransition;
    controllerState.activeTransition = null;
    try {
      previous.skipTransition?.();
    } catch {
      void 0;
    }
  }

  cancelPendingRafs(activeEnv);
  clearCleanupTimer();
  clearSweepHandle();

  const token = controllerState.activeToken + 1;
  controllerState.activeToken = token;

  const isDark = nextTheme === 'dark';
  const direction = getThemeTransitionDirection(nextTheme);
  const startViewTransition = activeEnv.startViewTransition;
  const useViewTransition = shouldUseViewTransition(
    typeof startViewTransition === 'function',
    activeEnv.prefersReducedMotion(),
  );

  const applyInstantTheme = (): void => {
    activeEnv.classList.add(THEME_SWITCHING_CLASS);
    activeEnv.classList.toggle('dark', isDark);
    applyReactState(nextTheme);
  };

  if (!useViewTransition || typeof startViewTransition !== 'function') {
    delete activeEnv.dataset[THEME_TRANSITION_DATA_ATTR];
    applyInstantTheme();
    scheduleRemoveSwitchingClass(activeEnv, token);
    return 'instant';
  }

  activeEnv.dataset[THEME_TRANSITION_DATA_ATTR] = direction;

  let transition: ViewTransitionLike;
  try {
    transition = startViewTransition(() => {
      applyInstantTheme();
      controllerState.sweepHandle = activeEnv.mountSweep(direction);
    });
  } catch {
    clearSweepHandle();
    delete activeEnv.dataset[THEME_TRANSITION_DATA_ATTR];
    applyInstantTheme();
    scheduleRemoveSwitchingClass(activeEnv, token);
    return 'instant';
  }

  controllerState.activeTransition = transition;

  void transition.ready
    .then(() => {
      if (controllerState.activeToken === token) {
        activeEnv.classList.remove(THEME_SWITCHING_CLASS);
      }
    })
    .catch(() => {
      if (controllerState.activeToken === token) {
        scheduleRemoveSwitchingClass(activeEnv, token);
      }
    });

  void transition.finished
    .then(() => {
      finalizeTransition(activeEnv, token);
    })
    .catch(() => {
      finalizeTransition(activeEnv, token);
    });

  controllerState.cleanupTimer = setTimeout(() => {
    finalizeTransition(activeEnv, token);
  }, THEME_TRANSITION_DURATION_MS + 200);

  return 'view-transition';
}
