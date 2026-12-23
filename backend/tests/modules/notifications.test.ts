import { describe, expect, test } from 'bun:test';
import { Hono } from 'hono';
import { app } from '../../src/app.js';
import { AppException } from '../../src/exceptions/app-exception.js';
import type {
  NotificationRowDto,
  NotificationsRepository,
} from '../../src/modules/notifications/notifications.dto.js';
import {
  parseListNotificationsRequest,
  parseNotificationIdParam,
} from '../../src/modules/notifications/notifications.request.js';
import { toNotificationsListResource } from '../../src/modules/notifications/notifications.resource.js';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  throwSanitizedNotificationsDbError,
} from '../../src/modules/notifications/notifications.service.js';

const USER_A = '00000000-0000-4000-8000-00000000000a';
const USER_B = '00000000-0000-4000-8000-00000000000b';
const WS_1 = '30000000-0000-4000-8000-000000000001';
const WS_2 = '30000000-0000-4000-8000-000000000002';

function makeRow(
  id: string,
  userId: string,
  isRead: boolean,
  createdAt = '2026-12-22T10:00:00.000Z',
): NotificationRowDto {
  return {
    id,
    user_id: userId,
    action_draft_id: null,
    channel: 'in_app',
    title: 'Draf menunggu approval',
    body: 'Ada 1 draf PO yang perlu ditinjau.',
    is_read: isRead,
    sent_at: null,
    created_at: createdAt,
  };
}

interface StoredNotification {
  readonly workspaceId: string;
  row: NotificationRowDto;
}

function createMockRepository(seed?: StoredNotification[]): {
  repo: NotificationsRepository;
  stored: StoredNotification[];
} {
  const stored: StoredNotification[] = seed ?? [
    {
      workspaceId: WS_1,
      row: makeRow('10000000-0000-4000-8000-000000000001', USER_A, false, '2026-12-22T10:02:00.000Z'),
    },
    {
      workspaceId: WS_1,
      row: makeRow('10000000-0000-4000-8000-000000000002', USER_A, true, '2026-12-22T10:01:00.000Z'),
    },
    {
      workspaceId: WS_1,
      row: makeRow('10000000-0000-4000-8000-000000000003', USER_B, false, '2026-12-22T10:03:00.000Z'),
    },
    {
      workspaceId: WS_2,
      row: makeRow('10000000-0000-4000-8000-000000000004', USER_A, false, '2026-12-22T10:04:00.000Z'),
    },
  ];

  const owned = (userId: string, workspaceId: string) =>
    stored
      .filter((item) => item.row.user_id === userId && item.workspaceId === workspaceId)
      .sort((left, right) => {
        const timeDiff = right.row.created_at.localeCompare(left.row.created_at);
        return timeDiff !== 0 ? timeDiff : right.row.id.localeCompare(left.row.id);
      });

  const filterAndSlice = (
    query: { readonly is_read?: boolean | undefined; readonly limit: number; readonly offset?: number | undefined },
    userId: string,
    workspaceId: string,
  ) => {
    const filtered = owned(userId, workspaceId)
      .map((item) => item.row)
      .filter((row) => query.is_read === undefined || row.is_read === query.is_read);
    const offset = query.offset ?? 0;
    return {
      rows: filtered.slice(offset, offset + query.limit),
      total: filtered.length,
    };
  };

  const repo: NotificationsRepository = {
    async list(query, userId, workspaceId) {
      return filterAndSlice(query, userId, workspaceId).rows;
    },
    async listPage(query, userId, workspaceId) {
      return filterAndSlice(query, userId, workspaceId);
    },
    async countUnread(userId, workspaceId) {
      return owned(userId, workspaceId).filter((item) => !item.row.is_read).length;
    },
    async markRead(id, userId, workspaceId) {
      const item = owned(userId, workspaceId).find((entry) => entry.row.id === id);
      if (item === undefined) return null;
      item.row = { ...item.row, is_read: true };
      return item.row;
    },
    async markAllRead(userId, workspaceId) {
      const unread = owned(userId, workspaceId).filter((item) => !item.row.is_read);
      for (const item of unread) item.row = { ...item.row, is_read: true };
      return unread.length;
    },
  };

  return { repo, stored };
}

