import { useEffect, useRef, useState } from 'react';
import { env } from '@/config/env';
import { supabase } from '@/lib/supabase';
import type { ApprovalStatusCounts } from '@/features/approvals/types/schema';
import { isValidDraftUuid } from '@/features/approvals/utils/approval-formatters';

export const APPROVALS_REALTIME_DEBOUNCE_MS = 300;
export const APPROVALS_FALLBACK_POLL_MS = 5_000;

export type RealtimeChannelHealth = 'idle' | 'subscribed' | 'unavailable';

export function buildApprovalsRealtimeFilter(workspaceId: string | null): string | null {
  if (!isValidDraftUuid(workspaceId)) {
    return null;
  }
  return `workspace_id=eq.${workspaceId.trim()}`;
}

export function shouldPollApprovals(
  counts: Pick<ApprovalStatusCounts, 'approved' | 'executing'>,
  channelHealth: RealtimeChannelHealth,
  isDocumentVisible: boolean,
): boolean {
  if (!isDocumentVisible) {
    return false;
  }
  return counts.approved > 0 || counts.executing > 0 || channelHealth === 'unavailable';
}

export interface DebouncedNotifier {
  readonly trigger: () => void;
  readonly cancel: () => void;
}

export function createDebouncedNotifier(
  callback: () => void,
  delayMs = APPROVALS_REALTIME_DEBOUNCE_MS,
): DebouncedNotifier {
  let timer: ReturnType<typeof setTimeout> | null = null;

  return {
    trigger(): void {
      if (timer !== null) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => {
        timer = null;
        callback();
      }, delayMs);
    },
    cancel(): void {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    },
  };
}

export interface UseApprovalsRealtimeOptions {
  readonly activeWorkspaceId: string | null;
  readonly counts: Pick<ApprovalStatusCounts, 'approved' | 'executing'>;
  readonly onChange: () => void;
}

function readDocumentVisible(): boolean {
  if (typeof document === 'undefined') {
    return true;
  }
  return document.visibilityState === 'visible';
}

export function useApprovalsRealtime({
  activeWorkspaceId,
  counts,
  onChange,
}: UseApprovalsRealtimeOptions): RealtimeChannelHealth {
  const [channelState, setChannelState] = useState<{
    readonly workspaceId: string | null;
    readonly health: RealtimeChannelHealth;
  }>({
    workspaceId: null,
    health: 'idle',
  });
  const [isVisible, setIsVisible] = useState<boolean>(readDocumentVisible);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }

    const handleVisibilityChange = (): void => {
      setIsVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const realtimeFilter = buildApprovalsRealtimeFilter(activeWorkspaceId);

  useEffect(() => {
    const client = supabase;
    if (!env.isSupabaseConfigured || client === null || realtimeFilter === null || activeWorkspaceId === null) {
      return;
    }

    const targetWorkspaceId = activeWorkspaceId;
    const debounced = createDebouncedNotifier(() => {
      onChangeRef.current();
    }, APPROVALS_REALTIME_DEBOUNCE_MS);

    const channel = client
      .channel(`approvals:${targetWorkspaceId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'action_drafts',
          filter: realtimeFilter,
        },
        () => {
          debounced.trigger();
        },
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setChannelState({ workspaceId: targetWorkspaceId, health: 'subscribed' });
          return;
        }
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setChannelState({ workspaceId: targetWorkspaceId, health: 'unavailable' });
        }
      });

    return () => {
      debounced.cancel();
      void channel.unsubscribe();
      void client.removeChannel(channel);
    };
  }, [activeWorkspaceId, realtimeFilter]);

  const effectiveHealth: RealtimeChannelHealth =
    !env.isSupabaseConfigured || supabase === null || activeWorkspaceId === null
      ? 'idle'
      : channelState.workspaceId === activeWorkspaceId
        ? channelState.health
        : 'idle';

  const pollingActive =
    activeWorkspaceId !== null && shouldPollApprovals(counts, effectiveHealth, isVisible);

  useEffect(() => {
    if (!pollingActive) {
      return;
    }

    const interval = setInterval(() => {
      onChangeRef.current();
    }, APPROVALS_FALLBACK_POLL_MS);

    return () => {
      clearInterval(interval);
    };
  }, [pollingActive, activeWorkspaceId]);

  return effectiveHealth;
}
