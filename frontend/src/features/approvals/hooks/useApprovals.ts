import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '@/lib/api-client';
import { getApprovals } from '../api/getApprovals';
import type { ApprovalActionTypeFilter } from '../components/approval-toolbar';
import type {
  ActionDraft,
  ApprovalStatusCounts,
  ApprovalTab,
  ApprovalsMeta,
} from '../types/schema';
import { applyDraftTransitionToSnapshot } from './approval-actions';
import {
  buildApprovalsQueryKey,
  resolveApprovalTabCounts,
  resolveApprovalsForWorkspace,
  resolveApprovalsViewStatus,
  shouldApplyApprovalsResponse,
  type ApprovalsViewStatus,
  type ScopedApprovalsSnapshot,
} from './approvals-state';
import { useApprovalDecision, type ApprovalDecision, type PendingDecision } from './useApprovalDecision';
import { useApprovalRetry } from './useApprovalRetry';
import { useApprovalsRealtime } from './useApprovalsRealtime';
import { type ApprovalsListQueryInput, type ApprovalsUrlLimit } from './approvals-url-state';
import { useApprovalsQueryState } from './useApprovalsQueryState';

export type { ApprovalsViewStatus, ApprovalDecision, PendingDecision };
export type ApprovalTabCounts = ApprovalStatusCounts;

export interface UseApprovalsOptions {
  readonly workspaceError?: string | null | undefined;
  readonly onRetryWorkspace?: (() => void) | undefined;
  readonly deferListFetch?: boolean | undefined;
}

export interface UseApprovalsResult {
  readonly activeWorkspaceId: string | null;
  readonly status: ApprovalsViewStatus;
  readonly activeTab: ApprovalTab;
  readonly setActiveTab: (tab: ApprovalTab) => void;
  readonly actionTypeFilter: ApprovalActionTypeFilter;
  readonly setActionTypeFilter: (value: ApprovalActionTypeFilter) => void;
  readonly searchQuery: string;
  readonly setSearchQuery: (value: string) => void;
  readonly limit: ApprovalsUrlLimit;
  readonly offset: number;
  readonly syncListQuery: (query: ApprovalsListQueryInput) => void;
  readonly clearListQuery: () => void;
  readonly counts: ApprovalTabCounts;
  readonly pendingCount: number;
  readonly meta: ApprovalsMeta | null;
  readonly filteredItems: readonly ActionDraft[];
  readonly errorMessage: string | null;
  readonly isRefreshing: boolean;
  readonly pendingDecision: PendingDecision | null;
  readonly decisionError: string | null;
  readonly requestDecision: (draft: ActionDraft, decision: ApprovalDecision) => void;
  readonly cancelDecision: () => void;
  readonly confirmDecision: (decisionNote?: string) => Promise<boolean>;
  readonly isSubmittingDecision: boolean;
  readonly retryingDraftId: string | null;
  readonly retryDraft: (draft: ActionDraft) => void;
  readonly refresh: () => void;
}

const INITIAL_STATE: ScopedApprovalsSnapshot = {
  workspaceId: null,
  queryKey: null,
  status: 'loading',
  items: [],
  meta: null,
  errorMessage: null,
  isRefreshing: false,
};

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function resolveErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.message.trim() !== '') {
    return error.message;
  }

  return 'Gagal memuat antrean persetujuan. Silakan coba lagi.';
}

