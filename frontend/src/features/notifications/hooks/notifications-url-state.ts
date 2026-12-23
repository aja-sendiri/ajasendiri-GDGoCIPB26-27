import {
  DEFAULT_PAGE,
  createEnumFilterParser,
  createLimitParser,
  pageParser,
} from '@/lib/url-state';
import type { NotificationFilter } from '@/features/notifications/types/schema';

export const NOTIFICATION_FILTERS = ['all', 'unread'] as const satisfies readonly NotificationFilter[];
export const NOTIFICATION_PAGE_LIMITS = [20, 50, 100] as const;
export type NotificationsUrlLimit = (typeof NOTIFICATION_PAGE_LIMITS)[number];

export const DEFAULT_NOTIFICATION_FILTER: NotificationFilter = 'all';
export const DEFAULT_NOTIFICATION_LIMIT: NotificationsUrlLimit = 20;
export const MAX_NOTIFICATIONS_OFFSET = 10_000;

export const notificationsFilterParser = createEnumFilterParser(
  NOTIFICATION_FILTERS,
  DEFAULT_NOTIFICATION_FILTER,
);

export const notificationsLimitParser = createLimitParser(
  NOTIFICATION_PAGE_LIMITS,
  DEFAULT_NOTIFICATION_LIMIT,
);

export const notificationsListParsers = {
  filter: notificationsFilterParser,
  page: pageParser,
  limit: notificationsLimitParser,
};

export interface NotificationsRange {
  readonly start: number;
  readonly end: number;
}

function resolveSafeLimit(limit: number): number {
  const matched = NOTIFICATION_PAGE_LIMITS.find((item) => item === limit);
  return matched ?? DEFAULT_NOTIFICATION_LIMIT;
}

export function computeMaxNotificationsPage(limit: number): number {
  const safeLimit = resolveSafeLimit(limit);
  return Math.floor(MAX_NOTIFICATIONS_OFFSET / safeLimit) + 1;
}

export function clampNotificationsPage(page: number, limit: number): number {
  const maxPage = computeMaxNotificationsPage(limit);
  if (!Number.isFinite(page)) {
    return DEFAULT_PAGE;
  }
  const normalized = Math.trunc(page);
  if (normalized < DEFAULT_PAGE) {
    return DEFAULT_PAGE;
  }
  return Math.min(normalized, maxPage);
}

export function computeNotificationsOffset(page: number, limit: number): number {
  const safeLimit = resolveSafeLimit(limit);
  const clampedPage = clampNotificationsPage(page, safeLimit);
  return Math.min(Math.max(0, (clampedPage - 1) * safeLimit), MAX_NOTIFICATIONS_OFFSET);
}

export function computeNotificationsTotalPages(total: number, limit: number): number {
  if (!Number.isFinite(total) || total <= 0) {
    return 0;
  }
  const safeLimit = resolveSafeLimit(limit);
  return Math.ceil(total / safeLimit);
}

export function computeNotificationsReachableTotalPages(total: number, limit: number): number {
  const totalPages = computeNotificationsTotalPages(total, limit);
  if (totalPages === 0) {
    return 0;
  }
  return Math.min(totalPages, computeMaxNotificationsPage(limit));
}

export function computeNotificationsRange(
  total: number,
  page: number,
  limit: number,
): NotificationsRange | null {
  if (!Number.isFinite(total) || total <= 0) {
    return null;
  }
  const safeLimit = resolveSafeLimit(limit);
  const offset = computeNotificationsOffset(page, safeLimit);
  if (offset >= total) {
    return null;
  }
  return {
    start: offset + 1,
    end: Math.min(total, offset + safeLimit),
  };
}

export function isNotificationsPageOutOfRange(
  total: number,
  page: number,
  limit: number,
): boolean {
  if (!Number.isFinite(total) || total <= 0) {
    return false;
  }
  const safeLimit = resolveSafeLimit(limit);
  const offset = computeNotificationsOffset(page, safeLimit);
  return offset >= total;
}
