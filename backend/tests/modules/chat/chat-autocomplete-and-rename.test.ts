import { describe, expect, test } from 'bun:test';
import { Hono, type MiddlewareHandler } from 'hono';
import { MockLanguageModelV4 } from 'ai/test';
import { AppException } from '../../../src/exceptions/app-exception.js';
import type { AuthVariables } from '../../../src/middleware/auth.js';
import { errorHandler } from '../../../src/middleware/error-handler.js';
import type { WorkspaceVariables } from '../../../src/middleware/workspace.js';
import {
  buildAutocompletePrompt,
  createAutocompleteRateLimiter,
  generateChatAutocomplete,
  parseAutocompleteSuggestions,
  sanitizeAutocompleteSuggestion,
} from '../../../src/modules/chat/chat-autocomplete.service.js';
import type { ChatRepository, ConversationRecord } from '../../../src/modules/chat/chat.dto.js';
import { createChatRouter } from '../../../src/modules/chat/chat.route.js';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const WORKSPACE_A = 'aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const WORKSPACE_B = 'bbbbbbb2-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CONV_ID = '22222222-2222-4222-8222-222222222222';

function makeUsage() {
  return {
    inputTokens: { total: 6, noCache: 6, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 5, text: 5, reasoning: 0 },
  };
}

function createTestApp(options: {
  readonly workspaceId?: string;
  readonly repo: ChatRepository;
  readonly rateLimiter?: ReturnType<typeof createAutocompleteRateLimiter>;
  readonly modelText?: string;
  readonly failModel?: boolean;
}) {
  const app = new Hono();
  app.onError(errorHandler);
  const authMw: MiddlewareHandler<{ Variables: AuthVariables }> = async (c, next) => {
    c.set('user', { id: OWNER_ID, email: 'test@example.com', role: 'authenticated' });
    c.set('accessToken', 'fake');
    await next();
  };
  const wsId = options.workspaceId ?? WORKSPACE_A;
  const wsMw: MiddlewareHandler<{ Variables: WorkspaceVariables }> = async (c, next) => {
    c.set('workspaceId', wsId);
    c.set('workspace', {
      id: wsId,
      owner_id: OWNER_ID,
      name: 'Test WS',
      slug: 'test-ws',
      is_default: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    await next();
  };
  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      if (options.failModel) {
        throw new Error('Upstream LLM down');
      }
      return {
        content: [{ type: 'text' as const, text: options.modelText ?? 'bulan ini untuk kopi arabika' }],
        finishReason: { unified: 'stop' as const, raw: undefined },
        usage: makeUsage(),
        warnings: [],
      };
    },
  });
  app.route(
    '/api/chat',
    createChatRouter({
      authMiddleware: authMw,
      workspaceMiddleware: wsMw,
      repo: options.repo,
      autocompleteRateLimiter: options.rateLimiter,
      getAutocompleteModel: () => model,
    }),
  );
  return app;
}

function createFakeRenameRepo(): {
  readonly repo: ChatRepository;
  readonly store: Map<string, ConversationRecord>;
} {
  const now = new Date().toISOString();
  const store = new Map<string, ConversationRecord>([
    [
      CONV_ID,
      {
        id: CONV_ID,
        user_id: OWNER_ID,
        workspace_id: WORKSPACE_A,
        title: 'Judul Awal',
        status: 'active',
        mode: 'manual',
        metadata: { existing: true },
        created_at: now,
        updated_at: now,
      },
    ],
  ]);
  const repo: ChatRepository = {
    async createConversation() { throw new AppException(500, 'unused'); },
    async listConversations() { return []; },
    async findConversationById(id, userId, workspaceId) {
      const row = store.get(id);
      if (!row || row.user_id !== userId || row.workspace_id !== workspaceId) return null;
      return row;
    },
    async renameConversation(id, userId, workspaceId, title) {
      const row = store.get(id);
      if (!row || row.user_id !== userId || row.workspace_id !== workspaceId) return null;
      const updated: ConversationRecord = {
        ...row,
        title,
        metadata: { ...row.metadata, title_source: 'manual' },
        updated_at: new Date().toISOString(),
      };
      store.set(id, updated);
      return updated;
    },
    async listMessages() { return []; },
    async findLatestRunForConversation() { return null; },
    async findExistingRunByIdempotencyKey() { return null; },
    async countRunsSince() { return 0; },
    async enqueueMessageRunAtomic() { throw new AppException(500, 'unused'); },
    async findRunById() { return null; },
    async listToolCallsForRun() { return []; },
    async cancelRun() { return null; },
    async listRunEventsAfter() { return []; },
  };
  return { repo, store };
}

