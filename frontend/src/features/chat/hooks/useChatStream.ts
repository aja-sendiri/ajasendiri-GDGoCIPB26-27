import { useCallback, useEffect, useRef, useState } from 'react';
import { cancelRun } from '../api/cancelRun';
import { getRunById } from '../api/getRunById';
import { streamRunEvents } from '../api/streamRunEvents';
import {
  isActiveRunStatus,
  type AgentRunResource,
  type AgentRunStatus,
  type AskUserPayload,
  type ChatTraceStep,
} from '../types/schema';
import { mapToolCallToTraceStep } from '../utils/chat-part-mapper';
import { applyRunEventToTraceSteps } from './chat-state';

export interface UseChatStreamOptions {
  readonly activeWorkspaceId: string | null;
  readonly onRunFinished?: (conversationId: string, status: AgentRunStatus) => void;
  readonly onDraftCreated?: () => void;
  readonly onConversationUpdated?: (conversationId: string, title: string) => void;
}

export interface UseChatStreamResult {
  readonly activeRun: AgentRunResource | null;
  readonly activeStreamConversationId: string | null;
  readonly runStatus: AgentRunStatus | null;
  readonly traceSteps: readonly ChatTraceStep[];
  readonly liveAskUser: AskUserPayload | null;
  readonly isStreaming: boolean;
  readonly isCancelling: boolean;
  readonly streamError: string | null;
  readonly startStream: (
    runId: string,
    conversationId: string,
    initialStatus?: AgentRunStatus,
    afterSeq?: number,
  ) => void;
  readonly retryStream: () => void;
  readonly loadRunSnapshot: (run: AgentRunResource, signal?: AbortSignal) => Promise<void>;
  readonly stopRun: () => Promise<void>;
  readonly resetStream: () => void;
}

