import { describe, expect, test } from 'bun:test';
import type {
  FailJobResult,
  JobQueue,
  JobRecord,
} from '../../src/jobs/job-queue.dto.js';
import {
  createWorkerRunner,
  type WorkerLogEntry,
} from '../../src/jobs/worker-runner.js';

function makeJob(overrides: Partial<JobRecord> = {}): JobRecord {
  const nowIso = new Date().toISOString();
  return {
    id: '11111111-1111-4111-8111-111111111111',
    job_type: 'agent_run',
    workspace_id: null,
    payload: { run_id: '22222222-2222-4222-8222-222222222222', secret_prompt: 'do-not-log' },
    idempotency_key: 'agent_run:22222222-2222-4222-8222-222222222222',
    status: 'running',
    attempts: 1,
    max_attempts: 2,
    run_after: nowIso,
    locked_at: nowIso,
    locked_until: new Date(Date.now() + 60_000).toISOString(),
    worker_id: 'worker-test',
    last_error: null,
    created_at: nowIso,
    updated_at: nowIso,
    ...overrides,
  };
}

function createFakeQueue(initialJobs: JobRecord[]) {
  const pending = [...initialJobs];
  const completed: string[] = [];
  const failed: Array<{ id: string; error: unknown; result: FailJobResult }> = [];
  let renewCount = 0;
  let reclaimCount = 0;
  let claimCalls = 0;

  const queue: JobQueue = {
    async enqueueAgentRun(payload) {
      return makeJob({ payload: { ...payload } });
    },
    async enqueueApprovedAction(payload) {
      return makeJob({ job_type: 'execute_approved_action', payload: { ...payload } });
    },
    async claimNextJob(workerId) {
      claimCalls += 1;
      const next = pending.shift();
      if (next === undefined) {
        return null;
      }
      return {
        ...next,
        status: 'running',
        worker_id: workerId,
      };
    },
    async completeJob(jobId) {
      completed.push(jobId);
      return true;
    },
    async failJob(jobId, _workerId, error) {
      const target = initialJobs.find((job) => job.id === jobId);
      const isDead = target !== undefined && target.attempts >= target.max_attempts;
      const result: FailJobResult = {
        status: isDead ? 'dead' : 'retrying',
        runAfter: isDead ? null : new Date(Date.now() + 5_000).toISOString(),
        lastError: typeof error === 'string' ? error : 'error',
      };
      failed.push({ id: jobId, error, result });
      return result;
    },
    async reclaimExpiredLeases() {
      reclaimCount += 1;
      return 0;
    },
    async renewLease() {
      renewCount += 1;
      return true;
    },
  };

  return {
    queue,
    completed,
    failed,
    getRenewCount: () => renewCount,
    getReclaimCount: () => reclaimCount,
    getClaimCalls: () => claimCalls,
  };
}

