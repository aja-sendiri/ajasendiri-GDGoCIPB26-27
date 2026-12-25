import assert from 'node:assert/strict';
import { describe, it } from 'bun:test';
import ExcelJS from 'exceljs';
import { Hono } from 'hono';
import JSZip from 'jszip';
import { app } from '../../src/app.js';
import { AppException } from '../../src/exceptions/app-exception.js';
import type {
  ContextAuditLogInputDto,
  ContextFileRowDto,
  ContextFileScope,
  ContextsRepository,
  CreateContextRecordInput,
  ListContextsQueryDto,
} from '../../src/modules/contexts/contexts.dto.js';
import {
  assertFileSignature,
  parseContextLocally,
} from '../../src/modules/contexts/contexts.parser.js';
import {
  resolveContextSearchPattern,
  throwSanitizedContextsDbError,
} from '../../src/modules/contexts/contexts.repository.js';
import {
  DEFAULT_CONTEXTS_LIMIT,
  inferSourceType,
  parseListContextsRequest,
  parseUploadContextRequest,
  resolveStoredMimeType,
} from '../../src/modules/contexts/contexts.request.js';
import {
  toContextCreateResource,
  toContextsListResource,
} from '../../src/modules/contexts/contexts.resource.js';
import {
  computeSha256Hex,
  deleteContextFile,
  findContextById,
  getContextDownloadUrl,
  isOwnedStoragePath,
  listContexts,
  listContextsWithMeta,
  registerContextFile,
  sanitizeDownloadFileName,
  uploadContextFile,
} from '../../src/modules/contexts/contexts.service.js';

const USER_ID = '00000000-0000-4000-8000-000000000001';
const WORKSPACE_A = 'aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const WORKSPACE_B = 'bbbbbbb2-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

interface SignedUrlCall {
  readonly path: string;
  readonly expiresInSeconds: number;
  readonly downloadFileName: string;
}

function createMockRepository(initialRows: ContextFileRowDto[] = []): {
  repo: ContextsRepository;
  rows: ContextFileRowDto[];
  uploadedPaths: string[];
  removedPaths: string[];
  signedUrlCalls: SignedUrlCall[];
  auditEvents: ContextAuditLogInputDto[];
} {
  const rows = [...initialRows];
  const uploadedPaths: string[] = [];
  const removedPaths: string[] = [];
  const signedUrlCalls: SignedUrlCall[] = [];
  const auditEvents: ContextAuditLogInputDto[] = [];

  const filterRows = (
    query: ListContextsQueryDto,
    userId: string,
    workspaceId: string,
  ): ContextFileRowDto[] => {
    const searchTerm = query.q?.trim().toLowerCase() ?? '';
    const targetScope = query.scope ?? 'library';
    return rows.filter((row) => {
      if (row.user_id !== userId || row.workspace_id !== workspaceId) return false;
      if ((row.scope ?? 'library') !== targetScope) {
        return false;
      }
      if (query.source_type !== undefined && row.source_type !== query.source_type) {
        return false;
      }
      if (query.ai_status !== undefined && row.ai_status !== query.ai_status) {
        return false;
      }
      if (searchTerm !== '' && !row.file_name.toLowerCase().includes(searchTerm)) {
        return false;
      }
      return true;
    });
  };

  const repo: ContextsRepository = {
    async list(query: ListContextsQueryDto, userId: string, workspaceId: string) {
      const result = await repo.listWithMeta(query, userId, workspaceId);
      return result.rows;
    },
    async listWithMeta(query: ListContextsQueryDto, userId: string, workspaceId: string) {
      const matched = filterRows(query, userId, workspaceId);
      const shouldPaginate = query.limit !== undefined || query.offset !== undefined;
      if (!shouldPaginate) {
        return {
          rows: matched,
          total: matched.length,
          limit: matched.length,
          offset: 0,
        };
      }
      const limit = query.limit ?? DEFAULT_CONTEXTS_LIMIT;
      const offset = query.offset ?? 0;
      return {
        rows: matched.slice(offset, offset + limit),
        total: matched.length,
        limit,
        offset,
      };
    },
    async findById(id: string, userId: string, workspaceId: string) {
      return (
        rows.find(
          (row) => row.id === id && row.user_id === userId && row.workspace_id === workspaceId,
        ) ?? null
      );
    },
    async findDuplicateByHash(
      contentHash: string,
      userId: string,
      workspaceId: string,
      scope: ContextFileScope = 'library',
    ) {
      return (
        rows.find(
          (row) =>
            row.user_id === userId &&
            row.workspace_id === workspaceId &&
            (row.scope ?? 'library') === scope &&
            row.content_hash === contentHash,
        ) ?? null
      );
    },
    async create(input: CreateContextRecordInput) {
      const now = new Date().toISOString();
      const row: ContextFileRowDto = {
        id: `10000000-0000-4000-8000-${String(rows.length + 1).padStart(12, '0')}`,
        user_id: input.user_id,
        workspace_id: input.workspace_id,
        file_name: input.file_name,
        source_type: input.source_type,
        storage_path: input.storage_path,
        mime_type: input.mime_type,
        file_size: input.file_size,
        content_hash: input.content_hash,
        scope: input.scope ?? 'library',
        ai_status: input.ai_status,
        ai_extracted_json: input.ai_extracted_json,
        ai_confidence: input.ai_confidence,
        error_message: input.error_message,
        created_at: now,
        updated_at: now,
      };
      rows.push(row);
      return row;
    },
    async deleteById(id: string, userId: string, workspaceId: string) {
      const idx = rows.findIndex(
        (row) => row.id === id && row.user_id === userId && row.workspace_id === workspaceId,
      );
      if (idx === -1) return false;
      rows.splice(idx, 1);
      return true;
    },
    async uploadToStorage(path: string) {
      uploadedPaths.push(path);
    },
    async removeFromStorage(path: string) {
      removedPaths.push(path);
    },
    async createSignedDownloadUrl(
      path: string,
      expiresInSeconds: number,
      downloadFileName: string,
    ) {
      signedUrlCalls.push({ path, expiresInSeconds, downloadFileName });
      return `https://storage.example.test/sign/${encodeURIComponent(path)}?exp=${expiresInSeconds}`;
    },
    async recordAuditLog(entry: ContextAuditLogInputDto) {
      auditEvents.push(entry);
    },
  };

  return { repo, rows, uploadedPaths, removedPaths, signedUrlCalls, auditEvents };
}

