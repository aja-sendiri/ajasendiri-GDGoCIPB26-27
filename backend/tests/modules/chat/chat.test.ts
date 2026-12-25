import { describe, expect, test } from 'bun:test';
import { Hono, type MiddlewareHandler } from 'hono';
import { app } from '../../../src/app.js';
import { AppException } from '../../../src/exceptions/app-exception.js';
import type { JobQueue } from '../../../src/jobs/job-queue.dto.js';
import type { AuthVariables } from '../../../src/middleware/auth.js';
import { errorHandler } from '../../../src/middleware/error-handler.js';
import type { WorkspaceVariables } from '../../../src/middleware/workspace.js';
import type {
  AgentRunEventRecord,
  AgentRunRecord,
  ChatMessageRecord,
  ToolCallRecord,
} from '../../../src/modules/chat/agent/agent.dto.js';
import type { ChatRepository, ConversationRecord } from '../../../src/modules/chat/chat.dto.js';
import { createChatRouter } from '../../../src/modules/chat/chat.route.js';
import {
  cancelRunInTransaction,
  enqueueMessageRunInTransaction,
} from '../../../src/modules/chat/chat.service.js';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ID = '22222222-2222-4222-8222-222222222222';
const WORKSPACE_A = 'aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const WORKSPACE_B = 'bbbbbbb2-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CONV_ID = '33333333-3333-4333-8333-333333333333';
const RUN_ID = '44444444-4444-4444-8444-444444444444';
const MSG_ID = '55555555-5555-4555-8555-555555555555';