export function useChatStream({
  activeWorkspaceId,
  onRunFinished,
  onDraftCreated,
  onConversationUpdated,
}: UseChatStreamOptions): UseChatStreamResult {
  const [activeRun, setActiveRun] = useState<AgentRunResource | null>(null);
  const [activeStreamConversationId, setActiveStreamConversationId] = useState<string | null>(null);
  const [runStatus, setRunStatus] = useState<AgentRunStatus | null>(null);
  const [traceSteps, setTraceSteps] = useState<readonly ChatTraceStep[]>([]);
  const [liveAskUser, setLiveAskUser] = useState<AskUserPayload | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const activeRunIdRef = useRef<string | null>(null);
  const activeConversationIdRef = useRef<string | null>(null);
  const lastSeqRef = useRef<number>(0);
  const traceStepsRef = useRef<readonly ChatTraceStep[]>([]);
  const draftNotifiedIdsRef = useRef<Set<string>>(new Set());
  const onRunFinishedRef = useRef(onRunFinished);
  const onDraftCreatedRef = useRef(onDraftCreated);
  const onConversationUpdatedRef = useRef(onConversationUpdated);

  useEffect(() => {
    onRunFinishedRef.current = onRunFinished;
  }, [onRunFinished]);

  useEffect(() => {
    onDraftCreatedRef.current = onDraftCreated;
  }, [onDraftCreated]);

  useEffect(() => {
    onConversationUpdatedRef.current = onConversationUpdated;
  }, [onConversationUpdated]);

  const abortActiveStream = useCallback(() => {
    if (abortRef.current !== null) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      abortActiveStream();
    };
  }, [abortActiveStream]);

  const resetStream = useCallback(() => {
    abortActiveStream();
    activeRunIdRef.current = null;
    activeConversationIdRef.current = null;
    lastSeqRef.current = 0;
    draftNotifiedIdsRef.current.clear();
    setActiveRun(null);
    setActiveStreamConversationId(null);
    setRunStatus(null);
    setLiveAskUser(null);
    traceStepsRef.current = [];
    setTraceSteps((prev) => (prev.length === 0 ? prev : []));
    setIsCancelling(false);
    setStreamError(null);
  }, [abortActiveStream]);

  const startStream = useCallback(
    (
      runId: string,
      conversationId: string,
      initialStatus: AgentRunStatus = 'queued',
      afterSeq = 0,
    ) => {
      abortActiveStream();
      const controller = new AbortController();
      abortRef.current = controller;
      activeRunIdRef.current = runId;
      activeConversationIdRef.current = conversationId;
      setActiveStreamConversationId(conversationId);
      lastSeqRef.current = afterSeq;
      setRunStatus(initialStatus);
      setStreamError(null);
      if (afterSeq === 0) {
        setActiveRun(null);
        traceStepsRef.current = [];
        setTraceSteps([]);
        setLiveAskUser(null);
      }

      void streamRunEvents({
        runId,
        afterSeq,
        workspaceId: activeWorkspaceId,
        signal: controller.signal,
        callbacks: {
          onEvent: (event) => {
            if (activeRunIdRef.current !== runId) {
              return;
            }
            lastSeqRef.current = Math.max(lastSeqRef.current, event.seq);
            const reduced = applyRunEventToTraceSteps(traceStepsRef.current, event);
            traceStepsRef.current = reduced.steps;
            setTraceSteps(reduced.steps);
            if (reduced.statusOverride !== null) {
              setRunStatus(reduced.statusOverride);
            }
            if (reduced.askUserRequested !== null) {
              setLiveAskUser(reduced.askUserRequested);
            }
            if (reduced.conversationUpdatedTitle !== null) {
              onConversationUpdatedRef.current?.(
                conversationId,
                reduced.conversationUpdatedTitle,
              );
            }
            if (
              reduced.draftIdCreated !== null &&
              !draftNotifiedIdsRef.current.has(reduced.draftIdCreated)
            ) {
              draftNotifiedIdsRef.current.add(reduced.draftIdCreated);
              onDraftCreatedRef.current?.();
            }
          },
          onDone: (status, lastSeq) => {
            if (activeRunIdRef.current !== runId) {
              return;
            }
            lastSeqRef.current = Math.max(lastSeqRef.current, lastSeq);
            setRunStatus(status);
            setIsCancelling(false);
            abortRef.current = null;
            onRunFinishedRef.current?.(conversationId, status);
          },
          onError: (error) => {
            if (activeRunIdRef.current !== runId) {
              return;
            }
            setStreamError(error.message);
            setIsCancelling(false);
            abortRef.current = null;
          },
        },
      });
    },
    [abortActiveStream, activeWorkspaceId],
  );

  const retryStream = useCallback(() => {
    const runId = activeRunIdRef.current;
    const conversationId = activeConversationIdRef.current;
    if (runId === null || conversationId === null) {
      return;
    }
    startStream(runId, conversationId, 'running', lastSeqRef.current);
  }, [startStream]);

  const loadRunSnapshot = useCallback(
    async (run: AgentRunResource, signal?: AbortSignal) => {
      abortActiveStream();
      activeRunIdRef.current = run.id;
      activeConversationIdRef.current = run.conversation_id;
      setActiveRun(run);
      setActiveStreamConversationId(run.conversation_id);
      setRunStatus(run.status);
      setStreamError(null);
      lastSeqRef.current = 0;
      draftNotifiedIdsRef.current.clear();
      setLiveAskUser(null);
      traceStepsRef.current = [];
      setTraceSteps([]);
      setIsCancelling(false);

      try {
        const detail = await getRunById({
          runId: run.id,
          workspaceId: activeWorkspaceId,
          signal,
        });
        if (signal?.aborted || activeRunIdRef.current !== run.id) {
          return;
        }
        setActiveRun(detail.run);
        setRunStatus(detail.run.status);
        const mappedSteps = detail.tool_calls.map(mapToolCallToTraceStep);
        traceStepsRef.current = mappedSteps;
        setTraceSteps(mappedSteps);

        if (isActiveRunStatus(detail.run.status)) {
          startStream(detail.run.id, detail.run.conversation_id, detail.run.status, lastSeqRef.current);
        }
      } catch (err: unknown) {
        if (activeRunIdRef.current !== run.id) {
          return;
        }
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        if (isActiveRunStatus(run.status)) {
          startStream(run.id, run.conversation_id, run.status, lastSeqRef.current);
        }
      }
    },
    [abortActiveStream, activeWorkspaceId, startStream],
  );

  const stopRun = useCallback(async () => {
    const runId = activeRunIdRef.current;
    if (runId === null || isCancelling) {
      return;
    }
    setIsCancelling(true);
    setStreamError(null);
    try {
      const updated = await cancelRun({
        runId,
        workspaceId: activeWorkspaceId,
      });
      setActiveRun(updated);
      setRunStatus(updated.status);
      setLiveAskUser(null);
      abortActiveStream();
      onRunFinishedRef.current?.(updated.conversation_id, updated.status);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Gagal membatalkan respons agen.';
      setStreamError(message);
    } finally {
      setIsCancelling(false);
    }
  }, [abortActiveStream, activeWorkspaceId, isCancelling]);

  return {
    activeRun,
    activeStreamConversationId,
    runStatus,
    traceSteps,
    liveAskUser,
    isStreaming: isActiveRunStatus(runStatus),
    isCancelling,
    streamError,
    startStream,
    retryStream,
    loadRunSnapshot,
    stopRun,
    resetStream,
  };
}