describe('contexts.parser', () => {
  it('parses CSV files into headers and sample rows', async () => {
    const csv = 'sku,name,stock_qty\nKOP-01,Arabika,10\nGUL-01,Gula Aren,3';
    const result = await parseContextLocally({
      sourceType: 'xlsx',
      fileName: 'stok.csv',
      mimeType: 'text/csv',
      bytes: new TextEncoder().encode(csv),
    });

    assert.equal(result.aiStatus, 'completed');
    assert.equal(result.confidence, 100);
    assert.equal(result.extractedJson?.['kind'], 'csv');
    assert.deepEqual(result.extractedJson?.['headers'], ['sku', 'name', 'stock_qty']);
  });

  it('parses XLSX workbooks via ExcelJS', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Stok');
    sheet.addRow(['SKU', 'Nama']);
    sheet.addRow(['AR-01', 'Kopi Arabika']);
    const buffer = await workbook.xlsx.writeBuffer();

    const result = await parseContextLocally({
      sourceType: 'xlsx',
      fileName: 'stok.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      bytes: new Uint8Array(buffer),
    });

    assert.equal(result.aiStatus, 'completed');
    assert.equal(result.extractedJson?.['kind'], 'xlsx');
    assert.equal(result.extractedJson?.['sheet_count'], 1);
  });

  it('parses ZIP archive entries via JSZip', async () => {
    const zip = new JSZip();
    zip.file('nota-1.txt', 'hello');
    zip.file('nota-2.txt', 'world');
    const bytes = await zip.generateAsync({ type: 'uint8array' });

    const result = await parseContextLocally({
      sourceType: 'zip',
      fileName: 'arsip-nota.zip',
      mimeType: 'application/zip',
      bytes,
    });

    assert.equal(result.aiStatus, 'completed');
    assert.equal(result.extractedJson?.['kind'], 'zip');
    assert.equal(result.extractedJson?.['total_entries'], 2);
  });

  it('marks image files as pending for AI vision', async () => {
    const result = await parseContextLocally({
      sourceType: 'image',
      fileName: 'nota.png',
      mimeType: 'image/png',
      bytes: new Uint8Array([137, 80, 78, 71]),
    });

    assert.equal(result.aiStatus, 'pending');
    assert.equal(result.confidence, null);
  });
});

