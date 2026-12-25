import { useCallback, useEffect, useRef, useState } from 'react';
import { isNotFoundPreferenceError } from '@/lib/preferences-api';
import { getConversationById } from '../api/getConversationById';
import type {
  AgentMode,
  AgentRunResource,
  ChatMessageResource,
  ConversationResource,
} from '../types/schema';

export interface UseChatConversationDetailOptions {
  readonly activeWorkspaceId: string | null;
  readonly conversationId: string | null;
  readonly onLoadedRun?: (run: AgentRunResource | null, signal: AbortSignal) => void;
  readonly onLoadedConversation?: (conversation: ConversationResource) => void;
  readonly onModeResolved?: (mode: AgentMode) => void;
  readonly onNotFound?: (conversationId: string) => boolean;
}

export interface UseChatConversationDetailResult {
  readonly activeConversation: ConversationResource | null;
  readonly setActiveConversation: React.Dispatch<React.SetStateAction<ConversationResource | null>>;
  readonly messages: readonly ChatMessageResource[];
  readonly setMessages: React.Dispatch<React.SetStateAction<readonly ChatMessageResource[]>>;
  readonly detailLoading: boolean;
  readonly detailError: string | null;
  readonly setDetailError: React.Dispatch<React.SetStateAction<string | null>>;
  readonly skipNextLoadFor: (id: string) => void;
  readonly abortLoad: () => void;
  readonly refreshConversation: (conversationId: string) => void;
  readonly retryLoad: () => void;
}

export function useChatConversationDetail({
  activeWorkspaceId,
  conversationId,
  onLoadedRun,
  onLoadedConversation,
  onModeResolved,
  onNotFound,
}: UseChatConversationDetailOptions): UseChatConversationDetailResult {
  const [activeConversation, setActiveConversation] =
    useState<ConversationResource | null>(null);
  const [messages, setMessages] = useState<readonly ChatMessageResource[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [prevWorkspaceId, setPrevWorkspaceId] = useState<string | null>(activeWorkspaceId);
  const [prevConversationId, setPrevConversationId] = useState<string | null>(conversationId);
  const abortRef = useRef<AbortController | null>(null);
  const skipNextLoadIdRef = useRef<string | null>(null);
  const activeConversationIdRef = useRef<string | null>(conversationId);

  const onLoadedRunRef = useRef(onLoadedRun);
  const onLoadedConversationRef = useRef(onLoadedConversation);
  const onModeResolvedRef = useRef(onModeResolved);
  const onNotFoundRef = useRef(onNotFound);

  useEffect(() => {
    activeConversationIdRef.current = conversationId;
  }, [conversationId]);

  useEffect(() => {
    onLoadedRunRef.current = onLoadedRun;
    onLoadedConversationRef.current = onLoadedConversation;
    onModeResolvedRef.current = onModeResolved;
    onNotFoundRef.current = onNotFound;
  }, [onLoadedConversation, onLoadedRun, onModeResolved, onNotFound]);

  const abortLoad = useCallback(() => {
    if (abortRef.current !== null) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  const skipNextLoadFor = useCallback((id: string) => {
    skipNextLoadIdRef.current = id;
  }, []);

  if (prevWorkspaceId !== activeWorkspaceId) {
    setPrevWorkspaceId(activeWorkspaceId);
    setActiveConversation(null);
    setMessages([]);
    setDetailError(null);
    setDetailLoading(activeWorkspaceId !== null && conversationId !== null);
  }

  if (prevConversationId !== conversationId) {
    setPrevConversationId(conversationId);
    if (conversationId === null) {
      setActiveConversation(null);
      setMessages([]);
      setDetailError(null);
      setDetailLoading(false);
    } else if (activeConversation?.id !== conversationId) {
      setMessages([]);
      setDetailLoading(true);
      setDetailError(null);
    }
  }

  useEffect(() => {
    if (conversationId === null || activeWorkspaceId === null) {
      return;
    }
    if (skipNextLoadIdRef.current === conversationId) {
      skipNextLoadIdRef.current = null;
      return;
    }

    abortLoad();
    const controller = new AbortController();
    abortRef.current = controller;
    setDetailLoading(true);
    setDetailError(null);

    void getConversationById({
      id: conversationId,
      limit: 100,
      workspaceId: activeWorkspaceId,
      signal: controller.signal,
    })
      .then((detail) => {
        if (controller.signal.aborted) {
          return;
        }
        setActiveConversation(detail.conversation);
        setMessages(detail.messages);
        onModeResolvedRef.current?.(detail.conversation.mode ?? 'manual');
        onLoadedConversationRef.current?.(detail.conversation);
        onLoadedRunRef.current?.(detail.latest_run, controller.signal);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        setActiveConversation(null);
        setMessages([]);
        if (isNotFoundPreferenceError(err) && onNotFoundRef.current?.(conversationId) === true) {
          setDetailError(null);
          return;
        }
        setDetailError(err instanceof Error ? err.message : 'Gagal memuat percakapan.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setDetailLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [abortLoad, activeWorkspaceId, conversationId, reloadTick]);

  const refreshConversation = useCallback(
    (targetId: string) => {
      if (activeWorkspaceId === null || activeConversationIdRef.current !== targetId) {
        return;
      }
      abortLoad();
      const controller = new AbortController();
      abortRef.current = controller;
      void getConversationById({
        id: targetId,
        limit: 100,
        workspaceId: activeWorkspaceId,
        signal: controller.signal,
      })
        .then((detail) => {
          if (controller.signal.aborted || activeConversationIdRef.current !== targetId) {
            return;
          }
          setActiveConversation(detail.conversation);
          setMessages(detail.messages);
          onModeResolvedRef.current?.(detail.conversation.mode ?? 'manual');
          onLoadedConversationRef.current?.(detail.conversation);
        })
        .catch(() => undefined);
    },
    [abortLoad, activeWorkspaceId],
  );

  const retryLoad = useCallback(() => {
    setReloadTick((prev) => prev + 1);
  }, []);

  return {
    activeConversation,
    setActiveConversation,
    messages,
    setMessages,
    detailLoading,
    detailError,
    setDetailError,
    skipNextLoadFor,
    abortLoad,
    refreshConversation,
    retryLoad,
  };
}
