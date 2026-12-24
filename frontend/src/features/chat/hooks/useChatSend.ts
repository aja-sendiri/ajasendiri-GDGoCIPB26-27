import { useCallback, useEffect, useRef } from 'react';
import { enqueueMessage } from '../api/enqueueMessage';
import type {
  AgentMode,
  AgentRunStatus,
  AttachedContextFile,
  ChatMessageResource,
  ConversationResource,
} from '../types/schema';
import { truncateAutoTitle } from '../utils/chat-formatters';
import {
  PENDING_NEW_CONVERSATION_ID,
  appendOptimisticUserMessage,
  buildOptimisticMessageId,
  rebindMessageConversationId,
  removeMessageById,
} from './chat-state';
import type { UseChatConversationDetailResult } from './useChatConversationDetail';
import type { UseChatConversationsResult } from './useChatConversations';
import type { UseChatUrlStateResult } from './useChatUrlState';

export interface WorkspaceEpochGuard {
  readonly isStale: () => boolean;
}

export interface ExecuteChatSendDeps {
  readonly originWorkspaceId: string;
  readonly mode: AgentMode;
  readonly conversationId: string | null;
  readonly activeConversation: ConversationResource | null;
  readonly conversations: readonly ConversationResource[];
  readonly content: string;
  readonly idempotencyKey: string;
  readonly contextFiles: readonly AttachedContextFile[];
  readonly skillIds?: readonly string[];
  readonly guard: WorkspaceEpochGuard;
  readonly resetStream: () => void;
  readonly setDetailError: (error: string | null) => void;
  readonly setActiveConversation: (conversation: ConversationResource | null) => void;
  readonly setMessages: (
    updater: (prev: readonly ChatMessageResource[]) => readonly ChatMessageResource[],
  ) => void;
  readonly skipNextLoadFor: (id: string) => void;
  readonly selectConversationId: (id: string) => void;
  readonly upsertItem: (conversation: ConversationResource) => void;
  readonly createNew: (title: string) => Promise<ConversationResource>;
  readonly enqueue: typeof enqueueMessage;
  readonly startStream: (
    runId: string,
    conversationId: string,
    initialStatus?: AgentRunStatus,
    afterSeq?: number,
  ) => void;
}

export async function executeChatSend(deps: ExecuteChatSendDeps): Promise<void> {
  const optimisticId = buildOptimisticMessageId(deps.idempotencyKey);
  let targetConversation =
    deps.conversationId !== null
      ? deps.activeConversation?.id === deps.conversationId
        ? deps.activeConversation
        : deps.conversations.find((item) => item.id === deps.conversationId) ?? null
      : null;

  if (targetConversation === null) {
    deps.resetStream();
    deps.setDetailError(null);
    deps.setMessages((prev) =>
      appendOptimisticUserMessage(
        prev,
        PENDING_NEW_CONVERSATION_ID,
        optimisticId,
        deps.content,
        deps.contextFiles,
      ),
    );
    let created: ConversationResource;
    try {
      created = await deps.createNew(truncateAutoTitle(deps.content));
    } catch (err: unknown) {
      if (!deps.guard.isStale()) {
        deps.setMessages((prev) => removeMessageById(prev, optimisticId));
        throw err;
      }
      return;
    }
    if (deps.guard.isStale()) {
      return;
    }
    targetConversation = created;
    deps.skipNextLoadFor(created.id);
    deps.setActiveConversation(created);
    deps.setMessages((prev) =>
      rebindMessageConversationId(prev, optimisticId, created.id),
    );
    deps.selectConversationId(created.id);
  } else {
    const existingConversationId = targetConversation.id;
    deps.setMessages((prev) =>
      appendOptimisticUserMessage(
        prev,
        existingConversationId,
        optimisticId,
        deps.content,
        deps.contextFiles,
      ),
    );
  }

  const conversationId = targetConversation.id;
  let enqueued;
  try {
    enqueued = await deps.enqueue({
      conversationId,
      content: deps.content,
      idempotencyKey: deps.idempotencyKey,
      mode: deps.mode,
      contextFileIds: deps.contextFiles.map((file) => file.id),
      skillIds: deps.skillIds,
      workspaceId: deps.originWorkspaceId,
    });
  } catch (err: unknown) {
    if (!deps.guard.isStale()) {
      deps.setMessages((prev) => removeMessageById(prev, optimisticId));
      throw err;
    }
    return;
  }

  if (deps.guard.isStale()) {
    return;
  }

  const updatedConv: ConversationResource = {
    ...targetConversation,
    mode: enqueued.mode ?? deps.mode,
    updated_at: new Date().toISOString(),
  };
  deps.setActiveConversation(updatedConv);
  deps.upsertItem(updatedConv);
  deps.startStream(enqueued.run_id, conversationId, enqueued.status, 0);
}

export interface UseChatSendOptions {
  readonly activeWorkspaceId: string | null;
  readonly mode: AgentMode;
  readonly conversationsState: UseChatConversationsResult;
  readonly detail: UseChatConversationDetailResult;
  readonly urlState: UseChatUrlStateResult;
  readonly resetStream: () => void;
  readonly startStream: (
    runId: string,
    conversationId: string,
    initialStatus?: AgentRunStatus,
    afterSeq?: number,
  ) => void;
}

export function useChatSend({
  activeWorkspaceId,
  mode,
  conversationsState,
  detail,
  urlState,
  resetStream,
  startStream,
}: UseChatSendOptions) {
  const activeWorkspaceIdRef = useRef<string | null>(activeWorkspaceId);
  const workspaceEpochRef = useRef<number>(0);
  const inFlightSendRef = useRef<boolean>(false);

  useEffect(() => {
    if (activeWorkspaceIdRef.current !== activeWorkspaceId) {
      activeWorkspaceIdRef.current = activeWorkspaceId;
      workspaceEpochRef.current += 1;
      inFlightSendRef.current = false;
    }
  }, [activeWorkspaceId]);

  return useCallback(
    async (
      content: string,
      idempotencyKey: string,
      contextFiles: readonly AttachedContextFile[],
      skillIds: readonly string[] = [],
    ) => {
      if (activeWorkspaceId === null) {
        throw new Error('Workspace aktif belum tersedia.');
      }
      if (inFlightSendRef.current) {
        return;
      }

      const originWorkspaceId = activeWorkspaceId;
      const originEpoch = workspaceEpochRef.current;
      const guard: WorkspaceEpochGuard = {
        isStale: () =>
          activeWorkspaceIdRef.current !== originWorkspaceId ||
          workspaceEpochRef.current !== originEpoch,
      };

      inFlightSendRef.current = true;
      try {
        await executeChatSend({
          originWorkspaceId,
          mode,
          conversationId: urlState.conversationId,
          activeConversation: detail.activeConversation,
          conversations: conversationsState.conversations,
          content,
          idempotencyKey,
          contextFiles,
          skillIds,
          guard,
          resetStream,
          setDetailError: detail.setDetailError,
          setActiveConversation: detail.setActiveConversation,
          setMessages: detail.setMessages,
          skipNextLoadFor: detail.skipNextLoadFor,
          selectConversationId: urlState.selectConversationId,
          upsertItem: conversationsState.upsertItem,
          createNew: conversationsState.createNew,
          enqueue: enqueueMessage,
          startStream,
        });
      } finally {
        if (!guard.isStale()) {
          inFlightSendRef.current = false;
        }
      }
    },
    [
      activeWorkspaceId,
      conversationsState,
      detail,
      mode,
      resetStream,
      startStream,
      urlState,
    ],
  );
}
