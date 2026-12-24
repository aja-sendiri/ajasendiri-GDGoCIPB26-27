import { useCallback, useState } from 'react';
import type { ConversationResource } from '../types/schema';
import { getConversationDisplayTitle } from '../utils/chat-formatters';

export interface UseConversationItemActionsOptions {
  readonly onRenameConversation: (conversationId: string, title: string) => void;
  readonly onDeleteConversation: (conversationId: string) => void;
}

export function useConversationItemActions({
  onRenameConversation,
  onDeleteConversation,
}: UseConversationItemActionsOptions) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ConversationResource | null>(null);

  const startRename = useCallback((conversation: ConversationResource) => {
    setEditingId(conversation.id);
    setDraftTitle(getConversationDisplayTitle(conversation));
  }, []);

  const cancelRename = useCallback(() => {
    setEditingId(null);
    setDraftTitle('');
  }, []);

  const commitRename = useCallback(() => {
    if (editingId === null) {
      return;
    }
    const trimmed = draftTitle.trim();
    if (trimmed !== '') {
      onRenameConversation(editingId, trimmed);
    }
    setEditingId(null);
    setDraftTitle('');
  }, [draftTitle, editingId, onRenameConversation]);

  const confirmDelete = useCallback(() => {
    if (deleteTarget === null) {
      return;
    }
    onDeleteConversation(deleteTarget.id);
    setDeleteTarget(null);
  }, [deleteTarget, onDeleteConversation]);

  return {
    editingId,
    draftTitle,
    setDraftTitle,
    deleteTarget,
    setDeleteTarget,
    startRename,
    cancelRename,
    commitRename,
    confirmDelete,
  };
}
