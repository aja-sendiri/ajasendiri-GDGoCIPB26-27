import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ShieldCheckIcon } from 'lucide-react';
import { PageHeader } from '@/components/custom/page-header';
import { StatusBadge } from '@/components/custom/status-badge';
import { ApiError } from '@/lib/api-client';
import { getApprovalById } from '../api/getApprovalById';
import { ApprovalDetailSheet } from '../components/approval-detail-sheet';
import { ApprovalList } from '../components/approval-list';
import type { UseApprovalsResult } from '../hooks/useApprovals';
import type { ActionDraft, ActionDraftDetail } from '../types/schema';
import { isValidDraftUuid } from '../utils/approval-formatters';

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
  const [searchParams, setSearchParams] = useSearchParams();
  const [remoteState, setRemoteState] = useState<RemoteDraftState | null>(null);
  const rawDraftId = searchParams.get('draft');
  const hasDraftParam = rawDraftId !== null && rawDraftId.trim() !== '';
  const validDraftId = isValidDraftUuid(rawDraftId) ? rawDraftId.trim() : null;
  const cachedDraft =
    validDraftId !== null
      ? approvals.filteredItems.find((item) => item.id === validDraftId) ?? null
      : null;

  useEffect(() => {
    if (validDraftId === null || approvals.activeWorkspaceId === null) {
      return;
    }

    const controller = new AbortController();
    const targetDraftId = validDraftId;
    const targetWorkspaceId = approvals.activeWorkspaceId;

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
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.set('draft', draft.id);
          return next;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

  const handleSheetOpenChange = useCallback(
    (open: boolean) => {
      if (open) {
        return;
      }
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.delete('draft');
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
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
    : validDraftId === null
      ? 'ID draf pada tautan tidak valid.'
      : cachedDraft !== null
        ? null
        : (matchedRemote?.errorMessage ?? null);

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader
        title="Persetujuan (Human-in-the-Loop)"
        description="Tinjau setiap usulan aksi AI sebelum dieksekusi ke transaksi dan stok."
        trailing={
          <StatusBadge
            status="active"
            label="Anti-duplikat aktif"
            icon={ShieldCheckIcon}
          />
        }
      />
      <ApprovalList
        status={approvals.status}
        activeTab={approvals.activeTab}
        onTabChange={approvals.setActiveTab}
        actionTypeFilter={approvals.actionTypeFilter}
        onActionTypeFilterChange={approvals.setActionTypeFilter}
        searchQuery={approvals.searchQuery}
        onSearchQueryChange={approvals.setSearchQuery}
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
