import { ConfirmActionDialog } from '@/components/custom/confirm-action-dialog';
import { DataTabs } from '@/components/custom/data-tabs';
import type { DataTabItem } from '@/components/custom/data-tabs';
import type {
  ApprovalDecision,
  ApprovalTabCounts,
  ApprovalsViewStatus,
  PendingDecision,
} from '@/features/approvals/hooks/useApprovals';
import {
  DEFAULT_APPROVAL_LIMIT,
  computeApprovalsReachableTotalPages,
  computeApprovalsTotalPages,
  isApprovalsPageOutOfRange,
  type ApprovalsUrlLimit,
} from '@/features/approvals/hooks/approvals-url-state';
import type { ActionDraft, ApprovalTab } from '@/features/approvals/types/schema';
import { ApprovalCard } from './approval-card';
import {
  ApprovalListEmpty,
  ApprovalListError,
  ApprovalListLoading,
  ApprovalListOutOfRange,
} from './approval-list-states';
import { ApprovalPagination } from './approval-pagination';
import {
  ApprovalToolbar,
  type ApprovalActionTypeFilter,
} from './approval-toolbar';

export interface ApprovalListProps {
  readonly status: ApprovalsViewStatus;
  readonly activeTab: ApprovalTab;
  readonly onTabChange: (tab: ApprovalTab) => void;
  readonly actionTypeFilter: ApprovalActionTypeFilter;
  readonly onActionTypeFilterChange: (value: ApprovalActionTypeFilter) => void;
  readonly searchQuery: string;
  readonly onSearchQueryChange: (value: string) => void;
  readonly onResetFilters?: (() => void) | undefined;
  readonly page?: number | undefined;
  readonly limit?: ApprovalsUrlLimit | undefined;
  readonly totalCount?: number | undefined;
  readonly onPageChange?: ((nextPage: number) => void) | undefined;
  readonly onLimitChange?: ((nextLimit: ApprovalsUrlLimit) => void) | undefined;
  readonly counts: ApprovalTabCounts;
  readonly items: readonly ActionDraft[];
  readonly errorMessage: string | null;
  readonly isRefreshing: boolean;
  readonly pendingDecision: PendingDecision | null;
  readonly decisionError?: string | null;
  readonly onRequestDecision: (draft: ActionDraft, decision: ApprovalDecision) => void;
  readonly onSelectDraft?: ((draft: ActionDraft) => void) | undefined;
  readonly onCancelDecision: () => void;
  readonly onConfirmDecision: (decisionNote?: string) => Promise<boolean> | boolean;
  readonly isSubmittingDecision?: boolean;
  readonly retryingDraftId?: string | null | undefined;
  readonly onRetryDraft?: ((draft: ActionDraft) => void) | undefined;
  readonly onRefresh: () => void;
}

