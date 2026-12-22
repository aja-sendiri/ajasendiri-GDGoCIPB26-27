import type { ActionDraft } from '../types/schema';

export type ApprovalsViewStatus = 'loading' | 'empty' | 'error' | 'success';

export interface ScopedApprovalsSnapshot {
  readonly workspaceId: string | null;
  readonly status: ApprovalsViewStatus;
  readonly items: readonly ActionDraft[];
  readonly errorMessage: string | null;
  readonly isRefreshing: boolean;
}

const EMPTY_ITEMS: readonly ActionDraft[] = [];

export function resolveApprovalsForWorkspace(
  state: ScopedApprovalsSnapshot,
  activeWorkspaceId: string | null,
  workspaceError: string | null = null,
): {
  readonly status: ApprovalsViewStatus;
  readonly items: readonly ActionDraft[];
  readonly errorMessage: string | null;
  readonly isRefreshing: boolean;
} {
  if (activeWorkspaceId === null) {
    if (workspaceError !== null) {
      return {
        status: 'error',
        items: EMPTY_ITEMS,
        errorMessage: workspaceError,
        isRefreshing: false,
      };
    }

    return {
      status: 'loading',
      items: EMPTY_ITEMS,
      errorMessage: null,
      isRefreshing: false,
    };
  }

  if (state.workspaceId !== activeWorkspaceId) {
    return {
      status: 'loading',
      items: EMPTY_ITEMS,
      errorMessage: null,
      isRefreshing: false,
    };
  }

  return {
    status: state.status,
    items: state.items,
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
