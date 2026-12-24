import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AgentRunStatus,
  ChatDraftSummary,
  ChatMessageResource,
  ChatTraceStep,
  ConversationResource,
} from '../types/schema';
import {
  formatConversationTranscript,
  truncateAutoTitle,
} from '../utils/chat-formatters';
import {
  buildMockAssistantReply,
  createMockUploadResult,
  MOCK_CONVERSATION_SEEDS,
} from '../utils/chat-mock-data';
import {
  appendOptimisticUserMessage,
  readRailOpenPreference,
  undoMessagesFromId,
  writeRailOpenPreference,
} from './chat-state';
import { useChatComposer, type UseChatComposerResult } from './useChatComposer';
import {
  useChatConversations,
  type UseChatConversationsResult,
} from './useChatConversations';
import { useChatUrlState } from './useChatUrlState';

export interface UseChatOptions {
  readonly activeWorkspaceId: string | null;
  readonly onDraftCreated?: () => void;
}

export interface UseChatResult {
  readonly conversationsState: UseChatConversationsResult;
  readonly activeConversation: ConversationResource | null;
  readonly activeConversationId: string | null;
  readonly messages: readonly ChatMessageResource[];
  readonly detailLoading: boolean;
  readonly detailError: string | null;
  readonly invalidConversationParam: boolean;
  readonly runStatus: AgentRunStatus | null;
  readonly traceSteps: readonly ChatTraceStep[];
  readonly latestDrafts: readonly ChatDraftSummary[];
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
  readonly renameConversation: (conversationId: string, title: string) => void;
  readonly copyConversation: (conversationId: string) => Promise<void>;
  readonly deleteConversation: (conversationId: string) => void;
  readonly undoTarget: ChatMessageResource | null;
  readonly requestUndo: (message: ChatMessageResource) => void;
  readonly cancelUndo: () => void;
  readonly confirmUndo: () => void;
  readonly retryLoadConversation: () => void;
  readonly stopRun: () => Promise<void>;
}

const EMPTY_TRACE_STEPS: readonly ChatTraceStep[] = [];
const EMPTY_DRAFTS: readonly ChatDraftSummary[] = [];

function createMockUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `22222222-2222-4222-8222-${Date.now().toString().padStart(12, '0').slice(-12)}`;
}

