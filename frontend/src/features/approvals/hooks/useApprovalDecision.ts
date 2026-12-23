import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api-client';
import { decideApproval } from '../api/decideApproval';
import type { ActionDraft } from '../types/schema';
import { resolveDecisionSubmitBehavior } from './approval-actions';

export type ApprovalDecision = 'approve' | 'reject';

export interface PendingDecision {
  readonly draft: ActionDraft;
  readonly decision: ApprovalDecision;
}

interface ScopedPendingDecision {
  readonly workspaceId: string | null;
  readonly pending: PendingDecision | null;
}

export interface UseApprovalDecisionOptions {
  readonly activeWorkspaceId: string | null;
  readonly activeWorkspaceIdRef: { readonly current: string | null };
  readonly onDecisionSuccess: (
    targetWorkspaceId: string,
    previousDraft: ActionDraft,
    updatedDraft: ActionDraft,
  ) => void;
}

export interface UseApprovalDecisionResult {
  readonly pendingDecision: PendingDecision | null;
  readonly decisionError: string | null;
  readonly isSubmittingDecision: boolean;
  readonly requestDecision: (draft: ActionDraft, decision: ApprovalDecision) => void;
  readonly cancelDecision: () => void;
  readonly confirmDecision: (decisionNote?: string) => Promise<boolean>;
}

export function useApprovalDecision({
  activeWorkspaceId,
  activeWorkspaceIdRef,
  onDecisionSuccess,
}: UseApprovalDecisionOptions): UseApprovalDecisionResult {
  const [pendingDecisionState, setPendingDecisionState] = useState<ScopedPendingDecision>({
    workspaceId: null,
    pending: null,
  });
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [isSubmittingDecision, setIsSubmittingDecision] = useState(false);
  const isSubmittingRef = useRef(false);

  const pendingDecision =
    pendingDecisionState.workspaceId === activeWorkspaceId
      ? pendingDecisionState.pending
      : null;

  const requestDecision = useCallback(
    (draft: ActionDraft, decision: ApprovalDecision) => {
      setDecisionError(null);
      setPendingDecisionState({
        workspaceId: activeWorkspaceId,
        pending: { draft, decision },
      });
    },
    [activeWorkspaceId],
  );

  const cancelDecision = useCallback(() => {
    if (isSubmittingRef.current) {
      return;
    }
    setDecisionError(null);
    setPendingDecisionState({ workspaceId: activeWorkspaceId, pending: null });
  }, [activeWorkspaceId]);

  const confirmDecision = useCallback(
    async (decisionNote?: string): Promise<boolean> => {
      if (
        pendingDecision === null ||
        activeWorkspaceId === null ||
        isSubmittingRef.current
      ) {
        return false;
      }

      const { draft, decision } = pendingDecision;
      const targetWorkspaceId = activeWorkspaceId;
      isSubmittingRef.current = true;
      setIsSubmittingDecision(true);
      setDecisionError(null);

      if (decision === 'approve') {
        setPendingDecisionState({ workspaceId: targetWorkspaceId, pending: null });
      }

      try {
        const updatedDraft = await decideApproval(
          draft.id,
          decision,
          undefined,
          targetWorkspaceId,
          decisionNote,
        );
        if (activeWorkspaceIdRef.current !== targetWorkspaceId) {
          return false;
        }

        if (decision === 'reject') {
          setPendingDecisionState({ workspaceId: targetWorkspaceId, pending: null });
        }
        onDecisionSuccess(targetWorkspaceId, draft, updatedDraft);

        if (decision === 'approve') {
          toast.success('Usulan disetujui dan masuk antrean eksekusi', {
            description: updatedDraft.title,
          });
          return true;
        }

        toast('Usulan ditolak', {
          description: updatedDraft.title,
        });
        return true;
      } catch (error: unknown) {
        if (activeWorkspaceIdRef.current !== targetWorkspaceId) {
          return false;
        }
        const message =
          error instanceof ApiError && error.message.trim() !== ''
            ? error.message
            : 'Gagal menyimpan keputusan. Silakan coba lagi.';
        const behavior = resolveDecisionSubmitBehavior(decision, false);
        if (behavior.showInlineError) {
          setDecisionError(message);
        }
        if (behavior.showErrorToast) {
          toast.error(message, {
            description: draft.title,
          });
        }
        return false;
      } finally {
        isSubmittingRef.current = false;
        setIsSubmittingDecision(false);
      }
    },
    [pendingDecision, activeWorkspaceId, activeWorkspaceIdRef, onDecisionSuccess],
  );

  return {
    pendingDecision,
    decisionError,
    isSubmittingDecision,
    requestDecision,
    cancelDecision,
    confirmDecision,
  };
}
