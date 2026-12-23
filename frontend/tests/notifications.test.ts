import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { withNuqsTestingAdapter } from 'nuqs/adapters/testing';
import { MemoryRouter } from 'react-router';
import {
  MAX_NOTIFICATIONS_OFFSET,
  NotificationBellPopover,
  NotificationPagination,
  NotificationsPage,
  buildNotificationBellAriaLabel,
  buildNotificationsFeedQueryKey,
  buildNotificationsQueryString,
  buildNotificationsRealtimeFilter,
  clampNotificationsPage,
  computeNotificationsOffset,
  computeNotificationsRange,
  formatNotificationRelativeTime,
  formatUnreadBadge,
  isMarkAllReadResponse,
  isNotificationItem,
  isNotificationsListResponse,
  isNotificationsPageOutOfRange,
  notificationsFilterParser,
  notificationsLimitParser,
  resolveNotificationDraftPath,
  shouldPollNotifications,
  shouldSkipStaleOffsetFetch,
  type NotificationItem,
  type UseNotificationsResult,
} from '@/features/notifications';

const DRAFT_UUID = '11111111-2222-4333-8444-555555555555';
const WS_UUID = '30000000-0000-4000-8000-000000000001';

const SAMPLE_ITEM: NotificationItem = {
  id: '20000000-0000-4000-8000-000000000001',
  action_draft_id: DRAFT_UUID,
  channel: 'in_app',
  title: 'Pembelian dicatat',
  body: 'Draf pembelian stok berhasil dijalankan.',
  is_read: false,
  sent_at: null,
  created_at: '2026-12-23T10:00:00.000Z',
};

function makeNotificationsStub(
  overrides?: Partial<UseNotificationsResult>,
): UseNotificationsResult {
  return {
    activeWorkspaceId: WS_UUID,
    status: 'ready',
    items: [SAMPLE_ITEM],
    unreadCount: 12,
    errorMessage: null,
    isRefreshing: false,
    isMarkingAll: false,
    markingId: null,
    revision: 0,
    refresh: () => {},
    markRead: async () => true,
    markAllRead: async () => true,
    ...overrides,
  };
}

describe('notifications schemas and query builder', () => {
  test('validates list, item, and read-all payloads matching backend contract', () => {
    expect(isNotificationItem(SAMPLE_ITEM)).toBe(true);
    expect(
      isNotificationsListResponse({
        items: [SAMPLE_ITEM],
        unread_count: 1,
        meta: { total: 1, limit: 20, offset: 0 },
      }),
    ).toBe(true);
    expect(
      isNotificationsListResponse({
        items: [SAMPLE_ITEM],
        unread_count: 1,
      }),
    ).toBe(false);
    expect(
      isNotificationsListResponse({
        items: [{ ...SAMPLE_ITEM, channel: 'telegram' }],
        unread_count: 1,
        meta: { total: 1, limit: 20, offset: 0 },
      }),
    ).toBe(false);
    expect(isMarkAllReadResponse({ updated_count: 3 })).toBe(true);
    expect(isMarkAllReadResponse({ updated_count: -1 })).toBe(false);
  });

  test('builds query strings cleanly for optional params', () => {
    expect(buildNotificationsQueryString()).toBe('');
    expect(buildNotificationsQueryString({})).toBe('');
    expect(buildNotificationsQueryString({ is_read: false, limit: 20, offset: 40 })).toBe(
      '?is_read=false&limit=20&offset=40',
    );
  });
});

describe('notification formatters', () => {
  test('caps unread badge display at 9+ and hides zero or invalid counts', () => {
    expect(formatUnreadBadge(-2)).toBeNull();
    expect(formatUnreadBadge(0)).toBeNull();
    expect(formatUnreadBadge(Number.NaN)).toBeNull();
    expect(formatUnreadBadge(1)).toBe('1');
    expect(formatUnreadBadge(9)).toBe('9');
    expect(formatUnreadBadge(10)).toBe('9+');
    expect(formatUnreadBadge(150)).toBe('9+');
  });

  test('builds accessible bell aria-label', () => {
    expect(buildNotificationBellAriaLabel(0)).toBe('Notifikasi');
    expect(buildNotificationBellAriaLabel(3)).toBe('Notifikasi, 3 belum dibaca');
    expect(buildNotificationBellAriaLabel(-1)).toBe('Notifikasi');
  });

  test('validates action_draft_id before building approval deep link', () => {
    expect(resolveNotificationDraftPath(DRAFT_UUID)).toBe(`/approvals?draft=${DRAFT_UUID}`);
    expect(resolveNotificationDraftPath(null)).toBeNull();
    expect(resolveNotificationDraftPath('not-a-uuid')).toBeNull();
    expect(resolveNotificationDraftPath('javascript:alert(1)')).toBeNull();
  });

  test('formats relative timestamps in Bahasa Indonesia', () => {
    const base = Date.parse('2026-12-23T12:00:00.000Z');
    expect(formatNotificationRelativeTime('2026-12-23T11:59:30.000Z', base)).toBe('Baru saja');
    expect(formatNotificationRelativeTime('2026-12-23T11:45:00.000Z', base)).toBe('15 menit lalu');
    expect(formatNotificationRelativeTime('2026-12-23T09:00:00.000Z', base)).toBe('3 jam lalu');
    expect(formatNotificationRelativeTime('2026-12-22T10:00:00.000Z', base)).toBe('Kemarin');
    expect(formatNotificationRelativeTime('2026-12-20T10:00:00.000Z', base)).toBe('3 hari lalu');
    expect(formatNotificationRelativeTime('invalid-date', base)).toBe('-');
  });
});

