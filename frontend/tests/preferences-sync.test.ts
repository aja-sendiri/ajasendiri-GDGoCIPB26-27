import { beforeEach, describe, expect, test } from 'bun:test';
import { ApiError } from '@/lib/api-client';
import {
  isIgnorablePreferenceSyncError,
  isNotFoundPreferenceError,
  isUserPreferenceResource,
  isWorkspacePreferenceResource,
} from '@/lib/preferences-api';
import {
  applySyncedThemePreference,
  getThemeChangeSequence,
  resetThemeChangeSequenceForTests,
} from '@/hooks/useTheme';
import {
  startThemePreferenceSyncEffect,
  syncThemePreferenceForUser,
} from '@/hooks/useThemePreferenceSync';
import {
  cleanupPendingLastConversationRestore,
  runLastConversationRestore,
  startLastConversationRestoreEffect,
  type RestoreAttemptRefs,
} from '@/features/chat/hooks/useChatLastConversationSync';
import {
  buildLastConversationStorageKey,
  readCachedLastConversation,
  writeCachedLastConversation,
} from '@/features/chat/utils/chat-preferences-storage';

const USER_1 = '11111111-1111-4111-8111-111111111111';
const WS_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CONV_1 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const CONV_2 = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

function installFakeWindowStorage() {
  const store = new Map<string, string>();
  const dispatched: string[] = [];
  const fakeWindow = {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    },
    dispatchEvent: (event: Event) => {
      dispatched.push(event.type);
      return true;
    },
  };
  Object.defineProperty(globalThis, 'window', {
    value: fakeWindow,
    configurable: true,
    writable: true,
  });
  return { store, dispatched };
}

describe('preferences api runtime guards', () => {
  test('validates user and workspace preference resources strictly', () => {
    expect(isUserPreferenceResource({ theme_preference: 'dark', persisted: true })).toBe(
      true,
    );
    expect(isUserPreferenceResource({ theme_preference: 'sepia', persisted: true })).toBe(
      false,
    );
    expect(isUserPreferenceResource({ theme_preference: 'light' })).toBe(false);

    expect(
      isWorkspacePreferenceResource({ workspace_id: WS_1, last_conversation_id: CONV_1 }),
    ).toBe(true);
    expect(
      isWorkspacePreferenceResource({ workspace_id: WS_1, last_conversation_id: null }),
    ).toBe(true);
    expect(
      isWorkspacePreferenceResource({ workspace_id: 'bad', last_conversation_id: null }),
    ).toBe(false);
    expect(
      isWorkspacePreferenceResource({ workspace_id: WS_1, last_conversation_id: 'bad' }),
    ).toBe(false);
  });

  test('detects 404 and ignorable preference sync errors', () => {
    expect(isNotFoundPreferenceError(new ApiError('missing', 404))).toBe(true);
    expect(isNotFoundPreferenceError(new ApiError('err', 500))).toBe(false);
    expect(isIgnorablePreferenceSyncError(new ApiError('offline', 0, 'NETWORK_ERROR'))).toBe(
      true,
    );
    expect(isIgnorablePreferenceSyncError(new ApiError('db err', 500))).toBe(true);
    expect(isIgnorablePreferenceSyncError({ code: 'PGRST205' })).toBe(true);
    expect(isIgnorablePreferenceSyncError({ code: '42P01' })).toBe(true);
  });
});