describe('contexts.service', () => {
  it('computes deterministic SHA-256 hex digest', async () => {
    const hashA = await computeSha256Hex(new TextEncoder().encode('nota-kopi'));
    const hashB = await computeSha256Hex(new TextEncoder().encode('nota-kopi'));
    assert.equal(hashA.length, 64);
    assert.equal(hashA, hashB);
  });

  it('flags duplicate uploads within the same workspace without colliding across workspaces', async () => {
    const { repo, uploadedPaths, auditEvents } = createMockRepository();
    const bytes = new TextEncoder().encode('sku,qty\nKOP-01,5');

    const first = await uploadContextFile(
      {
        workspace_id: null,
        file_name: 'stok.csv',
        mime_type: 'text/csv',
        file_size: bytes.byteLength,
        source_type: 'xlsx',
        bytes,
      },
      USER_ID,
      WORKSPACE_A,
      repo,
    );
    assert.equal(first.duplicateMatch, null);
    assert.equal(first.row.workspace_id, WORKSPACE_A);
    assert.equal(toContextCreateResource(first.row, first.duplicateMatch).is_duplicate, false);

    const otherWorkspace = await uploadContextFile(
      {
        workspace_id: null,
        file_name: 'stok-outlet-b.csv',
        mime_type: 'text/csv',
        file_size: bytes.byteLength,
        source_type: 'xlsx',
        bytes,
      },
      USER_ID,
      WORKSPACE_B,
      repo,
    );
    assert.equal(otherWorkspace.duplicateMatch, null);
    assert.equal(otherWorkspace.row.workspace_id, WORKSPACE_B);

    const second = await uploadContextFile(
      {
        workspace_id: WORKSPACE_A,
        file_name: 'stok-copy.csv',
        mime_type: 'text/csv',
        file_size: bytes.byteLength,
        source_type: 'xlsx',
        bytes,
      },
      USER_ID,
      WORKSPACE_A,
      repo,
    );
    const resource = toContextCreateResource(second.row, second.duplicateMatch);
    assert.equal(resource.is_duplicate, true);
    assert.equal(resource.duplicate_of_id, first.row.id);
    assert.ok(resource.duplicate_warning?.includes('stok.csv'));
    assert.equal(uploadedPaths.length, 3);
    assert.ok(uploadedPaths[0]?.startsWith(`${USER_ID}/${WORKSPACE_A}/`));
    assert.ok(uploadedPaths[1]?.startsWith(`${USER_ID}/${WORKSPACE_B}/`));
    assert.equal(auditEvents.length, 3);
    assert.equal(auditEvents[0]?.workspace_id, WORKSPACE_A);
    assert.equal(auditEvents[1]?.workspace_id, WORKSPACE_B);
  });

  it('registers chat_text, isolates across workspaces, and removes storage file on delete', async () => {
    const { repo, rows, removedPaths } = createMockRepository();
    const created = await registerContextFile(
      {
        workspace_id: null,
        file_name: 'chat-wa.txt',
        source_type: 'chat_text',
        storage_path: `${USER_ID}/${WORKSPACE_A}/chat-wa.txt`,
        mime_type: 'text/plain',
        file_size: 24,
        content_hash: 'a'.repeat(64),
        raw_text: 'Pesan kopi arabika 10 kg',
      },
      USER_ID,
      WORKSPACE_A,
      repo,
    );

    assert.equal(created.row.ai_status, 'completed');
    assert.equal(rows.length, 1);

    assert.equal((await listContexts({}, USER_ID, WORKSPACE_B, repo)).length, 0);
    await assert.rejects(
      findContextById(created.row.id, USER_ID, WORKSPACE_B, repo),
      (err: unknown) => err instanceof AppException && err.statusCode === 404,
    );
    await assert.rejects(
      deleteContextFile(created.row.id, USER_ID, WORKSPACE_B, repo),
      (err: unknown) => err instanceof AppException && err.statusCode === 404,
    );

    await deleteContextFile(created.row.id, USER_ID, WORKSPACE_A, repo);
    assert.equal(rows.length, 0);
    assert.deepEqual(removedPaths, [`${USER_ID}/${WORKSPACE_A}/chat-wa.txt`]);
  });

  it('rejects conflicting workspace_id query or body values against active workspace', async () => {
    const { repo } = createMockRepository();
    const bytes = new TextEncoder().encode('sku,qty\nKOP-01,5');

    await assert.rejects(
      listContexts({ workspace_id: WORKSPACE_B }, USER_ID, WORKSPACE_A, repo),
      (err: unknown) => err instanceof AppException && err.statusCode === 400,
    );
    await assert.rejects(
      registerContextFile(
        {
          workspace_id: WORKSPACE_B,
          file_name: 'chat.txt',
          source_type: 'chat_text',
          storage_path: null,
          mime_type: 'text/plain',
          file_size: 10,
          content_hash: 'd'.repeat(64),
          raw_text: 'halo',
        },
        USER_ID,
        WORKSPACE_A,
        repo,
      ),
      (err: unknown) => err instanceof AppException && err.statusCode === 400,
    );
    await assert.rejects(
      uploadContextFile(
        {
          workspace_id: WORKSPACE_B,
          file_name: 'stok.csv',
          mime_type: 'text/csv',
          file_size: bytes.byteLength,
          source_type: 'xlsx',
          bytes,
        },
        USER_ID,
        WORKSPACE_A,
        repo,
      ),
      (err: unknown) => err instanceof AppException && err.statusCode === 400,
    );
  });
});

