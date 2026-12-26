import { AlertCircleIcon, Loader2Icon, TriangleAlertIcon } from 'lucide-react';
import { StatusBadge } from '@/components/custom/status-badge';
import type { SemanticStatus } from '@/components/custom/status-badge';
import type { ApprovalDecision } from '@/features/approvals/hooks/useApprovals';
import type { ActionDraft, ApprovalStatus } from '@/features/approvals/types/schema';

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

export function renderApprovalStatusBadge(status: ApprovalStatus) {
  const isExecuting = status === 'executing';
  return (
    <StatusBadge
      status={STATUS_TO_SEMANTIC[status]}
      {...(isExecuting
        ? {
            label: 'Sedang diproses',
            icon: Loader2Icon,
            iconClassName: 'animate-spin',
          }
        : {})}
    />
  );
}

export function resolveCardNotice(draft: ActionDraft) {
  if (
    draft.status === 'failed' &&
    draft.execution_error !== undefined &&
    draft.execution_error !== null
  ) {
    return (
      <p className="flex items-start gap-1.5 text-xs leading-relaxed text-destructive">
        <AlertCircleIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <span className="line-clamp-2">{draft.execution_error}</span>
      </p>
    );
  }

  if (draft.duplicate_warning !== null) {
    return (
      <p className="flex items-start gap-1.5 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
        <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <span className="line-clamp-2">{draft.duplicate_warning}</span>
      </p>
    );
  }

  if (
    draft.status === 'rejected' &&
    draft.rejection_reason !== undefined &&
    draft.rejection_reason !== null
  ) {
    return (
      <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
        Alasan: {draft.rejection_reason}
      </p>
    );
  }

  return null;
}
