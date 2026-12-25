import { useCallback, useMemo, useState } from 'react';
import { cancelRun } from '../api/cancelRun';
import {
  extractAskUserFromMetadata,
  isActiveRunStatus,
  isWaitingInputStatus,
  type AgentRunStatus,
  type AskUserPayload,
  type ChatMessageResource,
} from '../types/schema';
import { findLastConfirmedMessage } from './chat-state';

export const SKIP_ASK_USER_MESSAGE =
  'Lewati pertanyaan ini dan lanjutkan sesuai penilaian terbaik.';

export function buildAskUserStateKey(
  conversationId: string | null,
  runId: string | null,
  askUser: AskUserPayload,
): string {
  const normalizedOptions = askUser.options
    .map((option) => option.label.trim().toLowerCase())
    .join('|');
  return `${conversationId ?? ''}:${runId ?? ''}:${askUser.question.trim()}:${normalizedOptions}`;
}

export function isAskUserDismissed(
  dismissedKeys: ReadonlySet<string>,
  dismissedMessageIds: ReadonlySet<string>,
  key: string,
  messageId: string | null,
): boolean {
  if (dismissedKeys.has(key)) {
    return true;
  }
  return messageId !== null && dismissedMessageIds.has(messageId);
}

export interface ExecuteDismissAskUserParams {
  readonly targetKey: string;
  readonly runStatus: AgentRunStatus | null;
  readonly activeRunId: string | null;
  readonly activeWorkspaceId: string | null;
  readonly addDismissedKey: (key: string) => void;
  readonly removeDismissedKey: (key: string) => void;
  readonly onClearLiveAskUser: () => void;
  readonly onRunStatusOverride: (status: AgentRunStatus) => void;
  readonly cancelRunFn: typeof cancelRun;
}

export async function executeDismissAskUser(
  params: ExecuteDismissAskUserParams,
): Promise<void> {
  params.addDismissedKey(params.targetKey);

  if (
    isWaitingInputStatus(params.runStatus) &&
    params.activeRunId !== null &&
    params.activeWorkspaceId !== null
  ) {
    try {
      await params.cancelRunFn({
        runId: params.activeRunId,
        workspaceId: params.activeWorkspaceId,
      });
      params.onClearLiveAskUser();
      params.onRunStatusOverride('cancelled');
    } catch (err: unknown) {
      params.removeDismissedKey(params.targetKey);
      const message =
        err instanceof Error && err.message.trim() !== ''
          ? err.message
          : 'Gagal menutup pertanyaan. Silakan coba lagi.';
      throw new Error(message);
    }
    return;
  }

  params.onClearLiveAskUser();
}

export interface ExecuteSkipAskUserParams {
  readonly targetKey: string | null;
  readonly targetMessageId: string | null;
  readonly addDismissedKey: (key: string) => void;
  readonly removeDismissedKey: (key: string) => void;
  readonly addDismissedMessageId: (messageId: string) => void;
  readonly removeDismissedMessageId: (messageId: string) => void;
  readonly onClearLiveAskUser: () => void;
  readonly onSendAnswer: (answer: string) => Promise<void>;
}

export async function executeSkipAskUser(
  params: ExecuteSkipAskUserParams,
): Promise<void> {
  if (params.targetKey !== null) {
    params.addDismissedKey(params.targetKey);
  }
  if (params.targetMessageId !== null) {
    params.addDismissedMessageId(params.targetMessageId);
  }
  params.onClearLiveAskUser();

  try {
    await params.onSendAnswer(SKIP_ASK_USER_MESSAGE);
  } catch (err: unknown) {
    if (params.targetKey !== null) {
      params.removeDismissedKey(params.targetKey);
    }
    if (params.targetMessageId !== null) {
      params.removeDismissedMessageId(params.targetMessageId);
    }
    throw err;
  }
}

export interface UseChatAskUserOptions {
  readonly activeWorkspaceId: string | null;
  readonly conversationId: string | null;
  readonly activeRunId: string | null;
  readonly runStatus: AgentRunStatus | null;
  readonly isStreaming: boolean;
  readonly liveAskUser: AskUserPayload | null;
  readonly activeStreamConversationId: string | null;
  readonly messages: readonly ChatMessageResource[];
  readonly onSendAnswer: (answer: string) => Promise<void>;
  readonly onRunStatusOverride: (status: AgentRunStatus) => void;
  readonly onClearLiveAskUser: () => void;
}