function createFakeChatEnv() {
  const conversations: ConversationRecord[] = [];
  const messages: ChatMessageRecord[] = [];
  const runs: AgentRunRecord[] = [];
  const toolCalls: ToolCallRecord[] = [];
  const events: AgentRunEventRecord[] = [];
  const enqueuedJobs: string[] = [];
  let convSeq = 0;
  let msgSeq = 0;
  let runSeq = 0;

  const repo: ChatRepository = {
    async createConversation(userId, workspaceId, title) {
      convSeq += 1;
      const nowIso = new Date().toISOString();
      const row: ConversationRecord = {
        id:
          convSeq === 1
            ? CONV_ID
            : `33333333-3333-4333-8333-${String(convSeq).padStart(12, '0')}`,
        user_id: userId,
        workspace_id: workspaceId,
        title,
        status: 'active',
        metadata: {},
        created_at: nowIso,
        updated_at: nowIso,
      };
      conversations.push(row);
      return row;
    },
    async listConversations(userId, workspaceId, limit) {
      return conversations
        .filter((row) => row.user_id === userId && row.workspace_id === workspaceId)
        .slice(0, limit);
    },
    async findConversationById(id, userId, workspaceId) {
      return (
        conversations.find(
          (row) => row.id === id && row.user_id === userId && row.workspace_id === workspaceId,
        ) ?? null
      );
    },
    async listMessages(conversationId, userId, workspaceId, limit) {
      return messages
        .filter(
          (row) =>
            row.conversation_id === conversationId &&
            row.user_id === userId &&
            row.workspace_id === workspaceId,
        )
        .slice(-limit);
    },
    async findLatestRunForConversation(conversationId, userId, workspaceId) {
      const matched = runs.filter(
        (row) =>
          row.conversation_id === conversationId &&
          row.user_id === userId &&
          row.workspace_id === workspaceId,
      );
      return matched[matched.length - 1] ?? null;
    },
    async findExistingRunByIdempotencyKey(userId, workspaceId, idempotencyKey) {
      const runKey = `run:${idempotencyKey}`;
      return (
        runs.find(
          (row) =>
            row.user_id === userId &&
            row.workspace_id === workspaceId &&
            row.idempotency_key === runKey,
        ) ?? null
      );
    },
    async countRunsSince(userId, sinceIso) {
      const sinceMs = new Date(sinceIso).getTime();
      return runs.filter(
        (row) => row.user_id === userId && new Date(row.created_at).getTime() >= sinceMs,
      ).length;
    },
    async enqueueMessageRunAtomic(userId, workspaceId, input, jobQueue) {
      const conv = conversations.find(
        (row) =>
          row.id === input.conversation_id &&
          row.user_id === userId &&
          row.workspace_id === workspaceId,
      );
      if (conv === undefined) {
        throw new AppException(404, 'Percakapan tidak ditemukan.');
      }

      const runKey = `run:${input.idempotency_key}`;
      const existingRun = runs.find(
        (row) =>
          row.user_id === userId &&
          row.workspace_id === workspaceId &&
          row.idempotency_key === runKey,
      );
      if (existingRun !== undefined) {
        return {
          conversation_id: existingRun.conversation_id,
          message_id: existingRun.trigger_message_id ?? '',
          run_id: existingRun.id,
          status: existingRun.status,
          idempotent_replay: true,
        };
      }

      msgSeq += 1;
      const nowIso = new Date().toISOString();
      const messageId =
        msgSeq === 1 ? MSG_ID : `55555555-5555-4555-8555-${String(msgSeq).padStart(12, '0')}`;
      messages.push({
        id: messageId,
        conversation_id: input.conversation_id,
        user_id: userId,
        workspace_id: workspaceId,
        role: 'user',
        content: input.content,
        parts: [{ type: 'text', text: input.content }],
        metadata: {},
        idempotency_key: `msg:${input.idempotency_key}`,
        created_at: nowIso,
      });

      runSeq += 1;
      const runId =
        runSeq === 1 ? RUN_ID : `44444444-4444-4444-8444-${String(runSeq).padStart(12, '0')}`;
      const runRow: AgentRunRecord = {
        id: runId,
        conversation_id: input.conversation_id,
        user_id: userId,
        workspace_id: workspaceId,
        trigger_message_id: messageId,
        assistant_message_id: null,
        status: 'queued',
        provider: 'openai-compatible',
        model: 'secret-internal-model',
        steps_used: 0,
        input_tokens: 0,
        output_tokens: 0,
        error_message: null,
        idempotency_key: runKey,
        metadata: { internal_trace: 'strip-me' },
        started_at: null,
        completed_at: null,
        cancelled_at: null,
        created_at: nowIso,
        updated_at: nowIso,
      };
      runs.push(runRow);

      await jobQueue.enqueueAgentRun({
        run_id: runId,
        conversation_id: input.conversation_id,
        user_id: userId,
        workspace_id: workspaceId,
        trigger_message_id: messageId,
      });

      return {
        conversation_id: input.conversation_id,
        message_id: messageId,
        run_id: runId,
        status: 'queued',
        idempotent_replay: false,
      };
    },
    async findRunById(runId, userId, workspaceId) {
      return (
        runs.find(
          (row) => row.id === runId && row.user_id === userId && row.workspace_id === workspaceId,
        ) ?? null
      );
    },
    async listToolCallsForRun(runId, userId, workspaceId) {
      return toolCalls.filter(
        (row) =>
          row.run_id === runId && row.user_id === userId && row.workspace_id === workspaceId,
      );
    },
    async cancelRun(runId, userId, workspaceId) {
      const idx = runs.findIndex(
        (row) =>
          row.id === runId &&
          row.user_id === userId &&
          row.workspace_id === workspaceId &&
          (row.status === 'queued' || row.status === 'running' || row.status === 'waiting_input'),
      );
      const current = runs[idx];
      if (idx === -1 || current === undefined) {
        return null;
      }
      const updated: AgentRunRecord = {
        ...current,
        status: 'cancelled',
        cancelled_at: new Date().toISOString(),
      };
      runs[idx] = updated;
      return updated;
    },
    async listRunEventsAfter(runId, userId, workspaceId, afterSeq, limit) {
      return events
        .filter(
          (ev) =>
            ev.run_id === runId &&
            ev.user_id === userId &&
            ev.workspace_id === workspaceId &&
            ev.seq > afterSeq,
        )
        .sort((a, b) => a.seq - b.seq)
        .slice(0, limit);
    },
  };

  const jobQueue: JobQueue = {
    async enqueueAgentRun(payload) {
      enqueuedJobs.push(payload.run_id);
      const nowIso = new Date().toISOString();
      return {
        id: `job-${enqueuedJobs.length}`,
        job_type: 'agent_run',
        workspace_id: payload.workspace_id,
        payload: { ...payload },
        idempotency_key: `agent_run:${payload.run_id}`,
        status: 'queued',
        attempts: 0,
        max_attempts: 3,
        run_after: nowIso,
        locked_at: null,
        locked_until: null,
        worker_id: null,
        last_error: null,
        created_at: nowIso,
        updated_at: nowIso,
      };
    },
    async enqueueApprovedAction() {
      throw new Error('Unused');
    },
    async claimNextJob() {
      return null;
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
      return false;
    },
  };

  const authMiddleware: MiddlewareHandler<{ Variables: AuthVariables }> = async (c, next) => {
    const rawUser = c.req.header('x-test-user');
    if (rawUser === undefined) {
      throw new AppException(401, 'Missing auth header');
    }
    c.set('user', { id: rawUser, email: 'test@example.com', role: 'authenticated' });
    c.set('accessToken', 'fake-token');
    await next();
  };

  const workspaceMiddleware: MiddlewareHandler<{ Variables: WorkspaceVariables }> = async (
    c,
    next,
  ) => {
    const wsId = c.req.header('x-test-workspace') ?? WORKSPACE_A;
    c.set('workspaceId', wsId);
    c.set('workspace', {
      id: wsId,
      owner_id: c.get('user').id,
      name: 'Workspace Test',
      slug: 'workspace-test',
      is_default: true,
      created_at: '2026-12-22T00:00:00.000Z',
      updated_at: '2026-12-22T00:00:00.000Z',
    });
    await next();
  };

  const testApp = new Hono();
  testApp.onError(errorHandler);
  testApp.route(
    '/api/chat',
    createChatRouter({
      authMiddleware,
      workspaceMiddleware,
      repo,
      jobQueue,
      ssePollIntervalMs: 15,
      sseKeepAliveMs: 40,
    }),
  );

  return { testApp, runs, toolCalls, events, enqueuedJobs };
}

