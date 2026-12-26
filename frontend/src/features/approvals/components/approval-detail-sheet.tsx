import {
  AlertCircleIcon,
  CheckIcon,
  Loader2Icon,
  RotateCcwIcon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react';
import { DetailGrid, DetailItem } from '@/components/custom/detail-item';
import { StatusBadge, type SemanticStatus } from '@/components/custom/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { useIsMobile } from '@/hooks/use-mobile';
import type { ApprovalDecision } from '@/features/approvals/hooks/useApprovals';
import type { ActionDraft, ActionDraftDetail, ApprovalStatus } from '@/features/approvals/types/schema';
import {
  formatTimestampId,
  resolveCanonicalActionLabel,
  resolveDraftRiskLevel,
} from '@/features/approvals/utils/approval-formatters';
import { ApprovalDetailContext } from './approval-detail-context';
import { RiskLevelBadge } from './approval-meta-badges';
import { ApprovalPayloadPreview } from './approval-payload-preview';

export interface ApprovalDetailSheetProps {
  readonly open: boolean;
  readonly draft: ActionDraftDetail | null;
  readonly isLoading: boolean;
  readonly isRelationsLoading?: boolean;
  readonly errorMessage: string | null;
  readonly onOpenChange: (open: boolean) => void;
  readonly onRequestDecision: (draft: ActionDraft, decision: ApprovalDecision) => void;
  readonly onRetryDraft: (draft: ActionDraft) => void;
  readonly isRetrying: boolean;
}

const STATUS_TO_SEMANTIC: Record<ApprovalStatus, SemanticStatus> = {
  pending_review: 'pending',
  approved: 'approved',
  executing: 'executing',
  rejected: 'rejected',
  executed: 'completed',
  failed: 'failed',
};

export function ApprovalDetailSheet({
  open,
  draft,
  isLoading,
  isRelationsLoading = false,
  errorMessage,
  onOpenChange,
  onRequestDecision,
  onRetryDraft,
  isRetrying,
}: ApprovalDetailSheetProps) {
  const isMobile = useIsMobile();
  const isPending = draft?.status === 'pending_review';
  const isFailed = draft?.status === 'failed';
  const isExecuting = draft?.status === 'executing';

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={isMobile ? 'bottom' : 'right'}
        className={
          isMobile
            ? 'max-h-[90dvh] w-full gap-0 overflow-hidden rounded-t-2xl border-t p-0'
            : 'w-full gap-0 p-0 sm:max-w-lg'
        }
      >
        {isMobile && (
          <div
            aria-hidden="true"
            className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-muted"
          />
        )}
        <SheetHeader className="border-b border-border pr-12">
          {draft !== null ? (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">
                  {resolveCanonicalActionLabel(draft.action_type)}
                </Badge>
                <StatusBadge
                  status={STATUS_TO_SEMANTIC[draft.status]}
                  {...(isExecuting
                    ? {
                        label: 'Sedang dieksekusi',
                        icon: Loader2Icon,
                        iconClassName: 'animate-spin',
                      }
                    : {})}
                />
                <RiskLevelBadge riskLevel={resolveDraftRiskLevel(draft)} />
              </div>
              <SheetTitle>{draft.title}</SheetTitle>
              <SheetDescription>
                {draft.summary ?? 'Tinjau rincian sebelum mengambil keputusan.'}
              </SheetDescription>
            </div>
          ) : (
            <>
              <SheetTitle>Detail Persetujuan</SheetTitle>
              <SheetDescription>
                {isLoading
                  ? 'Memuat rincian usulan aksi.'
                  : 'Rincian draf tidak dapat ditampilkan.'}
              </SheetDescription>
            </>
          )}
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-4">
          {isLoading && (
            <div className="flex flex-col gap-3" role="status" aria-live="polite">
              <span className="sr-only">Memuat detail persetujuan</span>
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          )}

          {!isLoading && errorMessage !== null && (
            <Alert variant="destructive">
              <AlertCircleIcon />
              <AlertTitle>Gagal memuat detail</AlertTitle>
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}

          {!isLoading && errorMessage === null && draft !== null && (
            <div className="flex flex-col gap-5">
              {draft.duplicate_warning !== null && (
                <Alert variant="warning">
                  <TriangleAlertIcon />
                  <AlertTitle>Potensi duplikat</AlertTitle>
                  <AlertDescription>{draft.duplicate_warning}</AlertDescription>
                </Alert>
              )}

              {draft.status === 'failed' &&
                draft.execution_error !== undefined &&
                draft.execution_error !== null && (
                  <Alert variant="destructive">
                    <AlertCircleIcon />
                    <AlertTitle>Eksekusi gagal</AlertTitle>
                    <AlertDescription>{draft.execution_error}</AlertDescription>
                  </Alert>
                )}

              {draft.status === 'rejected' &&
                draft.rejection_reason !== undefined &&
                draft.rejection_reason !== null && (
                  <Alert>
                    <AlertTitle>Alasan penolakan</AlertTitle>
                    <AlertDescription>{draft.rejection_reason}</AlertDescription>
                  </Alert>
                )}

              <section className="flex flex-col gap-2">
                <h3 className="text-sm font-medium text-foreground">Rincian Aksi</h3>
                <ApprovalPayloadPreview draft={draft} />
              </section>

              <Separator />

              <section className="flex flex-col gap-2">
                <h3 className="text-sm font-medium text-foreground">Riwayat Waktu &amp; Info</h3>
                <DetailGrid>
                  <DetailItem label="Kode Aksi" value={draft.action_type} mono />
                  <DetailItem label="Dibuat" value={formatTimestampId(draft.created_at)} />
                  <DetailItem label="Ditinjau" value={formatTimestampId(draft.reviewed_at)} />
                  <DetailItem label="Dieksekusi" value={formatTimestampId(draft.executed_at)} />
                  {(draft.retry_count ?? 0) > 0 && (
                    <DetailItem
                      label="Jumlah Percobaan Ulang"
                      value={String(draft.retry_count)}
                      mono
                    />
                  )}
                </DetailGrid>
              </section>

              <Separator />

              <ApprovalDetailContext draft={draft} isDetailLoading={isRelationsLoading} />
            </div>
          )}
        </div>

        {(isPending || isFailed) && draft !== null && (
          <SheetFooter
            className={
              isMobile
                ? 'border-t border-border bg-background pb-[max(1rem,env(safe-area-inset-bottom))]'
                : 'border-t border-border sm:flex-row sm:justify-end'
            }
          >
            {isPending && (
              <div className={isMobile ? 'grid grid-cols-2 gap-2' : 'flex items-center gap-2'}>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onRequestDecision(draft, 'reject')}
                  className="min-h-11 cursor-pointer sm:min-h-9"
                >
                  <XIcon data-icon="inline-start" />
                  Tolak
                </Button>
                <Button
                  type="button"
                  variant="default"
                  onClick={() => onRequestDecision(draft, 'approve')}
                  className="min-h-11 cursor-pointer sm:min-h-9"
                >
                  <CheckIcon data-icon="inline-start" />
                  {isMobile ? 'Setujui' : 'Setujui & Jalankan'}
                </Button>
              </div>
            )}
            {isFailed && (
              <Button
                type="button"
                variant="outline"
                disabled={isRetrying}
                onClick={() => onRetryDraft(draft)}
                className="min-h-11 w-full cursor-pointer sm:min-h-9 sm:w-auto"
              >
                {isRetrying ? (
                  <Loader2Icon data-icon="inline-start" className="animate-spin" />
                ) : (
                  <RotateCcwIcon data-icon="inline-start" />
                )}
                {isRetrying ? 'Menjadwalkan ulang' : 'Coba Lagi'}
              </Button>
            )}
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
