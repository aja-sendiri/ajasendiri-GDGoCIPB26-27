import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { enqueueMessage } from '../api/enqueueMessage';
import { getConversationById } from '../api/getConversationById';
import { uploadContextFile } from '../api/uploadContextFile';
import type {
  AgentRunStatus,
  ChatDraftSummary,
  ChatMessageResource,
  ChatTraceStep,
  ConversationResource,
} from '../types/schema';
import { truncateAutoTitle } from '../utils/chat-formatters';
import { extractDraftSummaries } from '../utils/chat-part-mapper';
import {
  appendOptimisticUserMessage,
  readRailOpenPreference,
  writeRailOpenPreference,
} from './chat-state';
import { useChatComposer, type UseChatComposerResult } from './useChatComposer';
import {
  useChatConversations,
  type UseChatConversationsResult,
} from './useChatConversations';
import { useChatStream } from './useChatStream';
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
  readonly retryLoadConversation: () => void;
  readonly stopRun: () => Promise<void>;
}

export function useChat({
  activeWorkspaceId,
  onDraftCreated,
}: UseChatOptions): UseChatResult {
  const urlState = useChatUrlState();
  const conversationsState = useChatConversations(activeWorkspaceId);

  const [activeConversation, setActiveConversation] =
    useState<ConversationResource | null>(null);
  const [messages, setMessages] = useState<readonly ChatMessageResource[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [isRailOpen, setIsRailOpen] = useState<boolean>(() => readRailOpenPreference());
  const [isHistorySheetOpen, setHistorySheetOpen] = useState(false);

  const prevWorkspaceRef = useRef<string | null>(activeWorkspaceId);
  const [prevWorkspaceState, setPrevWorkspaceState] = useState<string | null>(
    activeWorkspaceId,
  );
  const [prevConversationIdState, setPrevConversationIdState] = useState<string | null>(
    urlState.conversationId,
  );
  const activeConversationIdRef = useRef<string | null>(urlState.conversationId);
  const skipNextFetchIdRef = useRef<string | null>(null);
  const loadRunSnapshotRef = useRef<
    ((
      run: NonNullable<Awaited<ReturnType<typeof getConversationById>>['latest_run']>,
      signal?: AbortSignal,
    ) => Promise<void>) | null
  >(null);
  const retryAbortRef = useRef<AbortController | null>(null);

  if (prevWorkspaceState !== activeWorkspaceId) {
    setPrevWorkspaceState(activeWorkspaceId);
    setActiveConversation(null);
    setMessages([]);
    setDetailError(null);
  }

  if (prevConversationIdState !== urlState.conversationId) {
    setPrevConversationIdState(urlState.conversationId);
    if (urlState.conversationId === null) {
      setActiveConversation(null);
      setMessages([]);
      setDetailError(null);
      setDetailLoading(false);
    } else if (activeConversation?.id !== urlState.conversationId) {
      setDetailLoading(true);
      setDetailError(null);
    }
  }

  useEffect(() => {
    activeConversationIdRef.current = urlState.conversationId;
  }, [urlState.conversationId]);

  const fetchConversationDetail = useCallback(
    async (
      conversationId: string,
      workspaceId: string,
      options?: { readonly signal?: AbortSignal; readonly syncRun?: boolean },
    ) => {
      const syncRun = options?.syncRun ?? true;
      if (syncRun) {
        setDetailLoading(true);
      }
      setDetailError(null);
      try {
        const detail = await getConversationById({
          id: conversationId,
          limit: 50,
          workspaceId,
          signal: options?.signal,
        });
        if (
          options?.signal?.aborted ||
          activeConversationIdRef.current !== conversationId
        ) {
          return;
        }
        setActiveConversation(detail.conversation);
        setMessages(detail.messages);
        conversationsState.upsertItem(detail.conversation);
        if (syncRun && detail.latest_run !== null && loadRunSnapshotRef.current !== null) {
          await loadRunSnapshotRef.current(detail.latest_run, options?.signal);
        }
      } catch (err: unknown) {
        if (
          options?.signal?.aborted ||
          (err instanceof Error && err.name === 'AbortError')
        ) {
          return;
        }
        const message =
          err instanceof Error ? err.message : 'Gagal memuat isi percakapan.';
        setDetailError(message);
      } finally {
        if (!options?.signal?.aborted && syncRun) {
          setDetailLoading(false);
        }
      }
    },
    [conversationsState],
  );

  const { upsertItem } = conversationsState;
  const { clearConversationId } = urlState;

  const stream = useChatStream({
    activeWorkspaceId,
    onDraftCreated,
    onRunFinished: (conversationId) => {
      if (activeWorkspaceId === null) {
        return;
      }
      void fetchConversationDetail(conversationId, activeWorkspaceId, {
        syncRun: false,
      });
    },
  });
  const { resetStream, loadRunSnapshot } = stream;

  useEffect(() => {
    loadRunSnapshotRef.current = loadRunSnapshot;
  }, [loadRunSnapshot]);

  useEffect(() => {
    if (prevWorkspaceRef.current === activeWorkspaceId) {
      return;
    }
    prevWorkspaceRef.current = activeWorkspaceId;
    clearConversationId(true);
    resetStream();
  }, [activeWorkspaceId, clearConversationId, resetStream]);

  useEffect(() => {
    const conversationId = urlState.conversationId;
    if (activeWorkspaceId === null || conversationId === null) {
      if (conversationId === null) {
        resetStream();
      }
      return;
    }

    if (skipNextFetchIdRef.current === conversationId) {
      skipNextFetchIdRef.current = null;
      return;
    }

    const controller = new AbortController();
    let active = true;
    getConversationById({
      id: conversationId,
      limit: 50,
      workspaceId: activeWorkspaceId,
      signal: controller.signal,
    })
      .then(async (detail) => {
        if (!active || controller.signal.aborted || activeConversationIdRef.current !== conversationId) {
          return;
        }
        setActiveConversation(detail.conversation);
        setMessages(detail.messages);
        setDetailError(null);
        upsertItem(detail.conversation);
        if (detail.latest_run !== null && loadRunSnapshotRef.current !== null) {
          await loadRunSnapshotRef.current(detail.latest_run, controller.signal);
        }
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        const message =
          err instanceof Error ? err.message : 'Gagal memuat isi percakapan.';
        setDetailError(message);
      })
      .finally(() => {
        if (active && !controller.signal.aborted) {
          setDetailLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [activeWorkspaceId, resetStream, upsertItem, urlState.conversationId]);

  const handleSendMessage = useCallback(
    async (content: string, idempotencyKey: string) => {
      if (activeWorkspaceId === null) {
        throw new Error('Workspace aktif belum tersedia.');
      }

      let targetConversationId = urlState.conversationId;
      if (targetConversationId === null) {
        const created = await conversationsState.createNew(truncateAutoTitle(content));
        targetConversationId = created.id;
        skipNextFetchIdRef.current = created.id;
        activeConversationIdRef.current = created.id;
        setActiveConversation(created);
        setMessages([]);
        urlState.selectConversationId(created.id);
      }

      const enqueued = await enqueueMessage({
        conversationId: targetConversationId,
        content,
        idempotencyKey,
        workspaceId: activeWorkspaceId,
      });

      setMessages((prev) =>
        appendOptimisticUserMessage(
          prev,
          enqueued.conversation_id,
          enqueued.message_id,
          content,
        ),
      );
      stream.startStream(enqueued.run_id, enqueued.conversation_id, enqueued.status, 0);
    },
    [activeWorkspaceId, conversationsState, stream, urlState],
  );

  const handleUploadFile = useCallback(
    async (file: File) => {
      if (activeWorkspaceId === null) {
        throw new Error('Workspace aktif belum tersedia.');
      }
      return uploadContextFile({
        file,
        workspaceId: activeWorkspaceId,
      });
    },
    [activeWorkspaceId],
  );

  const composer = useChatComposer({
    isStreaming: stream.isStreaming,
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
    setHistorySheetOpen(false);
    stream.resetStream();
    composer.resetComposer();
    setActiveConversation(null);
    setMessages([]);
    setDetailError(null);
    urlState.clearConversationId(false);
  }, [composer, stream, urlState]);

  const retryLoadConversation = useCallback(() => {
    if (activeWorkspaceId === null || urlState.conversationId === null) {
      return;
    }
    retryAbortRef.current?.abort();
    const controller = new AbortController();
    retryAbortRef.current = controller;
    void fetchConversationDetail(urlState.conversationId, activeWorkspaceId, {
      signal: controller.signal,
      syncRun: true,
    });
  }, [activeWorkspaceId, fetchConversationDetail, urlState.conversationId]);

  useEffect(() => {
    return () => {
      retryAbortRef.current?.abort();
    };
  }, []);

  const latestDrafts = useMemo(
    () => extractDraftSummaries(stream.traceSteps),
    [stream.traceSteps],
  );

  return {
    conversationsState,
    activeConversation,
    activeConversationId: urlState.conversationId,
    messages,
    detailLoading,
    detailError,
    invalidConversationParam: urlState.paramState.isInvalidConversationParam,
    runStatus: stream.runStatus,
    traceSteps: stream.traceSteps,
    latestDrafts,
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
    retryLoadConversation,
    stopRun: stream.stopRun,
  };
}
