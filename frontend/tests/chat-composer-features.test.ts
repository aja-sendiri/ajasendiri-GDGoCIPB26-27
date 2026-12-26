import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComposerValue } from '@mirayavandiepen/bricka';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ChatHeaderMobile } from '@/features/chat/components/chat-header-mobile';
import { ChatHistorySkeleton } from '@/features/chat/components/chat-states';
import { ChatSessionTitle } from '@/features/chat/components/chat-session-title';
import { ChatThread } from '@/features/chat/components/chat-thread';
import { ChatThreadMobile } from '@/features/chat/components/chat-thread-mobile';
import {
  ChatCancelledDivider,
  ChatTracePanel,
} from '@/features/chat/components/chat-trace-panel';
import { CHAT_HISTORY_SEARCH_DEBOUNCE_MS } from '@/features/chat/hooks/useChatHistorySearch';
import {
  applyRunEventToTraceSteps,
  upsertReasoningStep,
} from '@/features/chat/hooks/chat-state';
import { fetchChatAutocomplete } from '@/features/chat/api/fetchChatAutocomplete';
import { listContextFiles } from '@/features/chat/api/listContextFiles';
import { renameConversation } from '@/features/chat/api/renameConversation';
import {
  isChatAutocompleteResource,
  isContextsListResource,
  isRunDetailResource,
  type AttachedContextFile,
  type ContextFileResource,
} from '@/features/chat/types/schema';
import type { SkillResource } from '@/features/skills';
import { CHAT_AUTOCOMPLETE_IDLE_DELAY_MS } from '@/features/chat/hooks/useChatComposerFeatures';
import { formatFriendlyFileType } from '@/features/chat/utils/chat-commands';
import {
  extractUserFirstName,
  pickWelcomeGreeting,
} from '@/features/chat/utils/chat-welcome-greeting';
import {
  createFileMentionTrigger,
  createSlashCommandTrigger,
  extractMentionedContextFiles,
  extractSkillIdsFromValue,
  mergeUniqueContextFiles,
} from '@/features/chat/utils/chat-composer-triggers';

const SAMPLE_SKILL: SkillResource = {
  id: '90000000-0000-4000-8000-000000000001',
  slug: 'stok',
  name: 'Cek Stok',
  description: 'Cek stok menipis',
  icon: 'package',
  instructions: 'Gunakan read_products.',
  is_builtin: true,
  is_enabled: true,
  created_at: '2026-12-25T00:00:00.000Z',
  updated_at: '2026-12-25T00:00:00.000Z',
};

const SAMPLE_FILE: ContextFileResource = {
  id: '55555555-5555-4555-8555-555555555555',
  workspace_id: 'ws-1',
  file_name: 'stok-kopi.xlsx',
  source_type: 'xlsx',
  storage_path: 'u/ws-1/stok-kopi.xlsx',
  mime_type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  file_size: 2048,
  content_hash: 'a'.repeat(64),
  ai_status: 'completed',
  ai_extracted_json: null,
  ai_confidence: 95,
  error_message: null,
  created_at: '2026-12-24T10:00:00.000Z',
  updated_at: '2026-12-24T10:00:00.000Z',
};

