import { ShieldCheckIcon } from 'lucide-react';
import { PageHeader } from '@/components/custom/page-header';
import { StatusBadge } from '@/components/custom/status-badge';
import { ApprovalList } from '../components/approval-list';
import type { UseApprovalsResult } from '../hooks/useApprovals';

export interface ApprovalsPageProps {
  readonly approvals: UseApprovalsResult;
}

export function ApprovalsPage({ approvals }: ApprovalsPageProps) {
  return (
    <div className="flex flex-col gap-6">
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
        onRequestDecision={approvals.requestDecision}
        onCancelDecision={approvals.cancelDecision}
        onConfirmDecision={approvals.confirmDecision}
        isSubmittingDecision={approvals.isSubmittingDecision}
        retryingDraftId={approvals.retryingDraftId}
        onRetryDraft={approvals.retryDraft}
        onRefresh={approvals.refresh}
      />
    </div>
  );
}
