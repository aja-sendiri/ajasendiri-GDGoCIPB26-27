import {
  AlertCircleIcon,
  CheckSquareIcon,
  Loader2Icon,
  RefreshCwIcon,
} from 'lucide-react';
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
import type { ApprovalTab } from '@/features/approvals/types/schema';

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

const SKELETON_ITEMS = [0, 1, 2] as const;

export function ApprovalListLoading() {
  return (
    <div className="flex flex-col gap-3" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Memuat antrean persetujuan</span>
      {SKELETON_ITEMS.map((item) => (
        <Card key={item} className="overflow-hidden py-0 shadow-none">
          <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between md:px-5">
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-3/5 max-w-xs" />
              <Skeleton className="h-3.5 w-2/5 max-w-[200px]" />
            </div>
            <div className="flex items-center gap-2 md:gap-3">
              <Skeleton className="hidden h-4 w-24 md:block" />
              <Skeleton className="h-11 flex-1 md:h-9 md:w-20 md:flex-none" />
              <Skeleton className="h-11 flex-1 md:h-9 md:w-24 md:flex-none" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export interface ApprovalListErrorProps {
  readonly errorMessage: string | null;
  readonly isBusy: boolean;
  readonly isRefreshing: boolean;
  readonly onRefresh: () => void;
}

export function ApprovalListError({
  errorMessage,
  isBusy,
  isRefreshing,
  onRefresh,
}: ApprovalListErrorProps) {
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

export interface ApprovalListOutOfRangeProps {
  readonly page: number;
  readonly totalPages: number;
  readonly maxReachablePage: number;
  readonly onPageChange?: ((nextPage: number) => void) | undefined;
}

export function ApprovalListOutOfRange({
  page,
  totalPages,
  maxReachablePage,
  onPageChange,
}: ApprovalListOutOfRangeProps) {
  return (
    <Card>
      <CardContent>
        <Empty role="status">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CheckSquareIcon />
            </EmptyMedia>
            <EmptyTitle>Halaman tidak tersedia</EmptyTitle>
            <EmptyDescription>
              Halaman {page} melebihi total {totalPages} halaman untuk filter saat ini.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="gap-2 sm:flex-row sm:justify-center">
            {onPageChange !== undefined && maxReachablePage > 1 && (
              <Button
                type="button"
                onClick={() => onPageChange(maxReachablePage)}
                className="min-h-11 w-full cursor-pointer sm:min-h-9 sm:w-auto"
              >
                Ke halaman terakhir ({maxReachablePage})
              </Button>
            )}
            {onPageChange !== undefined && (
              <Button
                type="button"
                variant="outline"
                onClick={() => onPageChange(1)}
                className="min-h-11 w-full cursor-pointer sm:min-h-9 sm:w-auto"
              >
                Kembali ke halaman 1
              </Button>
            )}
          </EmptyContent>
        </Empty>
      </CardContent>
    </Card>
  );
}

export interface ApprovalListEmptyProps {
  readonly activeTab: ApprovalTab;
  readonly hasActiveFilter: boolean;
  readonly isBusy: boolean;
  readonly isRefreshing: boolean;
  readonly onResetFilters: () => void;
  readonly onRefresh: () => void;
}

export function ApprovalListEmpty({
  activeTab,
  hasActiveFilter,
  isBusy,
  isRefreshing,
  onResetFilters,
  onRefresh,
}: ApprovalListEmptyProps) {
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
                onClick={onResetFilters}
                className="min-h-11 w-full cursor-pointer sm:min-h-9 sm:w-auto"
              >
                Hapus filter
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
