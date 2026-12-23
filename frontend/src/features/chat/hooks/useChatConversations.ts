import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getConversations } from '../api/getConversations';
import { createConversation } from '../api/createConversation';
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
  const [ownerWorkspaceId, setOwnerWorkspaceId] = useState<string | null>(
    activeWorkspaceId,
  );
  const [conversations, setConversations] = useState<readonly ConversationResource[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeWorkspaceRef = useRef<string | null>(activeWorkspaceId);

  if (ownerWorkspaceId !== activeWorkspaceId) {
    setOwnerWorkspaceId(activeWorkspaceId);
    setConversations([]);
    setError(null);
    setLoading(activeWorkspaceId !== null);
  }

  const fetchList = useCallback(
    async (workspaceId: string | null, signal?: AbortSignal) => {
      if (workspaceId === null) {
        setConversations([]);
        setLoading(false);
        setError(null);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const result = await getConversations({
          limit: 50,
          workspaceId,
          signal,
        });
        if (signal?.aborted || activeWorkspaceRef.current !== workspaceId) {
          return;
        }
        setConversations(result.items);
      } catch (err: unknown) {
        if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        const message =
          err instanceof Error ? err.message : 'Gagal memuat riwayat percakapan.';
        setError(message);
      } finally {
        if (!signal?.aborted && activeWorkspaceRef.current === workspaceId) {
          setLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    activeWorkspaceRef.current = activeWorkspaceId;
    if (activeWorkspaceId === null) {
      return;
    }
    const controller = new AbortController();
    let active = true;
    getConversations({
      limit: 50,
      workspaceId: activeWorkspaceId,
      signal: controller.signal,
    })
      .then((result) => {
        if (!active || controller.signal.aborted || activeWorkspaceRef.current !== activeWorkspaceId) {
          return;
        }
        setConversations(result.items);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        const message =
          err instanceof Error ? err.message : 'Gagal memuat riwayat percakapan.';
        setError(message);
      })
      .finally(() => {
        if (active && !controller.signal.aborted && activeWorkspaceRef.current === activeWorkspaceId) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [activeWorkspaceId]);

  const refresh = useCallback(async () => {
    await fetchList(activeWorkspaceId);
  }, [activeWorkspaceId, fetchList]);

  const createNew = useCallback(
    async (title: string | null): Promise<ConversationResource> => {
      if (activeWorkspaceId === null) {
        throw new Error('Workspace aktif belum tersedia.');
      }
      const created = await createConversation({
        title,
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

  const visibleConversations = useMemo(
    () =>
      activeWorkspaceId === null || ownerWorkspaceId !== activeWorkspaceId
        ? []
        : conversations,
    [activeWorkspaceId, ownerWorkspaceId, conversations],
  );

  const filteredConversations = useMemo(
    () => filterConversationsByQuery(visibleConversations, searchQuery),
    [visibleConversations, searchQuery],
  );

  return {
    conversations: visibleConversations,
    filteredConversations,
    searchQuery,
    setSearchQuery,
    loading: activeWorkspaceId !== null && loading,
    error: activeWorkspaceId === null ? null : error,
    refresh,
    createNew,
    upsertItem,
  };
}
