import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComposerValue } from '@mirayavandiepen/bricka';
import { ChatSessionTitle } from '@/features/chat/components/chat-session-title';
import { fetchChatAutocomplete } from '@/features/chat/api/fetchChatAutocomplete';
import { listContextFiles } from '@/features/chat/api/listContextFiles';
import { renameConversation } from '@/features/chat/api/renameConversation';
import {
  isChatAutocompleteResource,
  isContextsListResource,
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
    expect(first[0]?.group).toBe('Bawaan');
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
});