describe('chat HTTP module and SSE replay', () => {
  test('all /api/chat routes reject unauthenticated requests with 401 envelope', async () => {
    const routes: ReadonlyArray<{ readonly method: string; readonly path: string }> = [
      { method: 'POST', path: '/api/chat/conversations' },
      { method: 'GET', path: '/api/chat/conversations' },
      { method: 'GET', path: `/api/chat/conversations/${CONV_ID}` },
      { method: 'POST', path: '/api/chat/messages' },
      { method: 'GET', path: `/api/chat/runs/${RUN_ID}` },
      { method: 'POST', path: `/api/chat/runs/${RUN_ID}/cancel` },
      { method: 'GET', path: `/api/chat/runs/${RUN_ID}/events` },
    ];

    for (const route of routes) {
      const response = await app.request(route.path, { method: route.method });
      expect(response.status).toBe(401);
      const body: unknown = await response.json();
      expect(body).toMatchObject({ success: false });
    }
  });

  test('supports conversation creation, 202 idempotent enqueue, cross-tenant 404, and resource stripping', async () => {
    const env = createFakeChatEnv();

    const createRes = await env.testApp.request('/api/chat/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
      body: JSON.stringify({ title: 'Stok Kopi' }),
    });
    expect(createRes.status).toBe(201);
    const createText = await createRes.text();
    expect(createText).not.toContain(OWNER_ID);
    const createdJson = JSON.parse(createText) as { data: { id: string } };
    expect(createdJson.data.id).toBe(CONV_ID);

    const listRes = await env.testApp.request('/api/chat/conversations', {
      headers: { 'x-test-user': OWNER_ID },
    });
    expect(listRes.status).toBe(200);
    expect((await env.testApp.request('/api/chat/conversations', { headers: { 'x-test-user': OTHER_ID } })).status).toBe(200);

    const firstMsg = await env.testApp.request('/api/chat/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
      body: JSON.stringify({
        conversation_id: CONV_ID,
        content: 'Cek stok kopi Arabika',
        idempotency_key: 'client-key-1',
      }),
    });
    expect(firstMsg.status).toBe(202);
    const firstBody = (await firstMsg.json()) as { data: { run_id: string; status: string } };
    expect(firstBody.data.run_id).toBe(RUN_ID);
    expect(firstBody.data.status).toBe('queued');

    const replayMsg = await env.testApp.request('/api/chat/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
      body: JSON.stringify({
        conversation_id: CONV_ID,
        content: 'Cek stok kopi Arabika',
        idempotency_key: 'client-key-1',
      }),
    });
    expect(replayMsg.status).toBe(202);
    const replayBody = (await replayMsg.json()) as { data: { run_id: string } };
    expect(replayBody.data.run_id).toBe(RUN_ID);
    expect(env.enqueuedJobs.length).toBe(1);

    env.toolCalls.push({
      id: 'tc-row-1',
      run_id: RUN_ID,
      user_id: OWNER_ID,
      workspace_id: WORKSPACE_A,
      tool_call_id: 'tc-1',
      tool_name: 'read_products',
      step_number: 1,
      status: 'completed',
      args: { secret_internal_arg: 'strip-me-arg' },
      result_summary: { count: 1 },
      error_message: null,
      latency_ms: 12,
      created_at: new Date().toISOString(),
    });

    const detailRes = await env.testApp.request(`/api/chat/conversations/${CONV_ID}`, {
      headers: { 'x-test-user': OWNER_ID },
    });
    expect(detailRes.status).toBe(200);
    const detailRaw = await detailRes.text();
    expect(detailRaw).not.toContain(OWNER_ID);
    expect(detailRaw).not.toContain('strip-me');

    const runRes = await env.testApp.request(`/api/chat/runs/${RUN_ID}`, {
      headers: { 'x-test-user': OWNER_ID },
    });
    expect(runRes.status).toBe(200);
    const runRaw = await runRes.text();
    expect(runRaw).not.toContain(OWNER_ID);
    expect(runRaw).not.toContain('strip-me-arg');
    expect(runRaw).not.toContain('secret-internal-model');

    expect(
      (await env.testApp.request(`/api/chat/conversations/${CONV_ID}`, { headers: { 'x-test-user': OTHER_ID } })).status,
    ).toBe(404);
    expect(
      (await env.testApp.request(`/api/chat/runs/${RUN_ID}`, { headers: { 'x-test-user': OTHER_ID } })).status,
    ).toBe(404);
    expect(
      (
        await env.testApp.request(`/api/chat/runs/${RUN_ID}/cancel`, {
          method: 'POST',
          headers: { 'x-test-user': OTHER_ID },
        })
      ).status,
    ).toBe(404);
    expect(
      (await env.testApp.request(`/api/chat/runs/${RUN_ID}/events`, { headers: { 'x-test-user': OTHER_ID } })).status,
    ).toBe(404);
    expect(
      (
        await env.testApp.request(`/api/chat/conversations/${CONV_ID}`, {
          headers: { 'x-test-user': OWNER_ID, 'x-test-workspace': WORKSPACE_B },
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await env.testApp.request(`/api/chat/runs/${RUN_ID}`, {
          headers: { 'x-test-user': OWNER_ID, 'x-test-workspace': WORKSPACE_B },
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await env.testApp.request(`/api/chat/runs/${RUN_ID}/cancel`, {
          method: 'POST',
          headers: { 'x-test-user': OWNER_ID, 'x-test-workspace': WORKSPACE_B },
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await env.testApp.request(`/api/chat/runs/${RUN_ID}/events`, {
          headers: { 'x-test-user': OWNER_ID, 'x-test-workspace': WORKSPACE_B },
        })
      ).status,
    ).toBe(404);
  });

  test('cancel guards terminal state with 409 and rejects invalid inputs with 400', async () => {
    const env = createFakeChatEnv();

    await env.testApp.request('/api/chat/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
      body: JSON.stringify({ title: 'Test' }),
    });
    await env.testApp.request('/api/chat/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
      body: JSON.stringify({ conversation_id: CONV_ID, content: 'Halo' }),
    });

    const firstCancel = await env.testApp.request(`/api/chat/runs/${RUN_ID}/cancel`, {
      method: 'POST',
      headers: { 'x-test-user': OWNER_ID },
    });
    expect(firstCancel.status).toBe(200);

    const secondCancel = await env.testApp.request(`/api/chat/runs/${RUN_ID}/cancel`, {
      method: 'POST',
      headers: { 'x-test-user': OWNER_ID },
    });
    expect(secondCancel.status).toBe(409);

    expect(
      (await env.testApp.request('/api/chat/conversations/bad-uuid', { headers: { 'x-test-user': OWNER_ID } })).status,
    ).toBe(400);
    expect(
      (await env.testApp.request('/api/chat/runs/bad-uuid', { headers: { 'x-test-user': OWNER_ID } })).status,
    ).toBe(400);
    expect(
      (
        await env.testApp.request('/api/chat/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
          body: JSON.stringify({ conversation_id: CONV_ID, content: '   ' }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await env.testApp.request(`/api/chat/runs/${RUN_ID}/events?afterSeq=-1`, {
          headers: { 'x-test-user': OWNER_ID },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await env.testApp.request(`/api/chat/runs/${RUN_ID}/events?afterSeq=1.5`, {
          headers: { 'x-test-user': OWNER_ID },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await env.testApp.request(`/api/chat/runs/${RUN_ID}/events`, {
          headers: { 'x-test-user': OWNER_ID, 'Last-Event-ID': 'not-a-number' },
        })
      ).status,
    ).toBe(400);
  });

  test('SSE endpoint replays events strictly after max(Last-Event-ID, afterSeq) and closes on terminal status', async () => {
    const env = createFakeChatEnv();
    await env.testApp.request('/api/chat/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
      body: JSON.stringify({ title: 'SSE Test' }),
    });
    await env.testApp.request('/api/chat/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
      body: JSON.stringify({ conversation_id: CONV_ID, content: 'Proses' }),
    });

    const nowIso = new Date().toISOString();
    env.events.push(
      { id: 'e1', run_id: RUN_ID, user_id: OWNER_ID, workspace_id: WORKSPACE_A, seq: 1, event_type: 'run_started', payload: {}, created_at: nowIso },
      { id: 'e2', run_id: RUN_ID, user_id: OWNER_ID, workspace_id: WORKSPACE_A, seq: 2, event_type: 'tool_call_started', payload: { tool: 'read_products' }, created_at: nowIso },
      { id: 'e3', run_id: RUN_ID, user_id: OWNER_ID, workspace_id: WORKSPACE_A, seq: 3, event_type: 'run_completed', payload: {}, created_at: nowIso },
    );
    if (env.runs[0] !== undefined) {
      env.runs[0] = { ...env.runs[0], status: 'completed' };
    }

    const sseRes = await env.testApp.request(`/api/chat/runs/${RUN_ID}/events?afterSeq=1`, {
      headers: { 'x-test-user': OWNER_ID, 'Last-Event-ID': '2' },
    });
    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get('content-type')).toContain('text/event-stream');
    expect(sseRes.headers.get('cache-control')).toContain('no-cache');
    expect(sseRes.headers.get('x-accel-buffering')).toBe('no');

    const body = await sseRes.text();
    expect(body).not.toContain('run_started');
    expect(body).not.toContain('tool_call_started');
    expect(body).toContain('id: 3');
    expect(body).toContain('event: run_completed');
    expect(body).toContain('event: done');
    expect(body).not.toContain(OWNER_ID);
  });

  test('enforces per-user burst and daily 429 rate limits without blocking idempotent replay', async () => {
    const envFake = createFakeChatEnv();
    await envFake.testApp.request('/api/chat/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
      body: JSON.stringify({ title: 'Rate Limit Test' }),
    });

    const nowIso = new Date().toISOString();
    for (let i = 0; i < 10; i += 1) {
      envFake.runs.push({
        id: `44444444-4444-4444-8444-1000000000${String(i).padStart(2, '0')}`,
        conversation_id: CONV_ID,
        user_id: OWNER_ID,
        workspace_id: WORKSPACE_A,
        trigger_message_id: null,
        assistant_message_id: null,
        status: 'queued',
        provider: null,
        model: null,
        steps_used: 0,
        input_tokens: 0,
        output_tokens: 0,
        error_message: null,
        idempotency_key: `run:preexisting-${i}`,
        metadata: {},
        started_at: null,
        completed_at: null,
        cancelled_at: null,
        created_at: nowIso,
        updated_at: nowIso,
      });
    }

    const limitedRes = await envFake.testApp.request('/api/chat/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
      body: JSON.stringify({
        conversation_id: CONV_ID,
        content: 'Melewati batas',
        idempotency_key: 'fresh-key-blocked',
      }),
    });
    expect(limitedRes.status).toBe(429);
    const limitedBody = (await limitedRes.json()) as { success: boolean; message: string };
    expect(limitedBody.success).toBe(false);
    expect(limitedBody.message).toContain('Terlalu banyak permintaan');

    const replayRes = await envFake.testApp.request('/api/chat/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
      body: JSON.stringify({
        conversation_id: CONV_ID,
        content: 'Retry idempoten',
        idempotency_key: 'preexisting-0',
      }),
    });
    expect(replayRes.status).toBe(202);
    const replayBody = (await replayRes.json()) as { data: { run_id: string } };
    expect(replayBody.data.run_id).toBe('44444444-4444-4444-8444-100000000000');

    const otherConv = await envFake.testApp.request('/api/chat/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OTHER_ID },
      body: JSON.stringify({ title: 'User Lain' }),
    });
    const otherConvBody = (await otherConv.json()) as { data: { id: string } };
    const otherAllowed = await envFake.testApp.request('/api/chat/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OTHER_ID },
      body: JSON.stringify({
        conversation_id: otherConvBody.data.id,
        content: 'Harus lolos karena user berbeda',
        idempotency_key: 'other-user-key',
      }),
    });
    expect(otherAllowed.status).toBe(202);
  });

  test('cancelRunInTransaction emits exactly one run_cancelled event for active runs and none for terminal', async () => {
    const insertedEvents: Array<{
      runId: string;
      userId: string;
      workspaceId: string;
      payload: string;
    }> = [];
    const nowIso = new Date().toISOString();
    const activeRun: AgentRunRecord = {
      id: RUN_ID,
      conversation_id: CONV_ID,
      user_id: OWNER_ID,
      workspace_id: WORKSPACE_A,
      trigger_message_id: MSG_ID,
      assistant_message_id: null,
      status: 'cancelled',
      provider: null,
      model: null,
      steps_used: 2,
      input_tokens: 0,
      output_tokens: 0,
      error_message: null,
      idempotency_key: 'run:k1',
      metadata: {},
      started_at: nowIso,
      completed_at: null,
      cancelled_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const result = await cancelRunInTransaction(
      {
        async query(text, values = []) {
          if (text.toLowerCase().includes('update public.agent_runs')) {
            return [activeRun];
          }
          if (text.toLowerCase().includes('insert into public.agent_run_events')) {
            insertedEvents.push({
              runId: String(values[0]),
              userId: String(values[1]),
              workspaceId: String(values[2]),
              payload: String(values[3]),
            });
            return [{ id: 'ev-1' }];
          }
          return [];
        },
      },
      RUN_ID,
      OWNER_ID,
      WORKSPACE_A,
    );
    expect(result?.status).toBe('cancelled');
    expect(insertedEvents.length).toBe(1);
    expect(insertedEvents[0]?.runId).toBe(RUN_ID);
    expect(insertedEvents[0]?.userId).toBe(OWNER_ID);
    expect(insertedEvents[0]?.workspaceId).toBe(WORKSPACE_A);

    const terminalEvents: unknown[] = [];
    const terminalResult = await cancelRunInTransaction(
      {
        async query(text) {
          if (text.toLowerCase().includes('insert into public.agent_run_events')) {
            terminalEvents.push(text);
          }
          return [];
        },
      },
      RUN_ID,
      OWNER_ID,
      WORKSPACE_A,
    );
    expect(terminalResult).toBeNull();
    expect(terminalEvents.length).toBe(0);

    const sequence: string[] = [];
    let insertAttempt = 0;
    const retriedResult = await cancelRunInTransaction(
      {
        async query(text) {
          const normalized = text.replace(/\s+/g, ' ').trim().toLowerCase();
          if (normalized.startsWith('update public.agent_runs')) {
            sequence.push('update_run');
            return [activeRun];
          }
          if (normalized === 'savepoint sp_cancel_event') {
            sequence.push('savepoint');
            return [];
          }
          if (normalized === 'rollback to savepoint sp_cancel_event') {
            sequence.push('rollback_savepoint');
            return [];
          }
          if (normalized === 'release savepoint sp_cancel_event') {
            sequence.push('release_savepoint');
            return [];
          }
          if (normalized.startsWith('insert into public.agent_run_events')) {
            insertAttempt += 1;
            if (insertAttempt === 1) {
              sequence.push('insert_conflict');
              throw Object.assign(new Error('duplicate seq'), { code: '23505' });
            }
            sequence.push('insert_ok');
            return [{ id: 'ev-2' }];
          }
          return [];
        },
      },
      RUN_ID,
      OWNER_ID,
      WORKSPACE_A,
    );
    expect(retriedResult?.status).toBe('cancelled');
    expect(sequence).toEqual([
      'update_run',
      'savepoint',
      'insert_conflict',
      'rollback_savepoint',
      'release_savepoint',
      'savepoint',
      'insert_ok',
      'release_savepoint',
    ]);

    const fatalError = new Error('fatal connection lost');
    let thrownFatal: unknown;
    try {
      await cancelRunInTransaction(
        {
          async query(text) {
            const normalized = text.replace(/\s+/g, ' ').trim().toLowerCase();
            if (normalized.startsWith('update public.agent_runs')) {
              return [activeRun];
            }
            if (normalized === 'savepoint sp_cancel_event') {
              return [];
            }
            if (normalized.startsWith('insert into public.agent_run_events')) {
              throw fatalError;
            }
            if (
              normalized === 'rollback to savepoint sp_cancel_event' ||
              normalized === 'release savepoint sp_cancel_event'
            ) {
              throw new Error('secondary savepoint error');
            }
            return [];
          },
        },
        RUN_ID,
        OWNER_ID,
        WORKSPACE_A,
      );
    } catch (error: unknown) {
      thrownFatal = error;
    }
    expect(thrownFatal).toBe(fatalError);
  });

  test('SSE emits : keep-alive\\n\\n while run is active and terminates cleanly when run completes', async () => {
    const env = createFakeChatEnv();
    await env.testApp.request('/api/chat/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
      body: JSON.stringify({ title: 'Keepalive Test' }),
    });
    await env.testApp.request('/api/chat/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
      body: JSON.stringify({ conversation_id: CONV_ID, content: 'Proses lama' }),
    });

    const ssePromise = env.testApp.request(`/api/chat/runs/${RUN_ID}/events`, {
      headers: { 'x-test-user': OWNER_ID },
    });

    setTimeout(() => {
      if (env.runs[0] !== undefined) {
        env.runs[0] = { ...env.runs[0], status: 'completed' };
      }
    }, 90);

    const sseRes = await ssePromise;
    const text = await sseRes.text();
    expect(text).toContain(': keep-alive\n\n');
    expect(text).toContain('event: done');
  });

  test('enqueueMessageRunInTransaction serializes with advisory lock, allows idempotent replay when full, and enforces limits', async () => {
    const ops: string[] = [];
    const replayResult = await enqueueMessageRunInTransaction(
      {
        async query(text) {
          const normalized = text.replace(/\s+/g, ' ').trim().toLowerCase();
          if (normalized.includes('pg_advisory_xact_lock')) {
            ops.push('lock');
            return [];
          }
          if (normalized.includes('from public.conversations')) {
            ops.push('conv');
            return [{ id: CONV_ID }];
          }
          if (
            normalized.includes('from public.agent_runs where user_id = $1 and workspace_id = $2 and idempotency_key')
          ) {
            ops.push('idempotency');
            return [
              {
                id: RUN_ID,
                conversation_id: CONV_ID,
                trigger_message_id: MSG_ID,
                status: 'queued',
              },
            ];
          }
          if (normalized.includes('count(*)')) {
            ops.push('count');
            return [{ total: 999 }];
          }
          return [];
        },
      },
      OWNER_ID,
      WORKSPACE_A,
      { conversation_id: CONV_ID, content: 'Retry', idempotency_key: 'k-existing' },
      {
        async enqueueAgentRun() {
          throw new Error('Should not enqueue on replay');
        },
        async enqueueApprovedAction() {
          throw new Error('Unused');
        },
        async claimNextJob() {
          return null;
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
          return false;
        },
      },
      { dailyLimit: 5, burstLimitPerMin: 2 },
    );
    expect(replayResult.idempotent_replay).toBe(true);
    expect(ops).toEqual(['lock', 'conv', 'idempotency']);

    const limitOps: string[] = [];
    let countCall = 0;
    let limitErr: unknown;
    try {
      await enqueueMessageRunInTransaction(
        {
          async query(text) {
            const normalized = text.replace(/\s+/g, ' ').trim().toLowerCase();
            if (normalized.includes('pg_advisory_xact_lock')) {
              limitOps.push('lock');
              return [];
            }
            if (normalized.includes('from public.conversations')) {
              limitOps.push('conv');
              return [{ id: CONV_ID }];
            }
            if (
              normalized.includes('from public.agent_runs where user_id = $1 and workspace_id = $2 and idempotency_key')
            ) {
              limitOps.push('idempotency');
              return [];
            }
            if (normalized.includes('count(*)')) {
              countCall += 1;
              limitOps.push(`count_${countCall}`);
              return [{ total: countCall === 1 ? 2 : 2 }];
            }
            return [];
          },
        },
        OWNER_ID,
        WORKSPACE_A,
        { conversation_id: CONV_ID, content: 'Fresh', idempotency_key: 'k-new' },
        {
          async enqueueAgentRun() {
            throw new Error('Should not enqueue');
          },
          async enqueueApprovedAction() {
            throw new Error('Unused');
          },
          async claimNextJob() {
            return null;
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
            return false;
          },
        },
        { dailyLimit: 5, burstLimitPerMin: 2 },
      );
    } catch (error: unknown) {
      limitErr = error;
    }
    expect(limitErr).toBeInstanceOf(AppException);
    if (limitErr instanceof AppException) {
      expect(limitErr.statusCode).toBe(429);
    }
    expect(limitOps).toEqual(['lock', 'conv', 'idempotency', 'count_1']);

    const fullOps: string[] = [];
    let fullCountCall = 0;
    const insertedOut = await enqueueMessageRunInTransaction(
      {
        async query(text) {
          const normalized = text.replace(/\s+/g, ' ').trim().toLowerCase();
          if (normalized.includes('pg_advisory_xact_lock')) {
            fullOps.push('lock');
            return [];
          }
          if (normalized.includes('from public.conversations')) {
            fullOps.push('conv');
            return [{ id: CONV_ID }];
          }
          if (
            normalized.includes('from public.agent_runs where user_id = $1 and workspace_id = $2 and idempotency_key')
          ) {
            fullOps.push('idempotency');
            return [];
          }
          if (normalized.includes('count(*)')) {
            fullCountCall += 1;
            fullOps.push(`count_${fullCountCall}`);
            return [{ total: 0 }];
          }
          if (normalized.startsWith('insert into public.chat_messages')) {
            expect(normalized).toContain('on conflict (workspace_id, idempotency_key)');
            fullOps.push('insert_message');
            return [{ id: MSG_ID }];
          }
          if (normalized.startsWith('insert into public.agent_runs')) {
            expect(normalized).toContain('on conflict (workspace_id, idempotency_key)');
            fullOps.push('insert_run');
            return [
              {
                id: RUN_ID,
                conversation_id: CONV_ID,
                trigger_message_id: MSG_ID,
                status: 'queued',
              },
            ];
          }
          if (normalized.startsWith('update public.conversations')) {
            fullOps.push('update_conv');
            return [];
          }
          return [];
        },
      },
      OWNER_ID,
      WORKSPACE_A,
      { conversation_id: CONV_ID, content: 'Fresh', idempotency_key: 'k-ok' },
      {
        async enqueueAgentRun(payload) {
          expect(payload.workspace_id).toBe(WORKSPACE_A);
          fullOps.push('enqueue_job');
          return {
            id: 'job-1',
            job_type: 'agent_run',
            workspace_id: payload.workspace_id,
            payload: {},
            idempotency_key: `agent_run:${RUN_ID}`,
            status: 'queued',
            attempts: 0,
            max_attempts: 3,
            run_after: new Date().toISOString(),
            locked_at: null,
            locked_until: null,
            worker_id: null,
            last_error: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
        },
        async enqueueApprovedAction() {
          throw new Error('Unused');
        },
        async claimNextJob() {
          return null;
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
          return false;
        },
      },
      { dailyLimit: 5, burstLimitPerMin: 2 },
    );
    expect(insertedOut.idempotent_replay).toBe(false);
    expect(fullOps).toEqual([
      'lock',
      'conv',
      'idempotency',
      'count_1',
      'count_2',
      'insert_message',
      'insert_run',
      'enqueue_job',
      'update_conv',
    ]);

    let dailyCountCall = 0;
    let dailyErr: unknown;
    try {
      await enqueueMessageRunInTransaction(
        {
          async query(text) {
            const normalized = text.replace(/\s+/g, ' ').trim().toLowerCase();
            if (normalized.includes('from public.conversations')) {
              return [{ id: CONV_ID }];
            }
            if (normalized.includes('count(*)')) {
              dailyCountCall += 1;
              return [{ total: dailyCountCall === 1 ? 0 : 5 }];
            }
            return [];
          },
        },
        OWNER_ID,
        WORKSPACE_A,
        { conversation_id: CONV_ID, content: 'Daily', idempotency_key: 'k-daily' },
        {
          async enqueueAgentRun() {
            throw new Error('Should not enqueue');
          },
          async enqueueApprovedAction() {
            throw new Error('Unused');
          },
          async claimNextJob() {
            return null;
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
            return false;
          },
        },
        { dailyLimit: 5, burstLimitPerMin: 2 },
      );
    } catch (error: unknown) {
      dailyErr = error;
    }
    expect(dailyErr).toBeInstanceOf(AppException);
    if (dailyErr instanceof AppException) {
      expect(dailyErr.statusCode).toBe(429);
    }
  });

  test('SSE drains more than 100 missed events and emits reconnect on maxStreamDurationMs', async () => {
    const env = createFakeChatEnv();
    await env.testApp.request('/api/chat/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
      body: JSON.stringify({ title: 'Batch Test' }),
    });
    await env.testApp.request('/api/chat/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
      body: JSON.stringify({ conversation_id: CONV_ID, content: 'Many events' }),
    });

    const nowIso = new Date().toISOString();
    for (let seq = 1; seq <= 205; seq += 1) {
      env.events.push({
        id: `e-${seq}`,
        run_id: RUN_ID,
        user_id: OWNER_ID,
        workspace_id: WORKSPACE_A,
        seq,
        event_type: 'step_completed',
        payload: { seq },
        created_at: nowIso,
      });
    }
    if (env.runs[0] !== undefined) {
      env.runs[0] = { ...env.runs[0], status: 'completed' };
    }

    const batchRes = await env.testApp.request(`/api/chat/runs/${RUN_ID}/events`, {
      headers: { 'x-test-user': OWNER_ID },
    });
    const batchText = await batchRes.text();
    expect(batchText).toContain('id: 1\n');
    expect(batchText).toContain('id: 150\n');
    expect(batchText).toContain('id: 205\n');
    expect(batchText).toContain('event: done');

    const reconnectEnv = createFakeChatEnv();
    const reconnectApp = new Hono();
    reconnectApp.onError(errorHandler);
    await reconnectEnv.testApp.request('/api/chat/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
      body: JSON.stringify({ title: 'Reconnect Test' }),
    });
    await reconnectEnv.testApp.request('/api/chat/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
      body: JSON.stringify({ conversation_id: CONV_ID, content: 'Long stream' }),
    });
    const repo = {
      async createConversation() {
        throw new Error('Unused');
      },
      async listConversations() {
        return [];
      },
      async findConversationById() {
        return null;
      },
      async listMessages() {
        return [];
      },
      async findLatestRunForConversation() {
        return null;
      },
      async findExistingRunByIdempotencyKey() {
        return null;
      },
      async countRunsSince() {
        return 0;
      },
      async enqueueMessageRunAtomic() {
        throw new Error('Unused');
      },
      async findRunById(id: string, userId: string, workspaceId: string) {
        return (
          reconnectEnv.runs.find(
            (row) => row.id === id && row.user_id === userId && row.workspace_id === workspaceId,
          ) ?? null
        );
      },
      async listToolCallsForRun() {
        return [];
      },
      async cancelRun() {
        return null;
      },
      async listRunEventsAfter() {
        return [];
      },
    } satisfies ChatRepository;

    const authMw: MiddlewareHandler<{ Variables: AuthVariables }> = async (c, next) => {
      c.set('user', { id: OWNER_ID, email: 'test@example.com', role: 'authenticated' });
      c.set('accessToken', 'fake');
      await next();
    };
    const wsMw: MiddlewareHandler<{ Variables: WorkspaceVariables }> = async (c, next) => {
      c.set('workspaceId', WORKSPACE_A);
      c.set('workspace', {
        id: WORKSPACE_A,
        owner_id: OWNER_ID,
        name: 'Workspace A',
        slug: 'workspace-a',
        is_default: true,
        created_at: nowIso,
        updated_at: nowIso,
      });
      await next();
    };
    reconnectApp.route(
      '/api/chat',
      createChatRouter({
        authMiddleware: authMw,
        workspaceMiddleware: wsMw,
        repo,
        ssePollIntervalMs: 15,
        sseKeepAliveMs: 200,
        sseMaxStreamDurationMs: 40,
      }),
    );

    const reconRes = await reconnectApp.request(`/api/chat/runs/${RUN_ID}/events`, {
      headers: { 'x-test-user': OWNER_ID },
    });
    const reconText = await reconRes.text();
    expect(reconText).toContain('event: reconnect');
    expect(reconText).toContain('"last_seq":0');
  });

  test('cancels waiting_input run, resolves waiting_input on new message, and closes SSE cleanly', async () => {
    const env = createFakeChatEnv();
    await env.testApp.request('/api/chat/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
      body: JSON.stringify({ title: 'Waiting Input Test' }),
    });
    await env.testApp.request('/api/chat/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-user': OWNER_ID },
      body: JSON.stringify({ conversation_id: CONV_ID, content: 'Awal' }),
    });

    const nowIso = new Date().toISOString();
    env.runs[0] = { ...env.runs[0]!, status: 'waiting_input' };
    env.events.push({
      id: 'ev-wait',
      run_id: RUN_ID,
      user_id: OWNER_ID,
      workspace_id: WORKSPACE_A,
      seq: 1,
      event_type: 'run_waiting_input',
      payload: { ask_user: { question: 'Lanjut?' } },
      created_at: nowIso,
    });

    const sseRes = await env.testApp.request(`/api/chat/runs/${RUN_ID}/events`, {
      headers: { 'x-test-user': OWNER_ID },
    });
    const sseBody = await sseRes.text();
    expect(sseBody).toContain('event: run_waiting_input');
    expect(sseBody).toContain('event: done');
    expect(sseBody).toContain('"status":"waiting_input"');

    const cancelRes = await env.testApp.request(`/api/chat/runs/${RUN_ID}/cancel`, {
      method: 'POST',
      headers: { 'x-test-user': OWNER_ID },
    });
    expect(cancelRes.status).toBe(200);
    const cancelJson = (await cancelRes.json()) as { data: { status: string } };
    expect(cancelJson.data.status).toBe('cancelled');

    const queries: Array<{ text: string; values: readonly unknown[] }> = [];
    const txRes = await enqueueMessageRunInTransaction(
      {
        async query(text, values = []) {
          queries.push({ text, values });
          const norm = text.replace(/\s+/g, ' ').trim().toLowerCase();
          if (norm.startsWith('select id, mode from public.conversations')) {
            return [{ id: CONV_ID, mode: 'manual' }];
          }
          if (norm.startsWith('select id, conversation_id, trigger_message_id, status from public.agent_runs')) {
            return [];
          }
          if (norm.startsWith('select count(*)::integer as total from public.agent_runs')) {
            return [{ total: 0 }];
          }
          if (norm.startsWith('insert into public.chat_messages')) {
            return [{ id: MSG_ID }];
          }
          if (norm.startsWith('insert into public.agent_runs')) {
            return [{ id: RUN_ID, conversation_id: CONV_ID, trigger_message_id: MSG_ID, status: 'queued' }];
          }
          return [];
        },
      },
      OWNER_ID,
      WORKSPACE_A,
      { conversation_id: CONV_ID, content: 'Jawaban saya', idempotency_key: 'ans-1' },
      {
        async enqueueAgentRun(payload) {
          return {
            id: 'job-ans-1',
            job_type: 'agent_run',
            workspace_id: payload.workspace_id,
            payload: { ...payload },
            idempotency_key: `agent_run:${payload.run_id}`,
            status: 'queued',
            attempts: 0,
            max_attempts: 3,
            run_after: nowIso,
            locked_at: null,
            locked_until: null,
            worker_id: null,
            last_error: null,
            created_at: nowIso,
            updated_at: nowIso,
          };
        },
        async enqueueApprovedAction() { throw new Error('Unused'); },
        async claimNextJob() { return null; },
        async completeJob() { return false; },
        async failJob() { return null; },
        async reclaimExpiredLeases() { return 0; },
        async renewLease() { return false; },
      },
      { dailyLimit: 50, burstLimitPerMin: 10 },
    );
    expect(txRes.status).toBe('queued');
    expect(
      queries.some(
        (q) =>
          q.text.toLowerCase().includes("status = 'waiting_input'") &&
          q.text.toLowerCase().includes("set status = 'completed'"),
      ),
    ).toBe(true);

    const cancelSqlQueries: string[] = [];
    const cancelledWait = await cancelRunInTransaction(
      {
        async query(text) {
          cancelSqlQueries.push(text.replace(/\s+/g, ' ').trim().toLowerCase());
          if (text.toLowerCase().includes('update public.agent_runs')) {
            return [{ ...env.runs[0]!, status: 'cancelled' }];
          }
          return [{ id: 'ev-cancel-wait' }];
        },
      },
      RUN_ID,
      OWNER_ID,
      WORKSPACE_A,
    );
    expect(cancelledWait?.status).toBe('cancelled');
    expect(cancelSqlQueries[0]).toContain("'waiting_input'");
  });
});