describe('notifications URL state and pagination helpers', () => {
  test('parses valid filter and limit values and falls back on invalid inputs', () => {
    expect(notificationsFilterParser.parseServerSide(undefined)).toBe('all');
    expect(notificationsFilterParser.parseServerSide('unread')).toBe('unread');
    expect(notificationsFilterParser.parseServerSide('invalid')).toBe('all');
    expect(notificationsLimitParser.parseServerSide(undefined)).toBe(20);
    expect(notificationsLimitParser.parseServerSide('50')).toBe(50);
    expect(notificationsLimitParser.parseServerSide('100')).toBe(100);
    expect(notificationsLimitParser.parseServerSide('15')).toBe(20);
  });

  test('clamps page and offset strictly to MAX_NOTIFICATIONS_OFFSET', () => {
    expect(clampNotificationsPage(0, 20)).toBe(1);
    expect(clampNotificationsPage(-5, 20)).toBe(1);
    expect(clampNotificationsPage(9999, 20)).toBe(501);
    expect(computeNotificationsOffset(1, 20)).toBe(0);
    expect(computeNotificationsOffset(2, 20)).toBe(20);
    expect(computeNotificationsOffset(9999, 20)).toBe(MAX_NOTIFICATIONS_OFFSET);
    expect(computeNotificationsRange(45, 2, 20)).toEqual({ start: 21, end: 40 });
    expect(computeNotificationsRange(0, 1, 20)).toBeNull();
    expect(isNotificationsPageOutOfRange(45, 3, 20)).toBe(false);
    expect(isNotificationsPageOutOfRange(45, 4, 20)).toBe(true);
  });

  test('builds deterministic feed query keys and skips stale offset on workspace switch', () => {
    expect(buildNotificationsFeedQueryKey(WS_UUID, 'all', 20, 0)).toBe(
      `${WS_UUID}::all::20::0`,
    );
    expect(buildNotificationsFeedQueryKey(null, 'unread', 50, 50)).toBe(
      'none::unread::50::50',
    );
    const otherWs = '30000000-0000-4000-8000-000000000002';
    expect(shouldSkipStaleOffsetFetch(WS_UUID, otherWs, 40)).toBe(true);
    expect(shouldSkipStaleOffsetFetch(WS_UUID, otherWs, 0)).toBe(false);
    expect(shouldSkipStaleOffsetFetch(null, WS_UUID, 40)).toBe(false);
    expect(shouldSkipStaleOffsetFetch(WS_UUID, WS_UUID, 40)).toBe(false);
  });
});

describe('notifications realtime helpers', () => {
  test('validates UUID before building realtime filter and polls only when unavailable and visible', () => {
    expect(buildNotificationsRealtimeFilter(WS_UUID)).toBe(`workspace_id=eq.${WS_UUID}`);
    expect(buildNotificationsRealtimeFilter(null)).toBeNull();
    expect(buildNotificationsRealtimeFilter('invalid')).toBeNull();
    expect(shouldPollNotifications('unavailable', true)).toBe(true);
    expect(shouldPollNotifications('unavailable', false)).toBe(false);
    expect(shouldPollNotifications('subscribed', true)).toBe(false);
    expect(shouldPollNotifications('idle', true)).toBe(false);
  });
});

describe('notifications SSR rendering', () => {
  test('renders bell button with capped 9+ badge and accessible label', () => {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(NotificationBellPopover, {
          notifications: makeNotificationsStub({ unreadCount: 12 }),
        }),
      ),
    );
    expect(html).toContain('aria-label="Notifikasi, 12 belum dibaca"');
    expect(html).toContain('9+');
    expect(html).not.toContain('font-mono');
  });

  test('hides bell badge when unread count is zero', () => {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(NotificationBellPopover, {
          notifications: makeNotificationsStub({ unreadCount: 0, items: [] }),
        }),
      ),
    );
    expect(html).toContain('aria-label="Notifikasi"');
    expect(html).not.toContain('9+');
  });

  test('renders NotificationsPage with nuqs testing adapter and no native select', () => {
    const TestingWrapper = withNuqsTestingAdapter({
      searchParams: '?filter=unread&page=2&limit=50',
    });
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/notifications?filter=unread&page=2&limit=50'] },
        createElement(
          TestingWrapper,
          null,
          createElement(NotificationsPage, {
            notifications: makeNotificationsStub(),
          }),
        ),
      ),
    );

    expect(html).toContain('Notifikasi');
    expect(html).toContain('Tandai semua dibaca');
    expect(html).toContain('Semua');
    expect(html).toContain('Belum dibaca');
    expect(html).not.toContain('<select');
  });

  test('renders NotificationPagination with shadcn select trigger', () => {
    const html = renderToStaticMarkup(
      createElement(NotificationPagination, {
        total: 45,
        page: 2,
        limit: 20,
        onPageChange: () => {},
        onLimitChange: () => {},
      }),
    );
    expect(html).toContain('Menampilkan');
    expect(html).toContain('21-40');
    expect(html).toContain('45');
    expect(html).toContain('notifikasi');
    expect(html).toContain('data-slot="select-trigger"');
    expect(html).toContain('aria-label="Jumlah notifikasi per halaman"');
  });
});
