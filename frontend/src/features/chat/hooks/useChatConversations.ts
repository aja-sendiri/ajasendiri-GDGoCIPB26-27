import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createConversation } from '../api/createConversation';
import { getConversations } from '../api/getConversations';
import { renameConversation as renameConversationRequest } from '../api/renameConversation';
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
  readonly renameItem: (
    conversationId: string,
    title: string,
  ) => Promise<ConversationResource | null>;
  readonly upsertItem: (item: ConversationResource) => void;
  readonly updateTitle: (conversationId: string, title: string) => void;
}

export async function createConversationWithGuard(params: {
  readonly originWorkspaceId: string;
  readonly title: string | null;
  readonly isStale: () => boolean;
  readonly create: typeof createConversation;
  readonly onCreated: (created: ConversationResource) => void;
}): Promise<ConversationResource> {
  const created = await params.create({
    title: params.title?.trim() || null,
    workspaceId: params.originWorkspaceId,
  });
  if (!params.isStale()) {
    params.onCreated(created);
  }
  return created;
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
  const activeWorkspaceIdRef = useRef<string | null>(activeWorkspaceId);
  const workspaceEpochRef = useRef<number>(0);

  if (prevWorkspaceId !== activeWorkspaceId) {
    setPrevWorkspaceId(activeWorkspaceId);
    setConversations([]);
    setSearchQuery('');
    setError(null);
    setLoading(activeWorkspaceId !== null);
  }

  useEffect(() => {
    if (activeWorkspaceIdRef.current !== activeWorkspaceId) {
      activeWorkspaceIdRef.current = activeWorkspaceId;
      workspaceEpochRef.current += 1;
    }

    if (abortRef.current !== null) {
      abortRef.current.abort();
      abortRef.current = null;
    }

    if (activeWorkspaceId === null) {
      return;
    }

    const originWorkspaceId = activeWorkspaceId;
    const originEpoch = workspaceEpochRef.current;
    const isStale = () =>
      activeWorkspaceIdRef.current !== originWorkspaceId ||
      workspaceEpochRef.current !== originEpoch;

    const controller = new AbortController();
    abortRef.current = controller;

    void getConversations({
      limit: 50,
      workspaceId: originWorkspaceId,
      signal: controller.signal,
    })
      .then((response) => {
        if (!controller.signal.aborted && !isStale()) {
          setConversations(response.items);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (
          controller.signal.aborted ||
          isStale() ||
          (err instanceof Error && err.name === 'AbortError')
        ) {
          return;
        }
        setError(
          err instanceof Error ? err.message : 'Gagal memuat riwayat percakapan.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted && !isStale()) {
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
      const originWorkspaceId = activeWorkspaceId;
      const originEpoch = workspaceEpochRef.current;
      return createConversationWithGuard({
        originWorkspaceId,
        title,
        isStale: () =>
          activeWorkspaceIdRef.current !== originWorkspaceId ||
          workspaceEpochRef.current !== originEpoch,
        create: createConversation,
        onCreated: (created) => {
          setConversations((prev) => upsertConversation(prev, created));
        },
      });
    },
    [activeWorkspaceId],
  );

  const renameItem = useCallback(
    async (
      conversationId: string,
      title: string,
    ): Promise<ConversationResource | null> => {
      if (activeWorkspaceId === null) {
        throw new Error('Workspace aktif belum tersedia.');
      }
      const originWorkspaceId = activeWorkspaceId;
      const originEpoch = workspaceEpochRef.current;
      const updated = await renameConversationRequest({
        conversationId,
        title,
        workspaceId: originWorkspaceId,
      });
      if (
        activeWorkspaceIdRef.current !== originWorkspaceId ||
        workspaceEpochRef.current !== originEpoch
      ) {
        return null;
      }
      setConversations((prev) => upsertConversation(prev, updated));
      return updated;
    },
    [activeWorkspaceId],
  );

  const upsertItem = useCallback((item: ConversationResource) => {
    setConversations((prev) => upsertConversation(prev, item));
  }, []);

  const updateTitle = useCallback((conversationId: string, title: string) => {
    setConversations((prev) =>
      prev.map((item) => (item.id === conversationId ? { ...item, title } : item)),
    );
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
    renameItem,
    upsertItem,
    updateTitle,
  };
}
