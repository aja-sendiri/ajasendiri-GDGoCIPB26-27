import {
  CheckIcon,
  ChevronRightIcon,
  Loader2Icon,
  RotateCcwIcon,
  XIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  formatRupiahId,
  formatTimestampId,
  resolveCanonicalActionLabel,
  resolveDraftRiskLevel,
} from '@/features/approvals/utils/approval-formatters';
import { ApprovalCardMobile } from './approval-card-mobile';
import {
  renderApprovalStatusBadge,
  resolveCardNotice,
  type ApprovalCardProps,
} from './approval-card-shared';

export type { ApprovalCardProps } from './approval-card-shared';

export function ApprovalCard({
  draft,
  onRequestDecision,
  onSelectDraft,
  onRetryDraft,
  isRetrying = false,
}: ApprovalCardProps) {
  const isPending = draft.status === 'pending_review';
  const isFailed = draft.status === 'failed';
  const riskLevel = resolveDraftRiskLevel(draft);
  const isHighRisk = riskLevel === 'high';
  const formattedAmount =
    draft.total_amount !== null ? formatRupiahId(draft.total_amount) : null;
  const notice = resolveCardNotice(draft);
  const canonicalActionLabel = resolveCanonicalActionLabel(draft.action_type);

  return (
    <Card className="overflow-hidden rounded-xl py-0 shadow-none transition-colors duration-150 hover:border-foreground/20 motion-reduce:transition-none">
      <ApprovalCardMobile
        draft={draft}
        riskLevel={riskLevel}
        formattedAmount={formattedAmount}
        notice={notice}
        onRequestDecision={onRequestDecision}
        onSelectDraft={onSelectDraft}
        onRetryDraft={onRetryDraft}
        isRetrying={isRetrying}
      />

      <div className="hidden items-center justify-between gap-6 px-5 py-4 md:flex">
        <div
          className={
            onSelectDraft !== undefined
              ? 'relative min-w-0 flex-1'
              : 'min-w-0 flex-1'
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15px] font-semibold leading-snug text-foreground">
              {onSelectDraft !== undefined ? (
                <button
                  type="button"
                  onClick={() => onSelectDraft(draft)}
                  className="cursor-pointer text-left hover:text-primary after:absolute after:inset-0 focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {draft.title}
                </button>
              ) : (
                draft.title
              )}
            </h3>
            {isHighRisk && isPending && (
              <Badge
                variant="outline"
                className="border-destructive/30 bg-destructive/10 text-[11px] text-destructive"
              >
                Perlu dicek teliti
              </Badge>
            )}
          </div>

          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
            {canonicalActionLabel} · {formatTimestampId(draft.created_at)}
          </p>

          {notice !== null && <div className="mt-2">{notice}</div>}
        </div>

        <div className="flex shrink-0 items-center gap-4">
          {formattedAmount !== null && (
            <span className="text-[15px] font-semibold text-foreground tabular-nums">
              {formattedAmount}
            </span>
          )}

          {isPending ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onRequestDecision(draft, 'reject')}
                className="min-h-9 cursor-pointer bg-background"
              >
                <XIcon data-icon="inline-start" />
                Tolak
              </Button>
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={() => onRequestDecision(draft, 'approve')}
                className="min-h-9 cursor-pointer"
              >
                <CheckIcon data-icon="inline-start" />
                Setujui
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {renderApprovalStatusBadge(draft.status)}
              {isFailed && onRetryDraft !== undefined && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isRetrying}
                  onClick={() => onRetryDraft(draft)}
                  className="min-h-9 cursor-pointer bg-background disabled:cursor-not-allowed"
                >
                  {isRetrying ? (
                    <Loader2Icon data-icon="inline-start" className="animate-spin" />
                  ) : (
                    <RotateCcwIcon data-icon="inline-start" />
                  )}
                  {isRetrying ? 'Menjadwalkan' : 'Coba Lagi'}
                </Button>
              )}
              {onSelectDraft !== undefined && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onSelectDraft(draft)}
                  aria-label={`Lihat detail ${draft.title}`}
                  className="cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  <ChevronRightIcon className="size-4" aria-hidden="true" />
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
