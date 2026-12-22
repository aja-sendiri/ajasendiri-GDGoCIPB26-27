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

function createMockRepository(): { repo: NotificationsRepository; rows: NotificationRowDto[] } {
  const rows = [
    makeRow('10000000-0000-4000-8000-000000000001', USER_A, false),
    makeRow('10000000-0000-4000-8000-000000000002', USER_A, true),
    makeRow('10000000-0000-4000-8000-000000000003', USER_B, false),
  ];

  const repo: NotificationsRepository = {
    async list(query, userId) {
      return rows
        .filter((row) => row.user_id === userId)
        .filter((row) => query.is_read === undefined || row.is_read === query.is_read)
        .slice(0, query.limit);
    },
    async countUnread(userId) {
      return rows.filter((row) => row.user_id === userId && !row.is_read).length;
    },
    async markRead(id, userId) {
      const index = rows.findIndex((row) => row.id === id && row.user_id === userId);
      const current = rows[index];
      if (current === undefined) return null;
      const updated = { ...current, is_read: true };
      rows[index] = updated;
      return updated;
    },
    async markAllRead(userId) {
      let count = 0;
      rows.forEach((row, index) => {
        if (row.user_id === userId && !row.is_read) {
          rows[index] = { ...row, is_read: true };
          count += 1;
        }
      });
      return count;
    },
  };

  return { repo, rows };
}

describe('notifications.service', () => {
  test('lists only the owner notifications with an unread count', async () => {
    const { repo } = createMockRepository();
    const result = await listNotifications({ limit: 50 }, USER_A, repo);
    const resource = toNotificationsListResource(result);

    expect(resource.items).toHaveLength(2);
    expect(resource.unread_count).toBe(1);
    expect(resource.items[0]).not.toHaveProperty('user_id');
  });

  test('filters by is_read', async () => {
    const { repo } = createMockRepository();
    const result = await listNotifications({ is_read: false, limit: 50 }, USER_A, repo);
    expect(result.rows.map((row) => row.is_read)).toEqual([false]);
  });

  test('marks a notification as read', async () => {
    const { repo } = createMockRepository();
    const row = await markNotificationRead('10000000-0000-4000-8000-000000000001', USER_A, repo);
    expect(row.is_read).toBe(true);
  });

  test('refuses to mark another user notification as read', async () => {
    const { repo, rows } = createMockRepository();
    await expect(
      markNotificationRead('10000000-0000-4000-8000-000000000003', USER_A, repo),
    ).rejects.toThrow('Notification not found');
    expect(rows[2]?.is_read).toBe(false);
  });

  test('marks all of the owner notifications as read only', async () => {
    const { repo, rows } = createMockRepository();
    expect(await markAllNotificationsRead(USER_A, repo)).toBe(1);
    expect(rows[2]?.is_read).toBe(false);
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
  test('requires a login token', async () => {
    expect((await app.request('/api/notifications')).status).toBe(401);
    expect((await app.request('/api/notifications/read-all', { method: 'PATCH' })).status).toBe(401);
  });
});