export function useChat({
  activeWorkspaceId,
}: UseChatOptions): UseChatResult {
  const urlState = useChatUrlState();
  const conversationsState = useChatConversations(activeWorkspaceId);

  const messagesByConversationRef = useRef<Map<string, readonly ChatMessageResource[]>>(
    new Map(
      MOCK_CONVERSATION_SEEDS.map((entry) => [
        entry.conversation.id,
        entry.messages,
      ]),
    ),
  );

  const [activeConversation, setActiveConversation] =
    useState<ConversationResource | null>(null);
  const [messages, setMessages] = useState<readonly ChatMessageResource[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [runStatus, setRunStatus] = useState<AgentRunStatus | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isRailOpen, setIsRailOpen] = useState<boolean>(() => readRailOpenPreference());
  const [isHistorySheetOpen, setHistorySheetOpen] = useState(false);
  const [undoTarget, setUndoTarget] = useState<ChatMessageResource | null>(null);

  const [prevConversationIdState, setPrevConversationIdState] = useState<string | null>(
    urlState.conversationId,
  );
  const skipNextLoadIdRef = useRef<string | null>(null);
  const activeConversationIdRef = useRef<string | null>(urlState.conversationId);
  const loadTimerRef = useRef<number | null>(null);
  const replyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    activeConversationIdRef.current = urlState.conversationId;
  }, [urlState.conversationId]);

  if (prevConversationIdState !== urlState.conversationId) {
    setPrevConversationIdState(urlState.conversationId);
    setUndoTarget(null);
    setIsStreaming(false);
    setRunStatus(null);
    if (urlState.conversationId === null) {
      setActiveConversation(null);
      setMessages([]);
      setDetailError(null);
      setDetailLoading(false);
    } else if (activeConversation?.id !== urlState.conversationId) {
      setMessages([]);
      setDetailLoading(true);
      setDetailError(null);
    }
  }

  const clearMockTimers = useCallback(() => {
    if (loadTimerRef.current !== null) {
      window.clearTimeout(loadTimerRef.current);
      loadTimerRef.current = null;
    }
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearMockTimers, [clearMockTimers]);

  const { conversations, upsertItem } = conversationsState;
  const conversationsRef = useRef(conversations);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    const conversationId = urlState.conversationId;
    if (conversationId === null) {
      return;
    }
    if (skipNextLoadIdRef.current === conversationId) {
      skipNextLoadIdRef.current = null;
      return;
    }

    if (loadTimerRef.current !== null) {
      window.clearTimeout(loadTimerRef.current);
    }

    loadTimerRef.current = window.setTimeout(() => {
      loadTimerRef.current = null;
      const foundConversation =
        conversationsRef.current.find((item) => item.id === conversationId) ?? null;
      const foundMessages =
        messagesByConversationRef.current.get(conversationId) ?? [];
      if (foundConversation === null) {
        setActiveConversation(null);
        setMessages([]);
        setDetailError('Percakapan tidak ditemukan pada data simulasi.');
      } else {
        setActiveConversation(foundConversation);
        setMessages(foundMessages);
        setDetailError(null);
      }
      setDetailLoading(false);
    }, 160);

    return () => {
      if (loadTimerRef.current !== null) {
        window.clearTimeout(loadTimerRef.current);
        loadTimerRef.current = null;
      }
    };
  }, [urlState.conversationId]);

  const handleSendMessage = useCallback(
    async (content: string) => {
      let targetConversation =
        urlState.conversationId !== null
          ? conversations.find((item) => item.id === urlState.conversationId) ??
            activeConversation
          : null;

      if (targetConversation === null) {
        const created = await conversationsState.createNew(truncateAutoTitle(content));
        targetConversation = created;
        skipNextLoadIdRef.current = created.id;
        activeConversationIdRef.current = created.id;
        setActiveConversation(created);
        setMessages([]);
        urlState.selectConversationId(created.id);
      }

      const conversationId = targetConversation.id;
      const userMessageId = createMockUuid();
      const currentList = messagesByConversationRef.current.get(conversationId) ?? [];
      const withUser = appendOptimisticUserMessage(
        currentList,
        conversationId,
        userMessageId,
        content,
      );
      messagesByConversationRef.current.set(conversationId, withUser);
      setMessages(withUser);

      const updatedConv: ConversationResource = {
        ...targetConversation,
        updated_at: new Date().toISOString(),
      };
      setActiveConversation(updatedConv);
      upsertItem(updatedConv);

      setRunStatus('running');
      setIsStreaming(true);

      if (replyTimerRef.current !== null) {
        window.clearTimeout(replyTimerRef.current);
      }
      replyTimerRef.current = window.setTimeout(() => {
        replyTimerRef.current = null;
        const replyText = buildMockAssistantReply(content);
        const assistantMessage: ChatMessageResource = {
          id: createMockUuid(),
          conversation_id: conversationId,
          role: 'assistant',
          content: replyText,
          parts: [{ type: 'text', text: replyText }],
          created_at: new Date().toISOString(),
        };
        const latest = messagesByConversationRef.current.get(conversationId) ?? withUser;
        const nextMessages = [...latest, assistantMessage];
        messagesByConversationRef.current.set(conversationId, nextMessages);
        if (activeConversationIdRef.current === conversationId) {
          setMessages(nextMessages);
          setRunStatus('completed');
          setIsStreaming(false);
        }
      }, 420);
    },
    [activeConversation, conversations, conversationsState, upsertItem, urlState],
  );

  const handleUploadFile = useCallback(
    async (file: File) => createMockUploadResult(file, activeWorkspaceId),
    [activeWorkspaceId],
  );

  const composer = useChatComposer({
    isStreaming,
    onSendMessage: handleSendMessage,
    onUploadFile: handleUploadFile,
  });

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
    clearMockTimers();
    setUndoTarget(null);
    setHistorySheetOpen(false);
    setIsStreaming(false);
    setRunStatus(null);
    composer.resetComposer();
    setActiveConversation(null);
    setMessages([]);
    setDetailError(null);
    urlState.clearConversationId(false);
  }, [clearMockTimers, composer, urlState]);

  const retryLoadConversation = useCallback(() => {
    const conversationId = urlState.conversationId;
    if (conversationId === null) {
      return;
    }
    const found = conversations.find((item) => item.id === conversationId) ?? null;
    if (found !== null) {
      setActiveConversation(found);
      setMessages(messagesByConversationRef.current.get(conversationId) ?? []);
      setDetailError(null);
    }
  }, [conversations, urlState.conversationId]);

  const stopRun = useCallback(async () => {
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    setIsStreaming(false);
    setRunStatus('cancelled');
  }, []);

  const renameConversation = useCallback(
    (conversationId: string, title: string) => {
      const trimmed = title.trim();
      if (trimmed === '') {
        return;
      }
      conversationsState.renameItem(conversationId, trimmed);
      setActiveConversation((prev) =>
        prev?.id === conversationId ? { ...prev, title: trimmed } : prev,
      );
    },
    [conversationsState],
  );

  const copyConversation = useCallback(
    async (conversationId: string) => {
      const target = conversations.find((item) => item.id === conversationId);
      if (target === undefined) {
        return;
      }
      const list = messagesByConversationRef.current.get(conversationId) ?? [];
      const text = formatConversationTranscript(target, list);
      if (typeof navigator === 'undefined' || navigator.clipboard === undefined) {
        return;
      }
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        return;
      }
    },
    [conversations],
  );

  const deleteConversation = useCallback(
    (conversationId: string) => {
      messagesByConversationRef.current.delete(conversationId);
      conversationsState.removeItem(conversationId);
      if (activeConversationIdRef.current === conversationId) {
        clearMockTimers();
        setUndoTarget(null);
        setIsStreaming(false);
        setRunStatus(null);
        setActiveConversation(null);
        setMessages([]);
        setDetailError(null);
        urlState.clearConversationId(false);
      }
    },
    [clearMockTimers, conversationsState, urlState],
  );

  const requestUndo = useCallback((message: ChatMessageResource) => {
    if (message.role !== 'user') {
      return;
    }
    setUndoTarget(message);
  }, []);

  const cancelUndo = useCallback(() => {
    setUndoTarget(null);
  }, []);

  const confirmUndo = useCallback(() => {
    const target = undoTarget;
    if (target === null) {
      return;
    }
    const conversationId =
      activeConversationIdRef.current ?? activeConversation?.id ?? target.conversation_id;
    const currentList = messagesByConversationRef.current.get(conversationId) ?? messages;
    const { remainingMessages, restoredContent } = undoMessagesFromId(
      currentList,
      target.id,
    );
    setUndoTarget(null);
    if (restoredContent === null) {
      return;
    }
    clearMockTimers();
    setIsStreaming(false);
    setRunStatus(null);
    messagesByConversationRef.current.set(conversationId, remainingMessages);
    if ((activeConversationIdRef.current ?? activeConversation?.id) === conversationId) {
      setMessages(remainingMessages);
    }
    composer.setValue([{ type: 'text', text: restoredContent }]);
  }, [activeConversation?.id, clearMockTimers, composer, messages, undoTarget]);

  const latestDrafts = useMemo(() => EMPTY_DRAFTS, []);

  return {
    conversationsState,
    activeConversation,
    activeConversationId: urlState.conversationId,
    messages,
    detailLoading,
    detailError,
    invalidConversationParam: urlState.paramState.isInvalidConversationParam,
    runStatus,
    traceSteps: EMPTY_TRACE_STEPS,
    latestDrafts,
    isStreaming,
    isCancelling: false,
    streamError: null,
    composer,
    isRailOpen,
    toggleRail,
    isHistorySheetOpen,
    setHistorySheetOpen,
    selectConversation,
    startNewConversation,
    renameConversation,
    copyConversation,
    deleteConversation,
    undoTarget,
    requestUndo,
    cancelUndo,
    confirmUndo,
    retryLoadConversation,
    stopRun,
  };
}
