import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api-client';
import { decideApproval } from '../api/decideApproval';
import { getApprovals } from '../api/getApprovals';
import type { ActionDraft, ApprovalTab } from '../types/schema';
import {
  resolveApprovalsForWorkspace,
  shouldApplyApprovalsResponse,
  type ApprovalsViewStatus,
  type ScopedApprovalsSnapshot,
} from './approvals-state';

export type { ApprovalsViewStatus };
export type ApprovalDecision = 'approve' | 'reject';

export interface PendingDecision {
  readonly draft: ActionDraft;
  readonly decision: ApprovalDecision;
}

export interface ApprovalTabCounts {
  readonly pending_review: number;
  readonly approved: number;
  readonly rejected: number;
  readonly executed: number;
}

export interface UseApprovalsOptions {
  readonly workspaceError?: string | null | undefined;
  readonly onRetryWorkspace?: (() => void) | undefined;
}

export interface UseApprovalsResult {
  readonly status: ApprovalsViewStatus;
  readonly activeTab: ApprovalTab;
  readonly setActiveTab: (tab: ApprovalTab) => void;
  readonly counts: ApprovalTabCounts;
  readonly pendingCount: number;
  readonly filteredItems: readonly ActionDraft[];
  readonly errorMessage: string | null;
  readonly isRefreshing: boolean;
  readonly pendingDecision: PendingDecision | null;
  readonly requestDecision: (draft: ActionDraft, decision: ApprovalDecision) => void;
  readonly cancelDecision: () => void;
  readonly confirmDecision: () => void;
  readonly refresh: () => void;
}

interface ScopedPendingDecision {
  readonly workspaceId: string | null;
  readonly pending: PendingDecision | null;
}

