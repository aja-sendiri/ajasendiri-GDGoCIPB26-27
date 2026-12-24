import type {
  ChatMessageResource,
  ContextCreateResource,
  ConversationResource,
} from '@/features/chat/types/schema';

export interface MockChatSeedEntry {
  readonly conversation: ConversationResource;
  readonly messages: readonly ChatMessageResource[];
}

const NOW = Date.now();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

function isoAgo(ms: number): string {
  return new Date(NOW - ms).toISOString();
}

export const MOCK_CONVERSATION_SEEDS: readonly MockChatSeedEntry[] = [
  {
    conversation: {
      id: '11111111-1111-4111-8111-111111111101',
      title: 'Evaluasi stok & draf PO',
      status: 'active',
      created_at: isoAgo(55 * MIN),
      updated_at: isoAgo(5 * MIN),
    },
    messages: [
      {
        id: '22222222-2222-4222-8222-111111111101',
        conversation_id: '11111111-1111-4111-8111-111111111101',
        role: 'user',
        content: 'Tolong cek produk yang stoknya menipis di toko minggu ini.',
        parts: [{ type: 'text', text: 'Tolong cek produk yang stoknya menipis di toko minggu ini.' }],
        created_at: isoAgo(55 * MIN),
      },
      {
        id: '22222222-2222-4222-8222-111111111102',
        conversation_id: '11111111-1111-4111-8111-111111111101',
        role: 'assistant',
        content:
          'Ada 3 produk dengan stok di bawah batas minimum:\n\n- **Biji Kopi Robusta (KR-01)**: sisa `4 kg` (minimum `15 kg`)\n- **Gula Aren Cair (GA-03)**: sisa `6 liter` (minimum `20 liter`)\n- **Gelas Cup 14oz (GC-14)**: sisa `120 pcs` (minimum `500 pcs`)\n\nPerlu saya siapkan draf pesanan pembelian ke pemasok utama?',
        parts: [],
        created_at: isoAgo(54 * MIN),
      },
      {
        id: '22222222-2222-4222-8222-111111111103',
        conversation_id: '11111111-1111-4111-8111-111111111101',
        role: 'user',
        content: 'Cek pemasok paling murah untuk Biji Kopi Robusta dan Gula Aren Cair.',
        parts: [{ type: 'text', text: 'Cek pemasok paling murah untuk Biji Kopi Robusta dan Gula Aren Cair.' }],
        created_at: isoAgo(42 * MIN),
      },
      {
        id: '22222222-2222-4222-8222-111111111104',
        conversation_id: '11111111-1111-4111-8111-111111111101',
        role: 'assistant',
        content:
          'Berdasarkan riwayat pembelian terakhir:\n\n1. **Koperasi Tani Mandiri**: Biji Kopi Robusta `Rp82.000/kg` (tempo 7 hari)\n2. **CV Sari Manis Jaya**: Gula Aren Cair `Rp28.500/liter` (minimal order 20 liter)',
        parts: [],
        created_at: isoAgo(41 * MIN),
      },
      {
        id: '22222222-2222-4222-8222-111111111105',
        conversation_id: '11111111-1111-4111-8111-111111111101',
        role: 'user',
        content: 'Buatkan draf PO untuk 20 kg Kopi Robusta ke Koperasi Tani Mandiri.',
        parts: [{ type: 'text', text: 'Buatkan draf PO untuk 20 kg Kopi Robusta ke Koperasi Tani Mandiri.' }],
        created_at: isoAgo(28 * MIN),
      },
      {
        id: '22222222-2222-4222-8222-111111111106',
        conversation_id: '11111111-1111-4111-8111-111111111101',
        role: 'assistant',
        content:
          'Draf pesanan pembelian untuk **Koperasi Tani Mandiri** sudah disiapkan:\n\n- Produk: Biji Kopi Robusta (`20 kg` x `Rp82.000`)\n- Estimasi total: **Rp1.640.000**\n\nSilakan tinjau dan setujui di halaman Persetujuan sebelum dikirim.',
        parts: [],
        created_at: isoAgo(27 * MIN),
      },
      {
        id: '22222222-2222-4222-8222-111111111107',
        conversation_id: '11111111-1111-4111-8111-111111111101',
        role: 'user',
        content: 'Tambahkan juga draf PO 25 liter Gula Aren Cair ke CV Sari Manis Jaya.',
        parts: [{ type: 'text', text: 'Tambahkan juga draf PO 25 liter Gula Aren Cair ke CV Sari Manis Jaya.' }],
        created_at: isoAgo(16 * MIN),
      },
      {
        id: '22222222-2222-4222-8222-111111111108',
        conversation_id: '11111111-1111-4111-8111-111111111101',
        role: 'assistant',
        content:
          'Siap, draf PO kedua untuk **CV Sari Manis Jaya** (`25 liter` Gula Aren Cair, total **Rp712.500**) sudah masuk daftar tunggu persetujuan.',
        parts: [],
        created_at: isoAgo(15 * MIN),
      },
      {
        id: '22222222-2222-4222-8222-111111111109',
        conversation_id: '11111111-1111-4111-8111-111111111101',
        role: 'user',
        content: 'Berapa total estimasi belanja stok minggu ini jika keduanya disetujui?',
        parts: [{ type: 'text', text: 'Berapa total estimasi belanja stok minggu ini jika keduanya disetujui?' }],
        created_at: isoAgo(6 * MIN),
      },
      {
        id: '22222222-2222-4222-8222-111111111110',
        conversation_id: '11111111-1111-4111-8111-111111111101',
        role: 'assistant',
        content:
          'Total gabungan kedua draf PO adalah **Rp2.352.500** (`Rp1.640.000` Kopi Robusta + `Rp712.500` Gula Aren Cair). Stok aman untuk proyeksi penjualan 14 hari ke depan.',
        parts: [],
        created_at: isoAgo(5 * MIN),
      },
    ],
  },
  {
    conversation: {
      id: '11111111-1111-4111-8111-111111111102',
      title: 'Tagihan Toko Maju Bersama',
      status: 'active',
      created_at: isoAgo(1 * DAY + 3 * HOUR),
      updated_at: isoAgo(1 * DAY + 2 * HOUR),
    },
    messages: [
      {
        id: '22222222-2222-4222-8222-111111111201',
        conversation_id: '11111111-1111-4111-8111-111111111102',
        role: 'user',
        content: 'Cek tagihan jatuh tempo untuk Toko Maju Bersama.',
        parts: [{ type: 'text', text: 'Cek tagihan jatuh tempo untuk Toko Maju Bersama.' }],
        created_at: isoAgo(1 * DAY + 3 * HOUR),
      },
      {
        id: '22222222-2222-4222-8222-111111111202',
        conversation_id: '11111111-1111-4111-8111-111111111102',
        role: 'assistant',
        content:
          'Ada 1 faktur aktif atas nama **Toko Maju Bersama** senilai **Rp1.450.000** yang jatuh tempo dalam 2 hari. Mau disiapkan draf pesan pengingat?',
        parts: [],
        created_at: isoAgo(1 * DAY + 2 * HOUR + 58 * MIN),
      },
      {
        id: '22222222-2222-4222-8222-111111111203',
        conversation_id: '11111111-1111-4111-8111-111111111102',
        role: 'user',
        content: 'Ya, siapkan draf tindak lanjut via email dengan nada sopan.',
        parts: [{ type: 'text', text: 'Ya, siapkan draf tindak lanjut via email dengan nada sopan.' }],
        created_at: isoAgo(1 * DAY + 2 * HOUR + 10 * MIN),
      },
      {
        id: '22222222-2222-4222-8222-111111111204',
        conversation_id: '11111111-1111-4111-8111-111111111102',
        role: 'assistant',
        content:
          'Draf email pengingat tagihan untuk **Toko Maju Bersama** sudah dibuat. Anda dapat memeriksa isi pesan dan menyetujui pengirimannya di halaman Persetujuan.',
        parts: [],
        created_at: isoAgo(1 * DAY + 2 * HOUR),
      },
    ],
  },
  {
    conversation: {
      id: '11111111-1111-4111-8111-111111111103',
      title: 'Ringkasan penjualan akhir pekan',
      status: 'active',
      created_at: isoAgo(3 * DAY),
      updated_at: isoAgo(3 * DAY),
    },
    messages: [
      {
        id: '22222222-2222-4222-8222-111111111301',
        conversation_id: '11111111-1111-4111-8111-111111111103',
        role: 'user',
        content: 'Bagaimana performa produk terlaris akhir pekan kemarin?',
        parts: [{ type: 'text', text: 'Bagaimana performa produk terlaris akhir pekan kemarin?' }],
        created_at: isoAgo(3 * DAY),
      },
      {
        id: '22222222-2222-4222-8222-111111111302',
        conversation_id: '11111111-1111-4111-8111-111111111103',
        role: 'assistant',
        content:
          'Penjualan tertinggi akhir pekan kemarin:\n\n1. **Es Kopi Susu Aren**: `148 cup`\n2. **Kopi Tubruk Robusta**: `64 cup`\n3. **Roti Bakar Keju**: `52 porsi`',
        parts: [],
        created_at: isoAgo(3 * DAY - MIN),
      },
    ],
  },
];

