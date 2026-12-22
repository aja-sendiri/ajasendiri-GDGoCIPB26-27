import type { JobQueue, JobRecord, JobType } from './job-queue.dto.js';
import { sanitizeJobError } from './postgres-job-queue.js';

export interface JobHandlerContext {
  readonly workerId: string;
  readonly signal: AbortSignal;
  readonly job: JobRecord;
}

export type JobHandler = (context: JobHandlerContext) => Promise<void>;

export type JobHandlerRegistry = Record<JobType, JobHandler>;

export interface WorkerLogEntry {
  readonly level: 'info' | 'error';
  readonly event:
    | 'worker_started'
    | 'worker_stopping'
    | 'worker_stopped'
    | 'job_claimed'
    | 'job_completed'
    | 'job_failed'
    | 'lease_renew_failed'
    | 'lease_reclaimed'
    | 'poll_error'
    | 'reclaim_error';
  readonly workerId: string;
  readonly jobId?: string | undefined;
  readonly jobType?: JobType | undefined;
  readonly attempt?: number | undefined;
  readonly status?: 'retrying' | 'dead' | undefined;
  readonly reclaimedCount?: number | undefined;
  readonly error?: string | undefined;
}

export interface WorkerRunnerOptions {
  readonly queue: JobQueue;
  readonly handlers: JobHandlerRegistry;
  readonly workerId: string;
  readonly pollIntervalMs: number;
  readonly leaseSeconds: number;
  readonly concurrency: number;
  readonly heartbeatIntervalMs?: number | undefined;
  readonly reclaimIntervalMs?: number | undefined;
  readonly onLog?: ((entry: WorkerLogEntry) => void) | undefined;
}

export interface WorkerRunner {
  start(): void;
  stop(): Promise<void>;
  processOne(): Promise<boolean>;
  getActiveCount(): number;
}

function defaultLogger(entry: WorkerLogEntry): void {
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (entry.level === 'error') {
    console.error(line);
    return;
  }
  console.log(line);
}

