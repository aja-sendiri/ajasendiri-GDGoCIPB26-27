import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import type { JobQueue } from '../../jobs/job-queue.dto.js';
import type { AuthVariables } from '../../middleware/auth.js';
import type { ChatRepository } from './chat.dto.js';
import {
  parseAfterSeq,
  parseConversationIdParam,
  parseConversationMessagesLimit,
  parseCreateConversationRequest,
  parseEnqueueMessageRequest,
  parseListConversationsLimit,
  parseRunIdParam,
} from './chat.request.js';
import {
  toAgentRunResource,
  toConversationDetailResource,
  toConversationResource,
  toConversationsListResource,
  toEnqueueMessageResource,
  toRunDetailResource,
} from './chat.resource.js';
import {
  cancelAgentRun,
  createConversation,
  defaultChatRepository,
  enqueueMessageRun,
  getConversationDetail,
  getRunDetail,
  listConversations,
  requireRunForEvents,
} from './chat.service.js';
import { createRunEventsSseResponse } from './chat.sse.js';

export interface ChatControllerDeps {
  readonly repo?: ChatRepository | undefined;
  readonly jobQueue?: JobQueue | undefined;
  readonly ssePollIntervalMs?: number | undefined;
  readonly sseKeepAliveMs?: number | undefined;
  readonly sseMaxStreamDurationMs?: number | undefined;
}

export function createChatHandlers(deps: ChatControllerDeps = {}) {
  const repo = deps.repo ?? defaultChatRepository;

  return {
    async handleCreateConversation(
      c: Context<{ Variables: AuthVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const input = await parseCreateConversationRequest(c);
      const created = await createConversation(user.id, input.title, repo);
      return successResponse(
        c,
        toConversationResource(created),
        'Percakapan dibuat',
        201,
      );
    },

    async handleListConversations(
      c: Context<{ Variables: AuthVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const limit = parseListConversationsLimit(c);
      const rows = await listConversations(user.id, limit, repo);
      return successResponse(c, toConversationsListResource(rows));
    },

    async handleGetConversation(
      c: Context<{ Variables: AuthVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const conversationId = parseConversationIdParam(c);
      const limit = parseConversationMessagesLimit(c);
      const detail = await getConversationDetail(conversationId, user.id, limit, repo);
      return successResponse(c, toConversationDetailResource(detail));
    },

    async handleEnqueueMessage(
      c: Context<{ Variables: AuthVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const input = await parseEnqueueMessageRequest(c);
      const result = await enqueueMessageRun(user.id, input, repo, deps.jobQueue);
      const message = result.idempotent_replay
        ? 'Permintaan sudah masuk antrean sebelumnya'
        : 'Pesan diterima dan sedang diproses';
      return successResponse(c, toEnqueueMessageResource(result), message, 202);
    },

    async handleGetRun(
      c: Context<{ Variables: AuthVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const runId = parseRunIdParam(c);
      const detail = await getRunDetail(runId, user.id, repo);
      return successResponse(c, toRunDetailResource(detail));
    },

    async handleCancelRun(
      c: Context<{ Variables: AuthVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const runId = parseRunIdParam(c);
      const cancelled = await cancelAgentRun(runId, user.id, repo);
      return successResponse(
        c,
        toAgentRunResource(cancelled),
        'Eksekusi agen dibatalkan',
      );
    },

    async handleStreamRunEvents(
      c: Context<{ Variables: AuthVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const runId = parseRunIdParam(c);
      const afterSeq = parseAfterSeq(c);
      const run = await requireRunForEvents(runId, user.id, repo);
      return createRunEventsSseResponse(c, {
        runId: run.id,
        userId: user.id,
        afterSeq,
        initialStatus: run.status,
        repo,
        pollIntervalMs: deps.ssePollIntervalMs,
        keepAliveMs: deps.sseKeepAliveMs,
        maxStreamDurationMs: deps.sseMaxStreamDurationMs,
      });
    },
  };
}
