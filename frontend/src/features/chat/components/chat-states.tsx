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

export function ChatHistorySkeleton() {
  return (
    <div className="flex flex-col gap-3 px-2 py-2" aria-busy="true" aria-label="Memuat riwayat">
      <Skeleton className="h-3.5 w-16" />
      <Skeleton className="h-10 w-full rounded-lg" />
      <Skeleton className="h-10 w-full rounded-lg" />
      <Skeleton className="h-3.5 w-20" />
      <Skeleton className="h-10 w-full rounded-lg" />
      <Skeleton className="h-10 w-full rounded-lg" />
    </div>
  );
}

export function ChatThreadSkeleton() {
  return (
    <div
      className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6"
      aria-busy="true"
      aria-label="Memuat percakapan"
    >
      <div className="flex justify-end">
        <Skeleton className="h-12 w-2/3 rounded-xl" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-10 w-1/2 rounded-xl" />
      </div>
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
