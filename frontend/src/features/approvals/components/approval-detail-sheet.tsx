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
import type { ApprovalDecision } from '../hooks/useApprovals';
import type { ActionDraft, ApprovalStatus } from '../types/schema';
import { formatTimestampId, resolveDraftRiskLevel } from '../utils/approval-formatters';
import { ConfidenceMeter, RiskLevelBadge } from './approval-meta-badges';
import { ApprovalPayloadPreview } from './approval-payload-preview';

export interface ApprovalDetailSheetProps {
  readonly open: boolean;
  readonly draft: ActionDraft | null;
  readonly isLoading: boolean;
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
  errorMessage,
  onOpenChange,
  onRequestDecision,
  onRetryDraft,
  isRetrying,
}: ApprovalDetailSheetProps) {
  const isPending = draft?.status === 'pending_review';
  const isFailed = draft?.status === 'failed';
  const isExecuting = draft?.status === 'executing';

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-lg">
        <SheetHeader className="border-b border-border pr-12">
          {draft !== null ? (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">{draft.action_label}</Badge>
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
              <ConfidenceMeter score={draft.confidence_score} />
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
                <Alert>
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
                <h3 className="text-sm font-medium text-foreground">Riwayat Waktu</h3>
                <DetailGrid>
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

              <section className="flex flex-col gap-2">
                <h3 className="text-sm font-medium text-foreground">Tautan &amp; Jejak Audit</h3>
                <DetailGrid>
                  <DetailItem
                    label="ID Kontak"
                    value={draft.contact_id ?? 'Tidak ditautkan'}
                    mono={draft.contact_id !== null && draft.contact_id !== undefined}
                  />
                  <DetailItem
                    label="ID Berkas Konteks"
                    value={draft.context_file_id ?? 'Tidak ditautkan'}
                    mono={draft.context_file_id !== null && draft.context_file_id !== undefined}
                  />
                  <DetailItem
                    label="ID Run Agen"
                    value={draft.agent_run_id ?? 'Tidak ditautkan'}
                    mono={draft.agent_run_id !== null && draft.agent_run_id !== undefined}
                    fullWidth
                  />
                </DetailGrid>
                <p className="text-xs text-muted-foreground">
                  Ringkasan kontak, tautan unduhan berkas bertanda tangan, dan log audit lengkap
                  akan dimuat pada pembaruan berikutnya.
                </p>
              </section>
            </div>
          )}
        </div>

        {(isPending || isFailed) && draft !== null && (
          <SheetFooter className="border-t border-border sm:flex-row sm:justify-end">
            {isPending && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onRequestDecision(draft, 'reject')}
                  className="min-h-11 w-full cursor-pointer sm:min-h-9 sm:w-auto"
                >
                  <XIcon data-icon="inline-start" />
                  Tolak
                </Button>
                <Button
                  type="button"
                  variant="default"
                  onClick={() => onRequestDecision(draft, 'approve')}
                  className="min-h-11 w-full cursor-pointer sm:min-h-9 sm:w-auto"
                >
                  <CheckIcon data-icon="inline-start" />
                  Setujui &amp; Jalankan
                </Button>
              </>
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
