import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { BellIcon, CheckCheckIcon, RefreshCwIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import type { UseNotificationsResult } from '@/features/notifications/hooks/useNotifications';
import type { NotificationItem } from '@/features/notifications/types/schema';
import {
  buildNotificationBellAriaLabel,
  formatNotificationRelativeTime,
  formatUnreadBadge,
  resolveNotificationDraftPath,
} from '@/features/notifications/utils/notification-formatters';

export interface NotificationBellPopoverProps {
  readonly notifications: UseNotificationsResult;
}

const SKELETON_ROWS = [0, 1, 2] as const;

export function NotificationBellPopover({ notifications }: NotificationBellPopoverProps) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const {
    items,
    unreadCount,
    status,
    errorMessage,
    isMarkingAll,
    refresh,
    markRead,
    markAllRead,
  } = notifications;
  const badgeText = formatUnreadBadge(unreadCount);
  const ariaLabel = buildNotificationBellAriaLabel(unreadCount);
  const disableMarkAll = unreadCount === 0 || isMarkingAll || status === 'loading';

  function handleItemClick(item: NotificationItem): void {
    setOpen(false);
    if (!item.is_read) {
      void markRead(item.id).then((ok) => {
        if (!ok) {
          toast.error('Gagal menandai notifikasi sebagai sudah dibaca.');
        }
      });
    }
    const draftPath = resolveNotificationDraftPath(item.action_draft_id);
    if (draftPath !== null) {
      void navigate(draftPath);
    }
  }

  function handleMarkAllClick(): void {
    void markAllRead().then((ok) => {
      if (!ok) {
        toast.error('Gagal menandai semua notifikasi sebagai sudah dibaca.');
      }
    });
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={ariaLabel}
          className="relative size-10 cursor-pointer rounded-full hover:bg-primary/15 hover:text-primary aria-expanded:bg-primary/15 aria-expanded:text-primary sm:size-8 dark:hover:bg-primary/20 dark:hover:text-primary dark:aria-expanded:bg-primary/20 dark:aria-expanded:text-primary"
        >
          <BellIcon />
          {badgeText !== null ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 right-0 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-terracotta px-1 text-[10px] font-semibold leading-none text-terracotta-foreground tabular-nums ring-2 ring-card sm:-top-1 sm:-right-1"
            >
              {badgeText}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        collisionPadding={16}
        className="flex max-h-[min(24rem,65vh)] w-[calc(100vw-2rem)] max-w-(--radix-popover-content-available-width) flex-col gap-0 overflow-hidden p-0 sm:w-80"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="truncate text-sm font-semibold text-foreground">Notifikasi</h2>
            {unreadCount > 0 ? (
              <span className="shrink-0 rounded-full bg-terracotta-soft px-2 py-0.5 text-[11px] font-medium text-terracotta-soft-foreground tabular-nums">
                {unreadCount} baru
              </span>
            ) : null}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disableMarkAll}
            onClick={handleMarkAllClick}
            className="h-7 shrink-0 cursor-pointer px-2 text-xs disabled:cursor-not-allowed"
          >
            <CheckCheckIcon data-icon="inline-start" />
            Tandai semua dibaca
          </Button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {status === 'loading' ? (
            <div className="flex flex-col divide-y divide-border" aria-label="Memuat notifikasi">
              {SKELETON_ROWS.map((row) => (
                <div key={row} className="flex flex-col gap-1.5 px-3 py-2.5">
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-2.5 w-16" />
                </div>
              ))}
            </div>
          ) : status === 'error' ? (
            <div role="alert" className="flex flex-col items-center gap-2.5 px-3 py-5 text-center">
              <p className="text-xs text-muted-foreground">
                {errorMessage ?? 'Gagal memuat notifikasi. Silakan coba lagi.'}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={refresh}
                className="min-h-10 cursor-pointer sm:min-h-8"
              >
                <RefreshCwIcon data-icon="inline-start" />
                Coba lagi
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-1 px-3 py-5 text-center">
              <BellIcon className="mb-1 size-5 text-muted-foreground/70" aria-hidden="true" />
              <p className="text-xs font-medium text-foreground">Belum ada notifikasi</p>
              <p className="text-[11px] text-muted-foreground">
                Notifikasi muncul setelah draf persetujuan selesai dijalankan.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border" aria-label="Daftar notifikasi terbaru">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className="flex min-h-11 w-full cursor-pointer items-start gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
                  >
                    <span
                      aria-hidden="true"
                      className={
                        item.is_read
                          ? 'mt-1.5 size-2 shrink-0 rounded-full bg-transparent'
                          : 'mt-1.5 size-2 shrink-0 rounded-full bg-terracotta'
                      }
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span
                        className={
                          item.is_read
                            ? 'truncate text-xs font-medium text-foreground/85'
                            : 'truncate text-xs font-semibold text-foreground'
                        }
                      >
                        {item.title}
                      </span>
                      <span className="line-clamp-2 text-[11px] text-muted-foreground">
                        {item.body}
                      </span>
                      <span className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                        {formatNotificationRelativeTime(item.created_at)}
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-border p-1.5">
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="min-h-10 w-full cursor-pointer justify-center text-xs font-medium sm:min-h-7"
          >
            <Link to="/notifications" onClick={() => setOpen(false)}>
              Lihat semua notifikasi
            </Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