export function useApprovals(
  activeWorkspaceId: string | null = null,
  options?: UseApprovalsOptions,
): UseApprovalsResult {
  const workspaceError = options?.workspaceError ?? null;
  const onRetryWorkspace = options?.onRetryWorkspace;
  const deferListFetch = options?.deferListFetch ?? false;
  const [state, setState] = useState<ScopedApprovalsSnapshot>(INITIAL_STATE);
  const [requestCount, setRequestCount] = useState(0);
  const activeWorkspaceIdRef = useRef<string | null>(activeWorkspaceId);
  const requestSeqRef = useRef(0);
  const silentNextFetchRef = useRef(false);
  const deferListFetchRef = useRef(deferListFetch);
  const {
    activeTab,
    actionTypeFilter,
    searchQuery,
    debouncedQuery,
    limit,
    offset,
    activeQueryReady,
    isSearchPending,
    isWaitingInitialSync,
    setActiveTab,
    setActionTypeFilter,
    setSearchQuery,
    syncListQuery,
    clearListQuery,
  } = useApprovalsQueryState(deferListFetch);

  useEffect(() => {
    activeWorkspaceIdRef.current = activeWorkspaceId;
    deferListFetchRef.current = deferListFetch;
  }, [activeWorkspaceId, deferListFetch]);

  const resolved = resolveApprovalsForWorkspace(state, activeWorkspaceId, workspaceError);
  const activeQueryKey = activeQueryReady
    ? buildApprovalsQueryKey(activeWorkspaceId, activeTab, actionTypeFilter, debouncedQuery, limit, offset)
    : null;
  const viewStatus = resolveApprovalsViewStatus(
    resolved.status,
    state.queryKey,
    activeQueryKey,
    isWaitingInitialSync,
    workspaceError,
    activeWorkspaceId,
  );

  const refresh = useCallback(() => {
    silentNextFetchRef.current = false;
    if (activeWorkspaceId === null) {
      onRetryWorkspace?.();
      return;
    }
    setState((previous) => {
      const sameQuery =
        previous.workspaceId === activeWorkspaceId &&
        previous.queryKey === activeQueryKey &&
        previous.status === 'success';
      return {
        workspaceId: activeWorkspaceId,
        queryKey: sameQuery ? previous.queryKey : activeQueryKey,
        status: sameQuery ? 'success' : 'loading',
        items: sameQuery ? previous.items : [],
        meta: previous.workspaceId === activeWorkspaceId ? previous.meta : null,
        errorMessage: null,
        isRefreshing: true,
      };
    });
    setRequestCount((count) => count + 1);
  }, [activeQueryKey, activeWorkspaceId, onRetryWorkspace]);

  useEffect(() => {
    if (activeWorkspaceId === null || !activeQueryReady || isSearchPending) {
      silentNextFetchRef.current = false;
      return;
    }

    const controller = new AbortController();
    const targetWorkspaceId = activeWorkspaceId;
    const targetQueryKey = activeQueryKey;
    requestSeqRef.current += 1;
    const seq = requestSeqRef.current;

    async function loadApprovals(): Promise<void> {
      const isSilent = silentNextFetchRef.current || !deferListFetchRef.current;
      silentNextFetchRef.current = false;
      try {
        const response = await getApprovals(
          controller.signal,
          targetWorkspaceId,
          {
            status: activeTab,
            ...(actionTypeFilter !== 'all' ? { action_type: actionTypeFilter } : {}),
            ...(debouncedQuery !== '' ? { q: debouncedQuery } : {}),
            limit,
            offset,
          },
          { silent: isSilent },
        );
        if (
          !shouldApplyApprovalsResponse(
            seq,
            requestSeqRef.current,
            targetWorkspaceId,
            activeWorkspaceIdRef.current,
            controller.signal.aborted,
          )
        ) {
          return;
        }

        const nextMeta = response.meta ?? null;
        if (response.items.length === 0) {
          setState({
            workspaceId: targetWorkspaceId,
            queryKey: targetQueryKey,
            status: 'empty',
            items: [],
            meta: nextMeta,
            errorMessage: null,
            isRefreshing: false,
          });
          return;
        }

        setState({
          workspaceId: targetWorkspaceId,
          queryKey: targetQueryKey,
          status: 'success',
          items: response.items,
          meta: nextMeta,
          errorMessage: null,
          isRefreshing: false,
        });
      } catch (error: unknown) {
        if (
          isAbortError(error) ||
          !shouldApplyApprovalsResponse(
            seq,
            requestSeqRef.current,
            targetWorkspaceId,
            activeWorkspaceIdRef.current,
            controller.signal.aborted,
          )
        ) {
          return;
        }

        setState((previous) => ({
          workspaceId: targetWorkspaceId,
          queryKey: targetQueryKey,
          status: 'error',
          items: [],
          meta: previous.workspaceId === targetWorkspaceId ? previous.meta : null,
          errorMessage: resolveErrorMessage(error),
          isRefreshing: false,
        }));
      }
    }

    void loadApprovals();

    return () => {
      controller.abort();
    };
  }, [activeWorkspaceId, activeQueryKey, activeQueryReady, isSearchPending, activeTab, actionTypeFilter, debouncedQuery, limit, offset, requestCount]);

  const counts = useMemo<ApprovalTabCounts>(
    () => resolveApprovalTabCounts(resolved.items, resolved.meta),
    [resolved.items, resolved.meta],
  );

  const filteredItems = useMemo(() => {
    return resolved.items.filter((item) => item.status === activeTab);
  }, [activeTab, resolved.items]);

  const handleDecisionSuccess = useCallback(
    (targetWorkspaceId: string, previousDraft: ActionDraft, updatedDraft: ActionDraft) => {
      setState((previous) =>
        applyDraftTransitionToSnapshot(
          previous,
          targetWorkspaceId,
          previousDraft.status,
          updatedDraft,
        ),
      );
      setRequestCount((count) => count + 1);
    },
    [],
  );

  const handleRetrySuccess = useCallback(
    (targetWorkspaceId: string, updatedDraft: ActionDraft) => {
      setState((previous) =>
        applyDraftTransitionToSnapshot(previous, targetWorkspaceId, 'failed', updatedDraft),
      );
      setRequestCount((count) => count + 1);
    },
    [],
  );

  const decision = useApprovalDecision({
    activeWorkspaceId,
    activeWorkspaceIdRef,
    onDecisionSuccess: handleDecisionSuccess,
  });

  const { retryingDraftId, retryDraft } = useApprovalRetry({
    activeWorkspaceId,
    activeWorkspaceIdRef,
    onRetrySuccess: handleRetrySuccess,
  });

  const handleRealtimeChange = useCallback(() => {
    silentNextFetchRef.current = true;
    setRequestCount((count) => count + 1);
  }, []);

  useApprovalsRealtime({
    activeWorkspaceId,
    counts,
    onChange: handleRealtimeChange,
  });

  return {
    activeWorkspaceId,
    status: viewStatus,
    activeTab,
    setActiveTab,
    actionTypeFilter,
    setActionTypeFilter,
    searchQuery,
    setSearchQuery,
    limit,
    offset,
    syncListQuery,
    clearListQuery,
    counts,
    pendingCount: counts.pending_review,
    meta: resolved.meta,
    filteredItems,
    errorMessage: resolved.errorMessage,
    isRefreshing: resolved.isRefreshing,
    pendingDecision: decision.pendingDecision,
    decisionError: decision.decisionError,
    requestDecision: decision.requestDecision,
    cancelDecision: decision.cancelDecision,
    confirmDecision: decision.confirmDecision,
    isSubmittingDecision: decision.isSubmittingDecision,
    retryingDraftId,
    retryDraft,
    refresh,
  };
}