describe('contexts guards', () => {
  it('rejects requests without a login token', async () => {
    const res = await app.request('/api/contexts');
    assert.equal(res.status, 401);
  });

  it('rejects files whose bytes do not match their extension', () => {
    const fake = new TextEncoder().encode('MZ-not-a-pdf');
    assert.throws(() => assertFileSignature('pdf', 'nota.pdf', fake));
    assert.throws(() => assertFileSignature('zip', 'arsip.zip', fake));
    assert.throws(() => assertFileSignature('xlsx', 'stok.csv', new Uint8Array([65, 0, 66])));
    assert.doesNotThrow(() =>
      assertFileSignature('pdf', 'nota.pdf', new TextEncoder().encode('%PDF-1.7')),
    );
  });

  it('keeps quoted CSV cells intact', async () => {
    const csv = '\uFEFFname,note\n"Kopi, Arabika","kata ""enak"""';
    const result = await parseContextLocally({
      sourceType: 'xlsx',
      fileName: 'stok.csv',
      mimeType: 'text/csv',
      bytes: new TextEncoder().encode(csv),
    });
    assert.deepEqual(result.extractedJson?.['headers'], ['name', 'note']);
    assert.deepEqual(result.extractedJson?.['sample_rows'], [['Kopi, Arabika', 'kata "enak"']]);
  });

  it('fails ZIP archives with too many entries (zip-bomb guard)', async () => {
    const zip = new JSZip();
    for (let i = 0; i <= 1000; i += 1) zip.file(`f${i}.txt`, '');
    const result = await parseContextLocally({
      sourceType: 'zip',
      fileName: 'bom.zip',
      mimeType: 'application/zip',
      bytes: await zip.generateAsync({ type: 'uint8array' }),
    });
    assert.equal(result.aiStatus, 'failed');
  });

  it('refuses to register a storage_path outside the owner workspace folder', async () => {
    const { repo } = createMockRepository();
    await assert.rejects(
      registerContextFile(
        {
          workspace_id: null,
          file_name: 'nota.pdf',
          source_type: 'pdf',
          storage_path: 'someone-else/default/nota.pdf',
          mime_type: 'application/pdf',
          file_size: 10,
          content_hash: 'b'.repeat(64),
          raw_text: null,
        },
        USER_ID,
        WORKSPACE_A,
        repo,
      ),
      (err: unknown) => err instanceof AppException && err.statusCode === 403,
    );
    await assert.rejects(
      registerContextFile(
        {
          workspace_id: null,
          file_name: 'nota.pdf',
          source_type: 'pdf',
          storage_path: `${USER_ID}/${WORKSPACE_B}/nota.pdf`,
          mime_type: 'application/pdf',
          file_size: 10,
          content_hash: 'b'.repeat(64),
          raw_text: null,
        },
        USER_ID,
        WORKSPACE_A,
        repo,
      ),
      (err: unknown) => err instanceof AppException && err.statusCode === 403,
    );
  });

  it('removes the stored file when the DB insert fails', async () => {
    const { repo, uploadedPaths, removedPaths } = createMockRepository();
    repo.create = async () => {
      throw new Error('db down');
    };
    const bytes = new TextEncoder().encode('sku,qty\nKOP-01,5');
    await assert.rejects(
      uploadContextFile(
        {
          workspace_id: null,
          file_name: 'stok.csv',
          mime_type: 'text/csv',
          file_size: bytes.byteLength,
          source_type: 'xlsx',
          bytes,
        },
        USER_ID,
        WORKSPACE_A,
        repo,
      ),
    );
    assert.equal(uploadedPaths.length, 1);
    assert.deepEqual(removedPaths, uploadedPaths);
  });
});

