import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { enqueueMessage } from '../api/enqueueMessage';
import { uploadContextFile } from '../api/uploadContextFile';
import {
  extractAskUserFromMetadata,
  isActiveRunStatus,
  type AgentMode,
  type AgentRunStatus,
  type AskUserPayload,
  type AttachedContextFile,
  type ChatDraftSummary,
  type ChatMessageResource,
  type ChatTraceStep,
  type ConversationResource,
} from '../types/schema';
import { truncateAutoTitle } from '../utils/chat-formatters';
import { extractDraftSummaries } from '../utils/chat-part-mapper';
import {
  appendOptimisticUserMessage,
  readRailOpenPreference,
  writeRailOpenPreference,
} from './chat-state';
import { useChatComposer, type UseChatComposerResult } from './useChatComposer';
import { useChatConversationDetail } from './useChatConversationDetail';
import {
  useChatConversations,
  type UseChatConversationsResult,
} from './useChatConversations';
import { useChatPolicies, type UseChatPoliciesResult } from './useChatPolicies';
import { useChatStream } from './useChatStream';
import { useChatUrlState } from './useChatUrlState';

export interface UseChatOptions {
  readonly activeWorkspaceId: string | null;
  readonly onDraftCreated?: () => void;
}

export interface UseChatResult {
  readonly activeWorkspaceId: string | null;
  readonly conversationsState: UseChatConversationsResult;
  readonly policiesState: UseChatPoliciesResult;
  readonly activeConversation: ConversationResource | null;
  readonly activeConversationId: string | null;
  readonly messages: readonly ChatMessageResource[];
  readonly detailLoading: boolean;
  readonly detailError: string | null;
  readonly invalidConversationParam: boolean;
  readonly mode: AgentMode;
  readonly setMode: (next: AgentMode) => void;
  readonly runStatus: AgentRunStatus | null;
  readonly traceSteps: readonly ChatTraceStep[];
  readonly latestDrafts: readonly ChatDraftSummary[];
  readonly activeAskUser: AskUserPayload | null;
  readonly isStreaming: boolean;
  readonly isCancelling: boolean;
  readonly streamError: string | null;
  readonly composer: UseChatComposerResult;
  readonly isRailOpen: boolean;
  readonly toggleRail: () => void;
  readonly isHistorySheetOpen: boolean;
  readonly setHistorySheetOpen: (open: boolean) => void;
  readonly selectConversation: (conversationId: string) => void;
  readonly startNewConversation: () => void;
  readonly answerAskUser: (answer: string) => Promise<void>;
  readonly retryLoadConversation: () => void;
  readonly retryStream: () => void;
  readonly stopRun: () => Promise<void>;
  readonly notifyDraftDecision: () => void;
}

