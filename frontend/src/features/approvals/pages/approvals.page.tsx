import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PageHeader } from '@/components/custom/page-header';
import { ApiError } from '@/lib/api-client';
import { getApprovalById } from '@/features/approvals/api/getApprovalById';
import { ApprovalDetailSheet } from '@/features/approvals/components/approval-detail-sheet';
import { ApprovalList } from '@/features/approvals/components/approval-list';
import type { UseApprovalsResult } from '@/features/approvals/hooks/useApprovals';
import { useApprovalsUrlState } from '@/features/approvals/hooks/useApprovalsUrlState';
import type { ActionDraft, ActionDraftDetail } from '@/features/approvals/types/schema';

export interface ApprovalsPageProps {
  readonly approvals: UseApprovalsResult;
}

interface RemoteDraftState {
  readonly workspaceId: string | null;
  readonly draftId: string;
  readonly draft: ActionDraftDetail | null;
  readonly errorMessage: string | null;
}

export function ApprovalsPage({ approvals }: ApprovalsPageProps) {
  const urlState = useApprovalsUrlState();
  const [remoteState, setRemoteState] = useState<RemoteDraftState | null>(null);
  const previousWorkspaceIdRef = useRef<string | null>(approvals.activeWorkspaceId);
  const previousDraftWorkspaceIdRef = useRef<string | null>(approvals.activeWorkspaceId);
  const { syncListQuery, clearListQuery, activeWorkspaceId } = approvals;
  const {
    listQuery,
    draftState,
    page: urlPage,
    setPage,
    openDraft,
    closeDraft,
  } = urlState;
  const { hasDraftParam, validDraftId, isInvalidDraftParam } = draftState;

  useLayoutEffect(() => {
    const previousWorkspaceId = previousWorkspaceIdRef.current;
    previousWorkspaceIdRef.current = activeWorkspaceId;
    const workspaceSwitched =
      previousWorkspaceId !== null &&
      activeWorkspaceId !== null &&
      previousWorkspaceId !== activeWorkspaceId;

    if (workspaceSwitched && hasDraftParam) {
      closeDraft();
    }

    if (workspaceSwitched && urlPage !== 1) {
      setPage(1);
      syncListQuery({ ...listQuery, offset: 0 });
      return;
    }

    syncListQuery(listQuery);
  }, [activeWorkspaceId, closeDraft, hasDraftParam, listQuery, setPage, syncListQuery, urlPage]);

  useEffect(() => {
    return () => {
      clearListQuery();
    };
  }, [clearListQuery]);

  const cachedDraft =
    validDraftId !== null
      ? approvals.filteredItems.find((item) => item.id === validDraftId) ?? null
      : null;

  useEffect(() => {
    const previousDraftWorkspaceId = previousDraftWorkspaceIdRef.current;
    const targetWorkspaceId = approvals.activeWorkspaceId;
    if (targetWorkspaceId === null) {
      previousDraftWorkspaceIdRef.current = null;
      return;
    }
    const draftWorkspaceSwitched =
      previousDraftWorkspaceId !== null && previousDraftWorkspaceId !== targetWorkspaceId;
    if (draftWorkspaceSwitched && validDraftId !== null) {
      return;
    }
    previousDraftWorkspaceIdRef.current = targetWorkspaceId;
    if (validDraftId === null) {
      return;
    }

    const controller = new AbortController();
    const targetDraftId = validDraftId;

    void (async () => {
      try {
        const fetched = await getApprovalById(
          targetDraftId,
          controller.signal,
          targetWorkspaceId,
        );
        if (controller.signal.aborted) {
          return;
        }
        setRemoteState({
          workspaceId: targetWorkspaceId,
          draftId: targetDraftId,
          draft: fetched,
          errorMessage: null,
        });
      } catch (error: unknown) {
        if (controller.signal.aborted) {
          return;
        }
        const message =
          error instanceof ApiError && error.message.trim() !== ''
            ? error.message
            : 'Draf persetujuan tidak ditemukan pada workspace aktif.';
        setRemoteState({
          workspaceId: targetWorkspaceId,
          draftId: targetDraftId,
          draft: null,
          errorMessage: message,
        });
      }
    })();

    return () => {
      controller.abort();
    };
  }, [validDraftId, approvals.activeWorkspaceId, cachedDraft?.status, cachedDraft?.retry_count]);

  const handleSelectDraft = useCallback(
    (draft: ActionDraft) => {
      openDraft(draft.id);
    },
    [openDraft],
  );

  const handleSheetOpenChange = useCallback(
    (open: boolean) => {
      if (open) {
        return;
      }
      closeDraft();
    },
    [closeDraft],
  );

  const matchedRemote =
    remoteState !== null &&
    remoteState.draftId === validDraftId &&
    remoteState.workspaceId === approvals.activeWorkspaceId
      ? remoteState
      : null;

  const activeDetailDraft: ActionDraftDetail | null =
    matchedRemote?.draft ?? cachedDraft ?? null;
  const isInitialLoading =
    validDraftId !== null &&
    cachedDraft === null &&
    approvals.activeWorkspaceId !== null &&
    matchedRemote === null;
  const isRelationsLoading =
    validDraftId !== null &&
    approvals.activeWorkspaceId !== null &&
    matchedRemote === null;
  const detailErrorMessage = !hasDraftParam
    ? null
    : isInvalidDraftParam
      ? 'ID draf pada tautan tidak valid.'
      : cachedDraft !== null
        ? null
        : (matchedRemote?.errorMessage ?? null);
  const totalCount =
    approvals.meta?.total ?? approvals.counts[urlState.status] ?? approvals.filteredItems.length;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader
        title="Persetujuan"
        description="Tinjau setiap usulan aksi AI sebelum dijalankan ke transaksi dan stok."
      />
      <ApprovalList
        status={approvals.status}
        activeTab={urlState.status}
        onTabChange={urlState.setStatus}
        actionTypeFilter={urlState.type}
        onActionTypeFilterChange={urlState.setType}
        searchQuery={urlState.q}
        onSearchQueryChange={urlState.setSearchQuery}
        onResetFilters={urlState.resetFilters}
        page={urlState.page}
        limit={urlState.limit}
        totalCount={totalCount}
        onPageChange={urlState.setPage}
        onLimitChange={urlState.setLimit}
        counts={approvals.counts}
        items={approvals.filteredItems}
        errorMessage={approvals.errorMessage}
        isRefreshing={approvals.isRefreshing}
        pendingDecision={approvals.pendingDecision}
        decisionError={approvals.decisionError}
        onRequestDecision={approvals.requestDecision}
        onSelectDraft={handleSelectDraft}
        onCancelDecision={approvals.cancelDecision}
        onConfirmDecision={approvals.confirmDecision}
        isSubmittingDecision={approvals.isSubmittingDecision}
        retryingDraftId={approvals.retryingDraftId}
        onRetryDraft={approvals.retryDraft}
        onRefresh={approvals.refresh}
      />
      <ApprovalDetailSheet
        open={hasDraftParam}
        draft={activeDetailDraft}
        isLoading={isInitialLoading}
        isRelationsLoading={isRelationsLoading}
        errorMessage={detailErrorMessage}
        onOpenChange={handleSheetOpenChange}
        onRequestDecision={approvals.requestDecision}
        onRetryDraft={approvals.retryDraft}
        isRetrying={
          activeDetailDraft !== null && approvals.retryingDraftId === activeDetailDraft.id
        }
      />
    </div>
  );
}
