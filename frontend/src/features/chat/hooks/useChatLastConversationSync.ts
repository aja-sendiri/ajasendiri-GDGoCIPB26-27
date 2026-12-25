import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getWorkspaceLastConversation,
  updateWorkspaceLastConversation,
} from '@/lib/preferences-api';
import { normalizeUuidParam } from '@/lib/url-state';
import {
  readCachedLastConversation,
  writeCachedLastConversation,
} from '../utils/chat-preferences-storage';
import {
  cleanupPendingLastConversationRestore,
  runLastConversationRestore,
  startLastConversationRestoreEffect,
  type RestoreAttemptRefs,
  type RestoreLastConversationDeps,
  type StartRestoreEffectParams,
} from './chat-last-conversation-restore';

export {
  cleanupPendingLastConversationRestore,
  runLastConversationRestore,
  startLastConversationRestoreEffect,
};
export type {
  RestoreAttemptRefs,
  RestoreLastConversationDeps,
  StartRestoreEffectParams,
};

export interface UseChatLastConversationSyncOptions {
  readonly userId: string | null;
  readonly activeWorkspaceId: string | null;
  readonly urlConversationId: string | null;
  readonly hasConversationParam: boolean;
  readonly isInvalidConversationParam: boolean;
  readonly replaceConversationId: (nextId: string) => void;
  readonly clearConversationId: (replace?: boolean) => void;
}

export interface UseChatLastConversationSyncResult {
  readonly isRestoring: boolean;
  readonly persistLastConversation: (conversationId: string | null) => void;
  readonly markManualNavigation: () => void;
  readonly handleConversationNotFound: (conversationId: string) => boolean;
}

