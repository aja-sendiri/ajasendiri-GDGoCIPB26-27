import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { buildDecisionBody } from '@/features/approvals/api/decideApproval';
import { ChatAskUserCard } from '@/features/chat/components/chat-ask-user-card';
import { ChatDraftCard } from '@/features/chat/components/chat-draft-card';
import { applyRunEventToTraceSteps } from '@/features/chat/hooks/chat-state';
import { extractAskUserFromMetadata } from '@/features/chat/types/schema';
import { AGENT_MODE_OPTIONS, formatFileSize } from '@/features/chat/utils/chat-commands';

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
    expect(formatFileSize(2048)).toBe('2,0 KB');
    expect(formatFileSize(2 * 1024 * 1024)).toBe('2,0 MB');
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
    expect(draftHtml).toContain(`/approvals?draft=${SAMPLE_DRAFT_ID}`);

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
    expect(askHtml).toContain('Tulis jawaban Anda...');
  });
});
