import type { LanguageModel } from 'ai';
import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import type { JobQueue } from '../../jobs/job-queue.dto.js';
import type { WorkspaceVariables } from '../../middleware/workspace.js';
import {
  generateChatAutocomplete,
  type AutocompleteRateLimiter,
} from './chat-autocomplete.service.js';
import type { ActionPolicyRepository } from './chat-policies.dto.js';
import type { ChatRepository } from './chat.dto.js';
import {
  parseActionTypeParam,
  parseAfterSeq,
  parseChatAutocompleteRequest,
  parseConversationIdParam,
  parseConversationMessagesLimit,
  parseCreateConversationRequest,
  parseEnqueueMessageRequest,
  parseListConversationsLimit,
  parseRenameConversationRequest,
  parseRunIdParam,
} from './chat.request.js';
import {
  toAgentRunResource,
  toConversationDetailResource,
  toConversationResource,
  toConversationsListResource,
  toEnqueueMessageResource,
  toRunDetailResource,
  toWorkspacePoliciesListResource,
} from './chat.resource.js';
import {
  cancelAgentRun,
  createConversation,
  defaultChatRepository,
  deleteWorkspaceActionPolicy,
  enqueueMessageRun,
  getConversationDetail,
  getRunDetail,
  listConversations,
  listWorkspaceActionPolicies,
  renameConversation,
  requireRunForEvents,
} from './chat.service.js';
import { createRunEventsSseResponse } from './chat.sse.js';

export interface ChatControllerDeps {
  readonly repo?: ChatRepository | undefined;
  readonly policyRepo?: ActionPolicyRepository | undefined;
  readonly jobQueue?: JobQueue | undefined;
  readonly autocompleteRateLimiter?: AutocompleteRateLimiter | undefined;
  readonly getAutocompleteModel?: (() => LanguageModel) | undefined;
  readonly ssePollIntervalMs?: number | undefined;
  readonly sseKeepAliveMs?: number | undefined;
  readonly sseMaxStreamDurationMs?: number | undefined;
}

export function createChatHandlers(deps: ChatControllerDeps = {}) {
  const repo = deps.repo ?? defaultChatRepository;

  return {
    async handleCreateConversation(
      c: Context<{ Variables: WorkspaceVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const workspaceId = c.get('workspaceId');
      const input = await parseCreateConversationRequest(c);
      const created = await createConversation(user.id, workspaceId, input.title, repo);
      return successResponse(
        c,
        toConversationResource(created),
        'Percakapan dibuat',
        201,
      );
    },

    async handleListConversations(
      c: Context<{ Variables: WorkspaceVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const workspaceId = c.get('workspaceId');
      const limit = parseListConversationsLimit(c);
      const rows = await listConversations(user.id, workspaceId, limit, repo);
      return successResponse(c, toConversationsListResource(rows));
    },

    async handleGetConversation(
      c: Context<{ Variables: WorkspaceVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const workspaceId = c.get('workspaceId');
      const conversationId = parseConversationIdParam(c);
      const limit = parseConversationMessagesLimit(c);
      const detail = await getConversationDetail(
        conversationId,
        user.id,
        workspaceId,
        limit,
        repo,
      );
      return successResponse(c, toConversationDetailResource(detail));
    },

    async handleRenameConversation(
      c: Context<{ Variables: WorkspaceVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const workspaceId = c.get('workspaceId');
      const conversationId = parseConversationIdParam(c);
      const input = await parseRenameConversationRequest(c);
      const updated = await renameConversation(
        conversationId,
        user.id,
        workspaceId,
        input.title,
        repo,
      );
      return successResponse(
        c,
        toConversationResource(updated),
        'Judul percakapan diperbarui',
      );
    },

    async handleAutocomplete(
      c: Context<{ Variables: WorkspaceVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const workspaceId = c.get('workspaceId');
      const input = await parseChatAutocompleteRequest(c);
      const result = await generateChatAutocomplete({
        userId: user.id,
        workspaceId,
        text: input.text,
        signal: c.req.raw.signal,
        getModel: deps.getAutocompleteModel,
        rateLimiter: deps.autocompleteRateLimiter,
      });
      return successResponse(c, result);
    },

    async handleEnqueueMessage(
      c: Context<{ Variables: WorkspaceVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const workspaceId = c.get('workspaceId');
      const input = await parseEnqueueMessageRequest(c);
      const result = await enqueueMessageRun(
        user.id,
        workspaceId,
        input,
        repo,
        deps.jobQueue,
      );
      const message = result.idempotent_replay
        ? 'Permintaan sudah masuk antrean sebelumnya'
        : 'Pesan diterima dan sedang diproses';
      return successResponse(c, toEnqueueMessageResource(result), message, 202);
    },

    async handleGetRun(
      c: Context<{ Variables: WorkspaceVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const workspaceId = c.get('workspaceId');
      const runId = parseRunIdParam(c);
      const detail = await getRunDetail(runId, user.id, workspaceId, repo);
      return successResponse(c, toRunDetailResource(detail));
    },

    async handleCancelRun(
      c: Context<{ Variables: WorkspaceVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const workspaceId = c.get('workspaceId');
      const runId = parseRunIdParam(c);
      const cancelled = await cancelAgentRun(runId, user.id, workspaceId, repo);
      return successResponse(
        c,
        toAgentRunResource(cancelled),
        'Eksekusi agen dibatalkan',
      );
    },

    async handleStreamRunEvents(
      c: Context<{ Variables: WorkspaceVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const workspaceId = c.get('workspaceId');
      const runId = parseRunIdParam(c);
      const afterSeq = parseAfterSeq(c);
      const run = await requireRunForEvents(runId, user.id, workspaceId, repo);
      return createRunEventsSseResponse(c, {
        runId: run.id,
        userId: user.id,
        workspaceId,
        afterSeq,
        initialStatus: run.status,
        repo,
        pollIntervalMs: deps.ssePollIntervalMs,
        keepAliveMs: deps.sseKeepAliveMs,
        maxStreamDurationMs: deps.sseMaxStreamDurationMs,
      });
    },

    async handleListPolicies(
      c: Context<{ Variables: WorkspaceVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const workspaceId = c.get('workspaceId');
      const rows = await listWorkspaceActionPolicies(user.id, workspaceId, deps.policyRepo);
      return successResponse(c, toWorkspacePoliciesListResource(rows));
    },

    async handleDeletePolicy(
      c: Context<{ Variables: WorkspaceVariables }>,
    ): Promise<Response> {
      const user = c.get('user');
      const workspaceId = c.get('workspaceId');
      const actionType = parseActionTypeParam(c);
      await deleteWorkspaceActionPolicy(user.id, workspaceId, actionType, deps.policyRepo);
      return successResponse(c, null, 'Kebijakan izin aksi dihapus');
    },
  };
}
