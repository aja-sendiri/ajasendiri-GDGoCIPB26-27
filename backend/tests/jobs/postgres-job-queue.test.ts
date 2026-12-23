import { describe, expect, test } from 'bun:test';
import type { JobRecord, SqlQueryExecutor } from '../../src/jobs/job-queue.dto.js';
import {
  computeBackoffDelayMs,
  createPostgresJobQueue,
  sanitizeJobError,
} from '../../src/jobs/postgres-job-queue.js';

interface RecordedQuery {
  readonly text: string;
  readonly values: readonly unknown[];
}

function createFakeJobStore() {
  const jobs: JobRecord[] = [];
  const queries: RecordedQuery[] = [];
  let seq = 0;

  const executor: SqlQueryExecutor = {
    async query(text, values = []) {
      queries.push({ text, values });
      const normalized = text.replace(/\s+/g, ' ').trim().toLowerCase();

      if (normalized.startsWith('insert into public.job_queue')) {
        const jobType = values[0] as JobRecord['job_type'];
        const workspaceId = typeof values[1] === 'string' ? values[1] : null;
        const payload = JSON.parse(String(values[2] ?? '{}')) as Record<string, unknown>;
        const idempotencyKey = String(values[3]);
        const maxAttempts = Number(values[4]);
        const runAfter = String(values[5]);

        if (jobs.some((job) => job.idempotency_key === idempotencyKey)) {
          return [];
        }

        seq += 1;
        const nowIso = new Date().toISOString();
        const created: JobRecord = {
          id: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
          job_type: jobType,
          workspace_id: workspaceId,
          payload,
          idempotency_key: idempotencyKey,
          status: 'queued',
          attempts: 0,
          max_attempts: maxAttempts,
          run_after: runAfter,
          locked_at: null,
          locked_until: null,
          worker_id: null,
          last_error: null,
          created_at: nowIso,
          updated_at: nowIso,
        };
        jobs.push(created);
        return [created];
      }

      if (normalized.startsWith('select ') && normalized.includes('where idempotency_key = $1')) {
        const idempotencyKey = String(values[0]);
        const found = jobs.find((job) => job.idempotency_key === idempotencyKey);
        return found === undefined ? [] : [found];
      }

      if (normalized.includes('for update skip locked')) {
        const workerId = String(values[0]);
        const leaseSeconds = Number(values[1]);
        const nowMs = Date.now();
        const index = jobs.findIndex(
          (job) =>
            (job.status === 'queued' || job.status === 'retrying') &&
            new Date(job.run_after).getTime() <= nowMs,
        );
        const current = jobs[index];
        if (index === -1 || current === undefined) {
          return [];
        }

        const updated: JobRecord = {
          ...current,
          status: 'running',
          attempts: current.attempts + 1,
          locked_at: new Date(nowMs).toISOString(),
          locked_until: new Date(nowMs + leaseSeconds * 1000).toISOString(),
          worker_id: workerId,
          updated_at: new Date(nowMs).toISOString(),
        };
        jobs[index] = updated;
        return [updated];
      }

      if (normalized.includes("set status = 'completed'")) {
        const jobId = String(values[0]);
        const workerId = String(values[1]);
        const index = jobs.findIndex(
          (job) => job.id === jobId && job.status === 'running' && job.worker_id === workerId,
        );
        const current = jobs[index];
        if (index === -1 || current === undefined) {
          return [];
        }

        jobs[index] = {
          ...current,
          status: 'completed',
          locked_at: null,
          locked_until: null,
          worker_id: null,
        };
        return [{ id: jobId }];
      }

      if (normalized.includes("when attempts >= max_attempts then 'dead' else 'retrying'") && normalized.includes('last_error = $3')) {
        const jobId = String(values[0]);
        const workerId = String(values[1]);
        const lastError = String(values[2]);
        const index = jobs.findIndex(
          (job) => job.id === jobId && job.status === 'running' && job.worker_id === workerId,
        );
        const current = jobs[index];
        if (index === -1 || current === undefined) {
          return [];
        }

        const isDead = current.attempts >= current.max_attempts;
        const nextStatus = isDead ? 'dead' : 'retrying';
        const nextRunAfter = isDead
          ? current.run_after
          : new Date(Date.now() + computeBackoffDelayMs(current.attempts)).toISOString();

        jobs[index] = {
          ...current,
          status: nextStatus,
          run_after: nextRunAfter,
          locked_at: null,
          locked_until: null,
          worker_id: null,
          last_error: lastError,
        };
        return [{ status: nextStatus, run_after: nextRunAfter, last_error: lastError }];
      }

      if (normalized.includes('locked_until <= now()')) {
        const nowMs = Date.now();
        const reclaimed: { id: string }[] = [];
        for (let i = 0; i < jobs.length; i += 1) {
          const current = jobs[i];
          if (
            current !== undefined &&
            current.status === 'running' &&
            current.locked_until !== null &&
            new Date(current.locked_until).getTime() <= nowMs
          ) {
            const isDead = current.attempts >= current.max_attempts;
            jobs[i] = {
              ...current,
              status: isDead ? 'dead' : 'retrying',
              run_after: isDead ? current.run_after : new Date(nowMs).toISOString(),
              locked_at: null,
              locked_until: null,
              worker_id: null,
              last_error: current.last_error ?? 'Worker lease expired before completion.',
            };
            reclaimed.push({ id: current.id });
          }
        }
        return reclaimed;
      }

      if (normalized.includes('set locked_until = now()')) {
        const jobId = String(values[0]);
        const workerId = String(values[1]);
        const leaseSeconds = Number(values[2]);
        const index = jobs.findIndex(
          (job) => job.id === jobId && job.status === 'running' && job.worker_id === workerId,
        );
        const current = jobs[index];
        if (index === -1 || current === undefined) {
          return [];
        }

        jobs[index] = {
          ...current,
          locked_until: new Date(Date.now() + leaseSeconds * 1000).toISOString(),
        };
        return [{ id: jobId }];
      }

      throw new Error(`Unexpected SQL in test fake: ${normalized}`);
    },
  };

  return { jobs, queries, executor };
}

