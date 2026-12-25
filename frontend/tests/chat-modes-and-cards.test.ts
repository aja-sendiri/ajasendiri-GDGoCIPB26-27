import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { buildDecisionBody } from '@/features/approvals/api/decideApproval';
import { ChatAskUserCard } from '@/features/chat/components/chat-ask-user-card';
import { ChatDraftCard } from '@/features/chat/components/chat-draft-card';
import { ChatModeSelector } from '@/features/chat/components/chat-mode-selector';
import {
  MAX_CONVERSATION_TITLE_CHARS,
  PENDING_NEW_CONVERSATION_ID,
  appendOptimisticUserMessage,
  applyRunEventToTraceSteps,
  buildOptimisticMessageId,
  findLastConfirmedMessage,
  rebindMessageConversationId,
  removeMessageById,
} from '@/features/chat/hooks/chat-state';
import { createConversationWithGuard } from '@/features/chat/hooks/useChatConversations';
import { executeChatSend } from '@/features/chat/hooks/useChatSend';
import { extractAskUserFromMetadata } from '@/features/chat/types/schema';
import { AGENT_MODE_OPTIONS, formatFileSize } from '@/features/chat/utils/chat-commands';
import { resolveFullChatTitle } from '@/features/chat/utils/chat-formatters';

const SAMPLE_DRAFT_ID = '44444444-4444-4444-8444-444444444444';

