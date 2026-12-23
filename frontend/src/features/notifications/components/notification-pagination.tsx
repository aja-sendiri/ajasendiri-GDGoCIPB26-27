import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  NOTIFICATION_PAGE_LIMITS,
  computeNotificationsRange,
  computeNotificationsReachableTotalPages,
  computeNotificationsTotalPages,
  type NotificationsUrlLimit,
} from '@/features/notifications/hooks/notifications-url-state';

export interface NotificationPaginationProps {
  readonly total: number;
  readonly page: number;
  readonly limit: NotificationsUrlLimit;
  readonly isBusy?: boolean;
  readonly onPageChange: (nextPage: number) => void;
  readonly onLimitChange: (nextLimit: NotificationsUrlLimit) => void;
}

const NUMBER_FORMATTER = new Intl.NumberFormat('id-ID');

export function NotificationPagination({
  total,
  page,
  limit,
  isBusy = false,
  onPageChange,
  onLimitChange,
}: NotificationPaginationProps) {
  if (total <= 0) {
    return null;
  }

  const range = computeNotificationsRange(total, page, limit);
  if (range === null) {
    return null;
  }

  const totalPages = computeNotificationsTotalPages(total, limit);
  const maxReachablePage = computeNotificationsReachableTotalPages(total, limit);
  const canGoPrevious = page > 1 && !isBusy;
  const canGoNext = page < maxReachablePage && !isBusy;

  function handleLimitChange(rawValue: string): void {
    const parsed = Number.parseInt(rawValue, 10);
    const matched = NOTIFICATION_PAGE_LIMITS.find((item) => item === parsed);
    if (matched !== undefined) {
      onLimitChange(matched);
    }
  }

  return (
    <nav
      aria-label="Navigasi halaman notifikasi"
      className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm text-card-foreground lg:flex-row lg:items-center lg:justify-between"
    >
      <p className="text-muted-foreground tabular-nums">
        Menampilkan{' '}
        <span className="font-medium whitespace-nowrap text-foreground">
          {NUMBER_FORMATTER.format(range.start)}-{NUMBER_FORMATTER.format(range.end)}
        </span>{' '}
        dari{' '}
        <span className="font-medium whitespace-nowrap text-foreground">
          {NUMBER_FORMATTER.format(total)}
        </span>{' '}
        notifikasi
      </p>

      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <Select value={String(limit)} onValueChange={handleLimitChange} disabled={isBusy}>
          <SelectTrigger
            aria-label="Jumlah notifikasi per halaman"
            className="min-h-11 min-w-0 flex-1 bg-background data-[size=default]:h-11 sm:min-h-9 sm:w-44 sm:flex-none sm:data-[size=default]:h-9"
          >
            <SelectValue>{limit} per halaman</SelectValue>
          </SelectTrigger>
          <SelectContent position="popper" align="end">
            {NOTIFICATION_PAGE_LIMITS.map((option) => (
              <SelectItem
                key={option}
                value={String(option)}
                className="min-h-10 sm:min-h-8"
              >
                {option} per halaman
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums sm:text-sm">
          Halaman{' '}
          <span className="font-medium text-foreground">{NUMBER_FORMATTER.format(page)}</span>{' '}
          dari{' '}
          <span className="font-medium text-foreground">
            {NUMBER_FORMATTER.format(totalPages)}
          </span>
        </span>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!canGoPrevious}
            onClick={() => onPageChange(page - 1)}
            aria-label="Halaman sebelumnya"
            className="min-h-11 flex-1 cursor-pointer disabled:cursor-not-allowed sm:min-h-9 sm:flex-none"
          >
            <ChevronLeftIcon data-icon="inline-start" />
            Sebelumnya
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!canGoNext}
            onClick={() => onPageChange(page + 1)}
            aria-label="Halaman berikutnya"
            className="min-h-11 flex-1 cursor-pointer disabled:cursor-not-allowed sm:min-h-9 sm:flex-none"
          >
            Berikutnya
            <ChevronRightIcon data-icon="inline-end" />
          </Button>
        </div>
      </div>
    </nav>
  );
}
