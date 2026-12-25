import type { Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import type { AgentRunStatus } from './agent/agent.dto.js';
import type { ChatRepository } from './chat.dto.js';
import { toRunEventSsePayload } from './chat.resource.js';

const STREAM_STOP_STATUSES = new Set<AgentRunStatus>([
  'waiting_input',
  'completed',
  'failed',
  'cancelled',
]);
const DEFAULT_POLL_INTERVAL_MS = 500;
const DEFAULT_KEEP_ALIVE_MS = 15_000;
const DEFAULT_MAX_STREAM_DURATION_MS = 180_000;
const EVENT_BATCH_LIMIT = 100;

export interface RunEventsStreamOptions {
  readonly runId: string;
  readonly userId: string;
  readonly workspaceId: string;
  readonly afterSeq: number;
  readonly initialStatus: AgentRunStatus;
  readonly repo: ChatRepository;
  readonly pollIntervalMs?: number | undefined;
  readonly keepAliveMs?: number | undefined;
  readonly maxStreamDurationMs?: number | undefined;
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
  const maxStreamDurationMs = Math.max(
    25,
    Math.trunc(options.maxStreamDurationMs ?? DEFAULT_MAX_STREAM_DURATION_MS),
  );

  c.header('Content-Type', 'text/event-stream; charset=utf-8');
  c.header('Cache-Control', 'no-cache, no-transform');
  c.header('Connection', 'keep-alive');
  c.header('X-Accel-Buffering', 'no');

  return streamSSE(c, async (stream) => {
    let lastSeq = options.afterSeq;
    let clientAborted = false;
    const startedAt = Date.now();
    let lastKeepAliveAt = startedAt;
    const abortController = new AbortController();

    stream.onAbort(() => {
      clientAborted = true;
      abortController.abort();
    });

    const emitMissedEvents = async (): Promise<void> => {
      while (!clientAborted && !stream.aborted && !stream.closed) {
        const events = await options.repo.listRunEventsAfter(
          options.runId,
          options.userId,
          options.workspaceId,
          lastSeq,
          EVENT_BATCH_LIMIT,
        );
        if (events.length === 0) {
          return;
        }
        let advanced = false;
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
          advanced = true;
        }
        if (events.length < EVENT_BATCH_LIMIT || !advanced) {
          return;
        }
      }
    };

    await emitMissedEvents();
    if (STREAM_STOP_STATUSES.has(options.initialStatus)) {
      await stream.writeSSE({
        event: 'done',
        data: JSON.stringify({ status: options.initialStatus, last_seq: lastSeq }),
      });
      return;
    }

    while (!clientAborted && !stream.aborted && !stream.closed) {
      if (Date.now() - startedAt >= maxStreamDurationMs) {
        await stream.writeSSE({
          event: 'reconnect',
          data: JSON.stringify({ last_seq: lastSeq }),
        });
        break;
      }

      await sleepWithAbort(pollIntervalMs, abortController.signal);
      if (clientAborted || stream.aborted || stream.closed) {
        break;
      }

      await emitMissedEvents();

      const currentRun = await options.repo.findRunById(
        options.runId,
        options.userId,
        options.workspaceId,
      );
      if (currentRun === null || STREAM_STOP_STATUSES.has(currentRun.status)) {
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
