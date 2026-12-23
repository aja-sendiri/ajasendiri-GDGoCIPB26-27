import { useCallback } from 'react';
import { useQueryStates } from 'nuqs';
import { DEFAULT_PAGE, withPageReset } from '@/lib/url-state';
import type { NotificationFilter } from '@/features/notifications/types/schema';
import {
  DEFAULT_NOTIFICATION_FILTER,
  DEFAULT_NOTIFICATION_LIMIT,
  clampNotificationsPage,
  computeNotificationsOffset,
  notificationsListParsers,
  type NotificationsUrlLimit,
} from '@/features/notifications/hooks/notifications-url-state';

export interface UseNotificationsUrlStateResult {
  readonly filter: NotificationFilter;
  readonly page: number;
  readonly limit: NotificationsUrlLimit;
  readonly offset: number;
  readonly setFilter: (nextFilter: NotificationFilter) => void;
  readonly setLimit: (nextLimit: NotificationsUrlLimit) => void;
  readonly setPage: (nextPage: number) => void;
  readonly resetFilters: () => void;
}

export function useNotificationsUrlState(): UseNotificationsUrlStateResult {
  const [state, setStates] = useQueryStates(notificationsListParsers, {
    history: 'replace',
    shallow: true,
    clearOnDefault: true,
  });

  const filter: NotificationFilter = state.filter ?? DEFAULT_NOTIFICATION_FILTER;
  const limit: NotificationsUrlLimit = state.limit ?? DEFAULT_NOTIFICATION_LIMIT;
  const page = clampNotificationsPage(state.page ?? DEFAULT_PAGE, limit);
  const offset = computeNotificationsOffset(page, limit);

  const setFilter = useCallback(
    (nextFilter: NotificationFilter) => {
      void setStates(withPageReset({ filter: nextFilter }), {
        history: 'replace',
        shallow: true,
      });
    },
    [setStates],
  );

  const setLimit = useCallback(
    (nextLimit: NotificationsUrlLimit) => {
      void setStates(withPageReset({ limit: nextLimit }), {
        history: 'replace',
        shallow: true,
      });
    },
    [setStates],
  );

  const setPage = useCallback(
    (nextPage: number) => {
      const clamped = clampNotificationsPage(nextPage, limit);
      void setStates({ page: clamped }, {
        history: 'replace',
        shallow: true,
      });
    },
    [limit, setStates],
  );

  const resetFilters = useCallback(() => {
    void setStates(
      {
        filter: DEFAULT_NOTIFICATION_FILTER,
        page: DEFAULT_PAGE,
        limit: DEFAULT_NOTIFICATION_LIMIT,
      },
      {
        history: 'replace',
        shallow: true,
      },
    );
  }, [setStates]);

  return {
    filter,
    page,
    limit,
    offset,
    setFilter,
    setLimit,
    setPage,
    resetFilters,
  };
}
