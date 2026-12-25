import { normalizeUuidParam } from '@/lib/url-state';

const LAST_CONVERSATION_STORAGE_PREFIX = 'artha-last-conversation:';

export function buildLastConversationStorageKey(
  userId: string,
  workspaceId: string,
): string {
  return `${LAST_CONVERSATION_STORAGE_PREFIX}${userId}:${workspaceId}`;
}

export function readCachedLastConversation(
  userId: string | null,
  workspaceId: string | null,
): string | null {
  if (typeof window === 'undefined' || userId === null || workspaceId === null) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(
      buildLastConversationStorageKey(userId, workspaceId),
    );
    return normalizeUuidParam(raw);
  } catch {
    return null;
  }
}

export function writeCachedLastConversation(
  userId: string | null,
  workspaceId: string | null,
  conversationId: string | null,
): void {
  if (typeof window === 'undefined' || userId === null || workspaceId === null) {
    return;
  }
  const key = buildLastConversationStorageKey(userId, workspaceId);
  try {
    if (conversationId === null) {
      window.localStorage.removeItem(key);
      return;
    }
    const normalized = normalizeUuidParam(conversationId);
    if (normalized === null) {
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(key, normalized);
  } catch {
    void 0;
  }
}