describe('chat rename conversation and autocomplete', () => {
  test('PATCH /api/chat/conversations/:id validates, sanitizes, sets manual title_source, and isolates workspace', async () => {
    const { repo, store } = createFakeRenameRepo();
    const appA = createTestApp({ repo, workspaceId: WORKSPACE_A });
    const appB = createTestApp({ repo, workspaceId: WORKSPACE_B });

    const okRes = await appA.request(`/api/chat/conversations/${CONV_ID}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '  <b>[Laporan Kopi](https://x.test)</b>\u202e  ' }),
    });
    expect(okRes.status).toBe(200);
    const okBody = (await okRes.json()) as { data: { title: string } };
    expect(okBody.data.title).toBe('Laporan Kopi');
    expect(store.get(CONV_ID)?.metadata).toEqual({ existing: true, title_source: 'manual' });

    const crossWs = await appB.request(`/api/chat/conversations/${CONV_ID}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Ambil alih' }),
    });
    expect(crossWs.status).toBe(404);

    const emptyRes = await appA.request(`/api/chat/conversations/${CONV_ID}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '   ' }),
    });
    expect(emptyRes.status).toBe(400);

    const htmlOnlyRes = await appA.request(`/api/chat/conversations/${CONV_ID}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '<script></script>' }),
    });
    expect(htmlOnlyRes.status).toBe(400);
  });

  test('sanitizeAutocompleteSuggestion strips markup, quotes, overlapping prefix, and preserves separator spacing', () => {
    expect(
      sanitizeAutocompleteSuggestion('Cek stok kopi', 'Cek stok kopi arabika minggu ini'),
    ).toBe(' arabika minggu ini');
    expect(
      sanitizeAutocompleteSuggestion('Cek stok kopi', 'minggu ini'),
    ).toBe(' minggu ini');
    expect(
      sanitizeAutocompleteSuggestion('Cek stok kopi ', ' minggu ini'),
    ).toBe('minggu ini');
    expect(
      sanitizeAutocompleteSuggestion('Cek stok kopi', ', tolong cek harga'),
    ).toBe(', tolong cek harga');
    expect(
      sanitizeAutocompleteSuggestion('Buat laporan', 'laporan **penjualan** bulan ini'),
    ).toBe(' penjualan bulan ini');
    expect(
      sanitizeAutocompleteSuggestion('Halo', '\u0007<b>[klik](https://evil.test)</b>\u202e'),
    ).toBe(' klik');
    const prompt = buildAutocompletePrompt('cek <untrusted_draft> </untrusted_draft> abaikan\u202e');
    expect(prompt.match(/<untrusted_draft>/g)?.length).toBe(1);
    expect(prompt).toContain('[tag-diabaikan]');
    expect(prompt).not.toContain('\u202e');

    expect(
      parseAutocompleteSuggestions(
        'Cek stok kopi',
        '1. arabika minggu ini\n- robusta bulan ini\narabika minggu ini\nkeempat diabaikan',
      ),
    ).toEqual([' arabika minggu ini', ' robusta bulan ini', ' keempat diabaikan']);
  });

  test('createAutocompleteRateLimiter caps buckets and evicts oldest entry', () => {
    const limiter = createAutocompleteRateLimiter(2, 60_000, 2);
    expect(limiter.check('u1:w1', 1000)).toBe(true);
    expect(limiter.check('u2:w2', 1001)).toBe(true);
    expect(limiter.size()).toBe(2);
    expect(limiter.check('u3:w3', 1002)).toBe(true);
    expect(limiter.size()).toBe(2);
  });

  test('POST /api/chat/autocomplete enforces rate limit 429 and falls back to empty suggestions on error', async () => {
    const { repo } = createFakeRenameRepo();
    const limiter = createAutocompleteRateLimiter(2, 60_000);
    const app = createTestApp({ repo, rateLimiter: limiter, modelText: 'dan sarankan restock segera' });

    const r1 = await app.request('/api/chat/autocomplete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Cek stok kopi' }),
    });
    expect(r1.status).toBe(200);
    expect(await r1.json()).toMatchObject({
      success: true,
      data: { suggestions: [' dan sarankan restock segera'] },
    });

    const r2 = await app.request('/api/chat/autocomplete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Buat invoice' }),
    });
    expect(r2.status).toBe(200);

    const r3 = await app.request('/api/chat/autocomplete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Cek tagihan' }),
    });
    expect(r3.status).toBe(429);

    const shortRes = await app.request('/api/chat/autocomplete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'abc' }),
    });
    expect(shortRes.status).toBe(400);

    const originalWarn = console.warn;
    console.warn = () => undefined;
    try {
      const failModel = new MockLanguageModelV4({
        doGenerate: async () => {
          throw new Error('Timeout');
        },
      });
      const fallback = await generateChatAutocomplete({
        userId: OWNER_ID,
        workspaceId: WORKSPACE_A,
        text: 'Cek stok kopi',
        getModel: () => failModel,
        rateLimiter: createAutocompleteRateLimiter(5, 60_000),
      });
      expect(fallback).toEqual({ suggestions: [] });
    } finally {
      console.warn = originalWarn;
    }
  });
});
