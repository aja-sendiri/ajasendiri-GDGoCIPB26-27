import assert from 'node:assert/strict';
import { describe, it } from 'bun:test';
import { app } from '../../src/app.js';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import type {
  ContextAuditLogInputDto,
  ContextFileRowDto,
  ContextsRepository,
  CreateContextRecordInput,
  ListContextsQueryDto,
} from '../../src/modules/contexts/contexts.dto.js';
import {
  assertFileSignature,
  parseContextLocally,
} from '../../src/modules/contexts/contexts.parser.js';
import {
  inferSourceType,
  resolveStoredMimeType,
} from '../../src/modules/contexts/contexts.request.js';
import { toContextCreateResource } from '../../src/modules/contexts/contexts.resource.js';
import {
  computeSha256Hex,
  deleteContextFile,
  isOwnedStoragePath,
  registerContextFile,
  uploadContextFile,
} from '../../src/modules/contexts/contexts.service.js';

const USER_ID = '00000000-0000-4000-8000-000000000001';

function createMockRepository(initialRows: ContextFileRowDto[] = []): {
  repo: ContextsRepository;
  rows: ContextFileRowDto[];
  uploadedPaths: string[];
  removedPaths: string[];
  auditEvents: ContextAuditLogInputDto[];
} {
  const rows = [...initialRows];
  const uploadedPaths: string[] = [];
  const removedPaths: string[] = [];
  const auditEvents: ContextAuditLogInputDto[] = [];

  const repo: ContextsRepository = {
    async list(query: ListContextsQueryDto, userId: string) {
      return rows.filter((row) => {
        if (row.user_id !== userId) return false;
        if (query.workspace_id !== undefined && row.workspace_id !== query.workspace_id) {
          return false;
        }
        if (query.source_type !== undefined && row.source_type !== query.source_type) {
          return false;
        }
        if (query.ai_status !== undefined && row.ai_status !== query.ai_status) {
          return false;
        }
        return true;
      });
    },
    async findById(id: string, userId: string) {
      return (
        rows.find((row) => row.id === id && row.user_id === userId) ??
        null
      );
    },
    async findDuplicateByHash(contentHash: string, userId: string, workspaceId: string | null) {
      return (
        rows.find(
          (row) =>
            row.user_id === userId &&
            row.content_hash === contentHash &&
            (workspaceId === null || row.workspace_id === workspaceId),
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
    async deleteById(id: string, userId: string) {
      const idx = rows.findIndex(
        (row) => row.id === id && row.user_id === userId,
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
    async recordAuditLog(entry: ContextAuditLogInputDto) {
      auditEvents.push(entry);
    },
  };

  return { repo, rows, uploadedPaths, removedPaths, auditEvents };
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

  it('flags duplicate uploads with warning without blocking', async () => {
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
      repo,
    );
    assert.equal(first.duplicateMatch, null);
    assert.equal(toContextCreateResource(first.row, first.duplicateMatch).is_duplicate, false);

    const second = await uploadContextFile(
      {
        workspace_id: null,
        file_name: 'stok-copy.csv',
        mime_type: 'text/csv',
        file_size: bytes.byteLength,
        source_type: 'xlsx',
        bytes,
      },
      USER_ID,
      repo,
    );
    const resource = toContextCreateResource(second.row, second.duplicateMatch);
    assert.equal(resource.is_duplicate, true);
    assert.equal(resource.duplicate_of_id, first.row.id);
    assert.ok(resource.duplicate_warning?.includes('stok.csv'));
    assert.equal(uploadedPaths.length, 2);
    assert.equal(auditEvents.length, 2);
  });

  it('registers chat_text and removes storage file on delete', async () => {
    const { repo, rows, removedPaths } = createMockRepository();
    const created = await registerContextFile(
      {
        workspace_id: null,
        file_name: 'chat-wa.txt',
        source_type: 'chat_text',
        storage_path: `${USER_ID}/default/chat-wa.txt`,
        mime_type: 'text/plain',
        file_size: 24,
        content_hash: 'a'.repeat(64),
        raw_text: 'Pesan kopi arabika 10 kg',
      },
      USER_ID,
      repo,
    );

    assert.equal(created.row.ai_status, 'completed');
    assert.equal(rows.length, 1);

    await deleteContextFile(created.row.id, USER_ID, repo);
    assert.equal(rows.length, 0);
    assert.deepEqual(removedPaths, [`${USER_ID}/default/chat-wa.txt`]);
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

  it('refuses to register a storage_path outside the user folder', async () => {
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
        repo,
      ),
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
        repo,
      ),
    );
    assert.equal(uploadedPaths.length, 1);
    assert.deepEqual(removedPaths, uploadedPaths);
  });
});

describe('contexts storage path and image guards', () => {
  it('accepts only clean paths inside the owner folder', () => {
    assert.equal(isOwnedStoragePath(`${USER_ID}/default/nota.pdf`, USER_ID), true);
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
      assert.equal(isOwnedStoragePath(path, USER_ID), false, path);
    }
  });

  it('does not touch storage when deleting a row with an unsafe path', async () => {
    const { repo, rows, removedPaths } = createMockRepository();
    const created = await repo.create({
      user_id: USER_ID,
      workspace_id: null,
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
    await deleteContextFile(created.id, USER_ID, repo);
    assert.equal(rows.length, 0);
    assert.deepEqual(removedPaths, []);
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
