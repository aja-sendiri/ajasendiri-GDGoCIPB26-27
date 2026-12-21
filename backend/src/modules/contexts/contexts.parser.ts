import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { extractText } from 'unpdf';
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
const MAX_ZIP_ENTRIES = 100;

function parseCsvPreview(bytes: Uint8Array): Record<string, unknown> {
  const text = new TextDecoder('utf-8').decode(bytes);
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const rows = lines.slice(0, MAX_SAMPLE_ROWS + 1).map((line) =>
    line.split(',').map((cell) => cell.trim()),
  );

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
  const { totalPages, text } = await extractText(copy, { mergePages: true });
  const trimmed = text.trim();

  return {
    kind: 'pdf',
    total_pages: totalPages,
    char_count: trimmed.length,
    text_preview: trimmed.slice(0, MAX_TEXT_PREVIEW),
  };
}

async function parseZip(bytes: Uint8Array): Promise<Record<string, unknown>> {
  const zip = await JSZip.loadAsync(bytes);
  const allEntries = Object.values(zip.files);
  const files = allEntries
    .filter((entry) => !entry.dir)
    .slice(0, MAX_ZIP_ENTRIES)
    .map((entry) => ({
      name: entry.name,
      date: entry.date.toISOString(),
    }));

  return {
    kind: 'zip',
    total_entries: allEntries.filter((entry) => !entry.dir).length,
    entries: files,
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
