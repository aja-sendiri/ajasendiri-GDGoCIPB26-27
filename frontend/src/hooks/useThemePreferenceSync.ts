import { useEffect, useRef } from 'react';
import {
  applySyncedThemePreference,
  getThemeChangeSequence,
  readStoredTheme,
  setThemePreferenceSyncWriter,
  type ThemePreference,
} from '@/hooks/useTheme';
import {
  getUserThemePreference,
  updateUserThemePreference,
  type UserPreferenceResource,
} from '@/lib/preferences-api';

export interface ThemePreferenceSyncDeps {
  readonly signal: AbortSignal;
  readonly fetchPreference: (signal: AbortSignal) => Promise<UserPreferenceResource>;
  readonly savePreference: (preference: ThemePreference) => Promise<unknown>;
  readonly getSequence: () => number;
  readonly readLocalOverride: () => 'light' | 'dark' | null;
  readonly applyRemotePreference: (
    preference: ThemePreference,
    expectedSequence: number,
  ) => boolean;
}

export async function syncThemePreferenceForUser(
  deps: ThemePreferenceSyncDeps,
): Promise<'applied_remote' | 'seeded_local' | 'skipped_stale' | 'noop' | 'error'> {
  const startSequence = deps.getSequence();
  let remote: UserPreferenceResource;
  try {
    remote = await deps.fetchPreference(deps.signal);
  } catch {
    return 'error';
  }

  if (deps.signal.aborted || deps.getSequence() !== startSequence) {
    return 'skipped_stale';
  }

  if (remote.persisted) {
    const applied = deps.applyRemotePreference(remote.theme_preference, startSequence);
    return applied ? 'applied_remote' : 'skipped_stale';
  }

  const localOverride = deps.readLocalOverride();
  if (localOverride !== null) {
    try {
      await deps.savePreference(localOverride);
    } catch {
      return 'error';
    }
    return 'seeded_local';
  }

  return 'noop';
}

export interface StartThemePreferenceSyncParams {
  readonly syncedUserIdRef: { current: string | null };
  readonly userId: string | null;
  readonly fetchPreference: (signal: AbortSignal) => Promise<UserPreferenceResource>;
  readonly savePreference: (preference: ThemePreference) => Promise<unknown>;
  readonly getSequence: () => number;
  readonly readLocalOverride: () => 'light' | 'dark' | null;
  readonly applyRemotePreference: (
    preference: ThemePreference,
    expectedSequence: number,
  ) => boolean;
  readonly setWriter: (writer: ((preference: ThemePreference) => void) | null) => void;
}

export function startThemePreferenceSyncEffect(
  params: StartThemePreferenceSyncParams,
): () => void {
  const { syncedUserIdRef, userId, setWriter } = params;
  if (userId === null || userId === '') {
    syncedUserIdRef.current = null;
    setWriter(null);
    return () => {};
  }

  setWriter((preference) => {
    void params.savePreference(preference).catch(() => undefined);
  });

  if (syncedUserIdRef.current === userId) {
    return () => {
      setWriter(null);
    };
  }

  syncedUserIdRef.current = userId;
  const controller = new AbortController();
  let completed = false;

  void syncThemePreferenceForUser({
    signal: controller.signal,
    fetchPreference: params.fetchPreference,
    savePreference: params.savePreference,
    getSequence: params.getSequence,
    readLocalOverride: params.readLocalOverride,
    applyRemotePreference: params.applyRemotePreference,
  }).finally(() => {
    if (!controller.signal.aborted && syncedUserIdRef.current === userId) {
      completed = true;
    }
  });

  return () => {
    controller.abort();
    if (!completed && syncedUserIdRef.current === userId) {
      syncedUserIdRef.current = null;
    }
    setWriter(null);
  };
}

export function useThemePreferenceSync(userId: string | null): void {
  const syncedUserIdRef = useRef<string | null>(null);

  useEffect(
    () =>
      startThemePreferenceSyncEffect({
        syncedUserIdRef,
        userId,
        fetchPreference: getUserThemePreference,
        savePreference: updateUserThemePreference,
        getSequence: getThemeChangeSequence,
        readLocalOverride: readStoredTheme,
        applyRemotePreference: applySyncedThemePreference,
        setWriter: setThemePreferenceSyncWriter,
      }),
    [userId],
  );
}