export function useChat({
  activeWorkspaceId,
  onDraftCreated,
}: UseChatOptions): UseChatResult {
  const urlState = useChatUrlState();
  const conversationsState = useChatConversations(activeWorkspaceId);
  const policiesState = useChatPolicies(activeWorkspaceId);

  const [mode, setMode] = useState<AgentMode>('manual');
  const [isRailOpen, setIsRailOpen] = useState<boolean>(() => readRailOpenPreference());
  const [isHistorySheetOpen, setHistorySheetOpen] = useState(false);
  const [prevWorkspaceId, setPrevWorkspaceId] = useState<string | null>(activeWorkspaceId);

  const refreshConversationRef = useRef<(id: string) => void>(() => undefined);
  const { refresh: refreshPolicies } = policiesState;
  const { upsertItem } = conversationsState;

  const handleRunFinished = useCallback(
    (conversationId: string) => {
      onDraftCreated?.();
      void refreshPolicies();
      refreshConversationRef.current(conversationId);
    },
    [onDraftCreated, refreshPolicies],
  );

  const stream = useChatStream({
    activeWorkspaceId,
    onRunFinished: handleRunFinished,
    onDraftCreated,
  });
  const { loadRunSnapshot, resetStream } = stream;

  const detail = useChatConversationDetail({
    activeWorkspaceId,
    conversationId: urlState.conversationId,
    onLoadedConversation: upsertItem,
    onModeResolved: setMode,
    onLoadedRun: (run, signal) => {
      if (run !== null) {
        void loadRunSnapshot(run, signal);
      } else {
        resetStream();
      }
    },
  });

  useEffect(() => {
    refreshConversationRef.current = detail.refreshConversation;
  }, [detail.refreshConversation]);

  if (prevWorkspaceId !== activeWorkspaceId) {
    setPrevWorkspaceId(activeWorkspaceId);
    setMode('manual');
  }

  const sendMessageToConversation = useCallback(
    async (
      content: string,
      idempotencyKey: string,
      contextFiles: readonly AttachedContextFile[],
    ) => {
      if (activeWorkspaceId === null) {
        throw new Error('Workspace aktif belum tersedia.');
      }

      let targetConversation =
        urlState.conversationId !== null
          ? detail.activeConversation?.id === urlState.conversationId
            ? detail.activeConversation
            : conversationsState.conversations.find(
                (item) => item.id === urlState.conversationId,
              ) ?? null
          : null;

      if (targetConversation === null) {
        const created = await conversationsState.createNew(truncateAutoTitle(content));
        targetConversation = created;
        detail.skipNextLoadFor(created.id);
        detail.setActiveConversation(created);
        detail.setMessages([]);
        urlState.selectConversationId(created.id);
      }

      const conversationId = targetConversation.id;
      const optimisticId = `optimistic-${idempotencyKey}`;
      detail.setMessages((prev) =>
        appendOptimisticUserMessage(prev, conversationId, optimisticId, content, contextFiles),
      );

      const enqueued = await enqueueMessage({
        conversationId,
        content,
        idempotencyKey,
        mode,
        contextFileIds: contextFiles.map((file) => file.id),
        workspaceId: activeWorkspaceId,
      });

      const updatedConv: ConversationResource = {
        ...targetConversation,
        mode: enqueued.mode ?? mode,
        updated_at: new Date().toISOString(),
      };
      detail.setActiveConversation(updatedConv);
      upsertItem(updatedConv);
      stream.startStream(enqueued.run_id, conversationId, enqueued.status, 0);
    },
    [activeWorkspaceId, conversationsState, detail, mode, stream, upsertItem, urlState],
  );

  const handleUploadFile = useCallback(
    async (file: File) => {
      if (activeWorkspaceId === null) {
        throw new Error('Workspace aktif belum tersedia.');
      }
      return uploadContextFile({ file, workspaceId: activeWorkspaceId });
    },
    [activeWorkspaceId],
  );

  const composer = useChatComposer({
    isStreaming: stream.isStreaming,
    onSendMessage: sendMessageToConversation,
    onUploadFile: handleUploadFile,
  });
  const { resetComposer } = composer;
  const { clearConversationId, conversationId: urlConversationId } = urlState;
  const { abortLoad } = detail;

  const lastWorkspaceRef = useRef<string | null>(activeWorkspaceId);
  useEffect(() => {
    if (lastWorkspaceRef.current === activeWorkspaceId) {
      return;
    }
    lastWorkspaceRef.current = activeWorkspaceId;
    abortLoad();
    resetStream();
    resetComposer();
    if (urlConversationId !== null) {
      clearConversationId(true);
    }
  }, [abortLoad, activeWorkspaceId, clearConversationId, resetComposer, resetStream, urlConversationId]);

  const toggleRail = useCallback(() => {
    setIsRailOpen((prev) => {
      const next = !prev;
      writeRailOpenPreference(next);
      return next;
    });
  }, []);

  const selectConversation = useCallback(
    (conversationId: string) => {
      setHistorySheetOpen(false);
      urlState.selectConversationId(conversationId);
    },
    [urlState],
  );

  const startNewConversation = useCallback(() => {
    abortLoad();
    resetStream();
    resetComposer();
    setHistorySheetOpen(false);
    detail.setActiveConversation(null);
    detail.setMessages([]);
    detail.setDetailError(null);
    clearConversationId(false);
  }, [abortLoad, clearConversationId, detail, resetComposer, resetStream]);

  const answerAskUser = useCallback(
    async (answer: string) => {
      const trimmed = answer.trim();
      if (trimmed === '' || stream.isStreaming) {
        return;
      }
      const key =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `ask-${Date.now()}`;
      await sendMessageToConversation(trimmed, key, []);
    },
    [sendMessageToConversation, stream.isStreaming],
  );

  const latestDrafts = useMemo(
    () => extractDraftSummaries(stream.traceSteps),
    [stream.traceSteps],
  );

  const activeAskUser = useMemo(() => {
    if (stream.liveAskUser !== null) {
      return stream.liveAskUser;
    }
    const lastMessage = detail.messages[detail.messages.length - 1];
    if (lastMessage === undefined || lastMessage.role !== 'assistant') {
      return null;
    }
    return isActiveRunStatus(stream.runStatus)
      ? null
      : extractAskUserFromMetadata(lastMessage.metadata);
  }, [detail.messages, stream.liveAskUser, stream.runStatus]);

  const notifyDraftDecision = useCallback(() => {
    onDraftCreated?.();
    void refreshPolicies();
  }, [onDraftCreated, refreshPolicies]);

  return {
    activeWorkspaceId,
    conversationsState,
    policiesState,
    activeConversation: detail.activeConversation,
    activeConversationId: urlState.conversationId,
    messages: detail.messages,
    detailLoading: detail.detailLoading,
    detailError: detail.detailError,
    invalidConversationParam: urlState.paramState.isInvalidConversationParam,
    mode,
    setMode,
    runStatus: stream.runStatus,
    traceSteps: stream.traceSteps,
    latestDrafts,
    activeAskUser,
    isStreaming: stream.isStreaming,
    isCancelling: stream.isCancelling,
    streamError: stream.streamError,
    composer,
    isRailOpen,
    toggleRail,
    isHistorySheetOpen,
    setHistorySheetOpen,
    selectConversation,
    startNewConversation,
    answerAskUser,
    retryLoadConversation: detail.retryLoad,
    retryStream: stream.retryStream,
    stopRun: stream.stopRun,
    notifyDraftDecision,
  };
}