describe('theme preference sync', () => {
  beforeEach(() => {
    resetThemeChangeSequenceForTests();
  });

  test('applies persisted remote preference without calling save', async () => {
    const applied: string[] = [];
    const saved: string[] = [];
    const controller = new AbortController();

    const outcome = await syncThemePreferenceForUser({
      signal: controller.signal,
      fetchPreference: async () => ({ theme_preference: 'dark', persisted: true }),
      savePreference: async (pref) => {
        saved.push(pref);
      },
      getSequence: getThemeChangeSequence,
      readLocalOverride: () => 'light',
      applyRemotePreference: (pref) => {
        applied.push(pref);
        return true;
      },
    });

    expect(outcome).toBe('applied_remote');
    expect(applied).toEqual(['dark']);
    expect(saved).toEqual([]);
  });

  test('seeds local override once when remote preference is not persisted', async () => {
    const saved: string[] = [];
    const controller = new AbortController();

    const outcome = await syncThemePreferenceForUser({
      signal: controller.signal,
      fetchPreference: async () => ({ theme_preference: 'system', persisted: false }),
      savePreference: async (pref) => {
        saved.push(pref);
      },
      getSequence: getThemeChangeSequence,
      readLocalOverride: () => 'light',
      applyRemotePreference: () => true,
    });

    expect(outcome).toBe('seeded_local');
    expect(saved).toEqual(['light']);
  });

  test('does nothing when remote is not persisted and no local override exists', async () => {
    const saved: string[] = [];
    const controller = new AbortController();

    const outcome = await syncThemePreferenceForUser({
      signal: controller.signal,
      fetchPreference: async () => ({ theme_preference: 'system', persisted: false }),
      savePreference: async (pref) => {
        saved.push(pref);
      },
      getSequence: getThemeChangeSequence,
      readLocalOverride: () => null,
      applyRemotePreference: () => true,
    });

    expect(outcome).toBe('noop');
    expect(saved).toEqual([]);
  });

  test('drops stale remote preference when user clicked during fetch', async () => {
    const applied: string[] = [];
    let currentSequence = 1;
    const controller = new AbortController();

    const outcome = await syncThemePreferenceForUser({
      signal: controller.signal,
      fetchPreference: async () => {
        currentSequence = 2;
        return { theme_preference: 'dark', persisted: true };
      },
      savePreference: async () => undefined,
      getSequence: () => currentSequence,
      readLocalOverride: () => null,
      applyRemotePreference: (pref, expected) => {
        if (currentSequence !== expected) {
          return false;
        }
        applied.push(pref);
        return true;
      },
    });

    expect(outcome).toBe('skipped_stale');
    expect(applied).toEqual([]);
  });

  test('swallows missing-table and network errors gracefully', async () => {
    const controller = new AbortController();
    const outcome = await syncThemePreferenceForUser({
      signal: controller.signal,
      fetchPreference: async () => {
        throw { code: 'PGRST205', message: 'relation missing' };
      },
      savePreference: async () => undefined,
      getSequence: getThemeChangeSequence,
      readLocalOverride: () => 'dark',
      applyRemotePreference: () => true,
    });
    expect(outcome).toBe('error');
  });

  test('applySyncedThemePreference writes storage only when sequence matches', () => {
    const { store, dispatched } = installFakeWindowStorage();
    const applied = applySyncedThemePreference('dark', 0);
    expect(applied).toBe(true);
    expect(store.get('artha-theme-override')).toBe('dark');
    expect(dispatched).toEqual(['artha-theme-change']);

    const rejected = applySyncedThemePreference('light', 99);
    expect(rejected).toBe(false);
    expect(store.get('artha-theme-override')).toBe('dark');
  });
});

