import { describe, expect, test } from 'bun:test';
import { Hono } from 'hono';
import { app } from '../../src/app.js';
import type {
  NotificationRowDto,
  NotificationsRepository,
} from '../../src/modules/notifications/notifications.dto.js';
import { parseListNotificationsRequest } from '../../src/modules/notifications/notifications.request.js';
import { toNotificationsListResource } from '../../src/modules/notifications/notifications.resource.js';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../src/modules/notifications/notifications.service.js';

const USER_A = '00000000-0000-4000-8000-00000000000a';
const USER_B = '00000000-0000-4000-8000-00000000000b';

function makeRow(id: string, userId: string, isRead: boolean): NotificationRowDto {
  return {
    id,
    user_id: userId,
    action_draft_id: null,
    channel: 'in_app',
    title: 'Draf menunggu approval',
    body: 'Ada 1 draf PO yang perlu ditinjau.',
    is_read: isRead,
    sent_at: null,
    created_at: '2026-12-22T10:00:00.000Z',
  };
}

const WS_1 = '30000000-0000-4000-8000-000000000001';
const WS_2 = '30000000-0000-4000-8000-000000000002';

interface StoredNotification {
  readonly workspaceId: string;
  row: NotificationRowDto;
}

function createMockRepository(): { repo: NotificationsRepository; stored: StoredNotification[] } {
  const stored: StoredNotification[] = [
    { workspaceId: WS_1, row: makeRow('10000000-0000-4000-8000-000000000001', USER_A, false) },
    { workspaceId: WS_1, row: makeRow('10000000-0000-4000-8000-000000000002', USER_A, true) },
    { workspaceId: WS_1, row: makeRow('10000000-0000-4000-8000-000000000003', USER_B, false) },
    { workspaceId: WS_2, row: makeRow('10000000-0000-4000-8000-000000000004', USER_A, false) },
  ];

  const owned = (userId: string, workspaceId: string) =>
    stored.filter((item) => item.row.user_id === userId && item.workspaceId === workspaceId);

  const repo: NotificationsRepository = {
    async list(query, userId, workspaceId) {
      return owned(userId, workspaceId)
        .map((item) => item.row)
        .filter((row) => query.is_read === undefined || row.is_read === query.is_read)
        .slice(0, query.limit);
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
  test('lists only the owner notifications in the active workspace with an unread count', async () => {
    const { repo } = createMockRepository();
    const result = await listNotifications({ limit: 50 }, USER_A, WS_1, repo);
    const resource = toNotificationsListResource(result);

    expect(resource.items).toHaveLength(2);
    expect(resource.unread_count).toBe(1);
    expect(resource.items[0]).not.toHaveProperty('user_id');
  });

  test('filters by is_read', async () => {
    const { repo } = createMockRepository();
    const result = await listNotifications({ is_read: false, limit: 50 }, USER_A, WS_1, repo);
    expect(result.rows.map((row) => row.is_read)).toEqual([false]);
  });

  test('marks a notification as read', async () => {
    const { repo } = createMockRepository();
    const row = await markNotificationRead('10000000-0000-4000-8000-000000000001', USER_A, WS_1, repo);
    expect(row.is_read).toBe(true);
  });

  test('refuses to mark another user notification as read', async () => {
    const { repo, stored } = createMockRepository();
    await expect(
      markNotificationRead('10000000-0000-4000-8000-000000000003', USER_A, WS_1, repo),
    ).rejects.toThrow('Notification not found');
    expect(stored[2]?.row.is_read).toBe(false);
  });

  test('refuses to mark a notification from another workspace as read', async () => {
    const { repo, stored } = createMockRepository();
    await expect(
      markNotificationRead('10000000-0000-4000-8000-000000000004', USER_A, WS_1, repo),
    ).rejects.toThrow('Notification not found');
    expect(stored[3]?.row.is_read).toBe(false);
  });

  test('read-all only touches the owner notifications in the active workspace', async () => {
    const { repo, stored } = createMockRepository();
    expect(await markAllNotificationsRead(USER_A, WS_1, repo)).toBe(1);
    expect(stored[2]?.row.is_read).toBe(false);
    expect(stored[3]?.row.is_read).toBe(false);
  });
});

describe('notifications.request', () => {
  const probe = new Hono().get('/', (c) => {
    try {
      return c.json(parseListNotificationsRequest(c));
    } catch {
      return c.json({ error: true }, 400);
    }
  });

  test('parses is_read and limit with defaults', async () => {
    expect(await (await probe.request('/?is_read=false')).json()).toEqual({
      is_read: false,
      limit: 50,
    });
    expect(await (await probe.request('/?limit=10')).json()).toEqual({ limit: 10 });
  });

  test('rejects invalid is_read and limit values', async () => {
    expect((await probe.request('/?is_read=yes')).status).toBe(400);
    expect((await probe.request('/?limit=0')).status).toBe(400);
    expect((await probe.request('/?limit=101')).status).toBe(400);
  });
});

describe('notifications.route', () => {
  test('requires a login token before the workspace header', async () => {
    expect((await app.request('/api/notifications')).status).toBe(401);
    expect((await app.request('/api/notifications/read-all', { method: 'PATCH' })).status).toBe(401);
  });
});
