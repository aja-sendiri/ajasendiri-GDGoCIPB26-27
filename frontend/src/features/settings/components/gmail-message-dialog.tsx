import { PaperclipIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import type { GmailMessageDetail } from '@/features/settings/types/schema';
import {
  formatAttachmentSize,
  formatGmailTimestamp,
  getExtractionStatusLabel,
  getExtractionStatusVariant,
} from './gmail-format';

export interface GmailMessageDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly detail: GmailMessageDetail | null;
  readonly loading: boolean;
  readonly error: string | null;
}

export function GmailMessageDialog({
  open,
  onOpenChange,
  detail,
  loading,
  error,
}: GmailMessageDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] max-w-2xl flex-col gap-4 overflow-hidden">
        <DialogHeader className="pr-8">
          <DialogTitle className="break-words leading-snug">
            {detail !== null ? detail.subject || '(Tanpa subjek)' : 'Detail Email'}
          </DialogTitle>
          <DialogDescription asChild>
            <div className="flex flex-col gap-1 text-xs text-muted-foreground">
              {detail !== null ? (
                <>
                  <span className="break-words">
                    Dari: <span className="font-medium text-foreground">{detail.sender || '-'}</span>
                  </span>
                  <span className="tabular-nums">{formatGmailTimestamp(detail.received_at)}</span>
                </>
              ) : (
                <span>Memuat informasi email tersinkron.</span>
              )}
            </div>
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
          {error !== null ? (
            <Alert variant="destructive">
              <AlertTitle>Gagal memuat detail email</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : loading || detail === null ? (
            <div aria-busy="true" className="flex flex-col gap-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : (
            <>
              <div className="rounded-lg border border-border bg-muted/30 p-3.5 text-sm leading-relaxed whitespace-pre-wrap break-words text-foreground">
                {detail.body_text !== '' ? detail.body_text : detail.snippet || '(Isi email kosong)'}
              </div>

              {detail.attachments.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <PaperclipIcon className="size-3.5" aria-hidden="true" />
                    <span className="tabular-nums">Lampiran ({detail.attachments.length})</span>
                  </div>
                  <ul className="flex flex-col gap-2">
                    {detail.attachments.map((att) => (
                      <li
                        key={att.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm"
                      >
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <span className="truncate font-medium text-foreground">
                            {att.file_name}
                          </span>
                          <span className="text-xs tabular-nums text-muted-foreground">
                            {att.mime_type} · {formatAttachmentSize(att.file_size)}
                          </span>
                        </div>
                        <Badge variant={getExtractionStatusVariant(att.extraction_status)}>
                          {getExtractionStatusLabel(att.extraction_status)}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