export function ApprovalList({
  status,
  activeTab,
  onTabChange,
  actionTypeFilter,
  onActionTypeFilterChange,
  searchQuery,
  onSearchQueryChange,
  onResetFilters,
  page = 1,
  limit = DEFAULT_APPROVAL_LIMIT,
  totalCount = 0,
  onPageChange,
  onLimitChange,
  counts,
  items,
  errorMessage,
  isRefreshing,
  pendingDecision,
  onRequestDecision,
  onSelectDraft,
  onCancelDecision,
  onConfirmDecision,
  retryingDraftId = null,
  onRetryDraft,
  onRefresh,
}: ApprovalListProps) {
  const isBusy = status === 'loading' || isRefreshing;
  const tabs: readonly DataTabItem<ApprovalTab>[] = [
    { value: 'pending_review', label: 'Menunggu', count: counts.pending_review },
    { value: 'approved', label: 'Disetujui', count: counts.approved },
    { value: 'executing', label: 'Dieksekusi', count: counts.executing },
    { value: 'executed', label: 'Selesai', count: counts.executed },
    { value: 'failed', label: 'Gagal', count: counts.failed },
    { value: 'rejected', label: 'Ditolak', count: counts.rejected },
  ];

  const isApproveOpen = pendingDecision?.decision === 'approve';
  const isRejectOpen = pendingDecision?.decision === 'reject';
  const hasActiveFilter = actionTypeFilter !== 'all' || searchQuery.trim() !== '';
  const totalPages = computeApprovalsTotalPages(totalCount, limit);
  const maxReachablePage = computeApprovalsReachableTotalPages(totalCount, limit);
  const isPageOutOfRange =
    status !== 'loading' &&
    status !== 'error' &&
    (status === 'empty' || items.length === 0) &&
    isApprovalsPageOutOfRange(totalCount, page, limit);
  const showPagination =
    onPageChange !== undefined &&
    onLimitChange !== undefined &&
    status !== 'loading' &&
    status !== 'error' &&
    totalCount > 0 &&
    !isPageOutOfRange;

  function handleResetFilters(): void {
    if (onResetFilters !== undefined) {
      onResetFilters();
      return;
    }
    onActionTypeFilterChange('all');
    onSearchQueryChange('');
  }

  function renderContent() {
    if (status === 'loading') {
      return <ApprovalListLoading />;
    }

    if (status === 'error') {
      return (
        <ApprovalListError
          errorMessage={errorMessage}
          isBusy={isBusy}
          isRefreshing={isRefreshing}
          onRefresh={onRefresh}
        />
      );
    }

    if (isPageOutOfRange) {
      return (
        <ApprovalListOutOfRange
          page={page}
          totalPages={totalPages}
          maxReachablePage={maxReachablePage}
          onPageChange={onPageChange}
        />
      );
    }

    if (status === 'empty' || items.length === 0) {
      return (
        <ApprovalListEmpty
          activeTab={activeTab}
          hasActiveFilter={hasActiveFilter}
          isBusy={isBusy}
          isRefreshing={isRefreshing}
          onResetFilters={handleResetFilters}
          onRefresh={onRefresh}
        />
      );
    }

    return (
      <div className="flex flex-col gap-3 md:gap-4">
        {items.map((draft) => (
          <ApprovalCard
            key={draft.id}
            draft={draft}
            onRequestDecision={onRequestDecision}
            onSelectDraft={onSelectDraft}
            onRetryDraft={onRetryDraft}
            isRetrying={retryingDraftId === draft.id}
          />
        ))}
        {showPagination && (
          <ApprovalPagination
            total={totalCount}
            page={page}
            limit={limit}
            isBusy={isBusy}
            onPageChange={onPageChange}
            onLimitChange={onLimitChange}
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <ApprovalToolbar
        actionTypeFilter={actionTypeFilter}
        onActionTypeFilterChange={onActionTypeFilterChange}
        searchQuery={searchQuery}
        onSearchQueryChange={onSearchQueryChange}
        onResetFilters={handleResetFilters}
        isRefreshing={isRefreshing}
        onRefresh={onRefresh}
      />

      <DataTabs value={activeTab} onValueChange={onTabChange} tabs={tabs}>
        {renderContent()}
      </DataTabs>

      <ConfirmActionDialog
        open={isApproveOpen}
        onOpenChange={(open) => {
          if (!open) {
            onCancelDecision();
          }
        }}
        title="Setujui usulan aksi"
        description={
          pendingDecision !== null
            ? `Aksi "${pendingDecision.draft.title}" akan disetujui dan langsung dijalankan.`
            : ''
        }
        confirmLabel="Ya, Setujui"
        variant="default"
        onConfirm={() => {
          void onConfirmDecision();
        }}
      />

      <ConfirmActionDialog
        open={isRejectOpen}
        onOpenChange={(open) => {
          if (!open) {
            onCancelDecision();
          }
        }}
        title="Tolak usulan aksi"
        description={
          pendingDecision !== null
            ? `Aksi "${pendingDecision.draft.title}" akan ditolak dan tidak dijalankan.`
            : ''
        }
        confirmLabel="Ya, Tolak"
        variant="destructive"
        onConfirm={() => {
          void onConfirmDecision();
        }}
      />
    </div>
  );
}
