import type {
  ActionDraft,
  ApprovalStatusCounts,
  ApprovalsMeta,
} from '@/features/approvals/types/schema';

export type ApprovalsViewStatus = 'loading' | 'empty' | 'error' | 'success';

export interface ScopedApprovalsSnapshot {
  readonly workspaceId: string | null;
  readonly queryKey?: string | null;
  readonly status: ApprovalsViewStatus;
  readonly items: readonly ActionDraft[];
  readonly meta: ApprovalsMeta | null;
  readonly errorMessage: string | null;
  readonly isRefreshing: boolean;
}

const EMPTY_ITEMS: readonly ActionDraft[] = [];

export const EMPTY_APPROVAL_COUNTS: ApprovalStatusCounts = {
  pending_review: 0,
  approved: 0,
  executing: 0,
  executed: 0,
  failed: 0,
  rejected: 0,
  total: 0,
};

export function resolveApprovalTabCounts(
  items: readonly ActionDraft[],
  meta: ApprovalsMeta | null,
): ApprovalStatusCounts {
  if (meta !== null) {
    return meta.counts;
  }

  let pending_review = 0;
  let approved = 0;
  let executing = 0;
  let executed = 0;
  let failed = 0;
  let rejected = 0;

  for (const item of items) {
    if (item.status === 'pending_review') {
      pending_review += 1;
    } else if (item.status === 'approved') {
      approved += 1;
    } else if (item.status === 'executing') {
      executing += 1;
    } else if (item.status === 'executed') {
      executed += 1;
    } else if (item.status === 'failed') {
      failed += 1;
    } else if (item.status === 'rejected') {
      rejected += 1;
    }
  }

  return {
    pending_review,
    approved,
    executing,
    executed,
    failed,
    rejected,
    total: items.length,
  };
}

export function resolveApprovalsForWorkspace(
  state: ScopedApprovalsSnapshot,
  activeWorkspaceId: string | null,
  workspaceError: string | null = null,
): {
  readonly status: ApprovalsViewStatus;
  readonly items: readonly ActionDraft[];
  readonly meta: ApprovalsMeta | null;
  readonly errorMessage: string | null;
  readonly isRefreshing: boolean;
} {
  if (activeWorkspaceId === null) {
    if (workspaceError !== null) {
      return {
        status: 'error',
        items: EMPTY_ITEMS,
        meta: null,
        errorMessage: workspaceError,
        isRefreshing: false,
      };
    }

    return {
      status: 'loading',
      items: EMPTY_ITEMS,
      meta: null,
      errorMessage: null,
      isRefreshing: false,
    };
  }

  if (state.workspaceId !== activeWorkspaceId) {
    return {
      status: 'loading',
      items: EMPTY_ITEMS,
      meta: null,
      errorMessage: null,
      isRefreshing: false,
    };
  }

  return {
    status: state.status,
    items: state.items,
    meta: state.meta,
    errorMessage: state.errorMessage,
    isRefreshing: state.isRefreshing,
  };
}

export function shouldApplyApprovalsResponse(
  requestSeq: number,
  latestSeq: number,
  requestWorkspaceId: string,
  activeWorkspaceId: string | null,
  aborted: boolean,
): boolean {
  return !aborted && requestSeq === latestSeq && requestWorkspaceId === activeWorkspaceId;
}

export function buildApprovalsQueryKey(
  workspaceId: string | null,
  status: string,
  actionType: string,
  query: string,
  limit: number,
  offset: number,
): string | null {
  if (workspaceId === null) {
    return null;
  }
  return JSON.stringify([workspaceId, status, actionType, query, limit, offset]);
}

export function resolveApprovalsViewStatus(
  resolvedStatus: ApprovalsViewStatus,
  snapshotQueryKey: string | null | undefined,
  activeQueryKey: string | null,
  isWaitingInitialSync: boolean,
  workspaceError: string | null,
  activeWorkspaceId: string | null,
): ApprovalsViewStatus {
  if (activeWorkspaceId === null) {
    return workspaceError !== null ? 'error' : 'loading';
  }
  if (isWaitingInitialSync || activeQueryKey === null || snapshotQueryKey !== activeQueryKey) {
    return 'loading';
  }
  return resolvedStatus;
}
