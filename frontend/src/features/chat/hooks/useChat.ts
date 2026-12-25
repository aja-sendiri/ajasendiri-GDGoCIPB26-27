import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { uploadContextFile } from '../api/uploadContextFile';
import {
  type AgentMode,
  type ConversationResource,
} from '../types/schema';
import { extractDraftSummaries } from '../utils/chat-part-mapper';
import {
  readRailOpenPreference,
  writeRailOpenPreference,
} from './chat-state';
import { useChatAskUser } from './useChatAskUser';
import { useChatComposer } from './useChatComposer';
import { useChatConversationDetail } from './useChatConversationDetail';
import { useChatConversations } from './useChatConversations';
import { useChatLastConversationSync } from './useChatLastConversationSync';
import { useChatPolicies } from './useChatPolicies';
import { useChatSend } from './useChatSend';
import { useChatStream } from './useChatStream';
import { useChatUrlState } from './useChatUrlState';
import type { UseChatOptions, UseChatResult } from './useChat.types';

export type { UseChatOptions, UseChatResult };

export function useChat({
  userId = null,
  activeWorkspaceId,
  onDraftCreated,
}: UseChatOptions): UseChatResult {
  const urlState = useChatUrlState();
  const conversationsState = useChatConversations(activeWorkspaceId);
  const policiesState = useChatPolicies(activeWorkspaceId);
  const {
    isRestoring: isRestoringLastConversation,
    persistLastConversation,
    markManualNavigation,
    handleConversationNotFound,
  } = useChatLastConversationSync({
    userId,
    activeWorkspaceId,
    urlConversationId: urlState.conversationId,
    hasConversationParam: urlState.paramState.hasConversationParam,
    isInvalidConversationParam: urlState.paramState.isInvalidConversationParam,
    replaceConversationId: urlState.replaceConversationId,
    clearConversationId: urlState.clearConversationId,
  });

  const [mode, setMode] = useState<AgentMode>('manual');
  const [isRailOpen, setIsRailOpen] = useState<boolean>(() => readRailOpenPreference());
  const [isHistorySheetOpen, setHistorySheetOpen] = useState(false);
  const [prevWorkspaceId, setPrevWorkspaceId] = useState<string | null>(activeWorkspaceId);

  const refreshConversationRef = useRef<(id: string) => void>(() => undefined);
  const conversationsRef = useRef(conversationsState.conversations);
  const setActiveConversationRef = useRef<
    React.Dispatch<React.SetStateAction<ConversationResource | null>>
  >(() => undefined);

  const { refresh: refreshPolicies } = policiesState;
  const { upsertItem, updateTitle } = conversationsState;

  useEffect(() => {
    conversationsRef.current = conversationsState.conversations;
  }, [conversationsState.conversations]);

  const handleRunFinished = useCallback(
    (conversationId: string) => {
      onDraftCreated?.();
      void refreshPolicies();
      refreshConversationRef.current(conversationId);
    },
    [onDraftCreated, refreshPolicies],
  );

  const handleConversationUpdated = useCallback(
    (conversationId: string, title: string) => {
      setActiveConversationRef.current((prev) =>
        prev?.id === conversationId ? { ...prev, title } : prev,
      );
      updateTitle(conversationId, title);
    },
    [updateTitle],
  );

  const stream = useChatStream({
    activeWorkspaceId,
    onRunFinished: handleRunFinished,
    onDraftCreated,
    onConversationUpdated: handleConversationUpdated,
  });
  const { loadRunSnapshot, resetStream, startStream } = stream;

  const detail = useChatConversationDetail({
    activeWorkspaceId,
    conversationId: urlState.conversationId,
    onLoadedConversation: upsertItem,
    onModeResolved: setMode,
    onNotFound: handleConversationNotFound,
    onLoadedRun: (run, signal) => {
      if (run !== null) void loadRunSnapshot(run, signal);
      else resetStream();
    },
  });

  useEffect(() => {
    refreshConversationRef.current = detail.refreshConversation;
    setActiveConversationRef.current = detail.setActiveConversation;
  }, [detail.refreshConversation, detail.setActiveConversation]);

  if (prevWorkspaceId !== activeWorkspaceId) {
    setPrevWorkspaceId(activeWorkspaceId);
    setMode('manual');
  }

  const urlStateForSend = useMemo(
    () => ({
      ...urlState,
      selectConversationId: (nextId: string) => {
        markManualNavigation();
        persistLastConversation(nextId);
        urlState.selectConversationId(nextId);
      },
    }),
    [markManualNavigation, persistLastConversation, urlState],
  );

  const sendMessageToConversation = useChatSend({
    activeWorkspaceId,
    mode,
    conversationsState,
    detail,
    urlState: urlStateForSend,
    resetStream,
    startStream,
  });

  const handleUploadFile = useCallback(
    async (file: File) => {
      if (activeWorkspaceId === null) {
        throw new Error('Workspace aktif belum tersedia.');
      }
      return uploadContextFile({ file, workspaceId: activeWorkspaceId, scope: 'chat' });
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
    const previousWorkspaceId = lastWorkspaceRef.current;
    if (previousWorkspaceId === activeWorkspaceId) {
      return;
    }
    lastWorkspaceRef.current = activeWorkspaceId;
    if (previousWorkspaceId === null) {
      return;
    }
    abortLoad();
    resetStream();
    resetComposer();
    if (urlConversationId !== null) {
      clearConversationId(true);
    }
  }, [
    abortLoad,
    activeWorkspaceId,
    clearConversationId,
    resetComposer,
    resetStream,
    urlConversationId,
  ]);

  const lastConversationIdRef = useRef<string | null>(urlConversationId);
  useEffect(() => {
    const previousConversationId = lastConversationIdRef.current;
    lastConversationIdRef.current = urlConversationId;
    if (previousConversationId !== null && urlConversationId === null) {
      resetStream();
    }
  }, [resetStream, urlConversationId]);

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
      markManualNavigation();
      persistLastConversation(conversationId);
      if (conversationId !== urlState.conversationId) {
        resetStream();
      }
      urlState.selectConversationId(conversationId);
    },
    [markManualNavigation, persistLastConversation, resetStream, urlState],
  );

  const startNewConversation = useCallback(() => {
    markManualNavigation();
    persistLastConversation(null);
    abortLoad();
    resetStream();
    resetComposer();
    setHistorySheetOpen(false);
    detail.setActiveConversation(null);
    detail.setMessages([]);
    detail.setDetailError(null);
    clearConversationId(false);
  }, [
    abortLoad,
    clearConversationId,
    detail,
    markManualNavigation,
    persistLastConversation,
    resetComposer,
    resetStream,
  ]);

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

  const askUserState = useChatAskUser({
    activeWorkspaceId,
    conversationId: urlState.conversationId,
    activeRunId: stream.activeRunId,
    runStatus: stream.runStatus,
    isStreaming: stream.isStreaming,
    liveAskUser: stream.liveAskUser,
    activeStreamConversationId: stream.activeStreamConversationId,
    messages: detail.messages,
    onSendAnswer: answerAskUser,
    onRunStatusOverride: stream.setRunStatusOverride,
    onClearLiveAskUser: stream.clearLiveAskUser,
  });

  const { renameItem: renameConversationItem } = conversationsState;
  const renameConversation = useCallback(
    async (conversationId: string, title: string) => {
      const updated = await renameConversationItem(conversationId, title);
      if (updated === null) {
        return;
      }
      setActiveConversationRef.current((prev) =>
        prev?.id === conversationId
          ? { ...prev, title: updated.title, updated_at: updated.updated_at }
          : prev,
      );
    },
    [renameConversationItem],
  );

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
    detailLoading: detail.detailLoading || isRestoringLastConversation,
    detailError: detail.detailError,
    invalidConversationParam: urlState.paramState.isInvalidConversationParam,
    mode,
    setMode,
    runStatus: stream.runStatus,
    activeRunId: stream.activeRunId,
    hasRunStarted: stream.hasRunStarted,
    traceSteps: stream.traceSteps,
    reasoningSteps: stream.reasoningSteps,
    latestDrafts,
    activeAskUser: askUserState.activeAskUser,
    activeAskUserKey: askUserState.activeAskUserKey,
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
    renameConversation,
    answerAskUser,
    dismissAskUser: askUserState.dismissAskUser,
    skipAskUser: askUserState.skipAskUser,
    retryLoadConversation: detail.retryLoad,
    retryStream: stream.retryStream,
    stopRun: stream.stopRun,
    notifyDraftDecision,
  };
}
