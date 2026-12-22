import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { extractText, getDocumentProxy } from 'unpdf';
import { AppException } from '../../exceptions/app-exception.js';
import type { ContextAiStatus, ContextSourceType } from './contexts.dto.js';

export interface ParseContextInput {
  readonly sourceType: ContextSourceType;
  readonly fileName: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
}

export interface ParseContextResult {
  readonly aiStatus: ContextAiStatus;
  readonly extractedJson: Record<string, unknown> | null;
  readonly confidence: number | null;
  readonly errorMessage: string | null;
}

const MAX_SAMPLE_ROWS = 20;
const MAX_TEXT_PREVIEW = 4000;
const MAX_ZIP_LISTED_ENTRIES = 100;
const MAX_ZIP_ENTRIES = 1000;
const MAX_ZIP_UNCOMPRESSED_BYTES = 200 * 1024 * 1024; // anti zip-bomb (xlsx juga zip)
const MAX_PDF_PAGES = 200;

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  return signature.every((byte, index) => bytes[index] === byte);
}

const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04]; // "PK\x03\x04"
const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

/**
 * Tolak berkas yang isinya tidak cocok dengan ekstensinya (mis. .exe diganti nama jadi .pdf)
 * sebelum disimpan ke Storage.
 */
export function assertFileSignature(
  sourceType: ContextSourceType,
  fileName: string,
  bytes: Uint8Array,
): void {
  const isCsv = fileName.toLowerCase().endsWith('.csv');
  let ok = true;

  if (sourceType === 'pdf') ok = startsWith(bytes, PDF_SIGNATURE);
  else if (sourceType === 'zip' || (sourceType === 'xlsx' && !isCsv)) {
    ok = startsWith(bytes, ZIP_SIGNATURE);
  } else if (sourceType === 'chat_text' || isCsv) {
    ok = !bytes.subarray(0, 8192).includes(0); // teks tidak boleh mengandung byte NUL
  }

  if (!ok) {
    throw new AppException(400, 'Isi berkas tidak sesuai dengan formatnya. Pastikan berkas tidak rusak.');
  }
}

async function loadSafeZip(bytes: Uint8Array): Promise<JSZip> {
  const zip = await JSZip.loadAsync(bytes);
  const entries = Object.values(zip.files).filter((entry) => !entry.dir);
  if (entries.length > MAX_ZIP_ENTRIES) {
    throw new Error(`Arsip berisi lebih dari ${MAX_ZIP_ENTRIES} berkas`);
  }

  // shortcut: _data is JSZip's private field (documented in its .d.ts); swap if JSZip changes it.
  const totalUncompressed = entries.reduce((sum, entry) => {
    const data = (entry as unknown as { _data?: { uncompressedSize?: number } })._data;
    return sum + (data?.uncompressedSize ?? 0);
  }, 0);
  if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
    throw new Error('Isi arsip terlalu besar setelah diekstrak');
  }

  return zip;
}

/** Pecah satu baris CSV, menghormati tanda kutip ("a, b" tetap satu sel). */
function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (char === '"') inQuotes = false;
      else current += char;
    } else if (char === '"') inQuotes = true;
    else if (char === ',') {
      cells.push(current.trim());
      current = '';
    } else current += char;
  }
  cells.push(current.trim());
  return cells;
}

function parseCsvPreview(bytes: Uint8Array): Record<string, unknown> {
  const text = new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '');
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const rows = lines.slice(0, MAX_SAMPLE_ROWS + 1).map(splitCsvLine);

  const headers = rows[0] ?? [];
  const sampleRows = rows.slice(1);

  return {
    kind: 'csv',
    total_lines: lines.length,
    headers,
    sample_rows: sampleRows,
  };
}

async function parseSpreadsheet(
  bytes: Uint8Array,
  fileName: string,
): Promise<Record<string, unknown>> {
  if (fileName.toLowerCase().endsWith('.csv')) {
    return parseCsvPreview(bytes);
  }

  await loadSafeZip(bytes); // cek zip-bomb sebelum ExcelJS mengekstrak semuanya
  const workbook = new ExcelJS.Workbook();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  await workbook.xlsx.load(copy.buffer);

  const sheets = workbook.worksheets.map((sheet) => {
    const sampleRows: unknown[][] = [];
    const limit = Math.min(sheet.rowCount, MAX_SAMPLE_ROWS + 1);

    for (let rowIndex = 1; rowIndex <= limit; rowIndex += 1) {
      const row = sheet.getRow(rowIndex);
      const values = Array.isArray(row.values) ? row.values.slice(1) : [];
      sampleRows.push(values);
    }

    return {
      name: sheet.name,
      row_count: sheet.rowCount,
      column_count: sheet.columnCount,
      sample_rows: sampleRows,
    };
  });

  return {
    kind: 'xlsx',
    sheet_count: sheets.length,
    sheets,
  };
}

async function parsePdf(bytes: Uint8Array): Promise<Record<string, unknown>> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const pdf = await getDocumentProxy(copy);
  if (pdf.numPages > MAX_PDF_PAGES) {
    throw new Error(`PDF lebih dari ${MAX_PDF_PAGES} halaman`);
  }
  const { totalPages, text } = await extractText(pdf, { mergePages: true });
  const trimmed = text.trim();

  return {
    kind: 'pdf',
    total_pages: totalPages,
    char_count: trimmed.length,
    text_preview: trimmed.slice(0, MAX_TEXT_PREVIEW),
  };
}

async function parseZip(bytes: Uint8Array): Promise<Record<string, unknown>> {
  const zip = await loadSafeZip(bytes);
  // JSZip sudah menormalkan nama "../x" saat load, jadi aman ditampilkan.
  const fileEntries = Object.values(zip.files).filter((entry) => !entry.dir);

  return {
    kind: 'zip',
    total_entries: fileEntries.length,
    entries: fileEntries.slice(0, MAX_ZIP_LISTED_ENTRIES).map((entry) => ({
      name: entry.name,
      date: entry.date.toISOString(),
    })),
  };
}

function parseChatText(bytes: Uint8Array): Record<string, unknown> {
  const text = new TextDecoder('utf-8').decode(bytes).trim();
  return {
    kind: 'chat_text',
    char_count: text.length,
    text_preview: text.slice(0, MAX_TEXT_PREVIEW),
  };
}

export async function parseContextLocally(
  input: ParseContextInput,
): Promise<ParseContextResult> {
  if (input.sourceType === 'image') {
    return {
      aiStatus: 'pending',
      extractedJson: {
        kind: 'image',
        mime_type: input.mimeType,
        note: 'Menunggu ekstraksi AI vision / OCR.',
      },
      confidence: null,
      errorMessage: null,
    };
  }

  try {
    let extractedJson: Record<string, unknown>;

    switch (input.sourceType) {
      case 'xlsx':
        extractedJson = await parseSpreadsheet(input.bytes, input.fileName);
        break;
      case 'pdf':
        extractedJson = await parsePdf(input.bytes);
        break;
      case 'zip':
        extractedJson = await parseZip(input.bytes);
        break;
      case 'chat_text':
        extractedJson = parseChatText(input.bytes);
        break;
    }

    return {
      aiStatus: 'completed',
      extractedJson,
      confidence: 100,
      errorMessage: null,
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Gagal membaca isi berkas';
    return {
      aiStatus: 'failed',
      extractedJson: null,
      confidence: null,
      errorMessage: message,
    };
  }
}
