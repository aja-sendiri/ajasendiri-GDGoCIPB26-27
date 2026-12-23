import type { ChatComposerCommandOption } from '@/components/custom/chat-composer-primitive';

export const CHAT_MAX_MESSAGE_LENGTH = 4000;
export const CHAT_AUTO_TITLE_MAX_LENGTH = 200;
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

export const CHAT_SLASH_COMMANDS: readonly ChatComposerCommandOption[] = [
  {
    id: 'cek-stok',
    label: 'cek-stok',
    description: 'Lihat daftar produk dan stok yang menipis',
    template: 'Tolong cek daftar produk dan stok saat ini, soroti stok yang menipis.',
  },
  {
    id: 'catat-pembelian',
    label: 'catat-pembelian',
    description: 'Susun draf pencatatan pembelian dari pemasok',
    template: 'Buatkan draf pencatatan pembelian barang dari pemasok untuk ',
  },
  {
    id: 'catat-penjualan',
    label: 'catat-penjualan',
    description: 'Susun draf pencatatan penjualan pelanggan',
    template: 'Buatkan draf pencatatan penjualan untuk ',
  },
  {
    id: 'buat-po',
    label: 'buat-po',
    description: 'Susun draf pesanan pembelian ke pemasok',
    template: 'Buatkan draf purchase order (PO) ke pemasok untuk produk ',
  },
  {
    id: 'buat-invoice',
    label: 'buat-invoice',
    description: 'Susun draf faktur tagihan pelanggan',
    template: 'Buatkan draf invoice tagihan untuk pelanggan ',
  },
  {
    id: 'tindak-lanjut',
    label: 'tindak-lanjut',
    description: 'Susun draf pesan tindak lanjut pemasok atau pelanggan',
    template: 'Buatkan draf pesan tindak lanjut kepada ',
  },
];
