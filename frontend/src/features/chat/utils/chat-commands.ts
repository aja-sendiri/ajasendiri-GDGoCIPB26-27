import type { AgentMode } from '../types/schema';

export const CHAT_MAX_MESSAGE_LENGTH = 4000;
export const CHAT_AUTO_TITLE_MAX_LENGTH = 200;
export const CHAT_AUTO_TITLE_MAX_WORDS = 5;
export const CHAT_MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const CHAT_MAX_ATTACHMENTS = 5;
export const CHAT_ACCEPTED_FILE_TYPES =
  '.xlsx,.csv,.pdf,.zip,.txt,.md,.log,image/png,image/jpeg,image/webp,image/gif,image/bmp';

const ALLOWED_UPLOAD_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip',
  'application/x-zip-compressed',
  'text/csv',
  'text/plain',
  'text/markdown',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/bmp',
]);

const ALLOWED_UPLOAD_EXTENSIONS = /\.(xlsx|csv|pdf|zip|txt|md|log|png|jpe?g|webp|gif|bmp)$/i;

export interface AgentModeOption {
  readonly value: AgentMode;
  readonly label: string;
  readonly description: string;
}

export const AGENT_MODE_OPTIONS: readonly AgentModeOption[] = [
  {
    value: 'plan',
    label: 'Rencana',
    description: 'Hanya membaca data dan menyusun rencana tanpa membuat draf.',
  },
  {
    value: 'manual',
    label: 'Manual',
    description: 'Setiap draf aksi selalu menunggu persetujuan Anda.',
  },
  {
    value: 'auto',
    label: 'Otomatis',
    description: 'Menyetujui otomatis aksi yang sudah diizinkan di sesi atau workspace.',
  },
  {
    value: 'allow',
    label: 'Izinkan',
    description: 'Menyetujui otomatis draf non-duplikat tanpa konfirmasi ulang.',
  },
];

export function validateChatUploadFile(file: File): string | null {
  if (file.size === 0) {
    return `Berkas "${file.name}" kosong.`;
  }
  if (file.size > CHAT_MAX_UPLOAD_BYTES) {
    return `Ukuran "${file.name}" melebihi batas maksimal 15 MB.`;
  }
  const mime = file.type.toLowerCase();
  if (!ALLOWED_UPLOAD_MIMES.has(mime) && !ALLOWED_UPLOAD_EXTENSIONS.test(file.name)) {
    return `Format "${file.name}" tidak didukung. Gunakan Excel (.xlsx, .csv), PDF, gambar, ZIP, atau teks.`;
  }
  return null;
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return '';
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export function formatFriendlyFileType(
  fileName: string,
  mimeType: string | null | undefined,
): string {
  const lowerName = fileName.toLowerCase();
  const extMatch = /\.([a-z0-9]{1,8})$/.exec(lowerName);
  const ext = extMatch?.[1] ?? '';
  if (ext === 'xlsx' || ext === 'xls') return 'XLSX';
  if (ext === 'csv') return 'CSV';
  if (ext === 'pdf') return 'PDF';
  if (ext === 'docx' || ext === 'doc') return 'DOCX';
  if (ext === 'txt' || ext === 'md' || ext === 'log') return 'TXT';
  if (ext === 'zip') return 'ZIP';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext)) return 'IMG';

  const mime = (mimeType ?? '').toLowerCase();
  if (mime.includes('spreadsheet') || mime.includes('excel')) return 'XLSX';
  if (mime === 'text/csv') return 'CSV';
  if (mime === 'application/pdf') return 'PDF';
  if (mime.includes('wordprocessingml') || mime === 'application/msword') return 'DOCX';
  if (mime.startsWith('image/')) return 'IMG';
  if (mime.startsWith('text/')) return 'TXT';
  if (mime.includes('zip')) return 'ZIP';
  return 'FILE';
}