describe('notifications.service', () => {
  test('lists only the owner notifications in the active workspace with unread_count and meta', async () => {
    const { repo } = createMockRepository();
    const result = await listNotifications({ limit: 50, offset: 0 }, USER_A, WS_1, repo);
    const resource = toNotificationsListResource(result);

    expect(resource.items).toHaveLength(2);
    expect(resource.unread_count).toBe(1);
    expect(resource.meta).toEqual({ total: 2, limit: 50, offset: 0 });
    expect(resource.items[0]).not.toHaveProperty('user_id');
  });

  test('supports offset pagination and keeps unread_count independent of filter and offset', async () => {
    const { repo } = createMockRepository([
      {
        workspaceId: WS_1,
        row: makeRow('10000000-0000-4000-8000-000000000011', USER_A, false, '2026-12-22T10:03:00.000Z'),
      },
      {
        workspaceId: WS_1,
        row: makeRow('10000000-0000-4000-8000-000000000012', USER_A, true, '2026-12-22T10:02:00.000Z'),
      },
      {
        workspaceId: WS_1,
        row: makeRow('10000000-0000-4000-8000-000000000013', USER_A, true, '2026-12-22T10:01:00.000Z'),
      },
      {
        workspaceId: WS_1,
        row: makeRow('10000000-0000-4000-8000-000000000014', USER_A, false, '2026-12-22T10:00:00.000Z'),
      },
    ]);

    const page2 = await listNotifications({ is_read: true, limit: 1, offset: 1 }, USER_A, WS_1, repo);
    const resource = toNotificationsListResource(page2);

    expect(resource.items.map((item) => item.id)).toEqual(['10000000-0000-4000-8000-000000000013']);
    expect(resource.meta).toEqual({ total: 2, limit: 1, offset: 1 });
    expect(resource.unread_count).toBe(2);

    const pastEnd = await listNotifications({ is_read: true, limit: 10, offset: 5 }, USER_A, WS_1, repo);
    expect(pastEnd.rows).toEqual([]);
    expect(pastEnd.meta).toEqual({ total: 2, limit: 10, offset: 5 });
    expect(pastEnd.unreadCount).toBe(2);
  });

  test('filters by is_read and keeps unread_count accurate', async () => {
    const { repo } = createMockRepository();
    const result = await listNotifications({ is_read: true, limit: 50 }, USER_A, WS_1, repo);
    expect(result.rows.map((row) => row.is_read)).toEqual([true]);
    expect(result.meta).toEqual({ total: 1, limit: 50, offset: 0 });
    expect(result.unreadCount).toBe(1);
  });

  test('falls back cleanly when repository implements list without listPage', async () => {
    const { repo } = createMockRepository();
    const legacyRepo: NotificationsRepository = {
      list: repo.list,
      countUnread: repo.countUnread,
      markRead: repo.markRead,
      markAllRead: repo.markAllRead,
    };

    const result = await listNotifications({ limit: 1, offset: 0 }, USER_A, WS_1, legacyRepo);
    expect(result.rows).toHaveLength(1);
    expect(result.meta).toEqual({ total: 1, limit: 1, offset: 0 });
    expect(result.unreadCount).toBe(1);
  });

  test('marks a notification as read', async () => {
    const { repo } = createMockRepository();
    const row = await markNotificationRead('10000000-0000-4000-8000-000000000001', USER_A, WS_1, repo);
    expect(row.is_read).toBe(true);
  });

  test('refuses to mark another user notification as read with Indonesian 404 message', async () => {
    const { repo, stored } = createMockRepository();
    await expect(
      markNotificationRead('10000000-0000-4000-8000-000000000003', USER_A, WS_1, repo),
    ).rejects.toThrow('Notifikasi tidak ditemukan.');
    expect(stored[2]?.row.is_read).toBe(false);
  });

  test('refuses to mark a notification from another workspace as read with Indonesian 404 message', async () => {
    const { repo, stored } = createMockRepository();
    await expect(
      markNotificationRead('10000000-0000-4000-8000-000000000004', USER_A, WS_1, repo),
    ).rejects.toThrow('Notifikasi tidak ditemukan.');
    expect(stored[3]?.row.is_read).toBe(false);
  });

  test('read-all only touches the owner notifications in the active workspace', async () => {
    const { repo, stored } = createMockRepository();
    expect(await markAllNotificationsRead(USER_A, WS_1, repo)).toBe(1);
    expect(stored[2]?.row.is_read).toBe(false);
    expect(stored[3]?.row.is_read).toBe(false);
  });

  test('sanitizes raw database errors without leaking error.message to clients', () => {
    const originalConsoleError = console.error;
    const capturedLogs: string[] = [];
    console.error = (...args: unknown[]) => {
      capturedLogs.push(args.map(String).join(' '));
    };

    try {
      let caught: unknown;
      try {
        throwSanitizedNotificationsDbError(
          'listPage',
          { code: '42P01', message: 'relation "public.notifications" does not exist' },
          'Gagal memuat notifikasi. Silakan coba lagi.',
        );
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(AppException);
      const appError = caught as AppException;
      expect(appError.statusCode).toBe(500);
      expect(appError.message).toBe('Gagal memuat notifikasi. Silakan coba lagi.');
      expect(appError.message).not.toContain('relation');
      expect(capturedLogs[0]).toBe(
        JSON.stringify({ scope: 'notifications_repository', operation: 'listPage', code: '42P01' }),
      );
      expect(capturedLogs[0]).not.toContain('relation');
    } finally {
      console.error = originalConsoleError;
    }
  });
});

describe('notifications.request', () => {
  const probe = new Hono()
    .get('/', (c) => {
      try {
        return c.json(parseListNotificationsRequest(c));
      } catch (error) {
        const message = error instanceof AppException ? error.message : 'error';
        return c.json({ message }, error instanceof AppException ? error.statusCode : 400);
      }
    })
    .get('/:id', (c) => {
      try {
        return c.json(parseNotificationIdParam(c));
      } catch (error) {
        const message = error instanceof AppException ? error.message : 'error';
        return c.json({ message }, error instanceof AppException ? error.statusCode : 400);
      }
    });

  test('parses is_read, limit, and offset with defaults', async () => {
    expect(await (await probe.request('/?is_read=false')).json()).toEqual({
      is_read: false,
      limit: 50,
      offset: 0,
    });
    expect(await (await probe.request('/?limit=10&offset=20')).json()).toEqual({
      limit: 10,
      offset: 20,
    });
    expect(await (await probe.request('/?offset=10000&limit=100')).json()).toEqual({
      limit: 100,
      offset: 10_000,
    });
    expect(await (await probe.request('/?offset=')).json()).toEqual({
      limit: 50,
      offset: 0,
    });
  });

  test('rejects invalid is_read, limit, offset, and id values with Indonesian messages', async () => {
    const invalidIsRead = await probe.request('/?is_read=yes');
    expect(invalidIsRead.status).toBe(400);
    expect(await invalidIsRead.json()).toEqual({
      message: 'Parameter "is_read" harus bernilai "true" atau "false".',
    });

    const limitZero = await probe.request('/?limit=0');
    expect(limitZero.status).toBe(400);
    expect(await limitZero.json()).toEqual({ message: 'Parameter "limit" minimal 1.' });

    const limitTooHigh = await probe.request('/?limit=101');
    expect(limitTooHigh.status).toBe(400);
    expect(await limitTooHigh.json()).toEqual({ message: 'Parameter "limit" maksimal 100.' });

    const offsetNegative = await probe.request('/?offset=-1');
    expect(offsetNegative.status).toBe(400);
    expect(await offsetNegative.json()).toEqual({ message: 'Parameter "offset" minimal 0.' });

    const offsetTooHigh = await probe.request('/?offset=10001');
    expect(offsetTooHigh.status).toBe(400);
    expect(await offsetTooHigh.json()).toEqual({ message: 'Parameter "offset" maksimal 10000.' });

    const offsetFloat = await probe.request('/?offset=1.5');
    expect(offsetFloat.status).toBe(400);
    expect(await offsetFloat.json()).toEqual({
      message: 'Parameter "offset" harus berupa bilangan bulat.',
    });

    const invalidId = await probe.request('/not-a-uuid');
    expect(invalidId.status).toBe(400);
    expect(await invalidId.json()).toEqual({
      message: 'Parameter "id" harus berupa UUID yang valid.',
    });
  });
});

describe('notifications.route', () => {
  test('requires a login token before the workspace header', async () => {
    expect((await app.request('/api/notifications')).status).toBe(401);
    expect((await app.request('/api/notifications/read-all', { method: 'PATCH' })).status).toBe(401);
  });
});
