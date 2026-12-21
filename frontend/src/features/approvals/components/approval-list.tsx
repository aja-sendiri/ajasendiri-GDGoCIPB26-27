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

export interface ApprovalListProps {
  readonly status: ApprovalsViewStatus;
  readonly activeTab: ApprovalTab;
  readonly onTabChange: (tab: ApprovalTab) => void;
  readonly counts: ApprovalTabCounts;
  readonly items: readonly ActionDraft[];
  readonly errorMessage: string | null;
  readonly isRefreshing: boolean;
  readonly pendingDecision: PendingDecision | null;
  readonly onRequestDecision: (draft: ActionDraft, decision: ApprovalDecision) => void;
  readonly onCancelDecision: () => void;
  readonly onConfirmDecision: () => void;
  readonly onRefresh: () => void;
}

const EMPTY_COPY: Record<ApprovalTab, { readonly title: string; readonly description: string }> = {
  pending_review: {
    title: 'Tidak ada draf menunggu review',
    description:
      'Semua usulan aksi AI sudah diputuskan. Muat ulang untuk memeriksa draf baru.',
  },
  approved: {
    title: 'Belum ada draf disetujui',
    description:
      'Usulan yang Anda setujui akan muncul di tab ini sebelum selesai dieksekusi.',
  },
  rejected: {
    title: 'Belum ada draf ditolak',
    description:
      'Usulan yang ditolak atau gagal dijalankan akan tercatat di sini untuk audit.',
  },
  executed: {
    title: 'Belum ada aksi selesai',
    description:
      'Aksi yang sudah berhasil dijalankan oleh sistem akan muncul di riwayat ini.',
  },
};

export function ApprovalList({
  status,
  activeTab,
  onTabChange,
  counts,
  items,
  errorMessage,
  isRefreshing,
  pendingDecision,
  onRequestDecision,
  onCancelDecision,
  onConfirmDecision,
  onRefresh,
}: ApprovalListProps) {
  const isBusy = status === 'loading' || isRefreshing;
  const tabs: readonly DataTabItem<ApprovalTab>[] = [
    { value: 'pending_review', label: 'Menunggu', count: counts.pending_review },
    { value: 'approved', label: 'Disetujui', count: counts.approved },
    { value: 'rejected', label: 'Ditolak', count: counts.rejected },
    { value: 'executed', label: 'Selesai', count: counts.executed },
  ];

  const isApprove = pendingDecision?.decision === 'approve';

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
              className="min-h-11 w-full sm:min-h-9 sm:w-auto"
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
                <EmptyTitle>{empty.title}</EmptyTitle>
                <EmptyDescription>{empty.description}</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button
                  type="button"
                  variant="outline"
                  onClick={onRefresh}
                  disabled={isBusy}
                  className="min-h-11 w-full sm:min-h-9 sm:w-auto"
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
          />
        ))}
      </div>
    );
  }

  return (
    <>
      <DataTabs value={activeTab} onValueChange={onTabChange} tabs={tabs}>
        {renderContent()}
      </DataTabs>

      <ConfirmActionDialog
        open={pendingDecision !== null}
        onOpenChange={(open) => {
          if (!open) {
            onCancelDecision();
          }
        }}
        title={isApprove ? 'Setujui dan jalankan aksi' : 'Tolak usulan aksi'}
        description={
          pendingDecision !== null
            ? isApprove
              ? `Aksi "${pendingDecision.draft.title}" akan ditandai disetujui dan diteruskan ke antrean eksekusi.`
              : `Aksi "${pendingDecision.draft.title}" akan ditolak dan tidak dijalankan oleh sistem.`
            : ''
        }
        confirmLabel={isApprove ? 'Ya, Approve & Jalankan' : 'Ya, Reject'}
        variant={isApprove ? 'default' : 'destructive'}
        onConfirm={onConfirmDecision}
      />
    </>
  );
}