describe('contexts storage path and image guards', () => {
  it('accepts only clean paths inside the owner workspace folder', () => {
    assert.equal(isOwnedStoragePath(`${USER_ID}/${WORKSPACE_A}/nota.pdf`, USER_ID, WORKSPACE_A), true);
    assert.equal(isOwnedStoragePath(`${USER_ID}/${WORKSPACE_B}/nota.pdf`, USER_ID, WORKSPACE_A), false);
    const unsafe = [
      `${USER_ID}/../other-user/default/nota.pdf`,
      `${USER_ID}/./nota.pdf`,
      `${USER_ID}//nota.pdf`,
      `${USER_ID}/default\\..\\nota.pdf`,
      `${USER_ID}/%2e%2e/nota.pdf`,
      `${USER_ID}/default/no\u0000ta.pdf`,
      `${USER_ID}`,
      `other-user/${USER_ID}/nota.pdf`,
      `/${USER_ID}/nota.pdf`,
    ];
    for (const path of unsafe) {
      assert.equal(isOwnedStoragePath(path, USER_ID, WORKSPACE_A), false, path);
    }
  });

  it('does not touch storage when deleting a row with an unsafe path', async () => {
    const { repo, rows, removedPaths } = createMockRepository();
    const created = await repo.create({
      user_id: USER_ID,
      workspace_id: WORKSPACE_A,
      file_name: 'legacy.pdf',
      source_type: 'pdf',
      storage_path: `${USER_ID}/../other-user/nota.pdf`,
      mime_type: 'application/pdf',
      file_size: 10,
      content_hash: 'c'.repeat(64),
      ai_status: 'pending',
      ai_extracted_json: null,
      ai_confidence: null,
      error_message: null,
    });
    await deleteContextFile(created.id, USER_ID, WORKSPACE_A, repo);
    assert.equal(rows.length, 0);
    assert.deepEqual(removedPaths, []);
  });

  it('deletes legacy default storage path only when isDefaultWorkspace is true and still blocks register', async () => {
    const { repo, removedPaths } = createMockRepository();

    await assert.rejects(
      registerContextFile(
        {
          workspace_id: null,
          file_name: 'legacy.pdf',
          source_type: 'pdf',
          storage_path: `${USER_ID}/default/legacy.pdf`,
          mime_type: 'application/pdf',
          file_size: 10,
          content_hash: 'e'.repeat(64),
          raw_text: null,
        },
        USER_ID,
        WORKSPACE_A,
        repo,
      ),
      (err: unknown) => err instanceof AppException && err.statusCode === 403,
    );

    const legacyNonDefault = await repo.create({
      user_id: USER_ID,
      workspace_id: WORKSPACE_A,
      file_name: 'legacy-1.pdf',
      source_type: 'pdf',
      storage_path: `${USER_ID}/default/legacy-1.pdf`,
      mime_type: 'application/pdf',
      file_size: 10,
      content_hash: 'f'.repeat(64),
      ai_status: 'pending',
      ai_extracted_json: null,
      ai_confidence: null,
      error_message: null,
    });
    await deleteContextFile(legacyNonDefault.id, USER_ID, WORKSPACE_A, repo, {
      isDefaultWorkspace: false,
    });
    assert.deepEqual(removedPaths, []);

    const legacyDefault = await repo.create({
      user_id: USER_ID,
      workspace_id: WORKSPACE_A,
      file_name: 'legacy-2.pdf',
      source_type: 'pdf',
      storage_path: `${USER_ID}/default/legacy-2.pdf`,
      mime_type: 'application/pdf',
      file_size: 10,
      content_hash: '1'.repeat(64),
      ai_status: 'pending',
      ai_extracted_json: null,
      ai_confidence: null,
      error_message: null,
    });
    await deleteContextFile(legacyDefault.id, USER_ID, WORKSPACE_A, repo, {
      isDefaultWorkspace: true,
    });
    assert.deepEqual(removedPaths, [`${USER_ID}/default/legacy-2.pdf`]);

    const otherWsFile = await repo.create({
      user_id: USER_ID,
      workspace_id: WORKSPACE_A,
      file_name: 'other-ws.pdf',
      source_type: 'pdf',
      storage_path: `${USER_ID}/${WORKSPACE_B}/other-ws.pdf`,
      mime_type: 'application/pdf',
      file_size: 10,
      content_hash: '2'.repeat(64),
      ai_status: 'pending',
      ai_extracted_json: null,
      ai_confidence: null,
      error_message: null,
    });
    const traversalFile = await repo.create({
      user_id: USER_ID,
      workspace_id: WORKSPACE_A,
      file_name: 'traversal.pdf',
      source_type: 'pdf',
      storage_path: `${USER_ID}/default/../secret.pdf`,
      mime_type: 'application/pdf',
      file_size: 10,
      content_hash: '3'.repeat(64),
      ai_status: 'pending',
      ai_extracted_json: null,
      ai_confidence: null,
      error_message: null,
    });
    await deleteContextFile(otherWsFile.id, USER_ID, WORKSPACE_A, repo, {
      isDefaultWorkspace: true,
    });
    await deleteContextFile(traversalFile.id, USER_ID, WORKSPACE_A, repo, {
      isDefaultWorkspace: true,
    });
    assert.deepEqual(removedPaths, [`${USER_ID}/default/legacy-2.pdf`]);
  });

  it('accepts raster images only and rejects SVG', () => {
    assert.equal(inferSourceType('nota.png', 'image/png'), 'image');
    assert.throws(() => inferSourceType('logo.svg', 'image/svg+xml'));
  });

  it('checks image magic bytes', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
    const gif = new TextEncoder().encode('GIF89a');
    const bmp = new TextEncoder().encode('BM');
    const webp = new TextEncoder().encode('RIFF\u0000\u0000\u0000\u0000WEBP');
    for (const bytes of [png, jpeg, gif, bmp, webp]) {
      assert.doesNotThrow(() => assertFileSignature('image', 'nota', bytes));
    }
    const html = new TextEncoder().encode('<html><script>alert(1)</script>');
    assert.throws(() => assertFileSignature('image', 'nota.png', html));
  });

  it('stores a MIME type derived from the verified source type', () => {
    assert.equal(resolveStoredMimeType('chat_text', 'chat.txt', 'text/html'), 'text/plain; charset=utf-8');
    assert.equal(resolveStoredMimeType('pdf', 'nota.pdf', 'text/html'), 'application/pdf');
    assert.equal(resolveStoredMimeType('xlsx', 'stok.csv', 'text/html'), 'text/csv; charset=utf-8');
    assert.equal(resolveStoredMimeType('image', 'nota.png', 'IMAGE/PNG'), 'image/png');
  });
});

