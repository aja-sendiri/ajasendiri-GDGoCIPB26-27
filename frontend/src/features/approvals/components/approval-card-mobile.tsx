import type { ReactNode } from 'react';
import {
  CheckIcon,
  ChevronRightIcon,
  Loader2Icon,
  RotateCcwIcon,
  XIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { ApprovalRiskLevel } from '@/features/approvals/types/schema';
import {
  formatTimestampId,
  resolveCanonicalActionLabel,
} from '@/features/approvals/utils/approval-formatters';
import { renderApprovalStatusBadge, type ApprovalCardProps } from './approval-card-shared';

export interface ApprovalCardMobileProps extends ApprovalCardProps {
  readonly riskLevel: ApprovalRiskLevel;
  readonly formattedAmount: string | null;
  readonly notice: ReactNode;
}

export function ApprovalCardMobile({
  draft,
  riskLevel,
  formattedAmount,
  notice,
  onRequestDecision,
  onSelectDraft,
  onRetryDraft,
  isRetrying = false,
}: ApprovalCardMobileProps) {
  const isPending = draft.status === 'pending_review';
  const isFailed = draft.status === 'failed';
  const isHighRisk = riskLevel === 'high';
  const canonicalActionLabel = resolveCanonicalActionLabel(draft.action_type);

  return (
    <div className="flex flex-col md:hidden">
      <div
        className={
          onSelectDraft !== undefined
            ? 'relative flex flex-col gap-2 p-4 transition-colors hover:bg-muted/30'
            : 'flex flex-col gap-2 p-4'
        }
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold leading-snug text-foreground">
              {onSelectDraft !== undefined ? (
                <button
                  type="button"
                  onClick={() => onSelectDraft(draft)}
                  className="cursor-pointer text-left after:absolute after:inset-0 focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {draft.title}
                </button>
              ) : (
                draft.title
              )}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              {canonicalActionLabel} · {formatTimestampId(draft.created_at)}
            </p>
          </div>
          {onSelectDraft !== undefined && (
            <ChevronRightIcon
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-muted-foreground/70"
            />
          )}
        </div>

        {(formattedAmount !== null || isHighRisk || !isPending) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {!isPending && renderApprovalStatusBadge(draft.status)}
              {isHighRisk && isPending && (
                <Badge
                  variant="outline"
                  className="border-destructive/30 bg-destructive/10 text-[11px] text-destructive"
                >
                  Perlu dicek teliti
                </Badge>
              )}
            </div>
            {formattedAmount !== null && (
              <span className="text-sm font-semibold text-foreground tabular-nums">
                {formattedAmount}
              </span>
            )}
          </div>
        )}

        {notice}
      </div>

      {isPending && (
        <div className="grid grid-cols-2 gap-2 px-4 pb-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => onRequestDecision(draft, 'reject')}
            className="min-h-11 cursor-pointer bg-background"
          >
            <XIcon data-icon="inline-start" />
            Tolak
          </Button>
          <Button
            type="button"
            variant="default"
            onClick={() => onRequestDecision(draft, 'approve')}
            className="min-h-11 cursor-pointer"
          >
            <CheckIcon data-icon="inline-start" />
            Setujui
          </Button>
        </div>
      )}

      {isFailed && onRetryDraft !== undefined && (
        <div className="px-4 pb-4">
          <Button
            type="button"
            variant="outline"
            disabled={isRetrying}
            onClick={() => onRetryDraft(draft)}
            className="min-h-11 w-full cursor-pointer bg-background disabled:cursor-not-allowed"
          >
            {isRetrying ? (
              <Loader2Icon data-icon="inline-start" className="animate-spin" />
            ) : (
              <RotateCcwIcon data-icon="inline-start" />
            )}
            {isRetrying ? 'Menjadwalkan' : 'Coba Lagi'}
          </Button>
        </div>
      )}
    </div>
  );
}
