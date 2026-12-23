import { env } from '@/config/env';
import { ApiError, WORKSPACE_HEADER_NAME, getActiveWorkspaceId } from '@/lib/api-client';
import { supabase } from '@/lib/supabase';
import {
  runEventSsePayloadSchema,
  sseDonePayloadSchema,
  sseReconnectPayloadSchema,
  type AgentRunStatus,
  type RunEventSsePayload,
} from '../types/schema';

export interface ParsedSseBlock {
  readonly id: string | null;
  readonly event: string;
  readonly data: string;
}

export interface StreamRunEventsCallbacks {
  readonly onEvent: (event: RunEventSsePayload) => void;
  readonly onDone: (status: AgentRunStatus, lastSeq: number) => void;
  readonly onReconnect?: (lastSeq: number) => void;
  readonly onError?: (error: Error) => void;
}

const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_MAX_RECONNECTS = 5;
const BASE_RETRY_DELAY_MS = 600;
const NON_RETRYABLE_STATUSES = new Set([400, 401, 403, 404, 422]);

export interface StreamRunEventsOptions {
  readonly runId: string;
  readonly afterSeq?: number;
  readonly workspaceId?: string | null;
  readonly signal: AbortSignal;
  readonly maxRetries?: number;
  readonly maxReconnects?: number;
  readonly callbacks: StreamRunEventsCallbacks;
}

export function parseSseChunk(
  buffer: string,
): { readonly blocks: ParsedSseBlock[]; readonly remainder: string } {
  const normalized = buffer.replace(/\r\n/g, '\n');
  const rawParts = normalized.split('\n\n');
  const remainder = rawParts.pop() ?? '';
  const blocks: ParsedSseBlock[] = [];

  for (const part of rawParts) {
    const trimmedPart = part.trim();
    if (trimmedPart === '') {
      continue;
    }

    let id: string | null = null;
    let eventName = 'message';
    const dataLines: string[] = [];

    for (const line of part.split('\n')) {
      if (line.startsWith(':') || line === '') {
        continue;
      }
      const colonIndex = line.indexOf(':');
      const field = colonIndex === -1 ? line : line.slice(0, colonIndex);
      const rawValue = colonIndex === -1 ? '' : line.slice(colonIndex + 1);
      const value = rawValue.startsWith(' ') ? rawValue.slice(1) : rawValue;

      if (field === 'id') {
        id = value;
      } else if (field === 'event') {
        eventName = value;
      } else if (field === 'data') {
        dataLines.push(value);
      }
    }

    if (dataLines.length > 0) {
      blocks.push({
        id,
        event: eventName,
        data: dataLines.join('\n'),
      });
    }
  }

  return { blocks, remainder };
}

function waitWithAbort(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', handleAbort);
      resolve();
    }, ms);
    const handleAbort = (): void => {
      clearTimeout(timer);
      resolve();
    };
    signal.addEventListener('abort', handleAbort, { once: true });
  });
}

async function resolveAccessToken(): Promise<string | null> {
  if (supabase === null) {
    return null;
  }
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return typeof token === 'string' && token !== '' ? token : null;
}

async function refreshAccessToken(): Promise<string | null> {
  if (supabase === null) {
    return null;
  }
  try {
    const { data, error } = await supabase.auth.refreshSession();
    const token = data.session?.access_token;
    if (error !== null || typeof token !== 'string' || token === '') {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
      return null;
    }
    return token;
  } catch {
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
    return null;
  }
}

function buildStreamHeaders(
  token: string | null,
  workspaceId: string | null | undefined,
): Headers {
  const headers = new Headers();
  headers.set('Accept', 'text/event-stream');
  if (token !== null) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const resolvedWorkspace =
    workspaceId !== undefined ? workspaceId : getActiveWorkspaceId();
  if (typeof resolvedWorkspace === 'string' && resolvedWorkspace.trim() !== '') {
    headers.set(WORKSPACE_HEADER_NAME, resolvedWorkspace.trim());
  }
  return headers;
}

