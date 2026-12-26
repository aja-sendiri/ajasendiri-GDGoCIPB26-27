import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api-client';
import { retryApproval } from '@/features/approvals/api/retryApproval';
import type { ActionDraft } from '@/features/approvals/types/schema';

export interface UseApprovalRetryOptions {
  readonly activeWorkspaceId: string | null;
  readonly activeWorkspaceIdRef: { readonly current: string | null };
  readonly onRetrySuccess: (targetWorkspaceId: string, updatedDraft: ActionDraft) => void;
}

export interface UseApprovalRetryResult {
  readonly retryingDraftId: string | null;
  readonly retryDraft: (draft: ActionDraft) => void;
}

export function useApprovalRetry({
  activeWorkspaceId,
  activeWorkspaceIdRef,
  onRetrySuccess,
}: UseApprovalRetryOptions): UseApprovalRetryResult {
  const [retryingDraftId, setRetryingDraftId] = useState<string | null>(null);
  const retryingRef = useRef<Set<string>>(new Set());

  const retryDraft = useCallback(
    (draft: ActionDraft) => {
      if (activeWorkspaceId === null || retryingRef.current.has(draft.id)) {
        return;
      }

      const targetWorkspaceId = activeWorkspaceId;
      retryingRef.current.add(draft.id);
      setRetryingDraftId(draft.id);

      void (async () => {
        try {
          const updatedDraft = await retryApproval(draft.id, undefined, targetWorkspaceId);
          if (activeWorkspaceIdRef.current !== targetWorkspaceId) {
            return;
          }
          onRetrySuccess(targetWorkspaceId, updatedDraft);
          toast.success('Eksekusi draf dijadwalkan ulang', {
            description: updatedDraft.title,
          });
        } catch (error: unknown) {
          if (activeWorkspaceIdRef.current !== targetWorkspaceId) {
            return;
          }
          const message =
            error instanceof ApiError && error.message.trim() !== ''
              ? error.message
              : 'Gagal menjadwalkan ulang draf. Silakan coba lagi.';
          toast.error(message, {
            description: draft.title,
          });
        } finally {
          retryingRef.current.delete(draft.id);
          setRetryingDraftId((current) => (current === draft.id ? null : current));
        }
      })();
    },
    [activeWorkspaceId, activeWorkspaceIdRef, onRetrySuccess],
  );

  return {
    retryingDraftId,
    retryDraft,
  };
}
