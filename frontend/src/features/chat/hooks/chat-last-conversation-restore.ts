import type { WorkspacePreferenceResource } from '@/lib/preferences-api';
import { normalizeUuidParam } from '@/lib/url-state';

export interface RestoreLastConversationDeps {
  readonly userId: string;
  readonly workspaceId: string;
  readonly signal: AbortSignal;
  readonly readCache: (userId: string, workspaceId: string) => string | null;
  readonly writeCache: (
    userId: string,
    workspaceId: string,
    conversationId: string | null,
  ) => void;
  readonly fetchRemote: (
    workspaceId: string,
    signal: AbortSignal,
  ) => Promise<WorkspacePreferenceResource>;
  readonly isStale: () => boolean;
  readonly applyRestore: (conversationId: string) => void;
  readonly clearRestore: () => void;
}

export async function runLastConversationRestore(
  deps: RestoreLastConversationDeps,
): Promise<'restored_remote' | 'restored_cache_only' | 'cleared' | 'stale' | 'empty'> {
  if (deps.isStale()) {
    return 'stale';
  }

  const cachedId = normalizeUuidParam(deps.readCache(deps.userId, deps.workspaceId));
  if (cachedId !== null) {
    deps.applyRestore(cachedId);
  }

  let remote: WorkspacePreferenceResource;
  try {
    remote = await deps.fetchRemote(deps.workspaceId, deps.signal);
  } catch {
    if (deps.isStale()) {
      return 'stale';
    }
    return cachedId !== null ? 'restored_cache_only' : 'empty';
  }

  if (deps.signal.aborted || deps.isStale()) {
    return 'stale';
  }

  const remoteId = normalizeUuidParam(remote.last_conversation_id);
  if (remoteId === null) {
    deps.writeCache(deps.userId, deps.workspaceId, null);
    if (cachedId !== null) {
      deps.clearRestore();
      return 'cleared';
    }
    return 'empty';
  }

  deps.writeCache(deps.userId, deps.workspaceId, remoteId);
  if (remoteId !== cachedId) {
    deps.applyRestore(remoteId);
  }
  return 'restored_remote';
}

export interface RestoreAttemptRefs {
  readonly activeScopeKeyRef: { current: string | null };
  readonly epochRef: { current: number };
  readonly hasUserNavigatedRef: { current: boolean };
  readonly autoRestoredIdRef: { current: string | null };
  readonly lastRestoreAttemptKeyRef: { current: string | null };
  readonly lastPersistedKeyRef: { current: string | null };
  readonly restoreSettledKeyRef: { current: string | null };
  readonly restoreAbortRef: { current: AbortController | null };
}

export function cleanupPendingLastConversationRestore(refs: RestoreAttemptRefs): void {
  const pendingController = refs.restoreAbortRef.current;
  refs.restoreAbortRef.current = null;
  pendingController?.abort();
  const currentScopeKey = refs.activeScopeKeyRef.current;
  if (
    currentScopeKey !== null &&
    refs.restoreSettledKeyRef.current !== currentScopeKey &&
    !refs.hasUserNavigatedRef.current &&
    refs.lastRestoreAttemptKeyRef.current === currentScopeKey
  ) {
    refs.lastRestoreAttemptKeyRef.current = null;
  }
}

export interface StartRestoreEffectParams {
  readonly refs: RestoreAttemptRefs;
  readonly userId: string;
  readonly workspaceId: string;
  readonly scopeKey: string;
  readonly readCache: (userId: string, workspaceId: string) => string | null;
  readonly writeCache: (
    userId: string,
    workspaceId: string,
    conversationId: string | null,
  ) => void;
  readonly fetchRemote: (
    workspaceId: string,
    signal: AbortSignal,
  ) => Promise<WorkspacePreferenceResource>;
  readonly replaceConversationId: (nextId: string) => void;
  readonly clearConversationId: (replace?: boolean) => void;
  readonly onSettled: (scopeKey: string) => void;
}

export function startLastConversationRestoreEffect(
  params: StartRestoreEffectParams,
): Promise<'restored_remote' | 'restored_cache_only' | 'cleared' | 'stale' | 'empty'> | null {
  const { refs, userId, workspaceId, scopeKey } = params;
  if (refs.hasUserNavigatedRef.current || refs.lastRestoreAttemptKeyRef.current === scopeKey) {
    return null;
  }

  refs.lastRestoreAttemptKeyRef.current = scopeKey;
  const originEpoch = refs.epochRef.current;
  const controller = new AbortController();
  refs.restoreAbortRef.current = controller;
  let settled = false;

  const isStale = () =>
    refs.activeScopeKeyRef.current !== scopeKey ||
    refs.epochRef.current !== originEpoch ||
    refs.hasUserNavigatedRef.current;

  return runLastConversationRestore({
    userId,
    workspaceId,
    signal: controller.signal,
    readCache: params.readCache,
    writeCache: params.writeCache,
    fetchRemote: params.fetchRemote,
    isStale,
    applyRestore: (conversationId) => {
      refs.autoRestoredIdRef.current = conversationId;
      refs.lastPersistedKeyRef.current = `${userId}:${workspaceId}:${conversationId}`;
      params.replaceConversationId(conversationId);
    },
    clearRestore: () => {
      refs.autoRestoredIdRef.current = null;
      params.clearConversationId(true);
    },
  }).finally(() => {
    const isActiveController = refs.restoreAbortRef.current === controller;
    if (isActiveController) {
      refs.restoreAbortRef.current = null;
    }
    if (!controller.signal.aborted && refs.activeScopeKeyRef.current === scopeKey) {
      settled = true;
      refs.restoreSettledKeyRef.current = scopeKey;
      params.onSettled(scopeKey);
    } else if (
      isActiveController &&
      !settled &&
      refs.restoreSettledKeyRef.current !== scopeKey &&
      !refs.hasUserNavigatedRef.current &&
      refs.lastRestoreAttemptKeyRef.current === scopeKey &&
      refs.epochRef.current === originEpoch
    ) {
      refs.lastRestoreAttemptKeyRef.current = null;
    }
  });
}
