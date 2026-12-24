import { useState } from 'react';
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckIcon,
  ClipboardCheckIcon,
  XIcon,
} from 'lucide-react';
import { Link } from 'react-router';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item';
import {
  decideApproval,
  type ApprovalPermissionScope,
} from '@/features/approvals/api/decideApproval';
import { ApiError } from '@/lib/api-client';
import type { ChatDraftSummary } from '../types/schema';
import { formatActionTypeLabel } from '../utils/chat-part-mapper';

export interface ChatDraftCardProps {
  readonly draft: ChatDraftSummary;
  readonly workspaceId?: string | null;
  readonly onDecisionComplete?: () => void;
}

function getStatusBadgeLabel(status: string | null | undefined, autoApproved?: boolean): string {
  if (autoApproved && (status === 'approved' || status === 'executing' || status === 'executed')) {
    return 'Disetujui otomatis';
  }
  switch (status) {
    case 'approved':
      return 'Disetujui';
    case 'executing':
      return 'Sedang dijalankan';
    case 'executed':
      return 'Selesai dijalankan';
    case 'rejected':
      return 'Ditolak';
    case 'failed':
      return 'Gagal dijalankan';
    default:
      return 'Menunggu persetujuan';
  }
}

export function ChatDraftCard({
  draft,
  workspaceId = null,
  onDecisionComplete,
}: ChatDraftCardProps) {
  const propStatus = draft.status ?? 'pending_review';
  const [status, setStatus] = useState<string | null>(propStatus);
  const [prevPropStatus, setPrevPropStatus] = useState<string | null>(propStatus);
  if (prevPropStatus !== propStatus) {
    setPrevPropStatus(propStatus);
    setStatus(propStatus);
  }
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const title = draft.title ?? formatActionTypeLabel(draft.actionType);
  const description =
    draft.summary ?? 'Draf aksi siap ditinjau sebelum dijalankan oleh sistem.';
  const targetUrl = `/approvals?draft=${encodeURIComponent(draft.draftId)}`;
  const isPending = status === null || status === 'pending_review';

  const handleDecision = async (
    decision: 'approve' | 'reject',
    scope?: ApprovalPermissionScope,
  ) => {
    if (submitting) {
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const updated = await decideApproval(
        draft.draftId,
        decision,
        undefined,
        workspaceId,
        decision === 'reject' ? rejectReason : null,
        scope,
      );
      setStatus(updated.status);
      setShowRejectInput(false);
      setRejectReason('');
      onDecisionComplete?.();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        setErrorMessage('Sesi Anda telah berakhir. Silakan masuk kembali untuk memberi keputusan.');
      } else if (err instanceof ApiError && err.status === 409) {
        setErrorMessage('Status draf ini sudah berubah. Buka halaman Approval untuk melihat status terbaru.');
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : 'Gagal mengirim keputusan persetujuan.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Item
      variant="outline"
      className="w-full flex-col items-stretch gap-3 rounded-xl border-border bg-card p-3.5"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <ItemMedia
            variant="icon"
            className="mt-0.5 size-9 shrink-0 rounded-lg bg-accent text-accent-foreground"
          >
            <ClipboardCheckIcon className="size-4" aria-hidden="true" />
          </ItemMedia>
          <ItemContent className="min-w-0 gap-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="secondary" className="text-[11px]">
                {formatActionTypeLabel(draft.actionType)}
              </Badge>
              <Badge variant={isPending ? 'outline' : 'default'} className="text-[11px]">
                {getStatusBadgeLabel(status, draft.autoApproved)}
              </Badge>
            </div>
            <ItemTitle className="line-clamp-1 text-sm font-semibold text-foreground">
              {title}
            </ItemTitle>
            <ItemDescription className="line-clamp-2 text-xs text-muted-foreground">
              {description}
            </ItemDescription>
          </ItemContent>
        </div>

        <Button
          asChild
          variant="outline"
          size="sm"
          className="min-h-11 w-full shrink-0 justify-center gap-1.5 sm:min-h-8 sm:w-auto"
        >
          <Link to={targetUrl}>
            Buka di Approval
            <ArrowRightIcon className="size-3.5" aria-hidden="true" />
          </Link>
        </Button>
      </div>

      {draft.duplicateWarning !== null && draft.duplicateWarning !== undefined && draft.duplicateWarning !== '' ? (
        <Alert variant="destructive" className="py-2">
          <AlertTriangleIcon className="size-4" aria-hidden="true" />
          <AlertDescription className="text-xs">{draft.duplicateWarning}</AlertDescription>
        </Alert>
      ) : null}

      {errorMessage !== null ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {errorMessage}
        </p>
      ) : null}

      {isPending ? (
        <div className="flex flex-col gap-2 border-t border-border/60 pt-2.5">
          {showRejectInput ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={rejectReason}
                onChange={(event) => setRejectReason(event.target.value)}
                maxLength={500}
                placeholder="Alasan penolakan (opsional)..."
                aria-label="Alasan penolakan"
                disabled={submitting}
                className="min-h-11 flex-1 text-base sm:min-h-9 sm:text-xs"
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={submitting}
                  onClick={() => setShowRejectInput(false)}
                  className="min-h-11 flex-1 cursor-pointer sm:min-h-9 sm:flex-none"
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={submitting}
                  onClick={() => void handleDecision('reject')}
                  className="min-h-11 flex-1 cursor-pointer disabled:cursor-not-allowed sm:min-h-9 sm:flex-none"
                >
                  Konfirmasi Tolak
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={submitting}
                onClick={() => void handleDecision('approve', 'once')}
                className="min-h-11 cursor-pointer gap-1 disabled:cursor-not-allowed sm:min-h-8"
              >
                <CheckIcon className="size-3.5" aria-hidden="true" />
                Izinkan sekali
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={submitting}
                onClick={() => void handleDecision('approve', 'session')}
                className="min-h-11 cursor-pointer disabled:cursor-not-allowed sm:min-h-8"
              >
                Izinkan sesi ini
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={submitting}
                onClick={() => void handleDecision('approve', 'always')}
                className="min-h-11 cursor-pointer disabled:cursor-not-allowed sm:min-h-8"
              >
                Selalu izinkan
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={submitting}
                onClick={() => setShowRejectInput(true)}
                className="min-h-11 cursor-pointer gap-1 text-destructive hover:bg-destructive/10 hover:text-destructive disabled:cursor-not-allowed sm:min-h-8"
              >
                <XIcon className="size-3.5" aria-hidden="true" />
                Tolak
              </Button>
            </div>
          )}
        </div>
      ) : null}
    </Item>
  );
}
