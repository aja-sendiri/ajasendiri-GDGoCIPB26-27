import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChatMarkdown } from '@/components/custom/chat-markdown';
import {
  CHAT_ACCEPTED_FILE_TYPES,
  CHAT_AUTO_TITLE_MAX_LENGTH,
  CHAT_MAX_MESSAGE_LENGTH,
  CHAT_MAX_UPLOAD_BYTES,
  CHAT_SLASH_COMMANDS,
  validateChatUploadFile,
} from '@/features/chat/utils/chat-commands';
import type {
  ChatMessageResource,
  ConversationResource,
} from '@/features/chat/types/schema';
import {
  formatDayDividerLabel,
  formatLatencyMs,
  formatMessageTime,
  getConversationDisplayTitle,
  getDateGroupLabel,
  getDayDividerKey,
  getTimeGreeting,
  groupConversationsByDate,
  resolveFullChatTitle,
  truncateAutoTitle,
} from '@/features/chat/utils/chat-formatters';

describe('chat auto-title truncation and formatters', () => {
  test('enforces 200 character auto-title cap and 4000 character message cap', () => {
    expect(CHAT_AUTO_TITLE_MAX_LENGTH).toBe(200);
    expect(CHAT_MAX_MESSAGE_LENGTH).toBe(4000);
  });

  test('truncates auto-title cleanly on word boundaries, empty strings, and long single words', () => {
    expect(truncateAutoTitle('')).toBe('Percakapan baru');
    expect(truncateAutoTitle('   \n\t  ')).toBe('Percakapan baru');
    expect(truncateAutoTitle('  Cek   stok\nkopi  ')).toBe('Cek stok kopi');

    const exact200 = 'a'.repeat(200);
    expect(truncateAutoTitle(exact200)).toBe(exact200);

    const longSentence = `${'kata '.repeat(42)}ujung`;
    const truncated = truncateAutoTitle(longSentence);
    expect(truncated.endsWith('...')).toBe(true);
    expect(truncated.length).toBeLessThanOrEqual(200);

    const singleLongWord = 'x'.repeat(220);
    expect(truncateAutoTitle(singleLongWord)).toBe(`${'x'.repeat(197)}...`);

    expect(truncateAutoTitle('Satu dua tiga empat lima enam', 16)).toBe('Satu dua...');
  });

  test('resolves full chat title from first user message when stored title was truncated', () => {
    const base: ConversationResource = {
      id: 'c-1',
      title: 'Tampilkan ringkasan riwayat draf persetujuan terbaru dan...',
      status: 'active',
      created_at: '2026-12-23T08:00:00.000Z',
      updated_at: '2026-12-23T08:00:00.000Z',
    };
    const messages: ChatMessageResource[] = [
      {
        id: 'm-1',
        conversation_id: 'c-1',
        role: 'user',
        content: 'Tampilkan ringkasan riwayat draf persetujuan terbaru dan statusnya.',
        created_at: '2026-12-23T08:00:00.000Z',
      },
    ];
    expect(resolveFullChatTitle(base, messages)).toBe(
      'Tampilkan ringkasan riwayat draf persetujuan terbaru dan statusnya.',
    );
    expect(resolveFullChatTitle(base, [])).toBe(
      'Tampilkan ringkasan riwayat draf persetujuan terbaru dan...',
    );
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

  test('returns time-of-day Indonesian greeting based on local hour', () => {
    expect(getTimeGreeting(new Date(2026, 11, 24, 6, 0))).toBe('Hai, selamat pagi');
    expect(getTimeGreeting(new Date(2026, 11, 24, 12, 30))).toBe('Hai, selamat siang');
    expect(getTimeGreeting(new Date(2026, 11, 24, 16, 0))).toBe('Hai, selamat sore');
    expect(getTimeGreeting(new Date(2026, 11, 24, 21, 0))).toBe('Hai, selamat malam');
    expect(getTimeGreeting(new Date(2026, 11, 24, 1, 30))).toBe('Hai, selamat malam');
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

describe('chat file upload validation', () => {
  test('accepts Excel, PDF, and image files within 15 MB and rejects invalid files', () => {
    expect(CHAT_ACCEPTED_FILE_TYPES).toContain('.xlsx');
    expect(CHAT_ACCEPTED_FILE_TYPES).toContain('.pdf');
    expect(CHAT_ACCEPTED_FILE_TYPES).toContain('image/png');

    const pdf = new File(['%PDF-1.4'], 'laporan.pdf', { type: 'application/pdf' });
    const xlsx = new File(['pk'], 'stok.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const png = new File(['png'], 'nota.png', { type: 'image/png' });
    const exe = new File(['mz'], 'malware.exe', { type: 'application/x-msdownload' });
    const empty = new File([], 'kosong.pdf', { type: 'application/pdf' });
    const oversized = new File(['x'], 'besar.pdf', { type: 'application/pdf' });
    Object.defineProperty(oversized, 'size', { value: CHAT_MAX_UPLOAD_BYTES + 1 });

    expect(validateChatUploadFile(pdf)).toBeNull();
    expect(validateChatUploadFile(xlsx)).toBeNull();
    expect(validateChatUploadFile(png)).toBeNull();
    expect(validateChatUploadFile(exe)).toContain('tidak didukung');
    expect(validateChatUploadFile(empty)).toContain('kosong');
    expect(validateChatUploadFile(oversized)).toContain('15 MB');
  });
});
