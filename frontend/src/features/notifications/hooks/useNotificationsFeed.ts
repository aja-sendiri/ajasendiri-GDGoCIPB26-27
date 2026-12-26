import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/api-client';
import { getNotifications } from '@/features/notifications/api/notifications-api';
import type {
  NotificationFilter,
  NotificationItem,
  NotificationsMeta,
} from '@/features/notifications/types/schema';
import type { NotificationsUrlLimit } from '@/features/notifications/hooks/notifications-url-state';

export type NotificationsFeedStatus = 'loading' | 'ready' | 'error';

interface NotificationsFeedSnapshot {
  readonly workspaceId: string | null;
  readonly queryKey: string | null;
  readonly status: NotificationsFeedStatus;
  readonly items: readonly NotificationItem[];
  readonly unreadCount: number;
  readonly meta: NotificationsMeta | null;
  readonly errorMessage: string | null;
  readonly isRefreshing: boolean;
}

export interface UseNotificationsFeedOptions {
  readonly activeWorkspaceId: string | null;
  readonly filter: NotificationFilter;
  readonly limit: NotificationsUrlLimit;
  readonly offset: number;
  readonly revision: number;
}

export interface UseNotificationsFeedResult {
  readonly status: NotificationsFeedStatus;
  readonly items: readonly NotificationItem[];
  readonly unreadCount: number;
  readonly meta: NotificationsMeta | null;
  readonly errorMessage: string | null;
  readonly isRefreshing: boolean;
  readonly retry: () => void;
}

const INITIAL_FEED_SNAPSHOT: NotificationsFeedSnapshot = {
  workspaceId: null,
  queryKey: null,
  status: 'loading',
  items: [],
  unreadCount: 0,
  meta: null,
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
  return 'Gagal memuat daftar notifikasi. Silakan coba lagi.';
}

export function buildNotificationsFeedQueryKey(
  workspaceId: string | null,
  filter: NotificationFilter,
  limit: number,
  offset: number,
): string {
  return `${workspaceId ?? 'none'}::${filter}::${limit}::${offset}`;
}

export function shouldSkipStaleOffsetFetch(
  previousWorkspaceId: string | null,
  activeWorkspaceId: string | null,
  offset: number,
): boolean {
  return (
    previousWorkspaceId !== null &&
    activeWorkspaceId !== null &&
    previousWorkspaceId !== activeWorkspaceId &&
    offset !== 0
  );
}

export function useNotificationsFeed({
  activeWorkspaceId,
  filter,
  limit,
  offset,
  revision,
}: UseNotificationsFeedOptions): UseNotificationsFeedResult {
  const [snapshot, setSnapshot] = useState<NotificationsFeedSnapshot>(INITIAL_FEED_SNAPSHOT);
  const [retryCount, setRetryCount] = useState(0);
  const requestSeqRef = useRef(0);
  const activeWorkspaceIdRef = useRef<string | null>(activeWorkspaceId);
  const previousWorkspaceIdRef = useRef<string | null>(activeWorkspaceId);
  const queryKey = buildNotificationsFeedQueryKey(activeWorkspaceId, filter, limit, offset);
  const previousRevisionRef = useRef(revision);
  const previousTriggerKeyRef = useRef(`${activeWorkspaceId ?? ''}:${queryKey}:${retryCount}`);

  useEffect(() => {
    activeWorkspaceIdRef.current = activeWorkspaceId;
  }, [activeWorkspaceId]);

  useEffect(() => {
    if (activeWorkspaceId === null) {
      previousWorkspaceIdRef.current = null;
      return;
    }

    if (shouldSkipStaleOffsetFetch(previousWorkspaceIdRef.current, activeWorkspaceId, offset)) {
      return;
    }
    previousWorkspaceIdRef.current = activeWorkspaceId;

    const controller = new AbortController();
    const requestSeq = requestSeqRef.current + 1;
    requestSeqRef.current = requestSeq;
    const targetWorkspaceId = activeWorkspaceId;
    const targetQueryKey = queryKey;
    const triggerKey = `${activeWorkspaceId}:${queryKey}:${retryCount}`;
    const isRevisionOnly =
      previousRevisionRef.current !== revision &&
      previousTriggerKeyRef.current === triggerKey;
    previousRevisionRef.current = revision;
    previousTriggerKeyRef.current = triggerKey;

    void (async () => {
      try {
        const data = await getNotifications(
          {
            ...(filter === 'unread' ? { is_read: false } : {}),
            limit,
            offset,
          },
          controller.signal,
          targetWorkspaceId,
          { silent: isRevisionOnly },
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
          queryKey: targetQueryKey,
          status: 'ready',
          items: data.items,
          unreadCount: data.unread_count,
          meta: data.meta,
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
          const sameKey =
            previous.workspaceId === targetWorkspaceId && previous.queryKey === targetQueryKey;
          return {
            workspaceId: targetWorkspaceId,
            queryKey: targetQueryKey,
            status: 'error',
            items: sameKey ? previous.items : [],
            unreadCount: sameKey ? previous.unreadCount : 0,
            meta: sameKey ? previous.meta : null,
            errorMessage: resolveErrorMessage(error),
            isRefreshing: false,
          };
        });
      }
    })();

    return () => {
      controller.abort();
    };
  }, [activeWorkspaceId, filter, limit, offset, queryKey, revision, retryCount]);

  const retry = useCallback(() => {
    setSnapshot((previous) => {
      if (previous.queryKey !== queryKey) {
        return previous;
      }
      return {
        ...previous,
        isRefreshing: true,
      };
    });
    setRetryCount((count) => count + 1);
  }, [queryKey]);

  const sameWorkspace = snapshot.workspaceId === activeWorkspaceId;
  const sameQueryKey = sameWorkspace && snapshot.queryKey === queryKey;

  if (activeWorkspaceId === null) {
    return {
      status: 'loading',
      items: [],
      unreadCount: 0,
      meta: null,
      errorMessage: null,
      isRefreshing: false,
      retry,
    };
  }

  return {
    status: sameQueryKey ? snapshot.status : 'loading',
    items: sameQueryKey ? snapshot.items : [],
    unreadCount: sameWorkspace ? snapshot.unreadCount : 0,
    meta: sameQueryKey ? snapshot.meta : null,
    errorMessage: sameQueryKey ? snapshot.errorMessage : null,
    isRefreshing: sameQueryKey ? snapshot.isRefreshing : false,
    retry,
  };
}
