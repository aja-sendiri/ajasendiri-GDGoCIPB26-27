import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api-client';
import { decideApproval } from '../api/decideApproval';
import { getApprovals } from '../api/getApprovals';
import type { ActionDraft, ApprovalTab } from '../types/schema';

export type ApprovalsViewStatus = 'loading' | 'empty' | 'error' | 'success';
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

interface ApprovalsState {
  readonly status: ApprovalsViewStatus;
  readonly items: readonly ActionDraft[];
  readonly errorMessage: string | null;
  readonly isRefreshing: boolean;
}

const INITIAL_STATE: ApprovalsState = {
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

export function useApprovals(): UseApprovalsResult {
  const [state, setState] = useState<ApprovalsState>(INITIAL_STATE);
  const [activeTab, setActiveTab] = useState<ApprovalTab>('pending_review');
  const [pendingDecision, setPendingDecision] = useState<PendingDecision | null>(null);
  const [requestCount, setRequestCount] = useState(0);
  const isSubmittingDecisionRef = useRef(false);

  const refresh = useCallback(() => {
    setState((previous) => ({
      status: previous.status === 'success' ? 'success' : 'loading',
      items: previous.status === 'success' ? previous.items : [],
      errorMessage: null,
      isRefreshing: true,
    }));
    setRequestCount((count) => count + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadApprovals(): Promise<void> {
      try {
        const response = await getApprovals(controller.signal);
        if (controller.signal.aborted) {
          return;
        }

        if (response.items.length === 0) {
          setState({
            status: 'empty',
            items: [],
            errorMessage: null,
            isRefreshing: false,
          });
          return;
        }

        setState({
          status: 'success',
          items: response.items,
          errorMessage: null,
          isRefreshing: false,
        });
      } catch (error: unknown) {
        if (controller.signal.aborted || isAbortError(error)) {
          return;
        }

        setState({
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
  }, [requestCount]);

  const counts = useMemo<ApprovalTabCounts>(() => {
    let pendingCount = 0;
    let approvedCount = 0;
    let rejectedCount = 0;
    let executedCount = 0;

    for (const item of state.items) {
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
  }, [state.items]);

  const filteredItems = useMemo(() => {
    return state.items.filter((item) => {
      if (activeTab === 'rejected') {
        return item.status === 'rejected' || item.status === 'failed';
      }
      return item.status === activeTab;
    });
  }, [activeTab, state.items]);

  const requestDecision = useCallback((draft: ActionDraft, decision: ApprovalDecision) => {
    setPendingDecision({ draft, decision });
  }, []);

  const cancelDecision = useCallback(() => {
    setPendingDecision(null);
  }, []);

  const confirmDecision = useCallback(() => {
    if (pendingDecision === null || isSubmittingDecisionRef.current) {
      return;
    }

    const { draft, decision } = pendingDecision;
    isSubmittingDecisionRef.current = true;
    setPendingDecision(null);

    void (async () => {
      try {
        const updatedDraft = await decideApproval(draft.id, decision);
        setState((previous) => ({
          ...previous,
          items: previous.items.map((item) =>
            item.id === updatedDraft.id ? updatedDraft : item,
          ),
        }));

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
  }, [pendingDecision]);

  return {
    status: state.status,
    activeTab,
    setActiveTab,
    counts,
    pendingCount: counts.pending_review,
    filteredItems,
    errorMessage: state.errorMessage,
    isRefreshing: state.isRefreshing,
    pendingDecision,
    requestDecision,
    cancelDecision,
    confirmDecision,
    refresh,
  };
}