export function useChatAskUser(options: UseChatAskUserOptions) {
  const {
    activeWorkspaceId,
    conversationId,
    activeRunId,
    runStatus,
    isStreaming,
    liveAskUser,
    activeStreamConversationId,
    messages,
    onSendAnswer,
    onRunStatusOverride,
    onClearLiveAskUser,
  } = options;

  const [dismissedKeys, setDismissedKeys] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [dismissedMessageIds, setDismissedMessageIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  const resolvedAskUser = useMemo(() => {
    const lastMessage = findLastConfirmedMessage(messages);
    const fallbackMessageId =
      lastMessage !== undefined && lastMessage.role === 'assistant'
        ? lastMessage.id
        : null;

    if (liveAskUser !== null && activeStreamConversationId === conversationId) {
      return {
        askUser: liveAskUser,
        key: buildAskUserStateKey(conversationId, activeRunId, liveAskUser),
        messageId: fallbackMessageId,
      };
    }
    if (lastMessage === undefined || lastMessage.role !== 'assistant') {
      return null;
    }
    if (isActiveRunStatus(runStatus)) {
      return null;
    }
    const extracted = extractAskUserFromMetadata(lastMessage.metadata);
    if (extracted === null) {
      return null;
    }
    return {
      askUser: extracted,
      key: buildAskUserStateKey(conversationId, activeRunId, extracted),
      messageId: lastMessage.id,
    };
  }, [activeRunId, activeStreamConversationId, conversationId, liveAskUser, messages, runStatus]);

  const isDismissed =
    resolvedAskUser !== null &&
    isAskUserDismissed(
      dismissedKeys,
      dismissedMessageIds,
      resolvedAskUser.key,
      resolvedAskUser.messageId,
    );

  const activeAskUser =
    resolvedAskUser !== null && !isDismissed ? resolvedAskUser.askUser : null;

  const activeAskUserKey =
    resolvedAskUser !== null && !isDismissed ? resolvedAskUser.key : null;

  const addDismissedKey = useCallback((key: string) => {
    setDismissedKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);

  const removeDismissedKey = useCallback((key: string) => {
    setDismissedKeys((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  }, []);

  const addDismissedMessageId = useCallback((messageId: string) => {
    setDismissedMessageIds((prev) => {
      const next = new Set(prev);
      next.add(messageId);
      return next;
    });
  }, []);

  const removeDismissedMessageId = useCallback((messageId: string) => {
    setDismissedMessageIds((prev) => {
      if (!prev.has(messageId)) return prev;
      const next = new Set(prev);
      next.delete(messageId);
      return next;
    });
  }, []);

  const dismissAskUser = useCallback(async () => {
    if (resolvedAskUser === null) {
      return;
    }
    await executeDismissAskUser({
      targetKey: resolvedAskUser.key,
      runStatus,
      activeRunId,
      activeWorkspaceId,
      addDismissedKey,
      removeDismissedKey,
      onClearLiveAskUser,
      onRunStatusOverride,
      cancelRunFn: cancelRun,
    });
  }, [
    activeRunId,
    activeWorkspaceId,
    addDismissedKey,
    onClearLiveAskUser,
    onRunStatusOverride,
    removeDismissedKey,
    resolvedAskUser,
    runStatus,
  ]);

  const skipAskUser = useCallback(async () => {
    if (isStreaming) {
      return;
    }
    await executeSkipAskUser({
      targetKey: resolvedAskUser?.key ?? null,
      targetMessageId: resolvedAskUser?.messageId ?? null,
      addDismissedKey,
      removeDismissedKey,
      addDismissedMessageId,
      removeDismissedMessageId,
      onClearLiveAskUser,
      onSendAnswer,
    });
  }, [
    addDismissedKey,
    addDismissedMessageId,
    isStreaming,
    onClearLiveAskUser,
    onSendAnswer,
    removeDismissedKey,
    removeDismissedMessageId,
    resolvedAskUser,
  ]);

  return {
    activeAskUser,
    activeAskUserKey,
    dismissAskUser,
    skipAskUser,
  };
}
