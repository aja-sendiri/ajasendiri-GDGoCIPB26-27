import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ChatMessageItem } from '@/features/chat/components/chat-message-item';
import { FileTypeIcon } from '@/features/chat/components/file-type-icon';
import type { ContextFileResource } from '@/features/chat/types/schema';
import { createFileMentionTrigger } from '@/features/chat/utils/chat-composer-triggers';
import { resolveFileTypeIconKind } from '@/features/chat/utils/file-type-icon';

function makeFile(overrides: Partial<ContextFileResource>): ContextFileResource {
  return {
    id: '55555555-5555-4555-8555-555555555555',
    workspace_id: 'ws-1',
    file_name: 'dokumen.bin',
    source_type: 'chat_text',
    storage_path: 'u/ws-1/dokumen.bin',
    mime_type: null,
    file_size: 1024,
    content_hash: 'a'.repeat(64),
    ai_status: 'completed',
    error_message: null,
    created_at: '2026-12-25T00:00:00.000Z',
    updated_at: '2026-12-25T00:00:00.000Z',
    ...overrides,
  };
}

describe('resolveFileTypeIconKind', () => {
  test('maps known file extensions across spreadsheet, text, image, archive, and default', () => {
    expect(resolveFileTypeIconKind({ fileName: 'stok.xlsx' })).toBe('spreadsheet');
    expect(resolveFileTypeIconKind({ fileName: 'rekap.XLS' })).toBe('spreadsheet');
    expect(resolveFileTypeIconKind({ fileName: 'data.csv' })).toBe('spreadsheet');

    expect(resolveFileTypeIconKind({ fileName: 'invoice.pdf' })).toBe('text');
    expect(resolveFileTypeIconKind({ fileName: 'surat.doc' })).toBe('text');
    expect(resolveFileTypeIconKind({ fileName: 'proposal.docx' })).toBe('text');
    expect(resolveFileTypeIconKind({ fileName: 'catatan.txt' })).toBe('text');
    expect(resolveFileTypeIconKind({ fileName: 'README.md' })).toBe('text');
    expect(resolveFileTypeIconKind({ fileName: 'app.log' })).toBe('text');

    expect(resolveFileTypeIconKind({ fileName: 'nota.png' })).toBe('image');
    expect(resolveFileTypeIconKind({ fileName: 'foto.jpg' })).toBe('image');
    expect(resolveFileTypeIconKind({ fileName: 'struk.jpeg' })).toBe('image');
    expect(resolveFileTypeIconKind({ fileName: 'banner.webp' })).toBe('image');
    expect(resolveFileTypeIconKind({ fileName: 'anim.gif' })).toBe('image');
    expect(resolveFileTypeIconKind({ fileName: 'scan.bmp' })).toBe('image');

    expect(resolveFileTypeIconKind({ fileName: 'arsip.zip' })).toBe('archive');
    expect(resolveFileTypeIconKind({ fileName: 'backup.rar' })).toBe('archive');
    expect(resolveFileTypeIconKind({ fileName: 'data.7z' })).toBe('archive');
    expect(resolveFileTypeIconKind({ fileName: 'dump.tar' })).toBe('archive');
    expect(resolveFileTypeIconKind({ fileName: 'logs.gz' })).toBe('archive');

    expect(resolveFileTypeIconKind({ fileName: 'unknown.xyz' })).toBe('default');
    expect(resolveFileTypeIconKind({ fileName: 'tanpa-ekstensi' })).toBe('default');
  });

  test('falls back to mime_type and source_type when extension is missing', () => {
    expect(
      resolveFileTypeIconKind({
        fileName: 'export',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    ).toBe('spreadsheet');
    expect(
      resolveFileTypeIconKind({ fileName: 'foto', mimeType: 'image/webp' }),
    ).toBe('image');
    expect(
      resolveFileTypeIconKind({ fileName: 'bundle', mimeType: 'application/zip' }),
    ).toBe('archive');
    expect(
      resolveFileTypeIconKind({ fileName: 'kontrak', mimeType: 'application/pdf' }),
    ).toBe('text');

    expect(resolveFileTypeIconKind({ fileName: 'file1', sourceType: 'xlsx' })).toBe(
      'spreadsheet',
    );
    expect(resolveFileTypeIconKind({ fileName: 'file2', sourceType: 'image' })).toBe(
      'image',
    );
    expect(resolveFileTypeIconKind({ fileName: 'file3', sourceType: 'zip' })).toBe(
      'archive',
    );
    expect(resolveFileTypeIconKind({ fileName: 'file4', sourceType: 'pdf' })).toBe(
      'text',
    );
    expect(resolveFileTypeIconKind({ fileName: 'file5' })).toBe('default');
  });
});

describe('FileTypeIcon and file mention trigger rendering', () => {
  test('renders appropriate lucide icon classes for each kind', () => {
    const xlsxHtml = renderToStaticMarkup(
      createElement(FileTypeIcon, { fileName: 'stok.xlsx', className: 'size-3.5' }),
    );
    expect(xlsxHtml).toContain('lucide-file-spreadsheet');

    const imgHtml = renderToStaticMarkup(
      createElement(FileTypeIcon, { fileName: 'nota.png', className: 'size-3.5' }),
    );
    expect(imgHtml).toContain('lucide-file-image');

    const zipHtml = renderToStaticMarkup(
      createElement(FileTypeIcon, { fileName: 'arsip.zip', className: 'size-3.5' }),
    );
    expect(zipHtml).toContain('lucide-file-archive');

    const pdfHtml = renderToStaticMarkup(
      createElement(FileTypeIcon, { fileName: 'invoice.pdf', className: 'size-3.5' }),
    );
    expect(pdfHtml).toContain('lucide-file-text');

    const fallbackHtml = renderToStaticMarkup(
      createElement(FileTypeIcon, { fileName: 'file.bin', className: 'size-3.5' }),
    );
    expect(fallbackHtml).toContain('lucide-file');
    expect(fallbackHtml).not.toContain('lucide-file-text');
  });

  test('createFileMentionTrigger renderItem and renderToken show FileTypeIcon without @ prefix', async () => {
    const trigger = createFileMentionTrigger({
      getWorkspaceId: () => 'ws-1',
      loadFiles: async () => ({
        items: [
          makeFile({
            file_name: 'stok-kopi.xlsx',
            source_type: 'xlsx',
            mime_type:
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          }),
          makeFile({
            id: '66666666-6666-4666-8666-666666666666',
            file_name: 'nota.png',
            source_type: 'image',
            mime_type: 'image/png',
          }),
        ],
      }),
    });

    expect(typeof trigger.items).toBe('function');
    expect(typeof trigger.renderItem).toBe('function');
    expect(typeof trigger.renderToken).toBe('function');

    const loaded =
      typeof trigger.items === 'function'
        ? await trigger.items({ query: '', signal: new AbortController().signal })
        : [];
    expect(loaded).toHaveLength(2);

    const xlsxItemHtml = renderToStaticMarkup(
      createElement('div', null, trigger.renderItem!(loaded[0]!, { active: false })),
    );
    expect(xlsxItemHtml).toContain('lucide-file-spreadsheet');
    expect(xlsxItemHtml).toContain('size-3.5');
    expect(xlsxItemHtml).toContain('stok-kopi.xlsx');
    expect(xlsxItemHtml).not.toContain('@stok-kopi.xlsx');

    const imgTokenHtml = renderToStaticMarkup(
      createElement('span', null, trigger.renderToken!(loaded[1]!)),
    );
    expect(imgTokenHtml).toContain('lucide-file-image');
    expect(imgTokenHtml).toContain('size-3 shrink-0');
    expect(imgTokenHtml).toContain('nota.png');
    expect(imgTokenHtml).not.toContain('@nota.png');
  });

  test('ChatMessageItem uses FileTypeIcon on user attachment chips', () => {
    const html = renderToStaticMarkup(
      createElement(
        TooltipProvider,
        null,
        createElement(ChatMessageItem, {
          message: {
            id: 'msg-1',
            conversation_id: 'conv-1',
            role: 'user',
            content: 'Tolong cek file ini',
            parts: [],
            context_files: [
              {
                id: '55555555-5555-4555-8555-555555555555',
                file_name: 'rekap.xlsx',
                mime_type:
                  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                source_type: 'xlsx',
                size_bytes: 2048,
              },
            ],
            created_at: '2026-12-25T00:00:00.000Z',
          },
        }),
      ),
    );
    expect(html).toContain('lucide-file-spreadsheet');
    expect(html).toContain('rekap.xlsx');
  });
});