function parseJsonSafely(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function streamRunEvents(
  options: StreamRunEventsOptions,
): Promise<void> {
  const { runId, workspaceId, signal, callbacks } = options;
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  const maxReconnects = options.maxReconnects ?? DEFAULT_MAX_RECONNECTS;
  let lastSeq = options.afterSeq ?? 0;
  let retryAttempt = 0;
  let reconnectAttempt = 0;

  while (!signal.aborted) {
    const encodedRunId = encodeURIComponent(runId);
    const url = `${env.apiUrl}/api/chat/runs/${encodedRunId}/events?afterSeq=${encodeURIComponent(String(lastSeq))}`;

    try {
      let token = await resolveAccessToken();
      let response = await fetch(url, {
        method: 'GET',
        headers: buildStreamHeaders(token, workspaceId),
        signal,
      });

      if (response.status === 401 && token !== null) {
        token = await refreshAccessToken();
        if (token !== null) {
          response = await fetch(url, {
            method: 'GET',
            headers: buildStreamHeaders(token, workspaceId),
            signal,
          });
        }
      }

      if (!response.ok || response.body === null) {
        throw new ApiError(
          'Tidak dapat terhubung ke aliran pembaruan agen.',
          response.status,
          'SSE_CONNECTION_ERROR',
        );
      }

      retryAttempt = 0;
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let shouldReconnect = false;
      let finished = false;

      while (!signal.aborted) {
        const chunk = await reader.read();
        if (chunk.done) {
          break;
        }
        buffer += decoder.decode(chunk.value, { stream: true });
        const parsed = parseSseChunk(buffer);
        buffer = parsed.remainder;

        for (const block of parsed.blocks) {
          const json = parseJsonSafely(block.data);
          if (block.event === 'done') {
            const doneParsed = sseDonePayloadSchema.safeParse(json);
            if (doneParsed.success) {
              lastSeq = Math.max(lastSeq, doneParsed.data.last_seq);
              callbacks.onDone(doneParsed.data.status, lastSeq);
            } else {
              callbacks.onError?.(
                new ApiError(
                  'Respons akhir pembaruan agen tidak valid.',
                  0,
                  'SSE_INVALID_DONE_PAYLOAD',
                ),
              );
            }
            finished = true;
            break;
          }

          if (block.event === 'reconnect') {
            const reconnectParsed = sseReconnectPayloadSchema.safeParse(json);
            if (reconnectParsed.success) {
              lastSeq = Math.max(lastSeq, reconnectParsed.data.last_seq);
            }
            callbacks.onReconnect?.(lastSeq);
            shouldReconnect = true;
            break;
          }

          const eventParsed = runEventSsePayloadSchema.safeParse(json);
          if (eventParsed.success) {
            lastSeq = Math.max(lastSeq, eventParsed.data.seq);
            callbacks.onEvent(eventParsed.data);
          }
        }

        if (finished || shouldReconnect) {
          await reader.cancel().catch(() => undefined);
          break;
        }
      }

      if (finished || signal.aborted) {
        return;
      }

      if (shouldReconnect) {
        reconnectAttempt += 1;
        if (reconnectAttempt > maxReconnects) {
          callbacks.onError?.(
            new ApiError(
              'Koneksi pembaruan agen terlalu sering terputus.',
              0,
              'SSE_RECONNECT_LIMIT',
            ),
          );
          return;
        }
        await waitWithAbort(BASE_RETRY_DELAY_MS, signal);
        continue;
      }

      retryAttempt += 1;
      if (retryAttempt > maxRetries) {
        callbacks.onError?.(
          new ApiError('Koneksi pembaruan agen terputus.', 0, 'SSE_DISCONNECTED'),
        );
        return;
      }
      await waitWithAbort(BASE_RETRY_DELAY_MS * 2 ** (retryAttempt - 1), signal);
    } catch (error: unknown) {
      if (signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
        return;
      }
      if (error instanceof ApiError && NON_RETRYABLE_STATUSES.has(error.status)) {
        callbacks.onError?.(error);
        return;
      }
      retryAttempt += 1;
      if (retryAttempt > maxRetries) {
        const resolvedError =
          error instanceof Error
            ? error
            : new Error('Gagal menerima pembaruan agen.');
        callbacks.onError?.(resolvedError);
        return;
      }
      await waitWithAbort(BASE_RETRY_DELAY_MS * 2 ** (retryAttempt - 1), signal);
    }
  }
}
