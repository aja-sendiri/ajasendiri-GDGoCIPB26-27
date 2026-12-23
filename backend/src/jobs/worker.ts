import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { createAgentRunJobHandler } from '../modules/chat/agent/run-orchestrator.js';
import { createExecuteApprovalJobHandler } from './handlers/execute-approval.js';
import { createSendEmailJobHandler } from './handlers/send-email.js';
import { closeJobQueue, getJobQueue } from './job-queue.js';
import {
  createWorkerRunner,
  type JobHandlerRegistry,
} from './worker-runner.js';

export function createDefaultHandlers(): JobHandlerRegistry {
  return {
    agent_run: createAgentRunJobHandler(),
    execute_approved_action: createExecuteApprovalJobHandler(),
    send_email: createSendEmailJobHandler(),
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

  let shuttingDown = false;
  const handleShutdown = async (): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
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
