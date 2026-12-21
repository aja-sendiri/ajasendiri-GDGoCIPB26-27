import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import type {
  ContextAuditLogInputDto,
  ContextFileRowDto,
  ContextsRepository,
  CreateContextRecordInput,
  ListContextsQueryDto,
} from './contexts.dto.js';
import { parseContextLocally } from './contexts.parser.js';
import { toContextCreateResource } from './contexts.resource.js';
import {
  computeSha256Hex,
  deleteContextFile,
  registerContextFile,
  uploadContextFile,
} from './contexts.service.js';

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
    async list(query: ListContextsQueryDto, userId: string | null) {
      return rows.filter((row) => {
        if (userId !== null && row.user_id !== userId) return false;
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
    async findById(id: string, userId: string | null) {
      return (
        rows.find((row) => row.id === id && (userId === null || row.user_id === userId)) ??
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
    async findDefaultUserId() {
      return '00000000-0000-4000-8000-000000000001';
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
    async deleteById(id: string, userId: string | null) {
      const idx = rows.findIndex(
        (row) => row.id === id && (userId === null || row.user_id === userId),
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
      null,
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
      null,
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
        storage_path: 'user-1/default/chat-wa.txt',
        mime_type: 'text/plain',
        file_size: 24,
        content_hash: 'a'.repeat(64),
        raw_text: 'Pesan kopi arabika 10 kg',
      },
      null,
      repo,
    );

    assert.equal(created.row.ai_status, 'completed');
    assert.equal(rows.length, 1);

    await deleteContextFile(created.row.id, null, repo);
    assert.equal(rows.length, 0);
    assert.deepEqual(removedPaths, ['user-1/default/chat-wa.txt']);
  });
});
