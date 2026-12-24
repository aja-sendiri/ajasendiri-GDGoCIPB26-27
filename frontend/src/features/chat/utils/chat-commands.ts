export const CHAT_MAX_MESSAGE_LENGTH = 4000;
export const CHAT_AUTO_TITLE_MAX_LENGTH = 200;
export const CHAT_AUTO_TITLE_MAX_WORDS = 5;
export const CHAT_MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const CHAT_ACCEPTED_FILE_TYPES =
  '.xlsx,.xls,.csv,.pdf,image/png,image/jpeg,image/webp,image/gif,image/bmp';

const ALLOWED_UPLOAD_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/bmp',
]);

const ALLOWED_UPLOAD_EXTENSIONS = /\.(xlsx|xls|csv|pdf|png|jpe?g|webp|gif|bmp)$/i;

export function validateChatUploadFile(file: File): string | null {
  if (file.size === 0) {
    return `Berkas "${file.name}" kosong.`;
  }
  if (file.size > CHAT_MAX_UPLOAD_BYTES) {
    return `Ukuran "${file.name}" melebihi batas maksimal 15 MB.`;
  }
  const mime = file.type.toLowerCase();
  if (!ALLOWED_UPLOAD_MIMES.has(mime) && !ALLOWED_UPLOAD_EXTENSIONS.test(file.name)) {
    return `Format "${file.name}" tidak didukung. Pilih Excel, PDF, atau gambar.`;
  }
  return null;
}
