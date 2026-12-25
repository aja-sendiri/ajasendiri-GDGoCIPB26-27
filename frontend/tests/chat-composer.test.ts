import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChatMarkdown } from '@/components/custom/chat-markdown';
import { undoMessagesFromId } from '@/features/chat/hooks/chat-state';
import {
  buildMockAssistantReply,
  MOCK_CONVERSATION_SEEDS,
} from './fixtures/chat-mock-data';
import {
  CHAT_ACCEPTED_FILE_TYPES,
  CHAT_AUTO_TITLE_MAX_LENGTH,
  CHAT_AUTO_TITLE_MAX_WORDS,
  CHAT_MAX_MESSAGE_LENGTH,
  CHAT_MAX_UPLOAD_BYTES,
  validateChatUploadFile,
} from '@/features/chat/utils/chat-commands';
import type {
  ChatMessageResource,
  ConversationResource,
} from '@/features/chat/types/schema';
import {
  buildConversationTurns,
  formatConversationTranscript,
  formatDayDividerLabel,
  formatFullMessageDateTime,
  formatLatencyMs,
  formatMessageTime,
  formatRelativeMessageTime,
  getConversationDisplayTitle,
  getDateGroupLabel,
  getDayDividerKey,
  getTimeGreeting,
  groupConversationsByDate,
  resolveActiveTurnId,
  resolveFullChatTitle,
  truncateAutoTitle,
} from '@/features/chat/utils/chat-formatters';

describe('chat auto-title truncation and formatters', () => {
  test('enforces 5 word / 200 character auto-title cap and 4000 character message cap', () => {
    expect(CHAT_AUTO_TITLE_MAX_WORDS).toBe(5);
    expect(CHAT_AUTO_TITLE_MAX_LENGTH).toBe(200);
    expect(CHAT_MAX_MESSAGE_LENGTH).toBe(4000);
  });

  test('truncates auto-title to at most 5 words and respects character limit', () => {
    expect(truncateAutoTitle('')).toBe('Percakapan baru');
    expect(truncateAutoTitle('   \n\t  ')).toBe('Percakapan baru');
    expect(truncateAutoTitle('  Cek   stok\nkopi  ')).toBe('Cek stok kopi');
    expect(truncateAutoTitle('Tolong cek produk yang stoknya menipis di toko minggu ini')).toBe(
      'Tolong cek produk yang stoknya',
    );

    const exact200 = 'a'.repeat(200);
    expect(truncateAutoTitle(exact200)).toBe(exact200);

    const longSentence = `${'kata '.repeat(42)}ujung`;
    const truncated = truncateAutoTitle(longSentence);
    expect(truncated.split(' ').length).toBe(5);
    expect(truncated.length).toBeLessThanOrEqual(200);

    const singleLongWord = 'x'.repeat(220);
    expect(truncateAutoTitle(singleLongWord)).toBe(`${'x'.repeat(197)}...`);

    expect(truncateAutoTitle('Satu dua tiga empat lima enam', 16)).toBe('Satu dua...');

    for (const seed of MOCK_CONVERSATION_SEEDS) {
      const titleWords = (seed.conversation.title ?? '').trim().split(/\s+/);
      expect(titleWords.length).toBeLessThanOrEqual(5);
    }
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
    expect(formatLatencyMs(Number.POSITIVE_INFINITY)).toBeNull();
    expect(formatLatencyMs(0)).toBe('0 ms');
    expect(formatLatencyMs(245.4)).toBe('245 ms');
    expect(formatLatencyMs(580)).toBe('580 ms');
    expect(formatLatencyMs(1000)).toBe('1,0 detik');
    expect(formatLatencyMs(1100)).toBe('1,1 detik');
    expect(formatLatencyMs(1250)).toBe('1,3 detik');
    expect(formatLatencyMs(59_949)).toBe('59,9 detik');
    expect(formatLatencyMs(59_950)).toBe('1 menit');
    expect(formatLatencyMs(59_990)).toBe('1 menit');
    expect(formatLatencyMs(60_000)).toBe('1 menit');
    expect(formatLatencyMs(484_000)).toBe('8 menit 4 detik');
    expect(formatLatencyMs(3_600_000)).toBe('1 jam');
    expect(formatLatencyMs(3_900_000)).toBe('1 jam 5 menit');
    expect(formatLatencyMs(7_204_000)).toBe('2 jam 4 detik');
    expect(formatLatencyMs(3_664_000)).toBe('1 jam 1 menit 4 detik');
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
    expect(getDateGroupLabel('2026-12-29T09:00:00.000Z', new Date('2027-01-02T12:00:00.000Z'))).toBe(
      '29 Desember 2026',
    );
    expect(getDayDividerKey('invalid-date')).toBe('unknown');
    expect(formatMessageTime('invalid-date')).toBe('');
    expect(formatDayDividerLabel('invalid-date', now)).toBe('Sebelumnya');
    expect(formatDayDividerLabel('2026-12-23T09:00:00.000Z', now)).toBe('Hari Ini');
    expect(formatDayDividerLabel('2026-12-22T09:00:00.000Z', now)).toBe('Kemarin');

    const grouped = groupConversationsByDate(items, now);
    expect(grouped.map((g) => g.label)).toEqual(['Hari Ini', 'Kemarin', '10 Desember 2026']);
    expect(grouped[0]?.items[0]?.id).toBe('today');
    expect(grouped[1]?.items[0]?.id).toBe('yesterday');
    expect(grouped[2]?.items[0]?.id).toBe('older');
  });
});

