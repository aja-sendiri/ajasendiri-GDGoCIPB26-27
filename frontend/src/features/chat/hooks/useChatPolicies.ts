import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteChatPolicy } from '../api/deleteChatPolicy';
import { getChatPolicies } from '../api/getChatPolicies';
import type { WorkspaceActionPolicy } from '../types/schema';

export interface UseChatPoliciesResult {
  readonly policies: readonly WorkspaceActionPolicy[];
  readonly loading: boolean;
  readonly error: string | null;
  readonly revokingActionType: string | null;
  readonly refresh: () => Promise<void>;
  readonly revokePolicy: (actionType: string) => Promise<void>;
}

export function useChatPolicies(
  activeWorkspaceId: string | null,
): UseChatPoliciesResult {
  const [policies, setPolicies] = useState<readonly WorkspaceActionPolicy[]>([]);
  const [loading, setLoading] = useState<boolean>(activeWorkspaceId !== null);
  const [error, setError] = useState<string | null>(null);
  const [revokingActionType, setRevokingActionType] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [prevWorkspaceId, setPrevWorkspaceId] = useState<string | null>(activeWorkspaceId);
  const abortRef = useRef<AbortController | null>(null);

  if (prevWorkspaceId !== activeWorkspaceId) {
    setPrevWorkspaceId(activeWorkspaceId);
    setPolicies([]);
    setError(null);
    setRevokingActionType(null);
    setLoading(activeWorkspaceId !== null);
  }

  useEffect(() => {
    if (abortRef.current !== null) {
      abortRef.current.abort();
      abortRef.current = null;
    }

    if (activeWorkspaceId === null) {
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;

    void getChatPolicies({
      workspaceId: activeWorkspaceId,
      signal: controller.signal,
    })
      .then((response) => {
        if (!controller.signal.aborted) {
          setPolicies(response.items);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        setError(err instanceof Error ? err.message : 'Gagal memuat izin aktif.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [activeWorkspaceId, refreshTick]);

  const refresh = useCallback(async () => {
    if (activeWorkspaceId === null) {
      return;
    }
    setLoading(true);
    setError(null);
    setRefreshTick((prev) => prev + 1);
  }, [activeWorkspaceId]);

  const revokePolicy = useCallback(
    async (actionType: string) => {
      if (activeWorkspaceId === null || revokingActionType !== null) {
        return;
      }
      setRevokingActionType(actionType);
      setError(null);
      try {
        await deleteChatPolicy({
          actionType,
          workspaceId: activeWorkspaceId,
        });
        setPolicies((prev) => prev.filter((item) => item.action_type !== actionType));
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Gagal mencabut izin aksi.');
        throw err;
      } finally {
        setRevokingActionType(null);
      }
    },
    [activeWorkspaceId, revokingActionType],
  );

  return {
    policies,
    loading,
    error,
    revokingActionType,
    refresh,
    revokePolicy,
  };
}
