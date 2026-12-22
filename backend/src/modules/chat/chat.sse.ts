import type { Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import type { AgentRunStatus } from './agent/agent.dto.js';
import type { ChatRepository } from './chat.dto.js';
import { toRunEventSsePayload } from './chat.resource.js';

const TERMINAL_STATUSES = new Set<AgentRunStatus>(['completed', 'failed', 'cancelled']);
const DEFAULT_POLL_INTERVAL_MS = 500;
const DEFAULT_KEEP_ALIVE_MS = 15_000;
const EVENT_BATCH_LIMIT = 100;

export interface RunEventsStreamOptions {
  readonly runId: string;
  readonly userId: string;
  readonly afterSeq: number;
  readonly initialStatus: AgentRunStatus;
  readonly repo: ChatRepository;
  readonly pollIntervalMs?: number | undefined;
  readonly keepAliveMs?: number | undefined;
}

function sleepWithAbort(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    const onAbort = (): void => {
      clearTimeout(timer);
      resolve();
    };

    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export function createRunEventsSseResponse(
  c: Context,
  options: RunEventsStreamOptions,
): Response {
  const pollIntervalMs = Math.max(10, Math.trunc(options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS));
  const keepAliveMs = Math.max(25, Math.trunc(options.keepAliveMs ?? DEFAULT_KEEP_ALIVE_MS));

  c.header('Content-Type', 'text/event-stream; charset=utf-8');
  c.header('Cache-Control', 'no-cache, no-transform');
  c.header('Connection', 'keep-alive');
  c.header('X-Accel-Buffering', 'no');

  return streamSSE(c, async (stream) => {
    let lastSeq = options.afterSeq;
    let clientAborted = false;
    let lastKeepAliveAt = Date.now();
    const abortController = new AbortController();

    stream.onAbort(() => {
      clientAborted = true;
      abortController.abort();
    });

    const emitMissedEvents = async (): Promise<void> => {
      const events = await options.repo.listRunEventsAfter(
        options.runId,
        options.userId,
        lastSeq,
        EVENT_BATCH_LIMIT,
      );
      for (const event of events) {
        if (clientAborted || stream.aborted || stream.closed) {
          return;
        }
        if (event.seq <= lastSeq) {
          continue;
        }
        await stream.writeSSE({
          id: String(event.seq),
          event: event.event_type,
          data: JSON.stringify(toRunEventSsePayload(event)),
        });
        lastSeq = event.seq;
      }
    };

    await emitMissedEvents();
    if (TERMINAL_STATUSES.has(options.initialStatus)) {
      await stream.writeSSE({
        event: 'done',
        data: JSON.stringify({ status: options.initialStatus, last_seq: lastSeq }),
      });
      return;
    }

    while (!clientAborted && !stream.aborted && !stream.closed) {
      await sleepWithAbort(pollIntervalMs, abortController.signal);
      if (clientAborted || stream.aborted || stream.closed) {
        break;
      }

      await emitMissedEvents();

      const currentRun = await options.repo.findRunById(options.runId, options.userId);
      if (currentRun === null || TERMINAL_STATUSES.has(currentRun.status)) {
        await emitMissedEvents();
        if (!clientAborted && !stream.aborted && !stream.closed) {
          await stream.writeSSE({
            event: 'done',
            data: JSON.stringify({
              status: currentRun?.status ?? 'cancelled',
              last_seq: lastSeq,
            }),
          });
        }
        break;
      }

      if (Date.now() - lastKeepAliveAt >= keepAliveMs) {
        await stream.write(': keep-alive\n\n');
        lastKeepAliveAt = Date.now();
      }
    }
  });
}