describe('chat time greeting', () => {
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

  test('renders markdown tables, blockquotes, and strikethrough without raw HTML', () => {
    const markdown = [
      '> Catatan penting ~~lama~~ baru',
      '',
      '| Produk | Stok |',
      '| --- | --- |',
      '| Kopi Robusta | 4 kg |',
      '| <script>alert(1)</script> | 2 kg |',
    ].join('\n');

    const html = renderToStaticMarkup(createElement(ChatMarkdown, { content: markdown }));
    expect(html).toContain('<blockquote');
    expect(html).toContain('<del');
    expect(html).toContain('overflow-x-auto');
    expect(html).toContain('<table');
    expect(html).toContain('Kopi Robusta');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });
});

describe('chat file upload validation', () => {
  test('accepts Excel, PDF, and image files within 15 MB and rejects invalid files', () => {
    expect(CHAT_ACCEPTED_FILE_TYPES).toContain('.xlsx');
    expect(CHAT_ACCEPTED_FILE_TYPES).toContain('.csv');
    expect(CHAT_ACCEPTED_FILE_TYPES).toContain('.pdf');
    expect(CHAT_ACCEPTED_FILE_TYPES).toContain('.zip');
    expect(CHAT_ACCEPTED_FILE_TYPES).toContain('.txt');
    expect(CHAT_ACCEPTED_FILE_TYPES).not.toContain('.xls,');
    expect(CHAT_ACCEPTED_FILE_TYPES).toContain('image/png');

    const pdf = new File(['%PDF-1.4'], 'laporan.pdf', { type: 'application/pdf' });
    const xlsx = new File(['pk'], 'stok.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const png = new File(['png'], 'nota.png', { type: 'image/png' });
    const txt = new File(['catatan'], 'catatan.txt', { type: 'text/plain' });
    const legacyXls = new File(['xls'], 'lama.xls', { type: 'application/vnd.ms-excel' });
    const exe = new File(['mz'], 'malware.exe', { type: 'application/x-msdownload' });
    const empty = new File([], 'kosong.pdf', { type: 'application/pdf' });
    const oversized = new File(['x'], 'besar.pdf', { type: 'application/pdf' });
    Object.defineProperty(oversized, 'size', { value: CHAT_MAX_UPLOAD_BYTES + 1 });

    expect(validateChatUploadFile(pdf)).toBeNull();
    expect(validateChatUploadFile(xlsx)).toBeNull();
    expect(validateChatUploadFile(png)).toBeNull();
    expect(validateChatUploadFile(txt)).toBeNull();
    expect(validateChatUploadFile(legacyXls)).toContain('tidak didukung');
    expect(validateChatUploadFile(exe)).toContain('tidak didukung');
    expect(validateChatUploadFile(empty)).toContain('kosong');
    expect(validateChatUploadFile(oversized)).toContain('15 MB');
  });
});

describe('chat mock data and turn navigator', () => {
  test('builds numbered turns with stripped markdown reply previews', () => {
    const firstSeed = MOCK_CONVERSATION_SEEDS[0];
    expect(firstSeed).toBeDefined();
    const turns = buildConversationTurns(firstSeed?.messages ?? []);
    expect(turns).toHaveLength(5);
    expect(turns[0]?.turnNumber).toBe(1);
    expect(turns[0]?.prompt).toContain('stoknya menipis');
    expect(turns[0]?.replyPreview).not.toContain('**');
    expect(turns[4]?.turnNumber).toBe(5);
    expect(buildMockAssistantReply('cek stok')).toContain('Biji Kopi Robusta');
  });

  test('resolves active turn id to last turn when scrolled to bottom', () => {
    expect(resolveActiveTurnId([], true)).toBeNull();

    const positions = [
      { turnId: 't-1', offsetTop: -400 },
      { turnId: 't-2', offsetTop: -180 },
      { turnId: 't-3', offsetTop: 22 },
      { turnId: 't-4', offsetTop: 220 },
      { turnId: 't-5', offsetTop: 420 },
    ];

    expect(resolveActiveTurnId(positions, false)).toBe('t-3');
    expect(resolveActiveTurnId(positions, true)).toBe('t-5');
  });

  test('formats conversation transcript for copy action with fallback title', () => {
    const firstSeed = MOCK_CONVERSATION_SEEDS[0];
    expect(firstSeed).toBeDefined();
    if (firstSeed === undefined) {
      return;
    }

    const transcript = formatConversationTranscript(
      firstSeed.conversation,
      firstSeed.messages,
    );
    expect(transcript).toContain('Anda: Tolong cek produk');
    expect(transcript).toContain('Artha: Ada 3 produk');

    expect(formatConversationTranscript(firstSeed.conversation, [])).toBe(
      'Evaluasi stok & draf PO',
    );
  });

  test('formats relative time and full date label for message footer', () => {
    const now = new Date('2026-12-24T09:05:00.000Z');
    expect(formatRelativeMessageTime('2026-12-24T09:04:30.000Z', now)).toBe('Baru saja');
    expect(formatRelativeMessageTime('2026-12-24T09:03:00.000Z', now)).toBe('2 mnt lalu');
    expect(formatRelativeMessageTime('2026-12-24T07:05:00.000Z', now)).toBe('2 jam lalu');
    expect(formatRelativeMessageTime('2026-12-22T09:05:00.000Z', now)).toBe('2 hr lalu');
    expect(formatRelativeMessageTime('invalid', now)).toBe('');
    expect(formatFullMessageDateTime('2026-12-24T09:03:00.000Z')).toContain('2026');
  });

  test('undoes chat from target user message and restores its prompt content', () => {
    const firstSeed = MOCK_CONVERSATION_SEEDS[0];
    expect(firstSeed).toBeDefined();
    if (firstSeed === undefined) {
      return;
    }

    const thirdUserMessage = firstSeed.messages[4];
    expect(thirdUserMessage?.role).toBe('user');
    if (thirdUserMessage === undefined) {
      return;
    }

    const undoMiddle = undoMessagesFromId(firstSeed.messages, thirdUserMessage.id);
    expect(undoMiddle.remainingMessages).toHaveLength(4);
    expect(undoMiddle.restoredContent).toBe(thirdUserMessage.content);

    const firstUserMessage = firstSeed.messages[0];
    expect(firstUserMessage).toBeDefined();
    if (firstUserMessage !== undefined) {
      const undoFirst = undoMessagesFromId(firstSeed.messages, firstUserMessage.id);
      expect(undoFirst.remainingMessages).toHaveLength(0);
      expect(undoFirst.restoredContent).toBe(firstUserMessage.content);
    }

    const assistantMessage = firstSeed.messages[1];
    expect(assistantMessage?.role).toBe('assistant');
    if (assistantMessage !== undefined) {
      const undoAssistant = undoMessagesFromId(firstSeed.messages, assistantMessage.id);
      expect(undoAssistant.remainingMessages).toHaveLength(firstSeed.messages.length);
      expect(undoAssistant.restoredContent).toBeNull();
    }

    const missing = undoMessagesFromId(firstSeed.messages, 'missing-id');
    expect(missing.remainingMessages).toHaveLength(firstSeed.messages.length);
    expect(missing.restoredContent).toBeNull();
  });
});
