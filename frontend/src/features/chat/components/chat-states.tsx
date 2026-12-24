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
import { Spinner } from '@/components/ui/spinner';

export function ChatLoadingSpinner({
  label = 'Memuat percakapan',
}: {
  readonly label?: string;
}) {
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <Spinner
        aria-label={label}
        className="size-6 text-black dark:text-white"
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
