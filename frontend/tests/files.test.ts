import { describe, expect, spyOn, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChatFileDropOverlay } from '@/features/chat/components/chat-file-drop-overlay';
import { buildContextFilesQueryString } from '@/features/chat/api/listContextFiles';
import { uploadContextFile } from '@/features/chat/api/uploadContextFile';
import {
  isContextDownloadResource,
  isContextsListResource,
  type ContextFileResource,
} from '@/features/chat/types/schema';
import { deleteContextFile } from '@/features/files/api/deleteContextFile';
import {
  getContextDownloadUrl,
  isSafeDownloadUrl,
} from '@/features/files/api/getContextDownloadUrl';
import { FilesBanners } from '@/features/files/components/files-banners';
import { FilesList } from '@/features/files/components/files-list';
import { FilesPagination } from '@/features/files/components/files-pagination';
import { FilesToolbar } from '@/features/files/components/files-toolbar';
import {
  MAX_FILES_OFFSET,
  buildFilesFeedQueryKey,
  buildFilesResetPatch,
  clampFilesPage,
  computeFilesOffset,
  computeFilesRange,
  computeFilesReachableTotalPages,
  computeFilesTotalPages,
  filesLimitParser,
  filesStatusParser,
  filesTypeParser,
  isFilesPageOutOfRange,
  shouldSkipFilesStaleOffsetFetch,
} from '@/features/files/hooks/files-url-state';
import { isWorkspaceActionStale } from '@/features/files/hooks/useFileActions';
import {
  formatFileRelativeDate,
  getFileStatusBadgeConfig,
  getSourceTypeLabel,
} from '@/features/files/utils/files-formatters';

const WS_A = '10000000-0000-4000-8000-000000000001';
const WS_B = '10000000-0000-4000-8000-000000000002';

const SAMPLE_FILE: ContextFileResource = {
  id: '20000000-0000-4000-8000-000000000001',
  workspace_id: WS_A,
  file_name: 'nota-kopi-mei.pdf',
  source_type: 'pdf',
  storage_path: `user/${WS_A}/nota-kopi-mei.pdf`,
  mime_type: 'application/pdf',
  file_size: 2048,
  content_hash: 'a'.repeat(64),
  ai_status: 'completed',
  error_message: null,
  created_at: '2026-12-24T10:00:00.000Z',
  updated_at: '2026-12-24T10:00:00.000Z',
};

const TEXT_ONLY_FILE: ContextFileResource = {
  ...SAMPLE_FILE,
  id: '20000000-0000-4000-8000-000000000002',
  file_name: 'catatan.txt',
  source_type: 'chat_text',
  storage_path: null,
  mime_type: 'text/plain',
  file_size: 64,
};

