import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChatMarkdown } from '@/components/custom/chat-markdown';
import {
  CHAT_AUTO_TITLE_MAX_LENGTH,
  CHAT_MAX_MESSAGE_LENGTH,
  CHAT_SLASH_COMMANDS,
  CHAT_WELCOME_SUGGESTIONS,
} from '@/features/chat/utils/chat-commands';
import {
  formatDayDividerLabel,
  formatLatencyMs,
  formatMessageTime,
  getConversationDisplayTitle,
  getDateGroupLabel,
  getDayDividerKey,
  groupConversationsByDate,
  truncateAutoTitle,
} from '@/features/chat/utils/chat-formatters';
import type { ConversationResource } from '@/features/chat/types/schema';

describe('chat auto-title truncation and formatters', () => {
  test('enforces 60 character auto-title cap and 4000 character message cap', () => {
    expect(CHAT_AUTO_TITLE_MAX_LENGTH).toBe(60);
    expect(CHAT_MAX_MESSAGE_LENGTH).toBe(4000);
  });

  test('truncates auto-title cleanly on word boundaries, empty strings, and long single words', () => {
    expect(truncateAutoTitle('')).toBe('Percakapan baru');
    expect(truncateAutoTitle('   \n\t  ')).toBe('Percakapan baru');
    expect(truncateAutoTitle('  Cek   stok\nkopi  ')).toBe('Cek stok kopi');

    const exact60 = 'a'.repeat(60);
    expect(truncateAutoTitle(exact60)).toBe(exact60);

    const longSentence =
      'Tolong periksa semua produk biji kopi arabika yang stoknya mulai menipis minggu ini';
    const truncated = truncateAutoTitle(longSentence);
    expect(truncated.endsWith('...')).toBe(true);
    expect(truncated.length).toBeLessThanOrEqual(60);
    expect(truncated).toBe('Tolong periksa semua produk biji kopi arabika yang...');

    const singleLongWord = 'x'.repeat(80);
    expect(truncateAutoTitle(singleLongWord)).toBe(`${'x'.repeat(57)}...`);

    expect(truncateAutoTitle('Satu dua tiga empat lima enam', 16)).toBe('Satu dua...');
  });

  test('displays fallback conversation title and formats latency safely', () => {
    const base: ConversationResource = {
      id: 'c-1',
      title: null,
      status: 'active',
      created_at: '2026-12-23T08:00:00.000Z',
      updated_at: '2026-12-23T08:00:00.000Z',
    };
    expect(getConversationDisplayTitle(base)).toBe('Percakapan baru');
    expect(getConversationDisplayTitle({ ...base, title: '  Rekap harian  ' })).toBe(
      'Rekap harian',
    );

    expect(formatLatencyMs(null)).toBeNull();
    expect(formatLatencyMs(-10)).toBeNull();
    expect(formatLatencyMs(Number.NaN)).toBeNull();
    expect(formatLatencyMs(245.4)).toBe('245 ms');
    expect(formatLatencyMs(1250)).toBe('1,3 dtk');
  });

  test('groups conversations by Hari Ini, Kemarin, and Sebelumnya', () => {
    const now = new Date('2026-12-23T12:00:00.000Z');
    const items: ConversationResource[] = [
      {
        id: 'today',
        title: 'Hari ini',
        status: 'active',
        created_at: '2026-12-23T09:00:00.000Z',
        updated_at: '2026-12-23T09:00:00.000Z',
      },
      {
        id: 'yesterday',
        title: 'Kemarin',
        status: 'active',
        created_at: '2026-12-22T09:00:00.000Z',
        updated_at: '2026-12-22T09:00:00.000Z',
      },
      {
        id: 'older',
        title: 'Lama',
        status: 'active',
        created_at: '2026-12-10T09:00:00.000Z',
        updated_at: '2026-12-10T09:00:00.000Z',
      },
    ];

    expect(getDateGroupLabel('invalid-date', now)).toBe('Sebelumnya');
    expect(getDayDividerKey('invalid-date')).toBe('unknown');
    expect(formatMessageTime('invalid-date')).toBe('');
    expect(formatDayDividerLabel('invalid-date', now)).toBe('Sebelumnya');
    expect(formatDayDividerLabel('2026-12-23T09:00:00.000Z', now)).toBe('Hari Ini');
    expect(formatDayDividerLabel('2026-12-22T09:00:00.000Z', now)).toBe('Kemarin');

    const grouped = groupConversationsByDate(items, now);
    expect(grouped.map((g) => g.label)).toEqual(['Hari Ini', 'Kemarin', 'Sebelumnya']);
    expect(grouped[0]?.items[0]?.id).toBe('today');
    expect(grouped[1]?.items[0]?.id).toBe('yesterday');
    expect(grouped[2]?.items[0]?.id).toBe('older');
  });
});

describe('chat operational slash commands and welcome suggestions', () => {
  test('exposes exactly 6 operational slash commands with unique ids and templates', () => {
    expect(CHAT_SLASH_COMMANDS).toHaveLength(6);
    expect(CHAT_SLASH_COMMANDS.map((cmd) => cmd.id)).toEqual([
      'cek-stok',
      'catat-pembelian',
      'catat-penjualan',
      'buat-po',
      'buat-invoice',
      'tindak-lanjut',
    ]);
    for (const command of CHAT_SLASH_COMMANDS) {
      expect(command.label.trim().length).toBeGreaterThan(0);
      expect(command.description.trim().length).toBeGreaterThan(0);
      expect(command.template.trim().length).toBeGreaterThan(0);
      expect(command.template.length).toBeLessThanOrEqual(CHAT_MAX_MESSAGE_LENGTH);
    }
  });

  test('exposes exactly 4 welcome action suggestions with non-empty prompts', () => {
    expect(CHAT_WELCOME_SUGGESTIONS).toHaveLength(4);
    expect(CHAT_WELCOME_SUGGESTIONS.map((item) => item.id)).toEqual([
      'cek-stok-rendah',
      'ringkasan-kontak',
      'riwayat-persetujuan',
      'draf-po',
    ]);
    for (const suggestion of CHAT_WELCOME_SUGGESTIONS) {
      expect(suggestion.title.trim().length).toBeGreaterThan(0);
      expect(suggestion.description.trim().length).toBeGreaterThan(0);
      expect(suggestion.prompt.trim().length).toBeGreaterThan(0);
      expect(suggestion.prompt.length).toBeLessThanOrEqual(CHAT_MAX_MESSAGE_LENGTH);
    }
  });
});

describe('ChatMarkdown safe rendering', () => {
  test('renders headings, lists, inline tokens, and strips unsafe links', () => {
    const markdown = [
      '# Ringkasan Stok',
      '',
      'Item **Kopi** dengan kode `KP-01` dan *catatan*.',
      '',
      '- [Tinjau](/approvals)',
      '- [Dokumentasi](https://example.com/docs)',
      '- [Bahaya](javascript:alert(1))',
      '- [Protokol](//evil.example/x)',
    ].join('\n');

    const html = renderToStaticMarkup(createElement(ChatMarkdown, { content: markdown }));
    expect(html).toContain('Ringkasan Stok');
    expect(html).toContain('<strong');
    expect(html).toContain('Kopi');
    expect(html).toContain('<code');
    expect(html).toContain('KP-01');
    expect(html).toContain('<em');
    expect(html).toContain('href="/approvals"');
    expect(html).toContain('href="https://example.com/docs"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain('javascript:alert(1)');
    expect(html).not.toContain('//evil.example/x');
    expect(html).toContain('Bahaya');
    expect(html).toContain('Protokol');
  });
});
