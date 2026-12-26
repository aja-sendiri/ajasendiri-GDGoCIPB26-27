import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/api-client';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/features/notifications/api/notifications-api';
import type { NotificationItem } from '@/features/notifications/types/schema';

export const HEADER_NOTIFICATIONS_LIMIT = 10;

export type NotificationsViewStatus = 'loading' | 'ready' | 'error';

interface NotificationsSnapshot {
  readonly workspaceId: string | null;
  readonly status: NotificationsViewStatus;
  readonly items: readonly NotificationItem[];
  readonly unreadCount: number;
  readonly errorMessage: string | null;
  readonly isRefreshing: boolean;
}

export interface UseNotificationsResult {
  readonly activeWorkspaceId: string | null;
  readonly status: NotificationsViewStatus;
  readonly items: readonly NotificationItem[];
  readonly unreadCount: number;
  readonly errorMessage: string | null;
  readonly isRefreshing: boolean;
  readonly isMarkingAll: boolean;
  readonly markingId: string | null;
  readonly revision: number;
  readonly refresh: () => void;
  readonly refreshSilent: () => void;
  readonly markRead: (id: string) => Promise<boolean>;
  readonly markAllRead: () => Promise<boolean>;
}

const INITIAL_SNAPSHOT: NotificationsSnapshot = {
  workspaceId: null,
  status: 'loading',
  items: [],
  unreadCount: 0,
  errorMessage: null,
  isRefreshing: false,
};

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function resolveErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.message.trim() !== '') {
    return error.message;
  }
  return 'Gagal memuat notifikasi. Silakan coba lagi.';
}

export function useNotifications(
  activeWorkspaceId: string | null,
): UseNotificationsResult {
  const [snapshot, setSnapshot] = useState<NotificationsSnapshot>(INITIAL_SNAPSHOT);
  const [requestCount, setRequestCount] = useState(0);
  const [revision, setRevision] = useState(0);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const activeWorkspaceIdRef = useRef<string | null>(activeWorkspaceId);
  const requestSeqRef = useRef(0);
  const silentNextRef = useRef(true);

  useEffect(() => {
    activeWorkspaceIdRef.current = activeWorkspaceId;
  }, [activeWorkspaceId]);

  useEffect(() => {
    if (activeWorkspaceId === null) {
      return;
    }

    const controller = new AbortController();
    const requestSeq = requestSeqRef.current + 1;
    requestSeqRef.current = requestSeq;
    const targetWorkspaceId = activeWorkspaceId;
    const isSilent = silentNextRef.current;
    silentNextRef.current = true;

    void (async () => {
      try {
        const data = await getNotifications(
          { limit: HEADER_NOTIFICATIONS_LIMIT, offset: 0 },
          controller.signal,
          targetWorkspaceId,
          { silent: isSilent },
        );
        if (
          controller.signal.aborted ||
          requestSeqRef.current !== requestSeq ||
          activeWorkspaceIdRef.current !== targetWorkspaceId
        ) {
          return;
        }
        setSnapshot({
          workspaceId: targetWorkspaceId,
          status: 'ready',
          items: data.items,
          unreadCount: data.unread_count,
          errorMessage: null,
          isRefreshing: false,
        });
      } catch (error) {
        if (
          isAbortError(error) ||
          controller.signal.aborted ||
          requestSeqRef.current !== requestSeq ||
          activeWorkspaceIdRef.current !== targetWorkspaceId
        ) {
          return;
        }
        setSnapshot((previous) => {
          const sameWorkspace = previous.workspaceId === targetWorkspaceId;
          return {
            workspaceId: targetWorkspaceId,
            status: 'error',
            items: sameWorkspace ? previous.items : [],
            unreadCount: sameWorkspace ? previous.unreadCount : 0,
            errorMessage: resolveErrorMessage(error),
            isRefreshing: false,
          };
        });
      }
    })();

    return () => {
      controller.abort();
    };
  }, [activeWorkspaceId, requestCount]);

  const refresh = useCallback(() => {
    silentNextRef.current = false;
    setSnapshot((previous) => {
      if (previous.workspaceId !== activeWorkspaceIdRef.current) {
        return previous;
      }
      return {
        ...previous,
        isRefreshing: true,
      };
    });
    setRequestCount((count) => count + 1);
    setRevision((value) => value + 1);
  }, []);

  const refreshSilent = useCallback(() => {
    silentNextRef.current = true;
    setRequestCount((count) => count + 1);
    setRevision((value) => value + 1);
  }, []);

  const markRead = useCallback(
    async (id: string): Promise<boolean> => {
      const targetWorkspaceId = activeWorkspaceIdRef.current;
      if (targetWorkspaceId === null) {
        return false;
      }

      setMarkingId(id);
      try {
        const updated = await markNotificationRead(id, targetWorkspaceId);
        if (activeWorkspaceIdRef.current !== targetWorkspaceId) {
          return false;
        }
        setSnapshot((previous) => {
          if (previous.workspaceId !== targetWorkspaceId) {
            return previous;
          }
          const matched = previous.items.find((item) => item.id === id);
          const wasUnread = matched !== undefined && !matched.is_read;
          const nextItems = previous.items.map((item) => (item.id === id ? updated : item));
          return {
            ...previous,
            items: nextItems,
            unreadCount: wasUnread ? Math.max(0, previous.unreadCount - 1) : previous.unreadCount,
          };
        });
        setRequestCount((count) => count + 1);
        setRevision((value) => value + 1);
        return true;
      } catch {
        return false;
      } finally {
        setMarkingId((current) => (current === id ? null : current));
      }
    },
    [],
  );

  const markAllRead = useCallback(async (): Promise<boolean> => {
    const targetWorkspaceId = activeWorkspaceIdRef.current;
    if (targetWorkspaceId === null) {
      return false;
    }

    setIsMarkingAll(true);
    try {
      await markAllNotificationsRead(targetWorkspaceId);
      if (activeWorkspaceIdRef.current !== targetWorkspaceId) {
        return false;
      }
      setSnapshot((previous) => {
        if (previous.workspaceId !== targetWorkspaceId) {
          return previous;
        }
        return {
          ...previous,
          items: previous.items.map((item) => (item.is_read ? item : { ...item, is_read: true })),
          unreadCount: 0,
        };
      });
      setRequestCount((count) => count + 1);
      setRevision((value) => value + 1);
      return true;
    } catch {
      return false;
    } finally {
      setIsMarkingAll(false);
    }
  }, []);

  const matchesWorkspace = snapshot.workspaceId === activeWorkspaceId;

  return {
    activeWorkspaceId,
    status: activeWorkspaceId === null || !matchesWorkspace ? 'loading' : snapshot.status,
    items: matchesWorkspace ? snapshot.items : [],
    unreadCount: matchesWorkspace ? snapshot.unreadCount : 0,
    errorMessage: matchesWorkspace ? snapshot.errorMessage : null,
    isRefreshing: matchesWorkspace ? snapshot.isRefreshing : false,
    isMarkingAll,
    markingId,
    revision,
    refresh,
    refreshSilent,
    markRead,
    markAllRead,
  };
}