describe('chat integration contracts, modes, and cards', () => {
  test('buildDecisionBody attaches permission_scope only when approving', () => {
    expect(buildDecisionBody('approve', null, 'once')).toBe(
      JSON.stringify({ decision: 'approve', permission_scope: 'once' }),
    );
    expect(buildDecisionBody('approve', 'Oke', 'session')).toBe(
      JSON.stringify({
        decision: 'approve',
        decision_note: 'Oke',
        permission_scope: 'session',
      }),
    );
    expect(buildDecisionBody('approve', null, 'always')).toBe(
      JSON.stringify({ decision: 'approve', permission_scope: 'always' }),
    );
    expect(buildDecisionBody('reject', 'Salah nominal', 'always')).toBe(
      JSON.stringify({ decision: 'reject', decision_note: 'Salah nominal' }),
    );
  });

  test('exposes all four agent modes and formats file sizes safely', () => {
    expect(AGENT_MODE_OPTIONS.map((option) => option.value)).toEqual([
      'plan',
      'manual',
      'auto',
      'allow',
    ]);
    expect(formatFileSize(null)).toBe('');
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(8909)).toBe('8.7 KB');
    expect(formatFileSize(Math.round(1.2 * 1024 * 1024))).toBe('1.2 MB');
    expect(formatFileSize(2 * 1024 * 1024)).toBe('2.0 MB');
  });

  test('parses ask_user_requested SSE event, fallback error field, and reload metadata', () => {
    const failed = applyRunEventToTraceSteps([], {
      seq: 1,
      event_type: 'tool_call_failed',
      payload: {
        tool_call_id: 'tc-fail',
        tool_name: 'read_file_context',
        error: 'Akses jalur berkas ditolak',
      },
      created_at: '2026-12-24T10:00:00.000Z',
    });
    expect(failed.steps[0]?.errorMessage).toBe('Akses jalur berkas ditolak');

    const asked = applyRunEventToTraceSteps([], {
      seq: 2,
      event_type: 'ask_user_requested',
      payload: {
        question: 'Pilih pemasok kopi?',
        context: 'Ditemukan dua pemasok aktif.',
        options: [{ label: 'Koperasi Tani' }, { label: 'CV Sari Jaya' }],
        allow_free_text: true,
      },
      created_at: '2026-12-24T10:00:01.000Z',
    });
    expect(asked.askUserRequested?.question).toBe('Pilih pemasok kopi?');
    expect(asked.askUserRequested?.options).toHaveLength(2);

    expect(
      extractAskUserFromMetadata({
        ask_user: {
          question: 'Konfirmasi jumlah?',
          options: [{ label: '10 kg' }],
          allow_free_text: false,
        },
      })?.allow_free_text,
    ).toBe(false);
    expect(extractAskUserFromMetadata({})).toBeNull();
  });

  test('renders ChatDraftCard inline HITL buttons and ChatAskUserCard options', () => {
    const draftHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(ChatDraftCard, {
          draft: {
            draftId: SAMPLE_DRAFT_ID,
            actionType: 'purchase_order_draft',
            title: 'PO Kopi 15 kg',
            summary: 'Draf PO ke Koperasi Tani Mandiri',
            status: 'pending_review',
            duplicateWarning: 'Terindikasi mirip draf lain.',
            autoApproved: false,
          },
        }),
      ),
    );
    expect(draftHtml).toContain('PO Kopi 15 kg');
    expect(draftHtml).toContain('Terindikasi mirip draf lain.');
    expect(draftHtml).toContain('Izinkan sekali');
    expect(draftHtml).toContain('Izinkan sesi ini');
    expect(draftHtml).toContain('Selalu izinkan');
    expect(draftHtml).toContain('Tolak');
    expect(draftHtml).not.toContain('Alasan penolakan');
    expect(draftHtml).not.toContain('Konfirmasi Tolak');
    expect(draftHtml).toContain(`/approvals?draft=${SAMPLE_DRAFT_ID}`);

    const failedDraftHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(ChatDraftCard, {
          draft: {
            draftId: SAMPLE_DRAFT_ID,
            actionType: 'stock_adjustment',
            title: 'Koreksi Stok',
            summary: 'Draf gagal dijalankan.',
            status: 'failed',
          },
        }),
      ),
    );
    expect(failedDraftHtml).toContain('Gagal dijalankan');
    expect(failedDraftHtml).toContain('data-variant="destructive"');

    const rejectedDraftHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(ChatDraftCard, {
          draft: {
            draftId: SAMPLE_DRAFT_ID,
            actionType: 'stock_adjustment',
            title: 'Koreksi Stok',
            summary: 'Draf ditolak.',
            status: 'rejected',
          },
        }),
      ),
    );
    expect(rejectedDraftHtml).toContain('Ditolak');
    expect(rejectedDraftHtml).toContain('data-variant="destructive"');

    const askHtml = renderToStaticMarkup(
      createElement(ChatAskUserCard, {
        askUser: {
          question: 'Berapa jumlah pesanan?',
          context: 'Stok tersisa 2 kg.',
          options: [{ label: '10 kg', description: 'Cukup 1 minggu' }],
          allow_free_text: true,
        },
        onAnswer: async () => undefined,
      }),
    );
    expect(askHtml).toContain('Berapa jumlah pesanan?');
    expect(askHtml).toContain('10 kg');
    expect(askHtml).toContain('Cukup 1 minggu');
    expect(askHtml).toContain('Tulis jawaban sendiri...');
    expect(askHtml).not.toContain('<input');
    expect(askHtml).not.toContain('border-primary/25');
  });

  test('ChatModeSelector renders only short label in closed trigger', () => {
    const html = renderToStaticMarkup(
      createElement(ChatModeSelector, {
        mode: 'manual',
        onModeChange: () => undefined,
      }),
    );
    expect(html).toContain('<span data-slot="select-value" style="pointer-events:none">Manual</span>');

    const autoHtml = renderToStaticMarkup(
      createElement(ChatModeSelector, {
        mode: 'auto',
        onModeChange: () => undefined,
      }),
    );
    expect(autoHtml).toContain('<span data-slot="select-value" style="pointer-events:none">Otomatis</span>');
    expect(autoHtml).toContain('max-w-32');
    expect(autoHtml).toContain('min-h-11');
  });

  test('rolls back only the failed optimistic user message', () => {
    const initial = appendOptimisticUserMessage([], 'conv-1', 'msg-1', 'Halo');
    const withOptimistic = appendOptimisticUserMessage(
      initial,
      'conv-1',
      'optimistic-key-1',
      'Kirim PO kopi',
    );
    expect(withOptimistic.map((m) => m.id)).toEqual(['msg-1', 'optimistic-key-1']);

    const rolledBack = removeMessageById(withOptimistic, 'optimistic-key-1');
    expect(rolledBack.map((m) => m.id)).toEqual(['msg-1']);
    expect(removeMessageById(rolledBack, 'missing-id')).toEqual(rolledBack);
  });

  test('ignores in-flight optimistic user messages when resolving last confirmed ask_user message', () => {
    const assistantAskMessage = {
      id: 'assistant-1',
      conversation_id: 'conv-1',
      role: 'assistant' as const,
      content: 'Pilih pemasok?',
      metadata: {
        ask_user: {
          question: 'Pilih pemasok?',
          options: [{ label: 'Koperasi Tani' }],
          allow_free_text: true,
        },
      },
      created_at: '2026-12-24T10:00:00.000Z',
    };
    const withOptimistic = appendOptimisticUserMessage(
      [assistantAskMessage],
      'conv-1',
      buildOptimisticMessageId('ask-1'),
      'Koperasi Tani',
    );
    const lastConfirmed = findLastConfirmedMessage(withOptimistic);
    expect(lastConfirmed?.id).toBe('assistant-1');
    expect(extractAskUserFromMetadata(lastConfirmed?.metadata)?.question).toBe('Pilih pemasok?');

    const confirmedUserReply = {
      id: 'server-user-1',
      conversation_id: 'conv-1',
      role: 'user' as const,
      content: 'Koperasi Tani',
      created_at: '2026-12-24T10:00:05.000Z',
    };
    expect(findLastConfirmedMessage([assistantAskMessage, confirmedUserReply])?.id).toBe(
      'server-user-1',
    );
    expect(findLastConfirmedMessage(withOptimistic.slice(1))).toBeUndefined();
  });

  test('handles conversation_updated event, optimistic conversation rebinding, and preserves AI titles', () => {
    const updated = applyRunEventToTraceSteps([], {
      seq: 5,
      event_type: 'conversation_updated',
      payload: { title: 'Restok Kopi Arabika', title_source: 'ai' },
      created_at: '2026-12-24T10:00:02.000Z',
    });
    expect(updated.conversationUpdatedTitle).toBe('Restok Kopi Arabika');
    expect(updated.statusOverride).toBeNull();

    const pending = appendOptimisticUserMessage(
      [],
      PENDING_NEW_CONVERSATION_ID,
      buildOptimisticMessageId('first-1'),
      'Cek stok kopi arabika',
    );
    const rebound = rebindMessageConversationId(
      pending,
      buildOptimisticMessageId('first-1'),
      'server-conv-99',
    );
    expect(rebound[0]?.conversation_id).toBe('server-conv-99');

    const aiTitle = resolveFullChatTitle(
      {
        id: 'server-conv-99',
        title: 'Restok Kopi Arabika',
        status: 'active',
        mode: 'manual',
        created_at: '2026-12-24T10:00:00.000Z',
        updated_at: '2026-12-24T10:00:02.000Z',
      },
      [
        {
          id: 'u1',
          conversation_id: 'server-conv-99',
          role: 'user',
          content: 'Restok Kopi Arabika minggu ini karena penjualan meningkat tajam',
          created_at: '2026-12-24T10:00:00.000Z',
        },
      ],
    );
    expect(aiTitle).toBe('Restok Kopi Arabika');

    const overlong = applyRunEventToTraceSteps([], {
      seq: 6,
      event_type: 'conversation_updated',
      payload: { title: 'A'.repeat(160), title_source: 'ai' },
      created_at: '2026-12-24T10:00:03.000Z',
    });
    expect(overlong.conversationUpdatedTitle?.length).toBe(MAX_CONVERSATION_TITLE_CHARS);
  });

  test('executeChatSend aborts cleanly when workspace switches during createNew', async () => {
    let stale = false;
    let resolveCreate!: (value: {
      id: string;
      title: string | null;
      status: 'active';
      mode: 'manual';
      created_at: string;
      updated_at: string;
    }) => void;
    const called: string[] = [];

    const promise = executeChatSend({
      originWorkspaceId: 'ws-a',
      mode: 'manual',
      conversationId: null,
      activeConversation: null,
      conversations: [],
      content: 'Halo dari workspace A',
      idempotencyKey: 'k-switch',
      contextFiles: [],
      guard: { isStale: () => stale },
      resetStream: () => { called.push('resetStream'); },
      setDetailError: () => { called.push('setDetailError'); },
      setActiveConversation: () => { called.push('setActiveConversation'); },
      setMessages: () => { called.push('setMessages'); },
      skipNextLoadFor: () => { called.push('skipNextLoadFor'); },
      selectConversationId: () => { called.push('selectConversationId'); },
      upsertItem: () => { called.push('upsertItem'); },
      createNew: () =>
        new Promise((resolve) => {
          resolveCreate = resolve;
        }),
      enqueue: async () => {
        called.push('enqueue');
        throw new Error('Should not be called');
      },
      startStream: () => { called.push('startStream'); },
    });

    stale = true;
    resolveCreate({
      id: 'conv-ws-a',
      title: 'Halo',
      status: 'active',
      mode: 'manual',
      created_at: '2026-12-24T10:00:00.000Z',
      updated_at: '2026-12-24T10:00:00.000Z',
    });
    await promise;

    expect(called).toEqual(['resetStream', 'setDetailError', 'setMessages']);
  });

  test('createConversationWithGuard drops list mutation on WS1->WS2 and WS1->WS2->WS1 stale responses', async () => {
    const makeConv = (id: string) => ({
      id,
      title: `Conv ${id}`,
      status: 'active' as const,
      mode: 'manual' as const,
      created_at: '2026-12-24T10:00:00.000Z',
      updated_at: '2026-12-24T10:00:00.000Z',
    });

    let activeWorkspace = 'ws-1';
    let epoch = 1;
    const inserted: string[] = [];

    const runScenario = async (switchFn: () => void, id: string) => {
      const originWs = activeWorkspace;
      const originEpoch = epoch;
      let resolveCreate!: (value: ReturnType<typeof makeConv>) => void;
      const pending = createConversationWithGuard({
        originWorkspaceId: originWs,
        title: `Judul ${id}`,
        isStale: () => activeWorkspace !== originWs || epoch !== originEpoch,
        create: () =>
          new Promise((resolve) => {
            resolveCreate = resolve;
          }),
        onCreated: (created) => {
          inserted.push(created.id);
        },
      });
      switchFn();
      const returned = makeConv(id);
      resolveCreate(returned);
      expect(await pending).toEqual(returned);
    };

    await runScenario(() => {
      activeWorkspace = 'ws-2';
      epoch += 1;
    }, 'c-ws1-to-ws2');

    activeWorkspace = 'ws-1';
    epoch += 1;
    await runScenario(() => {
      activeWorkspace = 'ws-2';
      epoch += 1;
      activeWorkspace = 'ws-1';
      epoch += 1;
    }, 'c-aba');

    expect(inserted).toEqual([]);

    await runScenario(() => undefined, 'c-fresh');
    expect(inserted).toEqual(['c-fresh']);
  });
});