describe('contexts search, pagination, and signed download', () => {
  it('escapes ilike wildcards and strips control chars in search pattern', () => {
    assert.equal(resolveContextSearchPattern(undefined), null);
    assert.equal(resolveContextSearchPattern('   '), null);
    assert.equal(resolveContextSearchPattern('100%_stok\\a*b'), '%100\\%\\_stok\\\\ab%');
    assert.equal(resolveContextSearchPattern('nota\n\tmei'), '%nota mei%');
  });

  it('validates optional q, limit, and offset query parameters strictly', async () => {
    const testApp = new Hono();
    testApp.onError((err, c) => {
      if (err instanceof AppException) {
        return c.json({ message: err.message }, err.statusCode);
      }
      throw err;
    });
    testApp.get('/q', (c) => c.json(parseListContextsRequest(c)));

    const okRes = await testApp.request('/q?q=%20nota%20&limit=50&offset=20&source_type=pdf');
    assert.equal(okRes.status, 200);
    assert.deepEqual(await okRes.json(), {
      q: 'nota',
      limit: 50,
      offset: 20,
      source_type: 'pdf',
    });

    const emptyRes = await testApp.request('/q?q=&limit=&offset=');
    assert.equal(emptyRes.status, 200);
    assert.deepEqual(await emptyRes.json(), {});

    for (const invalid of ['limit=0', 'limit=101', 'limit=abc', 'offset=-1', 'offset=1.5']) {
      const badRes = await testApp.request(`/q?${invalid}`);
      assert.equal(badRes.status, 400, invalid);
    }
  });

  it('supports paginated search while keeping unpaginated list backward-compatible', async () => {
    const { repo } = createMockRepository();
    for (let i = 1; i <= 5; i += 1) {
      await repo.create({
        user_id: USER_ID,
        workspace_id: WORKSPACE_A,
        file_name: i % 2 === 0 ? `nota-${i}.pdf` : `stok-${i}.csv`,
        source_type: i % 2 === 0 ? 'pdf' : 'xlsx',
        storage_path: `${USER_ID}/${WORKSPACE_A}/file-${i}`,
        mime_type: i % 2 === 0 ? 'application/pdf' : 'text/csv',
        file_size: i * 100,
        content_hash: String(i).repeat(64).slice(0, 64),
        ai_status: 'completed',
        ai_extracted_json: null,
        ai_confidence: 100,
        error_message: null,
      });
    }

    const unpaginated = await listContextsWithMeta({}, USER_ID, WORKSPACE_A, repo);
    assert.equal(unpaginated.rows.length, 5);
    assert.equal(unpaginated.total, 5);
    assert.equal(unpaginated.offset, 0);
    assert.equal(unpaginated.limit, 5);

    const paged = await listContextsWithMeta(
      { q: 'nota', limit: 1, offset: 1 },
      USER_ID,
      WORKSPACE_A,
      repo,
    );
    assert.equal(paged.total, 2);
    assert.equal(paged.limit, 1);
    assert.equal(paged.offset, 1);
    assert.equal(paged.rows.length, 1);
    assert.equal(paged.rows[0]?.file_name, 'nota-4.pdf');

    const offsetOnly = await listContextsWithMeta({ offset: 3 }, USER_ID, WORKSPACE_A, repo);
    assert.equal(offsetOnly.limit, DEFAULT_CONTEXTS_LIMIT);
    assert.equal(offsetOnly.offset, 3);
    assert.equal(offsetOnly.rows.length, 2);

    const resource = toContextsListResource(paged.rows, paged);
    assert.equal(resource.total, 2);
    assert.equal(resource.limit, 1);
    assert.equal(resource.offset, 1);
    assert.equal(resource.items.length, 1);

    const fallbackResource = toContextsListResource(unpaginated.rows);
    assert.equal(fallbackResource.total, 5);
    assert.equal(fallbackResource.limit, 5);
    assert.equal(fallbackResource.offset, 0);
  });

  it('sanitizes download filenames against header injection', () => {
    assert.equal(
      sanitizeDownloadFileName('nota\r\n"2026"/../evil;test.pdf'),
      'nota 2026 .. evil test.pdf',
    );
    assert.equal(sanitizeDownloadFileName('\r\n""'), 'file');
  });

  it('returns signed download URL with 300s TTL and enforces ownership guards', async () => {
    const authRes = await app.request('/api/contexts/00000000-0000-4000-8000-000000000099/download');
    assert.equal(authRes.status, 401);

    const { repo, signedUrlCalls } = createMockRepository();
    const validFile = await repo.create({
      user_id: USER_ID,
      workspace_id: WORKSPACE_A,
      file_name: 'nota"kopi"\r\nmei.pdf',
      source_type: 'pdf',
      storage_path: `${USER_ID}/${WORKSPACE_A}/nota-mei.pdf`,
      mime_type: 'application/pdf',
      file_size: 2048,
      content_hash: '7'.repeat(64),
      ai_status: 'completed',
      ai_extracted_json: null,
      ai_confidence: 100,
      error_message: null,
    });

    const download = await getContextDownloadUrl(validFile.id, USER_ID, WORKSPACE_A, repo);
    assert.equal(download.expires_in, 300);
    assert.equal(download.file_name, 'nota kopi mei.pdf');
    assert.ok(download.url.startsWith('https://storage.example.test/sign/'));
    assert.deepEqual(signedUrlCalls, [
      {
        path: `${USER_ID}/${WORKSPACE_A}/nota-mei.pdf`,
        expiresInSeconds: 300,
        downloadFileName: 'nota kopi mei.pdf',
      },
    ]);

    await assert.rejects(
      getContextDownloadUrl(validFile.id, USER_ID, WORKSPACE_B, repo),
      (err: unknown) => err instanceof AppException && err.statusCode === 404,
    );
    await assert.rejects(
      getContextDownloadUrl(validFile.id, '00000000-0000-4000-8000-000000000002', WORKSPACE_A, repo),
      (err: unknown) => err instanceof AppException && err.statusCode === 404,
    );

    const textOnly = await repo.create({
      user_id: USER_ID,
      workspace_id: WORKSPACE_A,
      file_name: 'catatan.txt',
      source_type: 'chat_text',
      storage_path: null,
      mime_type: 'text/plain',
      file_size: 12,
      content_hash: '8'.repeat(64),
      ai_status: 'completed',
      ai_extracted_json: null,
      ai_confidence: 100,
      error_message: null,
    });
    await assert.rejects(
      getContextDownloadUrl(textOnly.id, USER_ID, WORKSPACE_A, repo),
      (err: unknown) =>
        err instanceof AppException &&
        err.statusCode === 404 &&
        err.message === 'File ini tidak memiliki objek unduhan.',
    );

    const unsafeRow = await repo.create({
      user_id: USER_ID,
      workspace_id: WORKSPACE_A,
      file_name: 'evil.pdf',
      source_type: 'pdf',
      storage_path: `${USER_ID}/../secret/evil.pdf`,
      mime_type: 'application/pdf',
      file_size: 10,
      content_hash: '9'.repeat(64),
      ai_status: 'pending',
      ai_extracted_json: null,
      ai_confidence: null,
      error_message: null,
    });
    await assert.rejects(
      getContextDownloadUrl(unsafeRow.id, USER_ID, WORKSPACE_A, repo),
      (err: unknown) => err instanceof AppException && err.statusCode === 403,
    );

    const legacyDefault = await repo.create({
      user_id: USER_ID,
      workspace_id: WORKSPACE_A,
      file_name: 'legacy.pdf',
      source_type: 'pdf',
      storage_path: `${USER_ID}/default/legacy.pdf`,
      mime_type: 'application/pdf',
      file_size: 10,
      content_hash: 'a'.repeat(64),
      ai_status: 'completed',
      ai_extracted_json: null,
      ai_confidence: 100,
      error_message: null,
    });
    await assert.rejects(
      getContextDownloadUrl(legacyDefault.id, USER_ID, WORKSPACE_A, repo, {
        isDefaultWorkspace: false,
      }),
      (err: unknown) => err instanceof AppException && err.statusCode === 403,
    );
    const legacyOk = await getContextDownloadUrl(legacyDefault.id, USER_ID, WORKSPACE_A, repo, {
      isDefaultWorkspace: true,
    });
    assert.equal(legacyOk.expires_in, 300);

    repo.createSignedDownloadUrl = async () => null;
    await assert.rejects(
      getContextDownloadUrl(validFile.id, USER_ID, WORKSPACE_A, repo),
      (err: unknown) => err instanceof AppException && err.statusCode === 500,
    );
  });

  it('sanitizes database errors into structured logs without leaking raw messages', () => {
    const logged: string[] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => {
      logged.push(args.map((arg) => String(arg)).join(' '));
    };

    try {
      assert.throws(
        () =>
          throwSanitizedContextsDbError('listWithMeta', {
            code: '42P01',
            message: 'secret table details user@example.com',
          }),
        (err: unknown) =>
          err instanceof AppException &&
          err.statusCode === 500 &&
          err.message === 'Terjadi kesalahan saat memproses data file.' &&
          !err.message.includes('secret'),
      );
    } finally {
      console.error = originalError;
    }

    assert.equal(logged.length, 1);
    const parsed = JSON.parse(logged[0] ?? '{}') as {
      scope?: string;
      operation?: string;
      code?: string | null;
    };
    assert.deepEqual(parsed, {
      scope: 'contexts_repository',
      operation: 'listWithMeta',
      code: '42P01',
    });
    assert.equal(logged[0]?.includes('secret'), false);
    assert.equal(logged[0]?.includes('user@example.com'), false);
  });
});