describe('chat composer Bricka features (@, /, Tab autocomplete)', () => {
  test('validates contexts list and autocomplete schemas', () => {
    expect(isContextsListResource({ items: [SAMPLE_FILE] })).toBe(true);
    expect(isContextsListResource({ items: [{ id: '' }] })).toBe(false);
    expect(isChatAutocompleteResource({ suggestions: ['minggu ini'] })).toBe(true);
    expect(isChatAutocompleteResource({ suggestions: [123] })).toBe(false);
  });

  test('fetchChatAutocomplete returns first suggestion and silently returns null on 429, error, short text, or abort', async () => {
    expect(
      await fetchChatAutocomplete({
        text: 'abc',
        workspaceId: 'ws-1',
        request: async () => {
          throw new Error('Should not be called');
        },
      }),
    ).toBeNull();

    let sentBody = '';
    const ok = await fetchChatAutocomplete({
      text: 'Cek stok kopi ',
      workspaceId: 'ws-1',
      request: (async (_path, _guard, init) => {
        sentBody = String(init?.body ?? '');
        return { suggestions: [' minggu ini', ' bulan ini'] };
      }) as typeof import('@/lib/api-client').apiRequest,
    });
    expect(JSON.parse(sentBody).text).toBe('Cek stok kopi ');
    expect(ok).toEqual(['minggu ini', 'bulan ini']);

    const spaced = await fetchChatAutocomplete({
      text: 'Cek stok kopi',
      workspaceId: 'ws-1',
      request: (async () => ({
        suggestions: ['arabika hari ini', ', lalu buat PO'],
      })) as typeof import('@/lib/api-client').apiRequest,
    });
    expect(spaced).toEqual([' arabika hari ini', ', lalu buat PO']);
    expect(CHAT_AUTOCOMPLETE_IDLE_DELAY_MS).toBe(15_000);

    expect(
      formatFriendlyFileType(
        'rekap.xlsx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ),
    ).toBe('XLSX');
    expect(formatFriendlyFileType('nota', 'image/png')).toBe('IMG');
    expect(formatFriendlyFileType('dok.docx', '')).toBe('DOCX');
    expect(formatFriendlyFileType('data.csv', '')).toBe('CSV');
    expect(formatFriendlyFileType('file.pdf', '')).toBe('PDF');

    const failed = await fetchChatAutocomplete({
      text: 'Cek stok kopi',
      workspaceId: 'ws-1',
      request: async () => {
        throw new Error('HTTP 429');
      },
    });
    expect(failed).toBeNull();

    const controller = new AbortController();
    controller.abort();
    const aborted = await fetchChatAutocomplete({
      text: 'Cek stok kopi',
      workspaceId: 'ws-1',
      signal: controller.signal,
      request: async () => {
        throw new Error('Should not be called');
      },
    });
    expect(aborted).toBeNull();
  });

  test('slash skill trigger loads enabled skills per workspace, falls back cleanly on error, and inserts inline tokens', async () => {
    let activeWs: string | null = 'ws-1';
    let shouldFail = false;
    let loadCount = 0;
    const trigger = createSlashCommandTrigger({
      getWorkspaceId: () => activeWs,
      loadSkills: async ({ workspaceId, enabled }) => {
        loadCount += 1;
        expect(enabled).toBe(true);
        if (shouldFail) {
          throw new Error('Network failed');
        }
        return {
          items: [{ ...SAMPLE_SKILL, slug: workspaceId === 'ws-1' ? 'stok' : 'audit' }],
        };
      },
    });

    expect(trigger.onSelect).toBeUndefined();
    expect(typeof trigger.renderToken).toBe('function');

    if (typeof trigger.items !== 'function') {
      throw new Error('Expected async slash trigger loader');
    }
    const controller = new AbortController();

    shouldFail = true;
    expect(await trigger.items({ query: '', signal: controller.signal })).toEqual([]);

    shouldFail = false;
    const first = await trigger.items({ query: 'sto', signal: controller.signal });
    expect(first).toHaveLength(1);
    expect(first[0]?.label).toBe('stok');
    expect(first[0]?.group).toBeUndefined();
    expect(loadCount).toBe(2);

    await trigger.items({ query: '', signal: controller.signal });
    expect(loadCount).toBe(2);

    activeWs = 'ws-2';
    const switched = await trigger.items({ query: 'aud', signal: controller.signal });
    expect(switched).toHaveLength(1);
    expect(switched[0]?.label).toBe('audit');
    expect(loadCount).toBe(3);

    const mixedValue: ComposerValue = [
      { type: 'token', trigger: '/', item: first[0]! },
      { type: 'text', text: ' ' },
      { type: 'token', trigger: '@', item: { id: SAMPLE_FILE.id, label: SAMPLE_FILE.file_name } },
    ];
    expect(extractSkillIdsFromValue(mixedValue)).toEqual([SAMPLE_SKILL.id]);
  });

  test('file mention trigger caches per workspace and guards against workspace change', async () => {
    let activeWs: string | null = 'ws-1';
    let loadCount = 0;
    const trigger = createFileMentionTrigger({
      getWorkspaceId: () => activeWs,
      loadFiles: async ({ workspaceId }) => {
        loadCount += 1;
        return {
          items: [{ ...SAMPLE_FILE, workspace_id: workspaceId }],
        };
      },
    });

    if (typeof trigger.items !== 'function') {
      throw new Error('Expected async trigger loader');
    }
    const controller = new AbortController();
    const first = await trigger.items({ query: 'kopi', signal: controller.signal });
    expect(first).toHaveLength(1);
    expect(first[0]?.label).toBe('stok-kopi.xlsx');

    const second = await trigger.items({ query: 'kopi', signal: controller.signal });
    expect(second).toHaveLength(1);
    expect(loadCount).toBe(1);

    activeWs = 'ws-2';
    await trigger.items({ query: '', signal: controller.signal });
    expect(loadCount).toBe(2);
  });

  test('extracts @file tokens and deduplicates with uploaded files', () => {
    const fileA: AttachedContextFile = {
      id: SAMPLE_FILE.id,
      file_name: SAMPLE_FILE.file_name,
      mime_type: SAMPLE_FILE.mime_type,
      source_type: SAMPLE_FILE.source_type,
      size_bytes: SAMPLE_FILE.file_size,
    };
    const fileB: AttachedContextFile = {
      ...fileA,
      id: '66666666-6666-4666-8666-666666666666',
      file_name: 'nota.pdf',
      source_type: 'pdf',
    };
    const value: ComposerValue = [
      { type: 'text', text: 'Baca ' },
      { type: 'token', trigger: '@', item: { id: fileA.id, label: fileA.file_name, data: fileA } },
      { type: 'text', text: ' dan ' },
      { type: 'token', trigger: '@', item: { id: fileB.id, label: fileB.file_name, data: fileB } },
    ];

    const mentioned = extractMentionedContextFiles(value);
    expect(mentioned.map((item) => item.id)).toEqual([fileA.id, fileB.id]);

    const merged = mergeUniqueContextFiles([fileA], mentioned);
    expect(merged.map((item) => item.id)).toEqual([fileA.id, fileB.id]);
  });

  test('exports renameConversation and listContextFiles API helpers', () => {
    expect(typeof renameConversation).toBe('function');
    expect(typeof listContextFiles).toBe('function');
  });

  test('extracts user first name and picks dynamic randomized welcome greetings by hour', () => {
    expect(
      extractUserFirstName({
        email: 'budi.santoso@contoh.local',
        user_metadata: { full_name: 'Sari Dewi' },
      }),
    ).toBe('Sari');
    expect(
      extractUserFirstName({
        email: 'budi.santoso@contoh.local',
        user_metadata: null,
      }),
    ).toBe('budi');
    expect(extractUserFirstName(null)).toBeNull();

    expect(pickWelcomeGreeting('Sari', 6, 0)).toBe('Menjadi early bird, Sari?');
    expect(pickWelcomeGreeting(null, 6, 0)).toBe('Menjadi early bird?');
    expect(pickWelcomeGreeting('Sari', 22, 0)).toBe('Ada perlu untuk lembur?');
    expect(pickWelcomeGreeting('Sari', 2, 0)).toBe('Ada perlu untuk lembur?');
    expect(pickWelcomeGreeting('Sari', 14, 0)).toBe('Mulai dari mana?');
    expect(pickWelcomeGreeting('Sari', 14, 0.5)).toBe('Ada tugas apa, Sari?');
    expect(pickWelcomeGreeting(null, 14, 0.5)).toBe('Ada tugas apa?');
    expect(pickWelcomeGreeting('Sari', 14, 0.99)).toBe('Siap untuk memberi task?');
  });

  test('renders ChatSessionTitle idle hint only when rename handler is provided', () => {
    const editableHtml = renderToStaticMarkup(
      createElement(ChatSessionTitle, {
        title: 'Halo',
        conversationId: 'conv-1',
        onRename: async () => undefined,
      }),
    );
    expect(editableHtml).toContain('Halo');
    expect(editableHtml).toContain('title="Klik dua kali untuk ubah judul"');
    expect(editableHtml).toContain('cursor-text');

    const readonlyHtml = renderToStaticMarkup(
      createElement(ChatSessionTitle, {
        title: 'Percakapan Baru',
        conversationId: null,
      }),
    );
    expect(readonlyHtml).toContain('Percakapan Baru');
    expect(readonlyHtml).not.toContain('Klik dua kali untuk ubah judul');
  });

  test('renders skeleton in ChatHeaderMobile while loading and skeleton rows for history loading', () => {
    const loadingHeaderHtml = renderToStaticMarkup(
      createElement(ChatHeaderMobile, {
        activeConversation: null,
        messages: [],
        runStatus: null,
        detailLoading: true,
        isHistoryOpen: false,
        onOpenHistory: () => {},
        onNewConversation: () => {},
      }),
    );
    expect(loadingHeaderHtml).toContain('data-slot="skeleton"');
    expect(loadingHeaderHtml).toContain('Memuat judul percakapan');
    expect(loadingHeaderHtml).not.toContain('Percakapan Baru');

    const welcomeHeaderHtml = renderToStaticMarkup(
      createElement(ChatHeaderMobile, {
        activeConversation: null,
        messages: [],
        runStatus: null,
        detailLoading: false,
        isHistoryOpen: false,
        onOpenHistory: () => {},
        onNewConversation: () => {},
      }),
    );
    expect(welcomeHeaderHtml).toContain('Percakapan Baru');
    expect(welcomeHeaderHtml).not.toContain('data-slot="skeleton"');

    const historySkeletonHtml = renderToStaticMarkup(createElement(ChatHistorySkeleton));
    expect(historySkeletonHtml).toContain('data-slot="skeleton"');
    expect(historySkeletonHtml).toContain('aria-label="Memuat riwayat percakapan"');
    expect(historySkeletonHtml).toContain('role="status"');
  });

  test('renders cancelled trace steps without spinner, shows divider below thread, and uses 500ms history debounce', () => {
    expect(CHAT_HISTORY_SEARCH_DEBOUNCE_MS).toBe(500);

    const dividerHtml = renderToStaticMarkup(createElement(ChatCancelledDivider));
    expect(dividerHtml).toContain('Anda menghentikan respons ini');
    expect(dividerHtml).toContain('bg-border');
    expect(dividerHtml).toContain('role="status"');

    const cancelledSteps = [
      {
        id: 'tc-1',
        toolCallId: 'tc-1',
        toolName: 'read_products',
        stepNumber: 1,
        status: 'completed' as const,
        latencyMs: 120,
        errorMessage: null,
        resultSummary: { count: 3 },
      },
      {
        id: 'tc-2',
        toolCallId: 'tc-2',
        toolName: 'read_contacts',
        stepNumber: 2,
        status: 'running' as const,
        latencyMs: null,
        errorMessage: null,
        resultSummary: null,
      },
    ];
    const traceHtml = renderToStaticMarkup(
      createElement(ChatTracePanel, {
        runStatus: 'cancelled',
        steps: cancelledSteps,
      }),
    );
    expect(traceHtml).toContain('Eksekusi dihentikan');
    expect(traceHtml).toContain('(2 alat)');
    expect(traceHtml).not.toContain('animate-spin');

    const threadMessages = [
      {
        id: 'm-1',
        conversation_id: 'c-1',
        role: 'user' as const,
        content: 'Cek stok',
        parts: [{ type: 'text', text: 'Cek stok' }],
        context_files: [],
        created_at: '2026-12-25T00:00:00.000Z',
      },
      {
        id: 'm-2',
        conversation_id: 'c-1',
        role: 'assistant' as const,
        content: 'Stok sebelumnya aman.',
        parts: [{ type: 'text', text: 'Stok sebelumnya aman.' }],
        context_files: [],
        created_at: '2026-12-25T00:00:01.000Z',
      },
      {
        id: 'm-3',
        conversation_id: 'c-1',
        role: 'user' as const,
        content: 'Cek ulang sekarang',
        parts: [{ type: 'text', text: 'Cek ulang sekarang' }],
        context_files: [],
        created_at: '2026-12-25T00:00:02.000Z',
      },
    ];
    const commonProps = {
      workspaceId: 'ws-1',
      messages: threadMessages,
      loading: false,
      error: null,
      onRetry: () => {},
      onRetryStream: () => {},
      runStatus: 'cancelled' as const,
      traceSteps: cancelledSteps,
      latestDrafts: [],
      activeAskUser: null,
      isStreaming: false,
      streamError: null,
      onAnswerAskUser: async () => {},
      onDraftDecision: () => {},
    };

    const desktopHtml = renderToStaticMarkup(
      createElement(TooltipProvider, null, createElement(ChatThread, commonProps)),
    );
    expect(desktopHtml).toContain('Anda menghentikan respons ini');
    expect(desktopHtml).toContain('Eksekusi dihentikan');
    expect(desktopHtml.indexOf('Cek ulang sekarang')).toBeLessThan(
      desktopHtml.indexOf('Eksekusi dihentikan'),
    );
    expect(desktopHtml.indexOf('Eksekusi dihentikan')).toBeLessThan(
      desktopHtml.indexOf('Anda menghentikan respons ini'),
    );

    const mobileEmptyTraceHtml = renderToStaticMarkup(
      createElement(
        TooltipProvider,
        null,
        createElement(ChatThreadMobile, { ...commonProps, traceSteps: [], wasQueued: true }),
      ),
    );
    expect(mobileEmptyTraceHtml).toContain('Anda menghentikan respons ini');
    expect(mobileEmptyTraceHtml).toContain('Eksekusi dihentikan');
    expect(mobileEmptyTraceHtml).toContain('Dihentikan saat menunggu antrean agen');
    expect(mobileEmptyTraceHtml).toContain('aria-expanded="true"');

    const queuedPanelHtml = renderToStaticMarkup(
      createElement(ChatTracePanel, {
        runStatus: 'cancelled',
        steps: [],
        wasQueued: true,
      }),
    );
    expect(queuedPanelHtml).toContain('data-state="open"');
    expect(queuedPanelHtml).toContain('Dihentikan saat menunggu antrean agen');

    const preparingPanelHtml = renderToStaticMarkup(
      createElement(ChatTracePanel, {
        runStatus: 'cancelled',
        steps: [],
        wasQueued: false,
      }),
    );
    expect(preparingPanelHtml).toContain('data-state="open"');
    expect(preparingPanelHtml).toContain('Dihentikan saat menyiapkan konteks operasional');

    const desktopPartialAssistantHtml = renderToStaticMarkup(
      createElement(
        TooltipProvider,
        null,
        createElement(ChatThread, {
          ...commonProps,
          messages: [
            ...threadMessages,
            {
              id: 'm-4',
              conversation_id: 'c-1',
              role: 'assistant' as const,
              content: 'Sebagian hasil yang sudah selesai.',
              parts: [{ type: 'text', text: 'Sebagian hasil yang sudah selesai.' }],
              context_files: [],
              created_at: '2026-12-25T00:00:03.000Z',
            },
          ],
        }),
      ),
    );
    expect(desktopPartialAssistantHtml).toContain('Sebagian hasil yang sudah selesai.');
    expect(desktopPartialAssistantHtml).toContain('Eksekusi dihentikan');
    expect(desktopPartialAssistantHtml.indexOf('Eksekusi dihentikan')).toBeLessThan(
      desktopPartialAssistantHtml.indexOf('Sebagian hasil yang sudah selesai.'),
    );
    expect(desktopPartialAssistantHtml.indexOf('Sebagian hasil yang sudah selesai.')).toBeLessThan(
      desktopPartialAssistantHtml.indexOf('Anda menghentikan respons ini'),
    );

    const stepEvent = applyRunEventToTraceSteps([], {
      seq: 2,
      event_type: 'step_completed',
      payload: { step_number: 2, reasoning: 'Menilai pemasok terbaik' },
      created_at: '2026-12-25T00:00:02.000Z',
    });
    expect(stepEvent.reasoningStep).toEqual({
      step_number: 2,
      text: 'Menilai pemasok terbaik',
    });

    const orderedReasoning = upsertReasoningStep(
      upsertReasoningStep([], { step_number: 2, text: 'Kedua' }),
      { step_number: 1, text: 'Pertama' },
    );
    expect(orderedReasoning).toEqual([
      { step_number: 1, text: 'Pertama' },
      { step_number: 2, text: 'Kedua' },
    ]);
    expect(upsertReasoningStep(orderedReasoning, { step_number: 2, text: 'Kedua baru' })).toEqual([
      { step_number: 1, text: 'Pertama' },
      { step_number: 2, text: 'Kedua baru' },
    ]);

    expect(
      isRunDetailResource({
        run: {
          id: 'run-1',
          conversation_id: 'c-1',
          trigger_message_id: null,
          assistant_message_id: null,
          status: 'cancelled',
          steps_used: 1,
          input_tokens: 1,
          output_tokens: 1,
          error_message: null,
          started_at: '2026-12-25T00:00:00.000Z',
          completed_at: null,
          cancelled_at: '2026-12-25T00:00:02.000Z',
          created_at: '2026-12-25T00:00:00.000Z',
          updated_at: '2026-12-25T00:00:02.000Z',
        },
        tool_calls: [],
        reasoning_steps: [{ step_number: 1, text: 'Memeriksa konteks stok' }],
      }),
    ).toBe(true);

    const reasoningPanelHtml = renderToStaticMarkup(
      createElement(ChatTracePanel, {
        runStatus: 'cancelled',
        runId: 'run-2',
        steps: [],
        reasoningSteps: [{ step_number: 1, text: 'Menyusun rencana cek stok <b>aman</b>' }],
      }),
    );
    expect(reasoningPanelHtml).toContain('data-state="open"');
    expect(reasoningPanelHtml).toContain('whitespace-pre-wrap break-words');
    expect(reasoningPanelHtml).toContain('Menyusun rencana cek stok &lt;b&gt;aman&lt;/b&gt;');
    expect(reasoningPanelHtml).not.toContain('Dihentikan saat menyiapkan konteks operasional');
  });
});