describe('last conversation storage and restore', () => {
  test('reads, writes, validates UUID, and clears localStorage cache by user and workspace', () => {
    const { store } = installFakeWindowStorage();
    expect(buildLastConversationStorageKey(USER_1, WS_1)).toBe(
      `artha-last-conversation:${USER_1}:${WS_1}`,
    );

    writeCachedLastConversation(USER_1, WS_1, CONV_1.toUpperCase());
    expect(readCachedLastConversation(USER_1, WS_1)).toBe(CONV_1);

    store.set(buildLastConversationStorageKey(USER_1, WS_1), 'not-a-uuid');
    expect(readCachedLastConversation(USER_1, WS_1)).toBeNull();

    writeCachedLastConversation(USER_1, WS_1, CONV_1);
    writeCachedLastConversation(USER_1, WS_1, null);
    expect(readCachedLastConversation(USER_1, WS_1)).toBeNull();
  });

  test('restores cache first and updates when remote returns different conversation', async () => {
    const restored: string[] = [];
    const cache = new Map<string, string | null>([[`${USER_1}:${WS_1}`, CONV_1]]);
    const controller = new AbortController();

    const outcome = await runLastConversationRestore({
      userId: USER_1,
      workspaceId: WS_1,
      signal: controller.signal,
      readCache: (u, w) => cache.get(`${u}:${w}`) ?? null,
      writeCache: (u, w, id) => {
        cache.set(`${u}:${w}`, id);
      },
      fetchRemote: async () => ({ workspace_id: WS_1, last_conversation_id: CONV_2 }),
      isStale: () => false,
      applyRestore: (id) => {
        restored.push(id);
      },
      clearRestore: () => {
        restored.push('CLEAR');
      },
    });

    expect(outcome).toBe('restored_remote');
    expect(restored).toEqual([CONV_1, CONV_2]);
    expect(cache.get(`${USER_1}:${WS_1}`)).toBe(CONV_2);
  });

  test('clears stale cache when remote returns null', async () => {
    const actions: string[] = [];
    const cache = new Map<string, string | null>([[`${USER_1}:${WS_1}`, CONV_1]]);
    const controller = new AbortController();

    const outcome = await runLastConversationRestore({
      userId: USER_1,
      workspaceId: WS_1,
      signal: controller.signal,
      readCache: (u, w) => cache.get(`${u}:${w}`) ?? null,
      writeCache: (u, w, id) => {
        cache.set(`${u}:${w}`, id);
      },
      fetchRemote: async () => ({ workspace_id: WS_1, last_conversation_id: null }),
      isStale: () => false,
      applyRestore: (id) => {
        actions.push(`RESTORE:${id}`);
      },
      clearRestore: () => {
        actions.push('CLEAR');
      },
    });

    expect(outcome).toBe('cleared');
    expect(actions).toEqual([`RESTORE:${CONV_1}`, 'CLEAR']);
    expect(cache.get(`${USER_1}:${WS_1}`)).toBeNull();
  });

  test('keeps cached restore when remote fails due to missing table or network error', async () => {
    const restored: string[] = [];
    const controller = new AbortController();

    const outcome = await runLastConversationRestore({
      userId: USER_1,
      workspaceId: WS_1,
      signal: controller.signal,
      readCache: () => CONV_1,
      writeCache: () => undefined,
      fetchRemote: async () => {
        throw new ApiError('unavailable', 500);
      },
      isStale: () => false,
      applyRestore: (id) => {
        restored.push(id);
      },
      clearRestore: () => undefined,
    });

    expect(outcome).toBe('restored_cache_only');
    expect(restored).toEqual([CONV_1]);
  });

  test('ignores late remote restore when workspace epoch changes or user navigates (ABA guard)', async () => {
    const restored: string[] = [];
    let stale = false;
    const controller = new AbortController();

    const outcome = await runLastConversationRestore({
      userId: USER_1,
      workspaceId: WS_1,
      signal: controller.signal,
      readCache: () => null,
      writeCache: () => undefined,
      fetchRemote: async () => {
        stale = true;
        return { workspace_id: WS_1, last_conversation_id: CONV_2 };
      },
      isStale: () => stale,
      applyRestore: (id) => {
        restored.push(id);
      },
      clearRestore: () => {
        restored.push('CLEAR');
      },
    });

    expect(outcome).toBe('stale');
    expect(restored).toEqual([]);
  });

  test('retries restore and settles isRestoring across StrictMode mount cleanup remount', async () => {
    const scopeKey = `${USER_1}:${WS_1}`;
    const refs: RestoreAttemptRefs = {
      activeScopeKeyRef: { current: scopeKey },
      epochRef: { current: 0 },
      hasUserNavigatedRef: { current: false },
      autoRestoredIdRef: { current: null },
      lastRestoreAttemptKeyRef: { current: null },
      lastPersistedKeyRef: { current: null },
      restoreSettledKeyRef: { current: null },
      restoreAbortRef: { current: null },
    };

    const signals: AbortSignal[] = [];
    const resolvers: Array<() => void> = [];
    const restored: string[] = [];
    let settledKey: string | null = null;

    const fetchRemote = (_workspaceId: string, signal: AbortSignal) => {
      signals.push(signal);
      return new Promise<{ workspace_id: string; last_conversation_id: string | null }>(
        (resolve) => {
          resolvers.push(() => resolve({ workspace_id: WS_1, last_conversation_id: CONV_2 }));
        },
      );
    };

    const firstAttempt = startLastConversationRestoreEffect({
      refs,
      userId: USER_1,
      workspaceId: WS_1,
      scopeKey,
      readCache: () => null,
      writeCache: () => undefined,
      fetchRemote,
      replaceConversationId: (id) => {
        restored.push(id);
      },
      clearConversationId: () => undefined,
      onSettled: (key) => {
        settledKey = key;
      },
    });
    expect(firstAttempt).not.toBeNull();
    expect(signals).toHaveLength(1);

    cleanupPendingLastConversationRestore(refs);
    expect(signals[0]?.aborted).toBe(true);
    expect(refs.lastRestoreAttemptKeyRef.current).toBeNull();

    const secondAttempt = startLastConversationRestoreEffect({
      refs,
      userId: USER_1,
      workspaceId: WS_1,
      scopeKey,
      readCache: () => null,
      writeCache: () => undefined,
      fetchRemote,
      replaceConversationId: (id) => {
        restored.push(id);
      },
      clearConversationId: () => undefined,
      onSettled: (key) => {
        settledKey = key;
      },
    });
    expect(secondAttempt).not.toBeNull();
    expect(signals).toHaveLength(2);

    resolvers[0]?.();
    await firstAttempt;
    expect(settledKey).toBeNull();
    expect(restored).toEqual([]);

    resolvers[1]?.();
    await secondAttempt;
    expect(settledKey).toBe(scopeKey);
    expect(refs.restoreSettledKeyRef.current).toBe(scopeKey);
    expect(restored).toEqual([CONV_2]);

    cleanupPendingLastConversationRestore(refs);
    expect(refs.lastRestoreAttemptKeyRef.current).toBe(scopeKey);
  });

  test('does not clobber state when workspace epoch changes mid-restore', async () => {
    const scopeKey = `${USER_1}:${WS_1}`;
    const refs: RestoreAttemptRefs = {
      activeScopeKeyRef: { current: scopeKey },
      epochRef: { current: 1 },
      hasUserNavigatedRef: { current: false },
      autoRestoredIdRef: { current: null },
      lastRestoreAttemptKeyRef: { current: null },
      lastPersistedKeyRef: { current: null },
      restoreSettledKeyRef: { current: null },
      restoreAbortRef: { current: null },
    };

    const restored: string[] = [];
    let settledKey: string | null = null;
    let resolveFetch!: () => void;

    const attempt = startLastConversationRestoreEffect({
      refs,
      userId: USER_1,
      workspaceId: WS_1,
      scopeKey,
      readCache: () => null,
      writeCache: () => undefined,
      fetchRemote: () =>
        new Promise((resolve) => {
          resolveFetch = () =>
            resolve({ workspace_id: WS_1, last_conversation_id: CONV_1 });
        }),
      replaceConversationId: (id) => {
        restored.push(id);
      },
      clearConversationId: () => undefined,
      onSettled: (key) => {
        settledKey = key;
      },
    });

    refs.restoreAbortRef.current?.abort();
    refs.epochRef.current = 2;
    refs.activeScopeKeyRef.current = `${USER_1}:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb`;
    refs.lastRestoreAttemptKeyRef.current = null;

    resolveFetch();
    await attempt;
    expect(settledKey).toBeNull();
    expect(restored).toEqual([]);
  });

  test('retries theme preference sync across StrictMode mount cleanup remount', async () => {
    const syncedUserIdRef: { current: string | null } = { current: null };
    const signals: AbortSignal[] = [];
    const resolvers: Array<() => void> = [];
    const applied: string[] = [];
    const writerHistory: boolean[] = [];

    const fetchPreference = (signal: AbortSignal) => {
      signals.push(signal);
      return new Promise<{ theme_preference: 'dark'; persisted: true }>((resolve) => {
        resolvers.push(() => resolve({ theme_preference: 'dark', persisted: true }));
      });
    };

    const cleanup1 = startThemePreferenceSyncEffect({
      syncedUserIdRef,
      userId: USER_1,
      fetchPreference,
      savePreference: async () => undefined,
      getSequence: () => 0,
      readLocalOverride: () => null,
      applyRemotePreference: (pref) => {
        applied.push(pref);
        return true;
      },
      setWriter: (writer) => {
        writerHistory.push(writer !== null);
      },
    });
    expect(signals).toHaveLength(1);
    expect(syncedUserIdRef.current).toBe(USER_1);

    cleanup1();
    expect(signals[0]?.aborted).toBe(true);
    expect(syncedUserIdRef.current).toBeNull();

    const cleanup2 = startThemePreferenceSyncEffect({
      syncedUserIdRef,
      userId: USER_1,
      fetchPreference,
      savePreference: async () => undefined,
      getSequence: () => 0,
      readLocalOverride: () => null,
      applyRemotePreference: (pref) => {
        applied.push(pref);
        return true;
      },
      setWriter: (writer) => {
        writerHistory.push(writer !== null);
      },
    });
    expect(signals).toHaveLength(2);
    expect(syncedUserIdRef.current).toBe(USER_1);

    resolvers[0]?.();
    await Promise.resolve();
    await Promise.resolve();
    expect(applied).toEqual([]);

    resolvers[1]?.();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(applied).toEqual(['dark']);

    cleanup2();
    expect(syncedUserIdRef.current).toBe(USER_1);
    expect(writerHistory.at(-1)).toBe(false);
  });
});
