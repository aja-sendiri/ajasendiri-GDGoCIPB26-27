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
  type RunReasoningStep,
} from '../types/schema';
import { mapToolCallToTraceStep } from '../utils/chat-part-mapper';
import { applyRunEventToTraceSteps, upsertReasoningStep } from './chat-state';

export interface UseChatStreamOptions {
  readonly activeWorkspaceId: string | null;
  readonly onRunFinished?: (conversationId: string, status: AgentRunStatus) => void;
  readonly onDraftCreated?: () => void;
  readonly onConversationUpdated?: (conversationId: string, title: string) => void;
}

export interface UseChatStreamResult {
  readonly activeRun: AgentRunResource | null;
  readonly activeRunId: string | null;
  readonly activeStreamConversationId: string | null;
  readonly runStatus: AgentRunStatus | null;
  readonly hasRunStarted: boolean;
  readonly traceSteps: readonly ChatTraceStep[];
  readonly reasoningSteps: readonly RunReasoningStep[];
  readonly liveAskUser: AskUserPayload | null;
  readonly isStreaming: boolean;
  readonly isCancelling: boolean;
  readonly streamError: string | null;
  readonly startStream: (runId: string, conversationId: string, initialStatus?: AgentRunStatus, afterSeq?: number) => void;
  readonly retryStream: () => void;
  readonly loadRunSnapshot: (run: AgentRunResource, signal?: AbortSignal) => Promise<void>;
  readonly stopRun: () => Promise<void>;
  readonly resetStream: () => void;
  readonly clearLiveAskUser: () => void;
  readonly setRunStatusOverride: (status: AgentRunStatus) => void;
}

export function useChatStream({
  activeWorkspaceId,
  onRunFinished,
  onDraftCreated,
  onConversationUpdated,
}: UseChatStreamOptions): UseChatStreamResult {
  const [activeRun, setActiveRun] = useState<AgentRunResource | null>(null);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [activeStreamConversationId, setActiveStreamConversationId] = useState<string | null>(null);
  const [runStatus, setRunStatus] = useState<AgentRunStatus | null>(null);
  const [hasRunStarted, setHasRunStarted] = useState(false);
  const [traceSteps, setTraceSteps] = useState<readonly ChatTraceStep[]>([]);
  const [reasoningSteps, setReasoningSteps] = useState<readonly RunReasoningStep[]>([]);
  const [liveAskUser, setLiveAskUser] = useState<AskUserPayload | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const activeRunIdRef = useRef<string | null>(null);
  const activeConversationIdRef = useRef<string | null>(null);
  const lastSeqRef = useRef<number>(0);
  const traceStepsRef = useRef<readonly ChatTraceStep[]>([]);
  const reasoningStepsRef = useRef<readonly RunReasoningStep[]>([]);
  const draftNotifiedIdsRef = useRef<Set<string>>(new Set());
  const onRunFinishedRef = useRef(onRunFinished);
  const onDraftCreatedRef = useRef(onDraftCreated);
  const onConversationUpdatedRef = useRef(onConversationUpdated);

  useEffect(() => { onRunFinishedRef.current = onRunFinished; }, [onRunFinished]);
  useEffect(() => { onDraftCreatedRef.current = onDraftCreated; }, [onDraftCreated]);
  useEffect(() => { onConversationUpdatedRef.current = onConversationUpdated; }, [onConversationUpdated]);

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
    setActiveRunId(null);
    setActiveStreamConversationId(null);
    setRunStatus(null);
    setHasRunStarted(false);
    setLiveAskUser(null);
    traceStepsRef.current = [];
    setTraceSteps((prev) => (prev.length === 0 ? prev : []));
    reasoningStepsRef.current = [];
    setReasoningSteps((prev) => (prev.length === 0 ? prev : []));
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
      setActiveRunId(runId);
      setActiveStreamConversationId(conversationId);
      lastSeqRef.current = afterSeq;
      setRunStatus(initialStatus);
      setHasRunStarted(initialStatus === 'running');
      setStreamError(null);
      if (afterSeq === 0) {
        setActiveRun(null);
        traceStepsRef.current = [];
        setTraceSteps([]);
        reasoningStepsRef.current = [];
        setReasoningSteps([]);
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
            if (reduced.reasoningStep !== null) {
              const nextReasoning = upsertReasoningStep(
                reasoningStepsRef.current,
                reduced.reasoningStep,
              );
              reasoningStepsRef.current = nextReasoning;
              setReasoningSteps(nextReasoning);
            }
            if (
              event.event_type === 'run_started' ||
              event.event_type === 'run_waiting_input' ||
              event.event_type === 'step_completed' ||
              event.event_type === 'tool_call_started' ||
              event.event_type === 'tool_call_completed' ||
              event.event_type === 'tool_call_failed'
            ) {
              setHasRunStarted(true);
            }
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
      setActiveRunId(run.id);
      setActiveStreamConversationId(run.conversation_id);
      setRunStatus(run.status);
      setHasRunStarted(run.started_at !== null);
      setStreamError(null);
      lastSeqRef.current = 0;
      draftNotifiedIdsRef.current.clear();
      setLiveAskUser(null);
      traceStepsRef.current = [];
      setTraceSteps([]);
      reasoningStepsRef.current = [];
      setReasoningSteps([]);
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
        setActiveRunId(detail.run.id);
        setRunStatus(detail.run.status);
        setHasRunStarted(detail.run.started_at !== null);
        const mappedSteps = detail.tool_calls.map(mapToolCallToTraceStep);
        traceStepsRef.current = mappedSteps;
        setTraceSteps(mappedSteps);
        const restoredReasoning = (detail.reasoning_steps ?? []).reduce<readonly RunReasoningStep[]>(
          (acc, entry) => upsertReasoningStep(acc, entry),
          [],
        );
        reasoningStepsRef.current = restoredReasoning;
        setReasoningSteps(restoredReasoning);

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
      if (activeRunIdRef.current !== runId) {
        return;
      }
      abortActiveStream();
      setActiveRun(updated);
      setRunStatus(updated.status);
      setHasRunStarted(updated.started_at !== null);
      setLiveAskUser(null);
      onRunFinishedRef.current?.(updated.conversation_id, updated.status);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Gagal membatalkan respons agen.';
      setStreamError(message);
    } finally {
      setIsCancelling(false);
    }
  }, [abortActiveStream, activeWorkspaceId, isCancelling]);

  const clearLiveAskUser = useCallback(() => {
    setLiveAskUser(null);
  }, []);

  const setRunStatusOverride = useCallback((status: AgentRunStatus) => {
    setRunStatus(status);
    setActiveRun((prev) => (prev !== null ? { ...prev, status } : null));
  }, []);

  return {
    activeRun,
    activeRunId,
    activeStreamConversationId,
    runStatus,
    hasRunStarted,
    traceSteps,
    reasoningSteps,
    liveAskUser,
    isStreaming: isActiveRunStatus(runStatus),
    isCancelling,
    streamError,
    startStream,
    retryStream,
    loadRunSnapshot,
    stopRun,
    resetStream,
    clearLiveAskUser,
    setRunStatusOverride,
  };
}
