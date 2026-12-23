import { useEffect, useRef, useState } from 'react';
import { env } from '@/config/env';
import { supabase } from '@/lib/supabase';
import { isValidUuidParam } from '@/lib/url-state';

export const NOTIFICATIONS_REALTIME_DEBOUNCE_MS = 300;
export const NOTIFICATIONS_FALLBACK_POLL_MS = 5_000;

export type NotificationsRealtimeHealth = 'idle' | 'subscribed' | 'unavailable';

export function buildNotificationsRealtimeFilter(workspaceId: string | null): string | null {
  if (workspaceId === null || !isValidUuidParam(workspaceId)) {
    return null;
  }
  return `workspace_id=eq.${workspaceId.trim()}`;
}

export function shouldPollNotifications(
  channelHealth: NotificationsRealtimeHealth,
  isDocumentVisible: boolean,
): boolean {
  return isDocumentVisible && channelHealth === 'unavailable';
}

export interface DebouncedNotifier {
  readonly trigger: () => void;
  readonly cancel: () => void;
}

export function createDebouncedNotifier(
  callback: () => void,
  delayMs = NOTIFICATIONS_REALTIME_DEBOUNCE_MS,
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

export interface UseNotificationsRealtimeOptions {
  readonly activeWorkspaceId: string | null;
  readonly onChange: () => void;
}

function readDocumentVisible(): boolean {
  if (typeof document === 'undefined') {
    return true;
  }
  return document.visibilityState === 'visible';
}

export function useNotificationsRealtime({
  activeWorkspaceId,
  onChange,
}: UseNotificationsRealtimeOptions): NotificationsRealtimeHealth {
  const [channelState, setChannelState] = useState<{
    readonly workspaceId: string | null;
    readonly health: NotificationsRealtimeHealth;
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

  const realtimeFilter = buildNotificationsRealtimeFilter(activeWorkspaceId);

  useEffect(() => {
    const client = supabase;
    if (
      !env.isSupabaseConfigured ||
      client === null ||
      realtimeFilter === null ||
      activeWorkspaceId === null
    ) {
      return;
    }

    const targetWorkspaceId = activeWorkspaceId;
    const debounced = createDebouncedNotifier(() => {
      onChangeRef.current();
    }, NOTIFICATIONS_REALTIME_DEBOUNCE_MS);

    const channel = client
      .channel(`notifications:${targetWorkspaceId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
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

  const effectiveHealth: NotificationsRealtimeHealth =
    !env.isSupabaseConfigured || supabase === null || activeWorkspaceId === null
      ? 'idle'
      : channelState.workspaceId === activeWorkspaceId
        ? channelState.health
        : 'idle';

  const pollingActive =
    activeWorkspaceId !== null && shouldPollNotifications(effectiveHealth, isVisible);

  useEffect(() => {
    if (!pollingActive) {
      return;
    }

    const interval = setInterval(() => {
      onChangeRef.current();
    }, NOTIFICATIONS_FALLBACK_POLL_MS);

    return () => {
      clearInterval(interval);
    };
  }, [pollingActive, activeWorkspaceId]);

  return effectiveHealth;
}
