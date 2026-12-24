import { ArrowUpRightIcon, CheckIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { NotificationItem } from '@/features/notifications/types/schema';
import {
  formatNotificationRelativeTime,
  getNotificationChannelLabel,
  resolveNotificationDraftPath,
} from '@/features/notifications/utils/notification-formatters';

export interface NotificationItemCardProps {
  readonly item: NotificationItem;
  readonly isMarking?: boolean;
  readonly onOpen: (item: NotificationItem) => void;
  readonly onMarkRead: (id: string) => void;
}

export function NotificationItemCard({
  item,
  isMarking = false,
  onOpen,
  onMarkRead,
}: NotificationItemCardProps) {
  const draftPath = resolveNotificationDraftPath(item.action_draft_id);

  return (
    <article
      className={
        item.is_read
          ? 'flex flex-col gap-3 rounded-lg border border-border bg-card p-4 transition-colors sm:flex-row sm:items-start sm:justify-between'
          : 'flex flex-col gap-3 rounded-lg border border-terracotta/30 bg-card p-4 shadow-xs transition-colors sm:flex-row sm:items-start sm:justify-between'
      }
    >
      <button
        type="button"
        onClick={() => onOpen(item)}
        className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <span
          aria-hidden="true"
          className={
            item.is_read
              ? 'mt-1.5 size-2.5 shrink-0 rounded-full bg-muted'
              : 'mt-1.5 size-2.5 shrink-0 rounded-full bg-terracotta'
          }
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              className={
                item.is_read
                  ? 'text-sm font-medium text-foreground/85'
                  : 'text-sm font-semibold text-foreground'
              }
            >
              {item.title}
            </h3>
            {!item.is_read ? (
              <Badge variant="warning" className="text-[11px]">
                Belum dibaca
              </Badge>
            ) : null}
            <Badge variant="outline" className="text-[11px]">
              {getNotificationChannelLabel(item.channel)}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">{item.body}</p>
          <span className="text-xs text-muted-foreground tabular-nums">
            {formatNotificationRelativeTime(item.created_at)}
          </span>
        </div>
      </button>

      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:pl-2">
        {!item.is_read ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isMarking}
            onClick={() => onMarkRead(item.id)}
            className="min-h-11 flex-1 cursor-pointer disabled:cursor-not-allowed sm:min-h-9 sm:flex-none"
          >
            <CheckIcon data-icon="inline-start" />
            Tandai dibaca
          </Button>
        ) : null}
        {draftPath !== null ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpen(item)}
            className="min-h-11 flex-1 cursor-pointer sm:min-h-9 sm:flex-none"
          >
            Lihat draf
            <ArrowUpRightIcon data-icon="inline-end" />
          </Button>
        ) : null}
      </div>
    </article>
  );
}
