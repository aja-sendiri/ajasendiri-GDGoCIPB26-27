import type { ChatComposerCommandOption } from '@/components/custom/chat-composer-primitive';

export interface ChatWelcomeSuggestion {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly prompt: string;
}

export const CHAT_MAX_MESSAGE_LENGTH = 4000;
export const CHAT_AUTO_TITLE_MAX_LENGTH = 60;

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

export const CHAT_WELCOME_SUGGESTIONS: readonly ChatWelcomeSuggestion[] = [
  {
    id: 'cek-stok-rendah',
    title: 'Periksa stok menipis',
    description: 'Tampilkan produk yang perlu segera dipesan ulang',
    prompt: 'Tolong cek semua produk yang stoknya menipis dan urutkan dari yang paling mendesak.',
  },
  {
    id: 'ringkasan-kontak',
    title: 'Lihat daftar kontak',
    description: 'Cari pemasok atau pelanggan aktif di workspace',
    prompt: 'Tampilkan ringkasan daftar pemasok dan pelanggan yang tercatat di workspace ini.',
  },
  {
    id: 'riwayat-persetujuan',
    title: 'Tinjau riwayat persetujuan',
    description: 'Periksa draf aksi yang menunggu atau baru selesai',
    prompt: 'Tampilkan ringkasan riwayat draf persetujuan terbaru dan statusnya.',
  },
  {
    id: 'draf-po',
    title: 'Susun draf pesanan pembelian',
    description: 'Minta asisten menyiapkan draf PO untuk ditinjau',
    prompt: 'Bantu siapkan draf purchase order untuk produk dengan stok terendah agar saya tinjau di Persetujuan.',
  },
];
