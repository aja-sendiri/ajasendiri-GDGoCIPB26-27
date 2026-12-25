export type FileTypeIconKind =
  | 'spreadsheet'
  | 'text'
  | 'image'
  | 'archive'
  | 'default';

export interface FileTypeIconInput {
  readonly fileName?: string | null | undefined;
  readonly mimeType?: string | null | undefined;
  readonly sourceType?: string | null | undefined;
}

const SPREADSHEET_EXTS = new Set(['xlsx', 'xls', 'csv']);
const TEXT_EXTS = new Set(['pdf', 'doc', 'docx', 'txt', 'md', 'log']);
const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp']);
const ARCHIVE_EXTS = new Set(['zip', 'rar', '7z', 'tar', 'gz']);

function extractExtension(fileName: string | null | undefined): string {
  if (typeof fileName !== 'string') {
    return '';
  }
  const trimmed = fileName.trim();
  const dotIndex = trimmed.lastIndexOf('.');
  if (dotIndex <= 0 || dotIndex === trimmed.length - 1) {
    return '';
  }
  return trimmed.slice(dotIndex + 1).toLowerCase();
}

function resolveByExtension(ext: string): FileTypeIconKind | null {
  if (SPREADSHEET_EXTS.has(ext)) {
    return 'spreadsheet';
  }
  if (TEXT_EXTS.has(ext)) {
    return 'text';
  }
  if (IMAGE_EXTS.has(ext)) {
    return 'image';
  }
  if (ARCHIVE_EXTS.has(ext)) {
    return 'archive';
  }
  return null;
}

function resolveByMimeType(mimeType: string | null | undefined): FileTypeIconKind | null {
  if (typeof mimeType !== 'string') {
    return null;
  }
  const normalized = mimeType.trim().toLowerCase();
  if (normalized === '') {
    return null;
  }
  if (
    normalized.includes('spreadsheetml') ||
    normalized.includes('ms-excel') ||
    normalized === 'text/csv' ||
    normalized === 'application/csv'
  ) {
    return 'spreadsheet';
  }
  if (normalized.startsWith('image/')) {
    return 'image';
  }
  if (
    normalized.includes('zip') ||
    normalized.includes('rar') ||
    normalized.includes('7z') ||
    normalized.includes('tar') ||
    normalized.includes('gzip')
  ) {
    return 'archive';
  }
  if (
    normalized === 'application/pdf' ||
    normalized.includes('wordprocessingml') ||
    normalized.includes('msword') ||
    normalized.startsWith('text/')
  ) {
    return 'text';
  }
  return null;
}

function resolveBySourceType(sourceType: string | null | undefined): FileTypeIconKind | null {
  if (typeof sourceType !== 'string') {
    return null;
  }
  const normalized = sourceType.trim().toLowerCase();
  if (normalized === 'xlsx') {
    return 'spreadsheet';
  }
  if (normalized === 'image') {
    return 'image';
  }
  if (normalized === 'zip') {
    return 'archive';
  }
  if (normalized === 'pdf' || normalized === 'chat_text') {
    return 'text';
  }
  return null;
}

export function resolveFileTypeIconKind(input: FileTypeIconInput): FileTypeIconKind {
  return (
    resolveByExtension(extractExtension(input.fileName)) ??
    resolveByMimeType(input.mimeType) ??
    resolveBySourceType(input.sourceType) ??
    'default'
  );
}