describe('postgres job queue adapter', () => {
  test('sanitizeJobError strips secrets, urls, stacks, and caps length', () => {
    const dirty = new Error(
      'Failed calling https://user:pass@secret.example.com/v1 with Bearer tok123 sk-abcdefghijklmnop\n    at secret.ts:10:2',
    );
    const cleaned = sanitizeJobError(dirty);
    expect(cleaned).not.toContain('secret.example.com');
    expect(cleaned).not.toContain('tok123');
    expect(cleaned).not.toContain('sk-abcdefghijklmnop');
    expect(cleaned).not.toContain('secret.ts');
    expect(cleaned).toContain('[url]');
    expect(cleaned).toContain('Bearer [redacted]');
    expect(cleaned).toContain('[redacted]');

    const long = sanitizeJobError('x'.repeat(500), 80);
    expect(long.length).toBe(80);
    expect(long.endsWith('...')).toBe(true);
    expect(sanitizeJobError('')).toBe('Job execution failed.');

    const headerSecrets = sanitizeJobError(
      'Basic dXNlcjpwYXNz api_key=mysecret1 x-api-key: key123 x-goog-api-key: goog456 password=pw789 token=tok000',
    );
    expect(headerSecrets).not.toContain('dXNlcjpwYXNz');
    expect(headerSecrets).not.toContain('mysecret1');
    expect(headerSecrets).not.toContain('key123');
    expect(headerSecrets).not.toContain('goog456');
    expect(headerSecrets).not.toContain('pw789');
    expect(headerSecrets).not.toContain('tok000');
  });

  test('computeBackoffDelayMs scales exponentially and caps at maxMs', () => {
    expect(computeBackoffDelayMs(1)).toBe(5_000);
    expect(computeBackoffDelayMs(2)).toBe(10_000);
    expect(computeBackoffDelayMs(3)).toBe(20_000);
    expect(computeBackoffDelayMs(10)).toBe(300_000);
  });

  test('enqueue supports transactional handle and duplicate idempotency without throwing', async () => {
    const primary = createFakeJobStore();
    const txStore = createFakeJobStore();
    const queue = createPostgresJobQueue(primary.executor);

    const payload = {
      run_id: '11111111-1111-4111-8111-111111111111',
      conversation_id: '22222222-2222-4222-8222-222222222222',
      user_id: '33333333-3333-4333-8333-333333333333',
      workspace_id: '66666666-6666-4666-8666-666666666666',
      trigger_message_id: '44444444-4444-4444-8444-444444444444',
    };

    const first = await queue.enqueueAgentRun(payload, { tx: txStore.executor });
    const duplicate = await queue.enqueueAgentRun(payload, { tx: txStore.executor });

    expect(primary.queries.length).toBe(0);
    expect(txStore.jobs.length).toBe(1);
    expect(duplicate.id).toBe(first.id);
    expect(first.workspace_id).toBe(payload.workspace_id);
    expect(first.idempotency_key).toBe(`agent_run:${payload.run_id}`);

    const action = await queue.enqueueApprovedAction({
      draft_id: '55555555-5555-4555-8555-555555555555',
      user_id: '33333333-3333-4333-8333-333333333333',
      workspace_id: '66666666-6666-4666-8666-666666666666',
    });
    expect(action.job_type).toBe('execute_approved_action');
    expect(action.workspace_id).toBe('66666666-6666-4666-8666-666666666666');
    expect(action.idempotency_key).toBe('exec:55555555-5555-4555-8555-555555555555');

    const emailPayload = {
      draft_id: '55555555-5555-4555-8555-555555555555',
      user_id: '33333333-3333-4333-8333-333333333333',
      workspace_id: '66666666-6666-4666-8666-666666666666',
    };
    const contactEmail = await queue.enqueueSendEmail(emailPayload);
    const ownerEmail = await queue.enqueueSendEmail({
      ...emailPayload,
      notification_id: '77777777-7777-4777-8777-777777777777',
    });
    expect((await queue.enqueueSendEmail(emailPayload)).id).toBe(contactEmail.id);
    expect(contactEmail.idempotency_key).toBe(`email:contact:${emailPayload.draft_id}`);
    expect(ownerEmail.idempotency_key).toBe(`email:owner:${emailPayload.draft_id}`);

    const insertValues = (store: ReturnType<typeof createFakeJobStore>) =>
      store.queries.find((entry) => entry.text.includes('insert into public.job_queue'))?.values;
    expect(insertValues(txStore)?.slice(6)).toEqual([payload.user_id, payload.run_id]);
    expect(insertValues(primary)?.slice(6)).toEqual([
      '33333333-3333-4333-8333-333333333333',
      '55555555-5555-4555-8555-555555555555',
    ]);
  });

  test('claim uses SKIP LOCKED, renewLease/completeJob respect worker ownership, and failJob retries then dead-letters', async () => {
    const store = createFakeJobStore();
    const queue = createPostgresJobQueue(store.executor);

    const enqueued = await queue.enqueueApprovedAction(
      {
        draft_id: '55555555-5555-4555-8555-555555555555',
        user_id: '33333333-3333-4333-8333-333333333333',
        workspace_id: '66666666-6666-4666-8666-666666666666',
      },
      { maxAttempts: 2 },
    );

    const claimed = await queue.claimNextJob('worker-a', 60);
    expect(claimed?.id).toBe(enqueued.id);
    expect(claimed?.attempts).toBe(1);
    expect(
      store.queries.some((query) =>
        query.text.toLowerCase().includes('for update skip locked'),
      ),
    ).toBe(true);

    expect(await queue.claimNextJob('worker-b', 60)).toBeNull();
    expect(await queue.renewLease(enqueued.id, 'worker-b', 60)).toBe(false);
    expect(await queue.renewLease(enqueued.id, 'worker-a', 120)).toBe(true);
    expect(await queue.completeJob(enqueued.id, 'worker-b')).toBe(false);

    const retryResult = await queue.failJob(
      enqueued.id,
      'worker-a',
      new Error('Upstream failed sk-secret-value https://internal.local/api'),
    );
    expect(retryResult?.status).toBe('retrying');
    expect(retryResult?.runAfter).not.toBeNull();
    expect(retryResult?.lastError).not.toContain('sk-secret-value');
    expect(retryResult?.lastError).not.toContain('internal.local');

    if (store.jobs[0] !== undefined) {
      store.jobs[0] = {
        ...store.jobs[0],
        run_after: new Date(Date.now() - 1000).toISOString(),
      };
    }

    const reclaimedClaim = await queue.claimNextJob('worker-b', 60);
    expect(reclaimedClaim?.attempts).toBe(2);

    const deadResult = await queue.failJob(enqueued.id, 'worker-b', new Error('Final failure'));
    expect(deadResult?.status).toBe('dead');
    expect(deadResult?.runAfter).toBeNull();
  });

  test('reclaimExpiredLeases recovers stale running jobs safely', async () => {
    const store = createFakeJobStore();
    const queue = createPostgresJobQueue(store.executor);

    await queue.enqueueApprovedAction(
      {
        draft_id: '55555555-5555-4555-8555-555555555555',
        user_id: '33333333-3333-4333-8333-333333333333',
        workspace_id: '66666666-6666-4666-8666-666666666666',
      },
      { maxAttempts: 2 },
    );

    const claimed = await queue.claimNextJob('worker-dead', 30);
    expect(claimed).not.toBeNull();

    if (store.jobs[0] !== undefined) {
      store.jobs[0] = {
        ...store.jobs[0],
        locked_until: new Date(Date.now() - 5000).toISOString(),
      };
    }

    const reclaimedCount = await queue.reclaimExpiredLeases();
    expect(reclaimedCount).toBe(1);
    expect(store.jobs[0]?.status).toBe('retrying');
    expect(store.jobs[0]?.worker_id).toBeNull();

    const completedClaim = await queue.claimNextJob('worker-live', 30);
    expect(completedClaim?.id).toBe(claimed?.id);
    expect(await queue.completeJob(completedClaim?.id ?? '', 'worker-live')).toBe(true);
    expect(
      store.queries.some(
        (entry) => entry.text.includes("set status = 'completed'") && entry.text.includes('progress = 100'),
      ),
    ).toBe(true);
    expect(store.jobs[0]?.status).toBe('completed');
  });
});