export function buildMockAssistantReply(userText: string): string {
  const normalized = userText.toLowerCase();
  if (normalized.includes('stok') || normalized.includes('produk')) {
    return 'Data stok sementara siap ditinjau:\n\n- **Biji Kopi Robusta**: `4 kg` (perlu pesan ulang)\n- **Susu Segar UHT**: `18 liter` (aman)\n- **Gula Aren Cair**: `6 liter` (menipis)\n\nPerlu saya buatkan draf pesanan ke pemasok?';
  }
  if (normalized.includes('po') || normalized.includes('beli') || normalized.includes('pesan')) {
    return 'Draf pesanan pembelian sudah disiapkan dalam mode simulasi lokal. Silakan tinjau detail item dan jumlah sebelum menyetujui.';
  }
  if (normalized.includes('invoice') || normalized.includes('tagihan')) {
    return 'Draf tagihan pelanggan sudah dirangkum. Pastikan nominal dan tanggal jatuh tempo sesuai sebelum dikirim.';
  }
  return `Permintaan Anda ("${userText}") sudah dicatat dalam mode simulasi lokal tanpa koneksi backend. Tanyakan tentang stok, PO, tagihan, atau tindak lanjut untuk mencoba alur percakapan.`;
}

export function createMockUploadResult(
  file: File,
  workspaceId: string | null,
): ContextCreateResource {
  const now = new Date().toISOString();
  const lower = file.name.toLowerCase();
  const sourceType = lower.endsWith('.pdf')
    ? 'pdf'
    : lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv')
      ? 'xlsx'
      : 'image';

  return {
    item: {
      id: `mock-file-${Date.now()}`,
      workspace_id: workspaceId,
      file_name: file.name,
      source_type: sourceType,
      storage_path: null,
      mime_type: file.type || null,
      file_size: file.size,
      content_hash: 'mock-local-hash',
      ai_status: 'completed',
      error_message: null,
      created_at: now,
      updated_at: now,
    },
    is_duplicate: false,
    duplicate_warning: null,
    duplicate_of_id: null,
  };
}