const INITIAL_STATE: ScopedApprovalsSnapshot = {
  workspaceId: null,
  status: 'loading',
  items: [],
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
  const [state, setState] = useState<ScopedApprovalsSnapshot>(INITIAL_STATE);
  const [activeTab, setActiveTab] = useState<ApprovalTab>('pending_review');
  const [pendingDecisionState, setPendingDecisionState] = useState<ScopedPendingDecision>({
    workspaceId: null,
    pending: null,
  });
  const [requestCount, setRequestCount] = useState(0);
  const isSubmittingDecisionRef = useRef(false);
  const activeWorkspaceIdRef = useRef<string | null>(activeWorkspaceId);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    activeWorkspaceIdRef.current = activeWorkspaceId;
  }, [activeWorkspaceId]);

  const resolved = resolveApprovalsForWorkspace(state, activeWorkspaceId, workspaceError);
  const pendingDecision =
    pendingDecisionState.workspaceId === activeWorkspaceId
      ? pendingDecisionState.pending
      : null;

  const refresh = useCallback(() => {
    if (activeWorkspaceId === null) {
      onRetryWorkspace?.();
      return;
    }
    setState((previous) => {
      const sameWorkspace = previous.workspaceId === activeWorkspaceId;
      return {
        workspaceId: activeWorkspaceId,
        status: sameWorkspace && previous.status === 'success' ? 'success' : 'loading',
        items: sameWorkspace && previous.status === 'success' ? previous.items : [],
        errorMessage: null,
        isRefreshing: true,
      };
    });
    setRequestCount((count) => count + 1);
  }, [activeWorkspaceId, onRetryWorkspace]);

  useEffect(() => {
    if (activeWorkspaceId === null) {
      return;
    }

    const controller = new AbortController();
    const targetWorkspaceId = activeWorkspaceId;
    requestSeqRef.current += 1;
    const seq = requestSeqRef.current;

    async function loadApprovals(): Promise<void> {
      try {
        const response = await getApprovals(controller.signal, targetWorkspaceId);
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

        if (response.items.length === 0) {
          setState({
            workspaceId: targetWorkspaceId,
            status: 'empty',
            items: [],
            errorMessage: null,
            isRefreshing: false,
          });
          return;
        }

        setState({
          workspaceId: targetWorkspaceId,
          status: 'success',
          items: response.items,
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

        setState({
          workspaceId: targetWorkspaceId,
          status: 'error',
          items: [],
          errorMessage: resolveErrorMessage(error),
          isRefreshing: false,
        });
      }
    }

    void loadApprovals();

    return () => {
      controller.abort();
    };
  }, [activeWorkspaceId, requestCount]);

  const counts = useMemo<ApprovalTabCounts>(() => {
    let pendingCount = 0;
    let approvedCount = 0;
    let rejectedCount = 0;
    let executedCount = 0;

    for (const item of resolved.items) {
      if (item.status === 'pending_review') {
        pendingCount += 1;
      } else if (item.status === 'approved') {
        approvedCount += 1;
      } else if (item.status === 'rejected' || item.status === 'failed') {
        rejectedCount += 1;
      } else if (item.status === 'executed') {
        executedCount += 1;
      }
    }

    return {
      pending_review: pendingCount,
      approved: approvedCount,
      rejected: rejectedCount,
      executed: executedCount,
    };
  }, [resolved.items]);

  const filteredItems = useMemo(() => {
    return resolved.items.filter((item) => {
      if (activeTab === 'rejected') {
        return item.status === 'rejected' || item.status === 'failed';
      }
      return item.status === activeTab;
    });
  }, [activeTab, resolved.items]);

  const requestDecision = useCallback(
    (draft: ActionDraft, decision: ApprovalDecision) => {
      setPendingDecisionState({
        workspaceId: activeWorkspaceId,
        pending: { draft, decision },
      });
    },
    [activeWorkspaceId],
  );

  const cancelDecision = useCallback(() => {
    setPendingDecisionState({ workspaceId: activeWorkspaceId, pending: null });
  }, [activeWorkspaceId]);

  const confirmDecision = useCallback(() => {
    if (
      pendingDecision === null ||
      activeWorkspaceId === null ||
      isSubmittingDecisionRef.current
    ) {
      return;
    }

    const { draft, decision } = pendingDecision;
    const targetWorkspaceId = activeWorkspaceId;
    isSubmittingDecisionRef.current = true;
    setPendingDecisionState({ workspaceId: targetWorkspaceId, pending: null });

    void (async () => {
      try {
        const updatedDraft = await decideApproval(
          draft.id,
          decision,
          undefined,
          targetWorkspaceId,
        );
        if (activeWorkspaceIdRef.current !== targetWorkspaceId) {
          return;
        }

        setState((previous) => {
          if (previous.workspaceId !== targetWorkspaceId) {
            return previous;
          }
          return {
            ...previous,
            items: previous.items.map((item) =>
              item.id === updatedDraft.id ? updatedDraft : item,
            ),
          };
        });

        if (decision === 'approve') {
          toast.success('Usulan disetujui dan masuk antrean eksekusi', {
            description: updatedDraft.title,
          });
          return;
        }

        toast('Usulan ditolak', {
          description: updatedDraft.title,
        });
      } catch (error: unknown) {
        if (activeWorkspaceIdRef.current !== targetWorkspaceId) {
          return;
        }
        const message =
          error instanceof ApiError && error.message.trim() !== ''
            ? error.message
            : 'Gagal menyimpan keputusan. Silakan coba lagi.';
        toast.error(message, {
          description: draft.title,
        });
      } finally {
        isSubmittingDecisionRef.current = false;
      }
    })();
  }, [pendingDecision, activeWorkspaceId]);

  return {
    status: resolved.status,
    activeTab,
    setActiveTab,
    counts,
    pendingCount: counts.pending_review,
    filteredItems,
    errorMessage: resolved.errorMessage,
    isRefreshing: resolved.isRefreshing,
    pendingDecision,
    requestDecision,
    cancelDecision,
    confirmDecision,
    refresh,
  };
}