export function useChatLastConversationSync({
  userId,
  activeWorkspaceId,
  urlConversationId,
  hasConversationParam,
  isInvalidConversationParam,
  replaceConversationId,
  clearConversationId,
}: UseChatLastConversationSyncOptions): UseChatLastConversationSyncResult {
  const scopeKey =
    userId !== null && activeWorkspaceId !== null
      ? `${userId}:${activeWorkspaceId}`
      : null;

  const [settledScopeKey, setSettledScopeKey] = useState<string | null>(null);
  const [manualNavScopeKey, setManualNavScopeKey] = useState<string | null>(null);
  const [prevScopeKey, setPrevScopeKey] = useState<string | null>(scopeKey);
  const [suppressedUrlId, setSuppressedUrlId] = useState<string | null>(null);

  const activeScopeKeyRef = useRef<string | null>(scopeKey);
  const activeUserIdRef = useRef<string | null>(userId);
  const activeWorkspaceIdRef = useRef<string | null>(activeWorkspaceId);
  const epochRef = useRef(0);
  const hasUserNavigatedRef = useRef(false);
  const autoRestoredIdRef = useRef<string | null>(null);
  const lastRestoreAttemptKeyRef = useRef<string | null>(null);
  const lastPersistedKeyRef = useRef<string | null>(null);
  const restoreSettledKeyRef = useRef<string | null>(null);
  const restoreAbortRef = useRef<AbortController | null>(null);
  const restoreRefs = useRef<RestoreAttemptRefs>({
    activeScopeKeyRef,
    epochRef,
    hasUserNavigatedRef,
    autoRestoredIdRef,
    lastRestoreAttemptKeyRef,
    lastPersistedKeyRef,
    restoreSettledKeyRef,
    restoreAbortRef,
  });

  if (prevScopeKey !== scopeKey) {
    setPrevScopeKey(scopeKey);
    if (prevScopeKey !== null && urlConversationId !== null) {
      setSuppressedUrlId(urlConversationId);
    } else {
      setSuppressedUrlId(null);
    }
  } else if (suppressedUrlId !== null && urlConversationId === null) {
    setSuppressedUrlId(null);
  }

  useEffect(() => {
    const previousScope = activeScopeKeyRef.current;
    if (previousScope !== scopeKey) {
      restoreAbortRef.current?.abort();
      restoreAbortRef.current = null;
      activeScopeKeyRef.current = scopeKey;
      activeUserIdRef.current = userId;
      activeWorkspaceIdRef.current = activeWorkspaceId;
      epochRef.current += 1;
      hasUserNavigatedRef.current = false;
      autoRestoredIdRef.current = null;
      lastRestoreAttemptKeyRef.current = null;
      lastPersistedKeyRef.current = null;
      restoreSettledKeyRef.current = null;
    }
  }, [activeWorkspaceId, scopeKey, userId]);

  useEffect(() => {
    const refs = restoreRefs.current;
    return () => {
      cleanupPendingLastConversationRestore(refs);
    };
  }, []);

  const persistLastConversation = useCallback((conversationId: string | null) => {
    const currentUserId = activeUserIdRef.current;
    const currentWorkspaceId = activeWorkspaceIdRef.current;
    if (currentUserId === null || currentWorkspaceId === null) {
      return;
    }
    const normalized = conversationId !== null ? normalizeUuidParam(conversationId) : null;
    const targetValue = conversationId === null ? null : normalized;
    if (conversationId !== null && targetValue === null) {
      return;
    }
    const persistKey = `${currentUserId}:${currentWorkspaceId}:${targetValue ?? 'null'}`;
    if (lastPersistedKeyRef.current === persistKey) {
      return;
    }
    lastPersistedKeyRef.current = persistKey;
    writeCachedLastConversation(currentUserId, currentWorkspaceId, targetValue);
    void updateWorkspaceLastConversation(currentWorkspaceId, targetValue).catch(
      () => undefined,
    );
  }, []);

  const markManualNavigation = useCallback(() => {
    hasUserNavigatedRef.current = true;
    autoRestoredIdRef.current = null;
    restoreAbortRef.current?.abort();
    restoreAbortRef.current = null;
    if (activeScopeKeyRef.current !== null) {
      setManualNavScopeKey(activeScopeKeyRef.current);
    }
  }, []);

  const handleConversationNotFound = useCallback(
    (conversationId: string): boolean => {
      const normalized = normalizeUuidParam(conversationId);
      if (normalized === null || autoRestoredIdRef.current !== normalized) {
        return false;
      }
      autoRestoredIdRef.current = null;
      hasUserNavigatedRef.current = true;
      restoreAbortRef.current?.abort();
      restoreAbortRef.current = null;
      if (activeScopeKeyRef.current !== null) {
        setManualNavScopeKey(activeScopeKeyRef.current);
      }
      persistLastConversation(null);
      clearConversationId(true);
      return true;
    },
    [clearConversationId, persistLastConversation],
  );

  useEffect(() => {
    if (scopeKey === null || !hasConversationParam || urlConversationId === null) {
      return;
    }
    if (suppressedUrlId !== null && urlConversationId === suppressedUrlId) {
      return;
    }
    if (autoRestoredIdRef.current === urlConversationId) {
      return;
    }
    persistLastConversation(urlConversationId);
  }, [
    hasConversationParam,
    persistLastConversation,
    scopeKey,
    suppressedUrlId,
    urlConversationId,
  ]);

  useEffect(() => {
    if (scopeKey === null || userId === null || activeWorkspaceId === null) {
      return;
    }
    if (isInvalidConversationParam || hasConversationParam) {
      return;
    }
    void startLastConversationRestoreEffect({
      refs: restoreRefs.current,
      userId,
      workspaceId: activeWorkspaceId,
      scopeKey,
      readCache: readCachedLastConversation,
      writeCache: writeCachedLastConversation,
      fetchRemote: getWorkspaceLastConversation,
      replaceConversationId,
      clearConversationId,
      onSettled: setSettledScopeKey,
    });
  }, [
    activeWorkspaceId,
    clearConversationId,
    hasConversationParam,
    isInvalidConversationParam,
    replaceConversationId,
    scopeKey,
    userId,
  ]);

  const isRestoring =
    scopeKey !== null &&
    !hasConversationParam &&
    !isInvalidConversationParam &&
    settledScopeKey !== scopeKey &&
    manualNavScopeKey !== scopeKey;

  return {
    isRestoring,
    persistLastConversation,
    markManualNavigation,
    handleConversationNotFound,
  };
}
