import { describe, expect, test } from 'bun:test';
import { Hono } from 'hono';
import { app } from '../../src/app.js';
import type {
  AuditLogRowDto,
  AuditLogsRepository,
} from '../../src/modules/audit-logs/audit-logs.dto.js';
import { parseListAuditLogsRequest } from '../../src/modules/audit-logs/audit-logs.request.js';
import { toAuditLogsListResource } from '../../src/modules/audit-logs/audit-logs.resource.js';
import { listAuditLogs } from '../../src/modules/audit-logs/audit-logs.service.js';

const USER_A = '00000000-0000-4000-8000-00000000000a';
const USER_B = '00000000-0000-4000-8000-00000000000b';

const WS_1 = '30000000-0000-4000-8000-000000000001';
const WS_2 = '30000000-0000-4000-8000-000000000002';

function makeRow(id: string, userId: string, entityType: string): AuditLogRowDto {
  return {
    id,
    user_id: userId,
    entity_type: entityType,
    entity_id: null,
    event: `${entityType}_created`,
    metadata: {},
    created_at: '2026-12-22T10:00:00.000Z',
  };
}

const stored = [
  { workspaceId: WS_1, row: makeRow('20000000-0000-4000-8000-000000000001', USER_A, 'action_draft') },
  { workspaceId: WS_1, row: makeRow('20000000-0000-4000-8000-000000000002', USER_A, 'context_file') },
  { workspaceId: WS_1, row: makeRow('20000000-0000-4000-8000-000000000003', USER_B, 'action_draft') },
  { workspaceId: WS_2, row: makeRow('20000000-0000-4000-8000-000000000004', USER_A, 'action_draft') },
];

const repo: AuditLogsRepository = {
  async list(query, userId, workspaceId) {
    return stored
      .filter((item) => item.row.user_id === userId && item.workspaceId === workspaceId)
      .map((item) => item.row)
      .filter((row) => query.entity_type === undefined || row.entity_type === query.entity_type)
      .slice(0, query.limit);
  },
};

describe('audit-logs.service', () => {
  test('lists only the owner entries in the active workspace and hides user_id', async () => {
    const resource = toAuditLogsListResource(await listAuditLogs({ limit: 50 }, USER_A, WS_1, repo));
    expect(resource.items).toHaveLength(2);
    expect(resource.items[0]).not.toHaveProperty('user_id');
  });

  test('filters by entity_type', async () => {
    const result = await listAuditLogs({ entity_type: 'action_draft', limit: 50 }, USER_A, WS_1, repo);
    expect(result.map((row) => row.id)).toEqual(['20000000-0000-4000-8000-000000000001']);
  });
});

describe('audit-logs.request', () => {
  const probe = new Hono().get('/', (c) => {
    try {
      return c.json(parseListAuditLogsRequest(c));
    } catch {
      return c.json({ error: true }, 400);
    }
  });

  test('parses entity_type and limit', async () => {
    expect(await (await probe.request('/?entity_type=context_file&limit=5')).json()).toEqual({
      entity_type: 'context_file',
      limit: 5,
    });
  });

  test('rejects unsafe entity_type values', async () => {
    expect((await probe.request('/?entity_type=Drop%20Table')).status).toBe(400);
  });
});

describe('audit-logs.route', () => {
  test('requires a login token', async () => {
    expect((await app.request('/api/audit-logs')).status).toBe(401);
  });
});