describe('worker runner', () => {
  test('dispatches jobs by type and marks completed without logging payloads', async () => {
    const agentJob = makeJob({ id: 'job-agent', job_type: 'agent_run' });
    const execJob = makeJob({ id: 'job-exec', job_type: 'execute_approved_action' });
    const fake = createFakeQueue([agentJob, execJob]);
    const logs: WorkerLogEntry[] = [];
    const dispatched: string[] = [];

    const runner = createWorkerRunner({
      queue: fake.queue,
      handlers: {
        async agent_run(ctx) {
          dispatched.push(`agent:${ctx.job.id}`);
        },
        async execute_approved_action(ctx) {
          dispatched.push(`exec:${ctx.job.id}`);
        },
      },
      workerId: 'worker-test',
      pollIntervalMs: 50,
      leaseSeconds: 60,
      concurrency: 1,
      onLog: (entry) => logs.push(entry),
    });

    expect(await runner.processOne()).toBe(true);
    expect(await runner.processOne()).toBe(true);
    expect(await runner.processOne()).toBe(false);

    expect(dispatched).toEqual(['agent:job-agent', 'exec:job-exec']);
    expect(fake.completed).toEqual(['job-agent', 'job-exec']);
    expect(JSON.stringify(logs)).not.toContain('do-not-log');
  });

  test('transitions failing jobs to retrying and dead-letter with sanitized errors', async () => {
    const retryJob = makeJob({ id: 'job-retry', attempts: 1, max_attempts: 2 });
    const deadJob = makeJob({ id: 'job-dead', attempts: 2, max_attempts: 2 });
    const fake = createFakeQueue([retryJob, deadJob]);
    const logs: WorkerLogEntry[] = [];

    const runner = createWorkerRunner({
      queue: fake.queue,
      handlers: {
        async agent_run(ctx) {
          throw new Error(
            `boom ${ctx.job.id} Bearer sk-secret-12345678 https://internal.example.com`,
          );
        },
        async execute_approved_action() {
          return;
        },
      },
      workerId: 'worker-test',
      pollIntervalMs: 50,
      leaseSeconds: 60,
      concurrency: 1,
      onLog: (entry) => logs.push(entry),
    });

    await runner.processOne();
    await runner.processOne();

    expect(fake.failed.length).toBe(2);
    expect(fake.failed[0]?.result.status).toBe('retrying');
    expect(fake.failed[1]?.result.status).toBe('dead');

    const serializedLogs = JSON.stringify(logs);
    expect(serializedLogs).not.toContain('sk-secret-12345678');
    expect(serializedLogs).not.toContain('internal.example.com');
  });

  test('renews leases during long-running jobs and drains in-flight work on graceful stop', async () => {
    const slowJob = makeJob({ id: 'job-slow' });
    const fake = createFakeQueue([slowJob]);
    const logs: WorkerLogEntry[] = [];
    let releaseJob!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseJob = resolve;
    });
    let startedResolve!: () => void;
    const started = new Promise<void>((resolve) => {
      startedResolve = resolve;
    });

    const runner = createWorkerRunner({
      queue: fake.queue,
      handlers: {
        async agent_run() {
          startedResolve();
          await gate;
        },
        async execute_approved_action() {
          return;
        },
      },
      workerId: 'worker-test',
      pollIntervalMs: 25,
      leaseSeconds: 15,
      concurrency: 2,
      heartbeatIntervalMs: 50,
      reclaimIntervalMs: 500,
      onLog: (entry) => logs.push(entry),
    });

    runner.start();
    await started;
    await new Promise((resolve) => setTimeout(resolve, 130));

    expect(fake.getReclaimCount()).toBeGreaterThanOrEqual(1);
    expect(fake.getRenewCount()).toBeGreaterThanOrEqual(1);
    expect(runner.getActiveCount()).toBe(1);

    const stopPromise = runner.stop();
    const callsAtStop = fake.getClaimCalls();
    releaseJob();
    await stopPromise;

    expect(runner.getActiveCount()).toBe(0);
    expect(fake.completed).toEqual(['job-slow']);
    expect(fake.getClaimCalls()).toBe(callsAtStop);
    expect(logs.some((entry) => entry.event === 'worker_stopped')).toBe(true);
  });

  test('aborts job and skips completeJob/failJob when renewLease returns false', async () => {
    const job = makeJob({ id: 'job-lease-lost' });
    const logs: WorkerLogEntry[] = [];
    let completeCalls = 0;
    let failCalls = 0;
    let signalAborted = false;

    const queue: JobQueue = {
      async enqueueAgentRun(payload) {
        return makeJob({ payload: { ...payload } });
      },
      async enqueueApprovedAction(payload) {
        return makeJob({ job_type: 'execute_approved_action', payload: { ...payload } });
      },
      async claimNextJob() {
        return job;
      },
      async completeJob() {
        completeCalls += 1;
        return false;
      },
      async failJob() {
        failCalls += 1;
        return null;
      },
      async reclaimExpiredLeases() {
        return 0;
      },
      async renewLease() {
        return false;
      },
    };

    const runner = createWorkerRunner({
      queue,
      handlers: {
        async agent_run({ signal }) {
          await new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, 250);
            signal.addEventListener(
              'abort',
              () => {
                signalAborted = true;
                clearTimeout(timer);
                resolve();
              },
              { once: true },
            );
          });
        },
        async execute_approved_action() {
          return;
        },
      },
      workerId: 'worker-test',
      pollIntervalMs: 50,
      leaseSeconds: 15,
      concurrency: 1,
      heartbeatIntervalMs: 50,
      onLog: (entry) => logs.push(entry),
    });

    await runner.processOne();
    expect(signalAborted).toBe(true);
    expect(completeCalls).toBe(0);
    expect(failCalls).toBe(0);
    expect(logs.some((entry) => entry.event === 'lease_renew_failed')).toBe(true);
    expect(logs.some((entry) => entry.event === 'job_completed')).toBe(false);
  });

  test('does not log job_completed when completeJob returns false', async () => {
    const job = makeJob({ id: 'job-complete-lost' });
    const logs: WorkerLogEntry[] = [];
    const queue: JobQueue = {
      async enqueueAgentRun(payload) {
        return makeJob({ payload: { ...payload } });
      },
      async enqueueApprovedAction(payload) {
        return makeJob({ job_type: 'execute_approved_action', payload: { ...payload } });
      },
      async claimNextJob() {
        return job;
      },
      async completeJob() {
        return false;
      },
      async failJob() {
        return null;
      },
      async reclaimExpiredLeases() {
        return 0;
      },
      async renewLease() {
        return true;
      },
    };

    const runner = createWorkerRunner({
      queue,
      handlers: {
        async agent_run() {
          return;
        },
        async execute_approved_action() {
          return;
        },
      },
      workerId: 'worker-test',
      pollIntervalMs: 50,
      leaseSeconds: 15,
      concurrency: 1,
      onLog: (entry) => logs.push(entry),
    });

    await runner.processOne();
    expect(logs.some((entry) => entry.event === 'job_completed')).toBe(false);
    expect(logs.some((entry) => entry.event === 'lease_renew_failed')).toBe(true);
  });

  test('stop waits for in-flight claimNextJob and drains claimed job before returning', async () => {
    const job = makeJob({ id: 'job-in-flight-claim' });
    let claimStartedResolve!: () => void;
    const claimStarted = new Promise<void>((resolve) => {
      claimStartedResolve = resolve;
    });
    let releaseClaim!: () => void;
    const claimGate = new Promise<void>((resolve) => {
      releaseClaim = resolve;
    });
    let claimedOnce = false;
    let handlerCompleted = false;
    const logs: WorkerLogEntry[] = [];

    const queue: JobQueue = {
      async enqueueAgentRun(payload) {
        return makeJob({ payload: { ...payload } });
      },
      async enqueueApprovedAction(payload) {
        return makeJob({ job_type: 'execute_approved_action', payload: { ...payload } });
      },
      async claimNextJob() {
        if (claimedOnce) {
          return null;
        }
        claimedOnce = true;
        claimStartedResolve();
        await claimGate;
        return job;
      },
      async completeJob() {
        return true;
      },
      async failJob() {
        return null;
      },
      async reclaimExpiredLeases() {
        return 0;
      },
      async renewLease() {
        return true;
      },
    };

    const runner = createWorkerRunner({
      queue,
      handlers: {
        async agent_run() {
          await new Promise((resolve) => setTimeout(resolve, 40));
          handlerCompleted = true;
        },
        async execute_approved_action() {
          return;
        },
      },
      workerId: 'worker-test',
      pollIntervalMs: 50,
      leaseSeconds: 60,
      concurrency: 1,
      onLog: (entry) => logs.push(entry),
    });

    runner.start();
    await claimStarted;
    const stopPromise = runner.stop();
    releaseClaim();
    await stopPromise;

    expect(handlerCompleted).toBe(true);
    expect(runner.getActiveCount()).toBe(0);
    expect(logs.some((entry) => entry.event === 'worker_stopped')).toBe(true);
  });

  test('ignores late renewLease false resolution after job has completed', async () => {
    const job = makeJob({ id: 'job-late-renew' });
    let resolveRenew!: (value: boolean) => void;
    const logs: WorkerLogEntry[] = [];

    const queue: JobQueue = {
      async enqueueAgentRun(payload) {
        return makeJob({ payload: { ...payload } });
      },
      async enqueueApprovedAction(payload) {
        return makeJob({ job_type: 'execute_approved_action', payload: { ...payload } });
      },
      async claimNextJob() {
        return job;
      },
      async completeJob() {
        return true;
      },
      async failJob() {
        return null;
      },
      async reclaimExpiredLeases() {
        return 0;
      },
      async renewLease() {
        return new Promise<boolean>((resolve) => {
          resolveRenew = resolve;
        });
      },
    };

    const runner = createWorkerRunner({
      queue,
      handlers: {
        async agent_run() {
          await new Promise((resolve) => setTimeout(resolve, 80));
        },
        async execute_approved_action() {
          return;
        },
      },
      workerId: 'worker-test',
      pollIntervalMs: 50,
      leaseSeconds: 15,
      concurrency: 1,
      heartbeatIntervalMs: 50,
      onLog: (entry) => logs.push(entry),
    });

    await runner.processOne();
    resolveRenew(false);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(logs.some((entry) => entry.event === 'job_completed')).toBe(true);
    expect(logs.some((entry) => entry.event === 'lease_renew_failed')).toBe(false);
  });

  test('continues polling and completes subsequent jobs after poll tick fires at full concurrency', async () => {
    const pendingJobs: JobRecord[] = [
      makeJob({ id: 'job-seq-1' }),
      makeJob({ id: 'job-seq-2' }),
    ];
    const completedIds: string[] = [];

    const queue: JobQueue = {
      async enqueueAgentRun(payload) {
        return makeJob({ payload: { ...payload } });
      },
      async enqueueApprovedAction(payload) {
        return makeJob({ job_type: 'execute_approved_action', payload: { ...payload } });
      },
      async claimNextJob() {
        return pendingJobs.shift() ?? null;
      },
      async completeJob(jobId) {
        completedIds.push(jobId);
        return true;
      },
      async failJob() {
        return null;
      },
      async reclaimExpiredLeases() {
        return 0;
      },
      async renewLease() {
        return true;
      },
    };

    const runner = createWorkerRunner({
      queue,
      handlers: {
        async agent_run({ job }) {
          if (job.id === 'job-seq-1') {
            await new Promise((resolve) => setTimeout(resolve, 140));
          }
        },
        async execute_approved_action() {
          return;
        },
      },
      workerId: 'worker-concurrency-test',
      pollIntervalMs: 30,
      leaseSeconds: 30,
      concurrency: 1,
      onLog: () => {
        return;
      },
    });

    runner.start();
    const deadline = Date.now() + 600;
    while (completedIds.length < 2 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
    await runner.stop();

    expect(completedIds).toEqual(['job-seq-1', 'job-seq-2']);
  });
});
