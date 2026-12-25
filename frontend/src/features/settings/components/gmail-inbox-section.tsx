import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PaperclipIcon,
  RefreshCwIcon,
  SearchIcon,
  XIcon,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  GMAIL_INBOX_PAGE_SIZE,
  type UseGmailMessagesResult,
} from '@/features/settings/hooks/useGmailMessages';
import { formatGmailTimestamp } from './gmail-format';
import { GmailMessageDialog } from './gmail-message-dialog';

export interface GmailInboxSectionProps {
  readonly messages: UseGmailMessagesResult;
}

export function GmailInboxSection({ messages }: GmailInboxSectionProps) {
  const {
    items,
    total,
    offset,
    loading,
    error,
    search,
    hasAttachmentsOnly,
    selectedId,
    detail,
    detailLoading,
    detailError,
    setSearch,
    setHasAttachmentsOnly,
    setOffset,
    refresh,
    openMessage,
    closeMessage,
  } = messages;

  const canPrev = offset > 0;
  const canNext = offset + GMAIL_INBOX_PAGE_SIZE < total;
  const rangeStart = total === 0 ? 0 : offset + 1;
  const rangeEnd = Math.min(offset + items.length, total);

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-0.5">
          <h3 className="text-sm font-medium text-foreground">Kotak Masuk Tersinkron</h3>
          <p className="text-xs text-muted-foreground tabular-nums">
            {total === 0 ? 'Belum ada pesan tersinkron.' : `${total} pesan tersimpan`}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={refresh}
          disabled={loading}
          className="min-h-11 sm:min-h-8"
        >
          <RefreshCwIcon className="size-3.5" />
          <span>Segarkan</span>
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari pengirim atau subjek email..."
            aria-label="Cari kotak masuk Gmail"
            className="min-h-11 cursor-text pr-11 pl-9 sm:min-h-9 sm:pr-9"
          />
          {search !== '' ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setSearch('')}
              aria-label="Bersihkan pencarian email"
              className="absolute top-1/2 right-0 size-11 -translate-y-1/2 cursor-pointer sm:right-1 sm:size-7"
            >
              <XIcon className="size-4" />
            </Button>
          ) : null}
        </div>

        <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 text-sm text-foreground sm:min-h-9">
          <Switch
            checked={hasAttachmentsOnly}
            onCheckedChange={setHasAttachmentsOnly}
            aria-label="Tampilkan email dengan lampiran saja"
          />
          <span>Ada lampiran</span>
        </label>
      </div>

      {error !== null ? (
        <Alert variant="destructive">
          <AlertTitle>Gagal memuat kotak masuk</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : loading ? (
        <div aria-busy="true" className="flex flex-col gap-2">
          <Skeleton className="h-14 w-full rounded-md" />
          <Skeleton className="h-14 w-full rounded-md" />
          <Skeleton className="h-14 w-full rounded-md" />
        </div>
      ) : items.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          {search.trim() !== '' || hasAttachmentsOnly
            ? 'Tidak ada email yang cocok dengan filter.'
            : 'Belum ada email tersinkron. Klik Sync sekarang untuk mengambil pesan terbaru.'}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border">
          {items.map((item) => (
            <li key={item.id}>
              <Button
                type="button"
                variant="ghost"
                onClick={() => openMessage(item.id)}
                className="flex h-auto min-h-14 w-full cursor-pointer flex-col items-stretch justify-start gap-1 rounded-none px-3 py-2.5 text-left font-normal whitespace-normal transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
              >
                <div className="flex w-full min-w-0 items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-foreground">
                    {item.subject || '(Tanpa subjek)'}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {formatGmailTimestamp(item.received_at)}
                  </span>
                </div>
                <div className="flex w-full min-w-0 items-center justify-between gap-2">
                  <span className="truncate text-xs text-muted-foreground">
                    {item.sender || '-'}
                  </span>
                  {item.has_attachments ? (
                    <Badge variant="outline" className="shrink-0 gap-1">
                      <PaperclipIcon className="size-3" aria-hidden="true" />
                      <span>Lampiran</span>
                    </Badge>
                  ) : null}
                </div>
                {item.snippet !== '' ? (
                  <p className="line-clamp-1 text-xs text-muted-foreground">{item.snippet}</p>
                ) : null}
              </Button>
            </li>
          ))}
        </ul>
      )}

      {total > GMAIL_INBOX_PAGE_SIZE ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="tabular-nums">
            Menampilkan {rangeStart}-{rangeEnd} dari {total}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!canPrev || loading}
              onClick={() => setOffset(Math.max(0, offset - GMAIL_INBOX_PAGE_SIZE))}
              className="min-h-11 sm:min-h-8"
            >
              <ChevronLeftIcon className="size-4" />
              <span>Sebelumnya</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!canNext || loading}
              onClick={() => setOffset(offset + GMAIL_INBOX_PAGE_SIZE)}
              className="min-h-11 sm:min-h-8"
            >
              <span>Berikutnya</span>
              <ChevronRightIcon className="size-4" />
            </Button>
          </div>
        </div>
      ) : null}

      <GmailMessageDialog
        open={selectedId !== null}
        onOpenChange={(open) => {
          if (!open) closeMessage();
        }}
        detail={detail}
        loading={detailLoading}
        error={detailError}
      />
    </div>
  );
}
