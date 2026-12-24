import { useCallback, useMemo, useState } from 'react';
import type { ConversationResource } from '../types/schema';
import { MOCK_CONVERSATION_SEEDS } from '../utils/chat-mock-data';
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
  readonly renameItem: (conversationId: string, title: string) => void;
  readonly removeItem: (conversationId: string) => void;
}

function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `11111111-1111-4111-8111-${Date.now().toString().padStart(12, '0').slice(-12)}`;
}

export function useChatConversations(
  activeWorkspaceId: string | null,
): UseChatConversationsResult {
  const [conversations, setConversations] = useState<readonly ConversationResource[]>(() =>
    MOCK_CONVERSATION_SEEDS.map((entry) => entry.conversation),
  );
  const [searchQuery, setSearchQuery] = useState('');

  const refresh = useCallback(async () => undefined, []);

  const createNew = useCallback(
    async (title: string | null): Promise<ConversationResource> => {
      const now = new Date().toISOString();
      const created: ConversationResource = {
        id: createUuid(),
        title: title?.trim() || 'Percakapan baru',
        status: 'active',
        created_at: now,
        updated_at: now,
      };
      setConversations((prev) => upsertConversation(prev, created));
      return created;
    },
    [],
  );

  const upsertItem = useCallback((item: ConversationResource) => {
    setConversations((prev) => upsertConversation(prev, item));
  }, []);

  const renameItem = useCallback((conversationId: string, title: string) => {
    const trimmed = title.trim();
    if (trimmed === '') {
      return;
    }
    setConversations((prev) =>
      prev.map((item) =>
        item.id === conversationId
          ? { ...item, title: trimmed, updated_at: new Date().toISOString() }
          : item,
      ),
    );
  }, []);

  const removeItem = useCallback((conversationId: string) => {
    setConversations((prev) => prev.filter((item) => item.id !== conversationId));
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
    loading: false,
    error: activeWorkspaceId === null ? null : null,
    refresh,
    createNew,
    upsertItem,
    renameItem,
    removeItem,
  };
}
