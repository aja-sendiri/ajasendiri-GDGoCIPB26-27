import { AlertCircleIcon, MessageSquareIcon, RefreshCwIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';

const HISTORY_SKELETON_GROUPS = [
  ['w-4/5', 'w-3/5', 'w-5/6'],
  ['w-3/4', 'w-2/3'],
] as const;

export function ChatHistorySkeleton({
  compact = false,
}: {
  readonly compact?: boolean;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Memuat riwayat percakapan"
      className="flex flex-col gap-4"
    >
      {HISTORY_SKELETON_GROUPS.map((widths, groupIndex) => (
        <div key={groupIndex} className="flex flex-col gap-1.5">
          <Skeleton className="mx-1.5 my-0.5 h-3 w-16 rounded-sm motion-reduce:animate-none" />
          <div className="flex flex-col gap-1">
            {widths.map((widthClass, itemIndex) => (
              <div
                key={itemIndex}
                className={
                  compact
                    ? 'flex min-h-11 items-center rounded-sm px-3 py-2'
                    : 'flex min-h-8 items-center rounded-sm px-2.5 py-1.5'
                }
              >
                <Skeleton className={`h-3.5 ${widthClass} rounded-sm motion-reduce:animate-none`} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ChatLoadingSpinner({
  label = 'Memuat percakapan',
}: {
  readonly label?: string;
}) {
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <Spinner
        aria-label={label}
        className="size-6 text-foreground"
      />
    </div>
  );
}

interface ChatErrorAlertProps {
  readonly title: string;
  readonly message: string;
  readonly onRetry?: () => void;
}

export function ChatErrorAlert({ title, message, onRetry }: ChatErrorAlertProps) {
  return (
    <Alert variant="destructive" className="w-full">
      <AlertCircleIcon className="size-4" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
        <span>{message}</span>
        {onRetry !== undefined ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetry}
            className="min-h-11 gap-1.5 border-destructive/30 text-foreground hover:bg-destructive/10 md:min-h-8"
          >
            <RefreshCwIcon className="size-3.5" />
            Coba lagi
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}

interface ChatHistoryEmptyProps {
  readonly isFiltered: boolean;
}

export function ChatHistoryEmpty({ isFiltered }: ChatHistoryEmptyProps) {
  return (
    <Empty className="border-none px-2 py-8">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <MessageSquareIcon className="size-4 text-muted-foreground" />
        </EmptyMedia>
        <EmptyTitle className="text-sm">
          {isFiltered ? 'Percakapan tidak ditemukan' : 'Belum ada riwayat'}
        </EmptyTitle>
        <EmptyDescription className="text-xs">
          {isFiltered
            ? 'Ubah kata kunci pencarian Anda untuk melihat percakapan lain.'
            : 'Kirim pesan pertama untuk memulai percakapan dengan asisten.'}
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