describe('context list, delete, and download API helpers', () => {
  test('parses contexts list backward-compatibly with and without pagination metadata', () => {
    expect(isContextsListResource({ items: [SAMPLE_FILE] })).toBe(true);
    expect(
      isContextsListResource({
        items: [SAMPLE_FILE],
        total: 42,
        limit: 20,
        offset: 20,
      }),
    ).toBe(true);
    expect(
      isContextsListResource({
        items: [SAMPLE_FILE],
        total: -1,
      }),
    ).toBe(false);
    expect(isContextsListResource({ items: [{ id: '' }] })).toBe(false);
  });

  test('builds query strings omitting empty or unset optional params', () => {
    expect(buildContextFilesQueryString({ workspaceId: WS_A })).toBe(
      `workspace_id=${WS_A}`,
    );
    expect(
      buildContextFilesQueryString({
        workspaceId: WS_A,
        source_type: 'pdf',
        ai_status: 'completed',
        q: '  nota mei  ',
        limit: 50,
        offset: 100,
      }),
    ).toBe(
      `workspace_id=${WS_A}&source_type=pdf&ai_status=completed&q=nota+mei&limit=50&offset=100`,
    );
    expect(
      buildContextFilesQueryString({
        workspaceId: WS_A,
        q: '   ',
      }),
    ).toBe(`workspace_id=${WS_A}`);
  });

  test('validates signed download response and rejects unsafe URL schemes', () => {
    expect(
      isContextDownloadResource({
        url: 'https://storage.example.test/sign/file.pdf',
        expires_in: 300,
        file_name: 'file.pdf',
      }),
    ).toBe(true);
    expect(
      isContextDownloadResource({
        url: '',
        expires_in: 300,
        file_name: 'file.pdf',
      }),
    ).toBe(false);
    expect(isSafeDownloadUrl('https://storage.example.test/file.pdf')).toBe(true);
    expect(isSafeDownloadUrl('https://storage.example.test/file.pdf', false)).toBe(true);
    expect(isSafeDownloadUrl('http://localhost:8000/file.pdf')).toBe(false);
    expect(isSafeDownloadUrl('http://localhost:8000/file.pdf', false)).toBe(false);
    expect(isSafeDownloadUrl('http://127.0.0.1:8000/file.pdf', false)).toBe(false);
    expect(isSafeDownloadUrl('http://[::1]:8000/file.pdf', false)).toBe(false);
    expect(isSafeDownloadUrl('http://localhost:8000/file.pdf', true)).toBe(true);
    expect(isSafeDownloadUrl('http://127.0.0.1:8000/file.pdf', true)).toBe(true);
    expect(isSafeDownloadUrl('http://[::1]:8000/file.pdf', true)).toBe(true);
    expect(isSafeDownloadUrl('http://evil.com/file.pdf', false)).toBe(false);
    expect(isSafeDownloadUrl('http://evil.com/file.pdf', true)).toBe(false);
    expect(isSafeDownloadUrl('https://user:pass@storage.example.test/file.pdf', false)).toBe(false);
    expect(isSafeDownloadUrl('https://user@storage.example.test/file.pdf', true)).toBe(false);
    expect(isSafeDownloadUrl('http://user:pass@localhost:8000/file.pdf', true)).toBe(false);
    expect(isSafeDownloadUrl('javascript:alert(1)', true)).toBe(false);
    expect(isSafeDownloadUrl('data:text/html,<script>alert(1)</script>', true)).toBe(false);
    expect(isSafeDownloadUrl('not-a-url', true)).toBe(false);
  });

  test('calls DELETE and GET download endpoints with X-Workspace-Id header', async () => {
    const calls: Array<{ url: string; method: string; workspaceHeader: string | null }> = [];
    const fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
      async (input: string | URL | Request, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const headers = new Headers(init?.headers);
        calls.push({
          url,
          method: init?.method ?? 'GET',
          workspaceHeader: headers.get('X-Workspace-Id'),
        });
        if (url.endsWith('/download')) {
          return new Response(
            JSON.stringify({
              success: true,
              message: 'OK',
              data: {
                url: 'https://storage.example.test/sign/nota.pdf',
                expires_in: 300,
                file_name: 'nota.pdf',
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({ success: true, message: 'Deleted', data: null }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      },
    );

    try {
      await deleteContextFile({ id: SAMPLE_FILE.id, workspaceId: WS_A });
      const download = await getContextDownloadUrl({ id: SAMPLE_FILE.id, workspaceId: WS_A });

      expect(download).toEqual({
        url: 'https://storage.example.test/sign/nota.pdf',
        expires_in: 300,
        file_name: 'nota.pdf',
      });
      expect(calls).toHaveLength(2);
      expect(calls[0]?.method).toBe('DELETE');
      expect(calls[0]?.url).toContain(`/api/contexts/${SAMPLE_FILE.id}`);
      expect(calls[0]?.workspaceHeader).toBe(WS_A);
      expect(calls[1]?.method).toBe('GET');
      expect(calls[1]?.url).toContain(`/api/contexts/${SAMPLE_FILE.id}/download`);
      expect(calls[1]?.workspaceHeader).toBe(WS_A);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});

describe('files url state and pagination helpers', () => {
  test('parses valid filter and limit values and falls back on invalid inputs', () => {
    expect(filesTypeParser.parse('pdf')).toBe('pdf');
    expect(filesTypeParser.parse('chat_text')).toBe('chat_text');
    expect(filesTypeParser.parse('invalid')).toBeNull();
    expect(filesStatusParser.parse('processing')).toBe('processing');
    expect(filesStatusParser.parse('unknown')).toBeNull();
    expect(filesLimitParser.parse('50')).toBe(50);
    expect(filesLimitParser.parse('25')).toBeNull();
  });

  test('computes bounded pagination offset, range, total pages, and out-of-range detection', () => {
    expect(clampFilesPage(0, 20)).toBe(1);
    expect(clampFilesPage(Number.NaN, 20)).toBe(1);
    expect(clampFilesPage(9999, 20)).toBe(Math.floor(MAX_FILES_OFFSET / 20) + 1);
    expect(computeFilesOffset(3, 20)).toBe(40);
    expect(computeFilesTotalPages(45, 20)).toBe(3);
    expect(computeFilesTotalPages(0, 20)).toBe(0);
    expect(computeFilesReachableTotalPages(50_000, 100)).toBe(101);
    expect(computeFilesRange(45, 3, 20)).toEqual({ start: 41, end: 45 });
    expect(computeFilesRange(45, 4, 20)).toBeNull();
    expect(isFilesPageOutOfRange(45, 4, 20)).toBe(true);
    expect(isFilesPageOutOfRange(0, 2, 20)).toBe(false);
    expect(buildFilesResetPatch()).toEqual({
      q: '',
      type: 'all',
      status: 'all',
      page: 1,
    });
  });

  test('builds query keys and guards against stale offset fetches on workspace switch', () => {
    expect(buildFilesFeedQueryKey(WS_A, 'pdf', 'completed', ' nota ', 20, 40)).toBe(
      `${WS_A}::pdf::completed::nota::20::40`,
    );
    expect(shouldSkipFilesStaleOffsetFetch(WS_A, WS_B, 20)).toBe(true);
    expect(shouldSkipFilesStaleOffsetFetch(WS_A, WS_B, 0)).toBe(false);
    expect(shouldSkipFilesStaleOffsetFetch(WS_A, WS_A, 20)).toBe(false);
    expect(shouldSkipFilesStaleOffsetFetch(null, WS_B, 20)).toBe(false);
    expect(isWorkspaceActionStale(WS_A, 1, WS_A, 1)).toBe(false);
    expect(isWorkspaceActionStale(WS_A, 1, WS_B, 2)).toBe(true);
    expect(isWorkspaceActionStale(WS_A, 1, WS_A, 3)).toBe(true);
    expect(isWorkspaceActionStale(WS_A, 1, null, 2)).toBe(true);
  });

  test('formats statuses, source labels, and relative dates in Bahasa Indonesia', () => {
    expect(getFileStatusBadgeConfig('pending')).toEqual({
      status: 'pending',
      label: 'Menunggu',
    });
    expect(getFileStatusBadgeConfig('processing')).toEqual({
      status: 'executing',
      label: 'Diproses',
    });
    expect(getSourceTypeLabel('chat_text')).toBe('Teks');
    expect(getSourceTypeLabel('image')).toBe('Gambar');
    const baseMs = Date.parse('2026-12-24T12:00:00.000Z');
    expect(formatFileRelativeDate('2026-12-24T11:59:30.000Z', baseMs)).toBe('Baru saja');
    expect(formatFileRelativeDate('2026-12-24T11:45:00.000Z', baseMs)).toBe('15 menit lalu');
    expect(formatFileRelativeDate('2026-12-23T12:00:00.000Z', baseMs)).toBe('Kemarin');
    expect(formatFileRelativeDate('invalid', baseMs)).toBe('-');
  });
});

describe('files UI components SSR rendering', () => {
  test('renders FilesList with disabled download for text-only files and zero native select', () => {
    const html = renderToStaticMarkup(
      createElement(FilesList, {
        items: [SAMPLE_FILE, TEXT_ONLY_FILE],
        downloadingId: null,
        deletingId: null,
        onDownload: () => {},
        onRequestDelete: () => {},
      }),
    );

    expect(html).toContain('nota-kopi-mei.pdf');
    expect(html).toContain('catatan.txt');
    expect(html).toContain('Unduh');
    expect(html).toContain('Hapus');
    expect(html).toContain('tabular-nums');
    expect(html).toContain('lg:block');
    expect(html).toContain('lg:hidden');
    expect(html).not.toContain('md:block');
    expect(html).not.toContain('md:hidden');
    expect(html).not.toContain('font-mono');
    expect(html).not.toContain('<select');
  });

  test('renders FilesBanners with mobile 44px close buttons and fixed drop overlay', () => {
    const bannersHtml = renderToStaticMarkup(
      createElement(FilesBanners, {
        isUploading: false,
        uploadingCount: 0,
        actionError: 'Gagal mengunggah',
        duplicateWarnings: ['Duplikat ditemukan'],
        onClearActionError: () => {},
        onClearDuplicateWarnings: () => {},
      }),
    );
    expect(bannersHtml).toContain('size-11 shrink-0 cursor-pointer self-end sm:size-7 sm:self-start');
    expect(bannersHtml).toContain('size-11 shrink-0 cursor-pointer self-end sm:size-7 sm:self-center');
    expect(bannersHtml).not.toContain('size-9 shrink-0');

    const fixedOverlayHtml = renderToStaticMarkup(
      createElement(ChatFileDropOverlay, {
        visible: true,
        label: 'Lepas file untuk mengunggah',
        fixed: true,
      }),
    );
    expect(fixedOverlayHtml).toContain('fixed inset-4');
    expect(fixedOverlayHtml).toContain('Lepas file untuk mengunggah');

    const inlineOverlayHtml = renderToStaticMarkup(
      createElement(ChatFileDropOverlay, {
        visible: true,
      }),
    );
    expect(inlineOverlayHtml).toContain('absolute inset-2');
  });

  test('renders FilesToolbar and FilesPagination without native select or font-mono', () => {
    const toolbarHtml = renderToStaticMarkup(
      createElement(FilesToolbar, {
        searchQuery: 'nota',
        onSearchQueryChange: () => {},
        statusFilter: 'completed',
        onStatusFilterChange: () => {},
        hasActiveFilters: true,
        onResetFilters: () => {},
      }),
    );
    expect(toolbarHtml).toContain('type="search"');
    expect(toolbarHtml).toContain('Bersihkan pencarian');
    expect(toolbarHtml).toContain('aria-label="Reset filter"');
    expect(toolbarHtml).toContain('title="Reset filter"');
    expect(toolbarHtml).not.toContain('>Reset filter<');
    expect(toolbarHtml).toContain('flex items-center gap-2');
    expect(toolbarHtml).toContain('min-w-0 flex-1');
    expect(toolbarHtml).toContain('sm:w-48 sm:flex-none');
    expect(toolbarHtml).toContain('data-slot="select-trigger"');
    expect(toolbarHtml).toContain('role="combobox"');

    const paginationHtml = renderToStaticMarkup(
      createElement(FilesPagination, {
        total: 45,
        page: 2,
        limit: 20,
        onPageChange: () => {},
        onLimitChange: () => {},
      }),
    );
    expect(paginationHtml).toContain('21-40');
    expect(paginationHtml).toContain('45');
    expect(paginationHtml).toContain('20 per halaman');
    expect(paginationHtml).toContain('Sebelumnya');
    expect(paginationHtml).toContain('Berikutnya');
    expect(paginationHtml).toContain('data-slot="select-trigger"');
    expect(paginationHtml).not.toContain('font-mono');
  });

  test('sends scope form field in uploadContextFile and keeps scope optional in schema', async () => {
    expect(
      isContextsListResource({ items: [{ ...SAMPLE_FILE, scope: 'library' }] }),
    ).toBe(true);
    expect(
      isContextsListResource({ items: [{ ...SAMPLE_FILE, scope: 'chat' }] }),
    ).toBe(true);
    expect(isContextsListResource({ items: [{ ...SAMPLE_FILE }] })).toBe(true);
    expect(
      isContextsListResource({ items: [{ ...SAMPLE_FILE, scope: 'invalid' }] }),
    ).toBe(false);

    const scopes: Array<FormDataEntryValue | null> = [];
    const fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
      async (_input: string | URL | Request, init?: RequestInit) => {
        const body = init?.body;
        scopes.push(body instanceof FormData ? body.get('scope') : null);
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: {
              item: { ...SAMPLE_FILE, scope: 'chat' },
              is_duplicate: false,
              duplicate_warning: null,
              duplicate_of_id: null,
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      },
    );

    try {
      const file = new File(['sku,qty\nA,1'], 'stok.csv', { type: 'text/csv' });
      await uploadContextFile({ file, workspaceId: WS_A, scope: 'chat' });
      await uploadContextFile({ file, workspaceId: WS_A, scope: 'library' });
      await uploadContextFile({ file, workspaceId: WS_A });
      expect(scopes).toEqual(['chat', 'library', null]);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
