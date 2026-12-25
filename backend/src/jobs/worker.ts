import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { createAgentRunJobHandler } from '../modules/chat/agent/run-orchestrator.js';
import { createExecuteApprovalJobHandler } from './handlers/execute-approval.js';
import { createSendEmailJobHandler } from './handlers/send-email.js';
import { createSyncGmailJobHandler } from './handlers/sync-gmail.js';
import { createSupabaseSyncGmailRepository } from './handlers/sync-gmail.repository.js';
import type { JobQueue } from './job-queue.dto.js';
import { closeJobQueue, getJobQueue } from './job-queue.js';
import { sanitizeJobError } from './postgres-job-queue.js';
import {
  createWorkerRunner,
  type JobHandlerRegistry,
} from './worker-runner.js';

export const GMAIL_SYNC_INTERVAL_MS = 10 * 60 * 1000;

export function createDefaultHandlers(): JobHandlerRegistry {
  return {
    agent_run: createAgentRunJobHandler(),
    execute_approved_action: createExecuteApprovalJobHandler(),
    send_email: createSendEmailJobHandler(),
    sync_gmail: createSyncGmailJobHandler(),
  };
}

export interface GmailSyncScheduler {
  stop(): void;
}

export function startGmailSyncScheduler(options: {
  readonly queue: JobQueue;
  readonly listEligibleUsers: (
    staleBeforeIso: string,
  ) => Promise<readonly { readonly user_id: string; readonly attachment_workspace_id: string | null }[]>;
  readonly intervalMs?: number | undefined;
}): GmailSyncScheduler {
  const intervalMs = options.intervalMs ?? GMAIL_SYNC_INTERVAL_MS;
  let stopped = false;
  let running = false;

  const runTick = async (): Promise<void> => {
    if (stopped || running || options.queue.enqueueSyncGmail === undefined) {
      return;
    }
    running = true;
    try {
      const staleBeforeIso = new Date(Date.now() - intervalMs).toISOString();
      const users = await options.listEligibleUsers(staleBeforeIso);
      for (const user of users) {
        if (stopped) break;
        await options.queue.enqueueSyncGmail({
          user_id: user.user_id,
          workspace_id: user.attachment_workspace_id,
        });
      }
    } catch (error: unknown) {
      console.error(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          level: 'error',
          event: 'gmail_sync_scheduler_error',
          error: sanitizeJobError(error),
        }),
      );
    } finally {
      running = false;
    }
  };

  const timer = setInterval(() => {
    void runTick();
  }, intervalMs);
  timer.unref?.();

  return {
    stop(): void {
      stopped = true;
      clearInterval(timer);
    },
  };
}

export function startWorkerProcess(
  handlers: JobHandlerRegistry = createDefaultHandlers(),
): void {
  const queue = getJobQueue();
  const workerId = `worker-${process.pid}-${randomUUID().slice(0, 8)}`;

  const runner = createWorkerRunner({
    queue,
    handlers,
    workerId,
    pollIntervalMs: env.workerPollIntervalMs,
    leaseSeconds: env.workerLeaseSeconds,
    concurrency: env.workerConcurrency,
  });

  const syncGmailRepo = createSupabaseSyncGmailRepository();
  const gmailScheduler = startGmailSyncScheduler({
    queue,
    listEligibleUsers: (staleBeforeIso) => syncGmailRepo.listEligibleUsers(staleBeforeIso),
  });

  let shuttingDown = false;
  const handleShutdown = async (): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    gmailScheduler.stop();
    try {
      await runner.stop();
    } finally {
      await closeJobQueue();
    }
  };

  const onSigint = (): void => {
    void handleShutdown().finally(() => {
      process.exit(0);
    });
  };
  const onSigterm = (): void => {
    void handleShutdown().finally(() => {
      process.exit(0);
    });
  };

  process.once('SIGINT', onSigint);
  process.once('SIGTERM', onSigterm);

  runner.start();
}

if (import.meta.main) {
  startWorkerProcess();
}