export function createWorkerRunner(options: WorkerRunnerOptions): WorkerRunner {
  const {
    queue,
    handlers,
    workerId,
    pollIntervalMs,
    leaseSeconds,
    concurrency,
  } = options;
  const safeConcurrency = Math.max(1, Math.trunc(concurrency));
  const safePollMs = Math.max(10, Math.trunc(pollIntervalMs));
  const safeLeaseSeconds = Math.max(15, Math.trunc(leaseSeconds));
  const heartbeatMs = Math.max(
    50,
    Math.trunc(options.heartbeatIntervalMs ?? Math.floor((safeLeaseSeconds * 1000) / 3)),
  );
  const reclaimMs = Math.max(
    500,
    Math.trunc(options.reclaimIntervalMs ?? Math.floor((safeLeaseSeconds * 1000) / 2)),
  );
  const log = options.onLog ?? defaultLogger;

  let started = false;
  let stopping = false;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;
  let reclaimTimer: ReturnType<typeof setInterval> | null = null;
  const inFlight = new Set<Promise<void>>();
  let claimLoopPromise: Promise<void> | null = null;

  async function executeClaimedJob(job: JobRecord): Promise<void> {
    const abortController = new AbortController();
    let heartbeatBusy = false;
    let leaseLost = false;
    let finished = false;

    const handleLeaseLoss = (error?: unknown): void => {
      if (leaseLost || finished) {
        return;
      }
      leaseLost = true;
      clearInterval(heartbeatTimer);
      abortController.abort(new Error('Job lease lost.'));
      log({
        level: 'error',
        event: 'lease_renew_failed',
        workerId,
        jobId: job.id,
        jobType: job.job_type,
        error:
          error !== undefined
            ? sanitizeJobError(error)
            : 'Worker lease is no longer owned by this process.',
      });
    };

    const heartbeatTimer = setInterval(() => {
      if (heartbeatBusy || leaseLost || finished) {
        return;
      }
      heartbeatBusy = true;
      void queue
        .renewLease(job.id, workerId, safeLeaseSeconds)
        .then((renewed) => {
          if (finished) {
            return;
          }
          if (!renewed) {
            handleLeaseLoss();
          }
        })
        .catch((error: unknown) => {
          if (finished) {
            return;
          }
          log({
            level: 'error',
            event: 'lease_renew_failed',
            workerId,
            jobId: job.id,
            jobType: job.job_type,
            error: sanitizeJobError(error),
          });
        })
        .finally(() => {
          heartbeatBusy = false;
        });
    }, heartbeatMs);

    try {
      log({
        level: 'info',
        event: 'job_claimed',
        workerId,
        jobId: job.id,
        jobType: job.job_type,
        attempt: job.attempts,
      });

      const handler = handlers[job.job_type];
      await handler({
        workerId,
        signal: abortController.signal,
        job,
      });

      if (leaseLost) {
        return;
      }

      const completed = await queue.completeJob(job.id, workerId);
      if (!completed) {
        handleLeaseLoss();
        return;
      }

      log({
        level: 'info',
        event: 'job_completed',
        workerId,
        jobId: job.id,
        jobType: job.job_type,
        attempt: job.attempts,
      });
    } catch (error: unknown) {
      if (leaseLost) {
        return;
      }

      const sanitizedError = sanitizeJobError(error);
      let failedStatus: 'retrying' | 'dead' | undefined;
      try {
        const result = await queue.failJob(job.id, workerId, sanitizedError);
        failedStatus = result?.status;
      } catch (failError: unknown) {
        log({
          level: 'error',
          event: 'job_failed',
          workerId,
          jobId: job.id,
          jobType: job.job_type,
          attempt: job.attempts,
          error: sanitizeJobError(failError),
        });
        return;
      }

      log({
        level: 'error',
        event: 'job_failed',
        workerId,
        jobId: job.id,
        jobType: job.job_type,
        attempt: job.attempts,
        ...(failedStatus !== undefined ? { status: failedStatus } : {}),
        error: sanitizedError,
      });
    } finally {
      finished = true;
      clearInterval(heartbeatTimer);
    }
  }

  function trackJob(job: JobRecord): void {
    const task = executeClaimedJob(job).finally(() => {
      inFlight.delete(task);
    });
    inFlight.add(task);
  }

  async function processOne(): Promise<boolean> {
    if (stopping || inFlight.size >= safeConcurrency) {
      return false;
    }

    const job = await queue.claimNextJob(workerId, safeLeaseSeconds);
    if (job === null) {
      return false;
    }

    await executeClaimedJob(job);
    return true;
  }

  async function runReclaimPass(): Promise<void> {
    if (stopping) {
      return;
    }

    try {
      const reclaimedCount = await queue.reclaimExpiredLeases();
      if (reclaimedCount > 0) {
        log({
          level: 'info',
          event: 'lease_reclaimed',
          workerId,
          reclaimedCount,
        });
      }
    } catch (error: unknown) {
      log({
        level: 'error',
        event: 'reclaim_error',
        workerId,
        error: sanitizeJobError(error),
      });
    }
  }

  function schedulePoll(delayMs: number): void {
    if (stopping) {
      return;
    }
    if (pollTimer !== null) {
      clearTimeout(pollTimer);
    }
    pollTimer = setTimeout(() => {
      pollTimer = null;
      void runPollPass();
    }, delayMs);
  }

  function runPollPass(): Promise<void> {
    if (stopping || claimLoopPromise !== null) {
      return claimLoopPromise ?? Promise.resolve();
    }

    let loopDone = false;
    const loop = (async () => {
      let claimedAny = false;
      try {
        while (!stopping && inFlight.size < safeConcurrency) {
          const job = await queue.claimNextJob(workerId, safeLeaseSeconds);
          if (job === null) {
            break;
          }
          claimedAny = true;
          trackJob(job);
        }
      } catch (error: unknown) {
        log({
          level: 'error',
          event: 'poll_error',
          workerId,
          error: sanitizeJobError(error),
        });
      } finally {
        loopDone = true;
        claimLoopPromise = null;
        if (!stopping) {
          schedulePoll(claimedAny && inFlight.size < safeConcurrency ? 0 : safePollMs);
        }
      }
    })();

    if (!loopDone) {
      claimLoopPromise = loop;
    }
    return loop;
  }

  return {
    start(): void {
      if (started) {
        return;
      }
      started = true;
      stopping = false;
      log({
        level: 'info',
        event: 'worker_started',
        workerId,
      });
      void runReclaimPass();
      reclaimTimer = setInterval(() => {
        void runReclaimPass();
      }, reclaimMs);
      schedulePoll(0);
    },

    async stop(): Promise<void> {
      if (stopping) {
        if (claimLoopPromise !== null) {
          await claimLoopPromise;
        }
        await Promise.allSettled([...inFlight]);
        return;
      }
      stopping = true;
      log({
        level: 'info',
        event: 'worker_stopping',
        workerId,
      });
      if (pollTimer !== null) {
        clearTimeout(pollTimer);
        pollTimer = null;
      }
      if (reclaimTimer !== null) {
        clearInterval(reclaimTimer);
        reclaimTimer = null;
      }
      if (claimLoopPromise !== null) {
        await claimLoopPromise;
      }
      await Promise.allSettled([...inFlight]);
      log({
        level: 'info',
        event: 'worker_stopped',
        workerId,
      });
    },

    processOne,

    getActiveCount(): number {
      return inFlight.size;
    },
  };
}