describe('contexts scope isolation', () => {
  it('hides chat-scoped uploads from default library listing and keeps them readable and scoped for dedup', async () => {
    const { repo } = createMockRepository();
    const bytes = new TextEncoder().encode('sku,qty\nKOP-01,9');

    const chatUpload = await uploadContextFile(
      {
        workspace_id: WORKSPACE_A,
        file_name: 'lampiran-chat.csv',
        mime_type: 'text/csv',
        file_size: bytes.byteLength,
        source_type: 'xlsx',
        scope: 'chat',
        bytes,
      },
      USER_ID,
      WORKSPACE_A,
      repo,
    );
    assert.equal(chatUpload.row.scope, 'chat');
    assert.equal(chatUpload.duplicateMatch, null);

    const libraryUpload = await uploadContextFile(
      {
        workspace_id: WORKSPACE_A,
        file_name: 'dokumen-library.csv',
        mime_type: 'text/csv',
        file_size: bytes.byteLength,
        source_type: 'xlsx',
        scope: 'library',
        bytes,
      },
      USER_ID,
      WORKSPACE_A,
      repo,
    );
    assert.equal(libraryUpload.row.scope, 'library');
    assert.equal(libraryUpload.duplicateMatch, null);

    const defaultList = await listContexts({}, USER_ID, WORKSPACE_A, repo);
    assert.deepEqual(
      defaultList.map((row) => row.file_name),
      ['dokumen-library.csv'],
    );

    const chatList = await listContexts({ scope: 'chat' }, USER_ID, WORKSPACE_A, repo);
    assert.deepEqual(
      chatList.map((row) => row.file_name),
      ['lampiran-chat.csv'],
    );

    const loadedChatFile = await findContextById(chatUpload.row.id, USER_ID, WORKSPACE_A, repo);
    assert.equal(loadedChatFile.file_name, 'lampiran-chat.csv');

    const download = await getContextDownloadUrl(chatUpload.row.id, USER_ID, WORKSPACE_A, repo);
    assert.equal(download.file_name, 'lampiran-chat.csv');

    const secondChatUpload = await uploadContextFile(
      {
        workspace_id: WORKSPACE_A,
        file_name: 'lampiran-chat-2.csv',
        mime_type: 'text/csv',
        file_size: bytes.byteLength,
        source_type: 'xlsx',
        scope: 'chat',
        bytes,
      },
      USER_ID,
      WORKSPACE_A,
      repo,
    );
    assert.equal(secondChatUpload.duplicateMatch?.id, chatUpload.row.id);

    await deleteContextFile(chatUpload.row.id, USER_ID, WORKSPACE_A, repo);
    const remainingChat = await listContexts({ scope: 'chat' }, USER_ID, WORKSPACE_A, repo);
    assert.deepEqual(
      remainingChat.map((row) => row.file_name),
      ['lampiran-chat-2.csv'],
    );
  });

  it('validates scope query and upload multipart field strictly', async () => {
    const testApp = new Hono();
    testApp.onError((err, c) => {
      if (err instanceof AppException) {
        return c.json({ message: err.message }, err.statusCode);
      }
      throw err;
    });
    testApp.get('/q', (c) => c.json(parseListContextsRequest(c)));
    testApp.post('/upload', async (c) => {
      const parsed = await parseUploadContextRequest(c);
      return c.json({ scope: parsed.scope });
    });

    const chatQueryRes = await testApp.request('/q?scope=chat');
    assert.equal(chatQueryRes.status, 200);
    assert.deepEqual(await chatQueryRes.json(), { scope: 'chat' });

    const invalidQueryRes = await testApp.request('/q?scope=private');
    assert.equal(invalidQueryRes.status, 400);

    const makeForm = (scope?: string): FormData => {
      const form = new FormData();
      form.append('file', new File(['sku,qty\nA,1'], 'test.csv', { type: 'text/csv' }));
      if (scope !== undefined) {
        form.append('scope', scope);
      }
      return form;
    };

    const defaultUploadRes = await testApp.request('/upload', {
      method: 'POST',
      body: makeForm(),
    });
    assert.equal(defaultUploadRes.status, 200);
    assert.deepEqual(await defaultUploadRes.json(), { scope: 'library' });

    const chatUploadRes = await testApp.request('/upload', {
      method: 'POST',
      body: makeForm('chat'),
    });
    assert.equal(chatUploadRes.status, 200);
    assert.deepEqual(await chatUploadRes.json(), { scope: 'chat' });

    const badUploadRes = await testApp.request('/upload', {
      method: 'POST',
      body: makeForm('invalid'),
    });
    assert.equal(badUploadRes.status, 400);
  });
});
