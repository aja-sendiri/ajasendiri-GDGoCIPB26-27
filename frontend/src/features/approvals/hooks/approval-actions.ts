import type { ActionDraft, ApprovalStatus } from '@/features/approvals/types/schema';
import type { ScopedApprovalsSnapshot } from './approvals-state';

export function resolveShouldClearRejectReason(succeeded: boolean): boolean {
  return succeeded;
}

export function resolveDecisionSubmitBehavior(
  decision: 'approve' | 'reject',
  succeeded: boolean,
): {
  readonly keepDialogOpen: boolean;
  readonly showInlineError: boolean;
  readonly showErrorToast: boolean;
} {
  if (succeeded || decision === 'approve') {
    return {
      keepDialogOpen: false,
      showInlineError: false,
      showErrorToast: !succeeded,
    };
  }
  return {
    keepDialogOpen: true,
    showInlineError: true,
    showErrorToast: false,
  };
}

export function applyDraftTransitionToSnapshot(
  previous: ScopedApprovalsSnapshot,
  targetWorkspaceId: string,
  previousStatus: ApprovalStatus,
  updatedDraft: ActionDraft,
): ScopedApprovalsSnapshot {
  if (previous.workspaceId !== targetWorkspaceId) {
    return previous;
  }

  const nextItems = previous.items.map((item) =>
    item.id === updatedDraft.id ? updatedDraft : item,
  );

  if (previous.meta === null || previousStatus === updatedDraft.status) {
    return {
      ...previous,
      items: nextItems,
    };
  }

  return {
    ...previous,
    items: nextItems,
    meta: {
      ...previous.meta,
      counts: {
        ...previous.meta.counts,
        [previousStatus]: Math.max(0, previous.meta.counts[previousStatus] - 1),
        [updatedDraft.status]: previous.meta.counts[updatedDraft.status] + 1,
      },
    },
  };
}
