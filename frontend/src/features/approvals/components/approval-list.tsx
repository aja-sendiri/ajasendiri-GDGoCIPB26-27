import {
  AlertCircleIcon,
  CheckSquareIcon,
  Loader2Icon,
  RefreshCwIcon,
} from 'lucide-react';
import { ConfirmActionDialog } from '@/components/custom/confirm-action-dialog';
import { DataTabs } from '@/components/custom/data-tabs';
import type { DataTabItem } from '@/components/custom/data-tabs';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import type {
  ApprovalDecision,
  ApprovalTabCounts,
  ApprovalsViewStatus,
  PendingDecision,
} from '../hooks/useApprovals';
import type { ActionDraft, ApprovalTab } from '../types/schema';
import { ApprovalCard } from './approval-card';
import { ApprovalRejectDialog } from './approval-reject-dialog';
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

const EMPTY_COPY: Record<ApprovalTab, { readonly title: string; readonly description: string }> = {
  pending_review: {
    title: 'Tidak ada draf menunggu tinjauan',
    description:
      'Semua usulan aksi AI sudah diputuskan. Muat ulang untuk memeriksa draf baru.',
  },
  approved: {
    title: 'Belum ada draf disetujui',
    description:
      'Usulan yang Anda setujui akan muncul di tab ini sebelum diambil pekerja antrean.',
  },
  executing: {
    title: 'Tidak ada aksi sedang dieksekusi',
    description:
      'Draf yang sedang diproses oleh sistem akan tampil di sini secara langsung.',
  },
  executed: {
    title: 'Belum ada aksi selesai',
    description:
      'Aksi yang sudah berhasil dijalankan oleh sistem akan muncul di riwayat ini.',
  },
  failed: {
    title: 'Tidak ada eksekusi gagal',
    description:
      'Draf yang gagal dijalankan akan tercatat di sini beserta alasan kegagalannya.',
  },
  rejected: {
    title: 'Belum ada draf ditolak',
    description:
      'Usulan yang Anda tolak akan tercatat di sini untuk keperluan audit.',
  },
};

export function ApprovalList({
  status,
  activeTab,
  onTabChange,
  actionTypeFilter,
  onActionTypeFilterChange,
  searchQuery,
  onSearchQueryChange,
  counts,
  items,
  errorMessage,
  isRefreshing,
  pendingDecision,
  decisionError = null,
  onRequestDecision,
  onSelectDraft,
  onCancelDecision,
  onConfirmDecision,
  isSubmittingDecision = false,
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

  function renderContent() {
    if (status === 'loading') {
      return (
        <Card aria-busy="true">
          <CardContent className="flex flex-col gap-3" role="status" aria-live="polite">
            <span className="sr-only">Memuat antrean persetujuan</span>
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-14 w-full" />
          </CardContent>
        </Card>
      );
    }

    if (status === 'error') {
      return (
        <Card>
          <CardContent>
            <Alert variant="destructive">
              <AlertCircleIcon />
              <AlertTitle>Gagal memuat antrean</AlertTitle>
              <AlertDescription>
                {errorMessage ?? 'Terjadi kesalahan saat menghubungi layanan Artha.'}
              </AlertDescription>
            </Alert>
          </CardContent>
          <CardFooter>
            <Button
              type="button"
              onClick={onRefresh}
              disabled={isBusy}
              className="min-h-11 w-full cursor-pointer sm:min-h-9 sm:w-auto"
            >
              {isBusy ? (
                <Loader2Icon data-icon="inline-start" className="animate-spin" />
              ) : (
                <RefreshCwIcon data-icon="inline-start" />
              )}
              {isRefreshing ? 'Memperbarui' : 'Muat ulang'}
            </Button>
          </CardFooter>
        </Card>
      );
    }

    if (status === 'empty' || items.length === 0) {
      const empty = EMPTY_COPY[activeTab];
      return (
        <Card>
          <CardContent>
            <Empty role="status">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <CheckSquareIcon />
                </EmptyMedia>
                <EmptyTitle>
                  {hasActiveFilter ? 'Tidak ada hasil yang cocok' : empty.title}
                </EmptyTitle>
                <EmptyDescription>
                  {hasActiveFilter
                    ? 'Coba ubah kata kunci pencarian atau filter tipe aksi untuk melihat draf lain.'
                    : empty.description}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent className="gap-2 sm:flex-row sm:justify-center">
                {hasActiveFilter && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      onActionTypeFilterChange('all');
                      onSearchQueryChange('');
                    }}
                    className="min-h-11 w-full cursor-pointer sm:min-h-9 sm:w-auto"
                  >
                    Reset filter
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={onRefresh}
                  disabled={isBusy}
                  className="min-h-11 w-full cursor-pointer sm:min-h-9 sm:w-auto"
                >
                  {isBusy ? (
                    <Loader2Icon data-icon="inline-start" className="animate-spin" />
                  ) : (
                    <RefreshCwIcon data-icon="inline-start" />
                  )}
                  {isRefreshing ? 'Memperbarui' : 'Muat ulang data'}
                </Button>
              </EmptyContent>
            </Empty>
          </CardContent>
        </Card>
      );
    }

    return (
      <div className="flex flex-col gap-4">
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
        title="Setujui dan jalankan aksi"
        description={
          pendingDecision !== null
            ? `Aksi "${pendingDecision.draft.title}" akan ditandai disetujui dan diteruskan ke antrean eksekusi.`
            : ''
        }
        confirmLabel="Ya, Setujui & Jalankan"
        variant="default"
        onConfirm={() => {
          void onConfirmDecision();
        }}
      />

      <ApprovalRejectDialog
        key={isRejectOpen ? (pendingDecision?.draft.id ?? 'none') : 'closed'}
        open={isRejectOpen}
        draftTitle={pendingDecision?.draft.title ?? ''}
        errorMessage={decisionError}
        isSubmitting={isSubmittingDecision}
        onOpenChange={(open) => {
          if (!open) {
            onCancelDecision();
          }
        }}
        onConfirm={(reason) => onConfirmDecision(reason)}
      />
    </div>
  );
}
