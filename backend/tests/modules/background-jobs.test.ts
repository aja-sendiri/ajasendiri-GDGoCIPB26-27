import { describe, expect, test } from 'bun:test';
import { Hono } from 'hono';
import { app } from '../../src/app.js';
import type { JobStatus } from '../../src/jobs/job-queue.dto.js';
import type {
  BackgroundJobRowDto,
  BackgroundJobsRepository,
} from '../../src/modules/background-jobs/background-jobs.dto.js';
import { parseListBackgroundJobsRequest } from '../../src/modules/background-jobs/background-jobs.request.js';
import { toBackgroundJobsListResource } from '../../src/modules/background-jobs/background-jobs.resource.js';
import { listBackgroundJobs } from '../../src/modules/background-jobs/background-jobs.service.js';

const USER_A = '00000000-0000-4000-8000-00000000000a';
const USER_B = '00000000-0000-4000-8000-00000000000b';
const WS_1 = '30000000-0000-4000-8000-000000000001';
const WS_2 = '30000000-0000-4000-8000-000000000002';

function makeRow(id: string, status: JobStatus, lastError: string | null = null): BackgroundJobRowDto {
  return {
    id,
    job_type: 'execute_approved_action',
    ref_id: '50000000-0000-4000-8000-000000000001',
    status,
    progress: status === 'completed' ? 100 : 0,
    attempts: 1,
    max_attempts: 3,
    last_error: lastError,
    created_at: '2026-12-23T10:00:00.000Z',
    updated_at: '2026-12-23T10:00:00.000Z',
  };
}

const stored = [
  { userId: USER_A, workspaceId: WS_1, row: makeRow('10000000-0000-4000-8000-000000000001', 'running') },
  { userId: USER_A, workspaceId: WS_1, row: makeRow('10000000-0000-4000-8000-000000000002', 'completed') },
  { userId: USER_A, workspaceId: WS_1, row: makeRow('10000000-0000-4000-8000-000000000003', 'dead', 'Stok tidak cukup.') },
  { userId: USER_A, workspaceId: WS_1, row: makeRow('10000000-0000-4000-8000-000000000004', 'retrying', 'Koneksi terputus.') },
  { userId: USER_B, workspaceId: WS_1, row: makeRow('10000000-0000-4000-8000-000000000005', 'running') },
  { userId: USER_A, workspaceId: WS_2, row: makeRow('10000000-0000-4000-8000-000000000006', 'running') },
];

const repo: BackgroundJobsRepository = {
  async list(query, userId, workspaceId) {
    return stored
      .filter((item) => item.userId === userId && item.workspaceId === workspaceId)
      .map((item) => item.row)
      .filter((row) => query.status !== 'active' || row.status === 'running')
      .slice(0, query.limit);
  },
};

describe('background-jobs.service', () => {
  test('lists only the owner jobs in the active workspace with public statuses', async () => {
    const { items } = toBackgroundJobsListResource(await listBackgroundJobs({ limit: 20 }, USER_A, WS_1, repo));
    expect(items.map((item) => item.status)).toEqual(['active', 'completed', 'failed', 'queued']);
    expect(items[1]?.progress).toBe(100);
  });

  test('shows the error only for failed jobs', async () => {
    const { items } = toBackgroundJobsListResource(await listBackgroundJobs({ limit: 20 }, USER_A, WS_1, repo));
    expect(items[2]?.error_message).toBe('Stok tidak cukup.');
    expect(items[3]?.error_message).toBeNull();
    expect(items[0]).not.toHaveProperty('last_error');
    expect(items[0]).not.toHaveProperty('payload');
  });

  test('filters by public status', async () => {
    const { items } = toBackgroundJobsListResource(
      await listBackgroundJobs({ status: 'active', limit: 20 }, USER_A, WS_1, repo),
    );
    expect(items.map((item) => item.id)).toEqual(['10000000-0000-4000-8000-000000000001']);
  });
});

describe('background-jobs.request', () => {
  const probe = new Hono().get('/', (c) => {
    try {
      return c.json(parseListBackgroundJobsRequest(c));
    } catch {
      return c.json({ error: true }, 400);
    }
  });

  test('parses status and limit with a default limit', async () => {
    expect(await (await probe.request('/?status=active&limit=5')).json()).toEqual({ status: 'active', limit: 5 });
    expect(await (await probe.request('/')).json()).toEqual({ limit: 20 });
  });

  test('rejects internal or unknown statuses', async () => {
    expect((await probe.request('/?status=dead')).status).toBe(400);
    expect((await probe.request('/?limit=101')).status).toBe(400);
  });
});

describe('background-jobs.route', () => {
  test('requires a login token', async () => {
    expect((await app.request('/api/background-jobs')).status).toBe(401);
  });
});
