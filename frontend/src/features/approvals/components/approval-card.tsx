import {
  AlertCircleIcon,
  CheckIcon,
  EyeIcon,
  Loader2Icon,
  RotateCcwIcon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react';
import { DetailGrid, DetailItem } from '@/components/custom/detail-item';
import { StatusBadge } from '@/components/custom/status-badge';
import type { SemanticStatus } from '@/components/custom/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import type { ApprovalDecision } from '../hooks/useApprovals';
import type { ActionDraft, ApprovalStatus } from '../types/schema';
import { formatTimestampId, resolveDraftRiskLevel } from '../utils/approval-formatters';
import { ConfidenceMeter, RiskLevelBadge } from './approval-meta-badges';

export interface ApprovalCardProps {
  readonly draft: ActionDraft;
  readonly onRequestDecision: (draft: ActionDraft, decision: ApprovalDecision) => void;
  readonly onSelectDraft?: ((draft: ActionDraft) => void) | undefined;
  readonly onRetryDraft?: ((draft: ActionDraft) => void) | undefined;
  readonly isRetrying?: boolean | undefined;
}

const STATUS_TO_SEMANTIC: Record<ApprovalStatus, SemanticStatus> = {
  pending_review: 'pending',
  approved: 'approved',
  executing: 'executing',
  rejected: 'rejected',
  executed: 'completed',
  failed: 'failed',
};

export function ApprovalCard({
  draft,
  onRequestDecision,
  onSelectDraft,
  onRetryDraft,
  isRetrying = false,
}: ApprovalCardProps) {
  const isPending = draft.status === 'pending_review';
  const isExecuting = draft.status === 'executing';
  const isFailed = draft.status === 'failed';
  const executionError =
    draft.status === 'failed' && draft.execution_error !== undefined && draft.execution_error !== null
      ? draft.execution_error
      : null;
  const rejectionReason =
    draft.status === 'rejected' &&
    draft.rejection_reason !== undefined &&
    draft.rejection_reason !== null
      ? draft.rejection_reason
      : null;
  const hasBodyContent =
    draft.duplicate_warning !== null ||
    executionError !== null ||
    rejectionReason !== null ||
    draft.details.length > 0;

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2">
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{draft.action_label}</Badge>
            <RiskLevelBadge riskLevel={resolveDraftRiskLevel(draft)} />
          </div>
          <ConfidenceMeter score={draft.confidence_score} />
        </div>
        <CardTitle className="text-base font-medium text-foreground">{draft.title}</CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {draft.summary !== null && <span>{draft.summary}</span>}
          <span className="text-xs text-muted-foreground tabular-nums">
            {formatTimestampId(draft.created_at)}
          </span>
        </CardDescription>
      </CardHeader>

      {hasBodyContent && (
        <CardContent className="flex flex-col gap-4">
          {draft.duplicate_warning !== null && (
            <Alert variant="warning">
              <TriangleAlertIcon />
              <AlertTitle>Potensi duplikat</AlertTitle>
              <AlertDescription>{draft.duplicate_warning}</AlertDescription>
            </Alert>
          )}
          {executionError !== null && (
            <Alert variant="destructive">
              <AlertCircleIcon />
              <AlertTitle>Eksekusi gagal</AlertTitle>
              <AlertDescription>{executionError}</AlertDescription>
            </Alert>
          )}
          {rejectionReason !== null && (
            <Alert>
              <AlertTitle>Alasan penolakan</AlertTitle>
              <AlertDescription>{rejectionReason}</AlertDescription>
            </Alert>
          )}
          {draft.details.length > 0 && (
            <DetailGrid>
              {draft.details.map((detail) => (
                <DetailItem
                  key={`${draft.id}-${detail.label}`}
                  label={detail.label}
                  value={detail.value}
                  mono={detail.mono ?? false}
                  fullWidth={detail.fullWidth ?? false}
                />
              ))}
            </DetailGrid>
          )}
        </CardContent>
      )}

      <CardFooter className="flex-wrap justify-between gap-3">
        {isPending ? (
          <>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              {onSelectDraft !== undefined && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => onSelectDraft(draft)}
                  className="min-h-11 w-full cursor-pointer sm:min-h-9 sm:w-auto"
                >
                  <EyeIcon data-icon="inline-start" />
                  Lihat Detail
                </Button>
              )}
              <span className="font-mono text-xs text-muted-foreground">{draft.action_type}</span>
            </div>
            <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row">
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
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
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
              {onSelectDraft !== undefined && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => onSelectDraft(draft)}
                  className="min-h-11 cursor-pointer sm:min-h-9"
                >
                  <EyeIcon data-icon="inline-start" />
                  Lihat Detail
                </Button>
              )}
            </div>
            <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end">
              {isFailed && onRetryDraft !== undefined && (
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
              <span className="font-mono text-xs text-muted-foreground">{draft.action_type}</span>
            </div>
          </>
        )}
      </CardFooter>
    </Card>
  );
}
