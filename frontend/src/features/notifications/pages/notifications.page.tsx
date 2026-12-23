import { useLayoutEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { BellIcon, CheckCheckIcon, RefreshCwIcon } from 'lucide-react';
import { toast } from 'sonner';
import { DataTabs, type DataTabItem } from '@/components/custom/data-tabs';
import { PageHeader } from '@/components/custom/page-header';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { NotificationItemCard } from '@/features/notifications/components/notification-item-card';
import { NotificationPagination } from '@/features/notifications/components/notification-pagination';
import { isNotificationsPageOutOfRange } from '@/features/notifications/hooks/notifications-url-state';
import type { UseNotificationsResult } from '@/features/notifications/hooks/useNotifications';
import { useNotificationsFeed } from '@/features/notifications/hooks/useNotificationsFeed';
import { useNotificationsUrlState } from '@/features/notifications/hooks/useNotificationsUrlState';
import type { NotificationFilter, NotificationItem } from '@/features/notifications/types/schema';
import { resolveNotificationDraftPath } from '@/features/notifications/utils/notification-formatters';

export interface NotificationsPageProps {
  readonly notifications: UseNotificationsResult;
}

const SKELETON_ITEMS = [0, 1, 2, 3] as const;

export function NotificationsPage({ notifications }: NotificationsPageProps) {
  const navigate = useNavigate();
  const {
    activeWorkspaceId,
    unreadCount: headerUnreadCount,
    isMarkingAll,
    markingId,
    revision,
    markRead,
    markAllRead,
  } = notifications;
  const { filter, page, limit, offset, setFilter, setLimit, setPage } =
    useNotificationsUrlState();
  const previousWorkspaceIdRef = useRef<string | null>(activeWorkspaceId);

  useLayoutEffect(() => {
    const previousWorkspaceId = previousWorkspaceIdRef.current;
    previousWorkspaceIdRef.current = activeWorkspaceId;
    if (
      previousWorkspaceId !== null &&
      activeWorkspaceId !== null &&
      previousWorkspaceId !== activeWorkspaceId &&
      page !== 1
    ) {
      setPage(1);
    }
  }, [activeWorkspaceId, page, setPage]);

  const feed = useNotificationsFeed({
    activeWorkspaceId,
    filter,
    limit,
    offset,
    revision,
  });

  const effectiveUnreadCount =
    feed.status === 'ready' ? feed.unreadCount : headerUnreadCount;
  const total = feed.meta?.total ?? 0;
  const outOfRange =
    feed.status === 'ready' && isNotificationsPageOutOfRange(total, page, limit);
  const disableMarkAll = effectiveUnreadCount === 0 || isMarkingAll;

  const tabs: readonly DataTabItem<NotificationFilter>[] = [
    {
      value: 'all',
      label: 'Semua',
      ...(filter === 'all' && feed.meta !== null ? { count: feed.meta.total } : {}),
    },
    {
      value: 'unread',
      label: 'Belum dibaca',
      count: effectiveUnreadCount,
    },
  ];

  function handleMarkRead(id: string): void {
    void markRead(id).then((ok) => {
      if (!ok) {
        toast.error('Gagal menandai notifikasi sebagai sudah dibaca.');
      }
    });
  }

  function handleOpenItem(item: NotificationItem): void {
    if (!item.is_read) {
      handleMarkRead(item.id);
    }
    const draftPath = resolveNotificationDraftPath(item.action_draft_id);
    if (draftPath !== null) {
      void navigate(draftPath);
    }
  }

  function handleMarkAllRead(): void {
    void markAllRead().then((ok) => {
      if (!ok) {
        toast.error('Gagal menandai semua notifikasi sebagai sudah dibaca.');
      }
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Notifikasi"
        description="Pantau hasil eksekusi draf persetujuan dan pembaruan operasional workspace aktif."
        trailing={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disableMarkAll}
            onClick={handleMarkAllRead}
            className="min-h-11 cursor-pointer disabled:cursor-not-allowed sm:min-h-9"
          >
            <CheckCheckIcon data-icon="inline-start" />
            Tandai semua dibaca
          </Button>
        }
      />

      <DataTabs value={filter} onValueChange={setFilter} tabs={tabs}>
        {feed.status === 'loading' ? (
          <div className="flex flex-col gap-3" aria-label="Memuat daftar notifikasi">
            {SKELETON_ITEMS.map((index) => (
              <div
                key={index}
                className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4"
              >
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-24" />
              </div>
            ))}
          </div>
        ) : feed.status === 'error' ? (
          <Alert variant="destructive">
            <AlertTitle>Gagal memuat notifikasi</AlertTitle>
            <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>{feed.errorMessage ?? 'Terjadi kesalahan saat memuat notifikasi.'}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={feed.retry}
                className="min-h-10 shrink-0 cursor-pointer sm:min-h-8"
              >
                <RefreshCwIcon data-icon="inline-start" />
                Coba lagi
              </Button>
            </AlertDescription>
          </Alert>
        ) : outOfRange ? (
          <Empty className="border border-dashed border-border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <BellIcon />
              </EmptyMedia>
              <EmptyTitle>Halaman tidak ditemukan</EmptyTitle>
              <EmptyDescription>
                Nomor halaman melebihi jumlah notifikasi yang tersedia saat ini.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPage(1)}
                className="min-h-11 cursor-pointer sm:min-h-9"
              >
                Kembali ke halaman 1
              </Button>
            </EmptyContent>
          </Empty>
        ) : feed.items.length === 0 ? (
          <Empty className="border border-dashed border-border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <BellIcon />
              </EmptyMedia>
              <EmptyTitle>
                {filter === 'unread'
                  ? 'Semua notifikasi sudah dibaca'
                  : 'Belum ada notifikasi'}
              </EmptyTitle>
              <EmptyDescription>
                {filter === 'unread'
                  ? 'Tidak ada notifikasi belum dibaca di workspace ini.'
                  : 'Notifikasi muncul setelah draf persetujuan selesai dijalankan atau gagal diproses.'}
              </EmptyDescription>
            </EmptyHeader>
            {filter === 'unread' ? (
              <EmptyContent>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setFilter('all')}
                  className="min-h-11 cursor-pointer sm:min-h-9"
                >
                  Lihat semua notifikasi
                </Button>
              </EmptyContent>
            ) : null}
          </Empty>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-3">
              {feed.items.map((item) => (
                <NotificationItemCard
                  key={item.id}
                  item={item}
                  isMarking={markingId === item.id}
                  onOpen={handleOpenItem}
                  onMarkRead={handleMarkRead}
                />
              ))}
            </div>
            <NotificationPagination
              total={total}
              page={page}
              limit={limit}
              isBusy={feed.isRefreshing}
              onPageChange={setPage}
              onLimitChange={setLimit}
            />
          </div>
        )}
      </DataTabs>
    </div>
  );
}
