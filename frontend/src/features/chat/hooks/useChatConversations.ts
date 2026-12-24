import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createConversation } from '../api/createConversation';
import { getConversations } from '../api/getConversations';
import type { ConversationResource } from '../types/schema';
import { filterConversationsByQuery, upsertConversation } from './chat-state';

export interface UseChatConversationsResult {
  readonly conversations: readonly ConversationResource[];
  readonly filteredConversations: readonly ConversationResource[];
  readonly searchQuery: string;
  readonly setSearchQuery: (value: string) => void;
  readonly loading: boolean;
  readonly error: string | null;
  readonly refresh: () => Promise<void>;
  readonly createNew: (title: string | null) => Promise<ConversationResource>;
  readonly upsertItem: (item: ConversationResource) => void;
}

export function useChatConversations(
  activeWorkspaceId: string | null,
): UseChatConversationsResult {
  const [conversations, setConversations] = useState<readonly ConversationResource[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState<boolean>(activeWorkspaceId !== null);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [prevWorkspaceId, setPrevWorkspaceId] = useState<string | null>(activeWorkspaceId);
  const abortRef = useRef<AbortController | null>(null);

  if (prevWorkspaceId !== activeWorkspaceId) {
    setPrevWorkspaceId(activeWorkspaceId);
    setConversations([]);
    setSearchQuery('');
    setError(null);
    setLoading(activeWorkspaceId !== null);
  }

  useEffect(() => {
    if (abortRef.current !== null) {
      abortRef.current.abort();
      abortRef.current = null;
    }

    if (activeWorkspaceId === null) {
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;

    void getConversations({
      limit: 50,
      workspaceId: activeWorkspaceId,
      signal: controller.signal,
    })
      .then((response) => {
        if (!controller.signal.aborted) {
          setConversations(response.items);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        setError(
          err instanceof Error ? err.message : 'Gagal memuat riwayat percakapan.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [activeWorkspaceId, refreshTick]);

  const refresh = useCallback(async () => {
    if (activeWorkspaceId === null) {
      return;
    }
    setLoading(true);
    setError(null);
    setRefreshTick((prev) => prev + 1);
  }, [activeWorkspaceId]);

  const createNew = useCallback(
    async (title: string | null): Promise<ConversationResource> => {
      if (activeWorkspaceId === null) {
        throw new Error('Workspace aktif belum tersedia.');
      }
      const created = await createConversation({
        title: title?.trim() || null,
        workspaceId: activeWorkspaceId,
      });
      setConversations((prev) => upsertConversation(prev, created));
      return created;
    },
    [activeWorkspaceId],
  );

  const upsertItem = useCallback((item: ConversationResource) => {
    setConversations((prev) => upsertConversation(prev, item));
  }, []);

  const filteredConversations = useMemo(
    () => filterConversationsByQuery(conversations, searchQuery),
    [conversations, searchQuery],
  );

  return {
    conversations,
    filteredConversations,
    searchQuery,
    setSearchQuery,
    loading,
    error,
    refresh,
    createNew,
    upsertItem,
  };
}
