import type {
  DashboardActivity,
  DashboardDraftPreview,
  DashboardKpi,
  DashboardQuickAction,
} from '@/features/dashboard/types/dashboard';

const IDR_FORMATTER = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

export function formatIdrCurrency(amount: number): string {
  return IDR_FORMATTER.format(amount);
}

export const DEMO_KPI_ITEMS: readonly DashboardKpi[] = [
  {
    id: 'pending-approvals',
    label: 'Antrean Approval',
    value: '4',
    note: 'Menunggu tinjauan contoh',
    icon: 'check-square',
  },
  {
    id: 'processed-documents',
    label: 'Dokumen Diproses',
    value: '18',
    note: 'Nota dan CSV contoh',
    icon: 'file-text',
  },
  {
    id: 'completed-tasks',
    label: 'Tugas Selesai',
    value: '26',
    note: 'Ringkasan minggu contoh',
    icon: 'circle-check',
  },
  {
    id: 'estimated-time-saved',
    label: 'Estimasi Waktu Hemat',
    value: '6,5 jam',
    note: 'Simulasi alur kerja demo',
    icon: 'clock',
  },
];

export const DEMO_DRAFT_PREVIEWS: readonly DashboardDraftPreview[] = [
  {
    id: 'demo-draft-1',
    title: 'Catat Pembelian Bahan Baku',
    actionLabel: 'Pembelian',
    partyName: 'Pemasok Nusantara Contoh',
    amountIdr: 2450000,
    confidenceScore: 96,
    status: 'pending',
    createdLabel: '12 menit lalu',
  },
  {
    id: 'demo-draft-2',
    title: 'Draf pesanan pembelian stok kemasan',
    actionLabel: 'Pesanan Pembelian',
    partyName: 'Mitra Kemasan Demo',
    amountIdr: 1800000,
    confidenceScore: 92,
    status: 'pending',
    createdLabel: '40 menit lalu',
  },
  {
    id: 'demo-draft-3',
    title: 'Draf Faktur Pelanggan Demo',
    actionLabel: 'Faktur',
    partyName: 'Toko Maju Contoh',
    amountIdr: 3200000,
    confidenceScore: 89,
    status: 'approved',
    createdLabel: '2 jam lalu',
  },
  {
    id: 'demo-draft-4',
    title: 'Pesan Tindak Lanjut Jadwal Kirim',
    actionLabel: 'Tindak Lanjut',
    partyName: 'Gudang Barat Demo',
    amountIdr: null,
    confidenceScore: 94,
    status: 'completed',
    createdLabel: 'Kemarin',
  },
];

export const DEMO_RECENT_ACTIVITIES: readonly DashboardActivity[] = [
  {
    id: 'demo-activity-1',
    title: 'Ekstraksi nota pembelian selesai',
    description: 'Berkas nota-bahan-demo.pdf dipetakan menjadi draf transaksi contoh.',
    category: 'Files',
    timeLabel: '10 menit lalu',
    icon: 'file-text',
  },
  {
    id: 'demo-activity-2',
    title: 'Peringatan potensi duplikat terdeteksi',
    description: 'Draf pesanan pembelian serupa ditandai sebelum disetujui manusia.',
    category: 'Approval',
    timeLabel: '35 menit lalu',
    icon: 'triangle-alert',
  },
  {
    id: 'demo-activity-3',
    title: 'Ringkasan percakapan pesanan dipetakan',
    description: 'Instruksi pemesanan demo diubah menjadi daftar item terstruktur.',
    category: 'Chat AI',
    timeLabel: '1 jam lalu',
    icon: 'message-square',
  },
  {
    id: 'demo-activity-4',
    title: 'Rekap lembar kerja stok terindeks',
    description: 'Berkas stok-mingguan-contoh.csv siap dipakai sebagai konteks.',
    category: 'Files',
    timeLabel: '3 jam lalu',
    icon: 'folder',
  },
];

export const DASHBOARD_QUICK_ACTIONS: readonly DashboardQuickAction[] = [
  {
    id: 'quick-chat',
    label: 'Buka Chat AI',
    description: 'Buat instruksi atau ringkas percakapan operasional menjadi draf.',
    path: '/chat',
    icon: 'message-square',
    primary: true,
  },
  {
    id: 'quick-files',
    label: 'Kelola Files',
    description: 'Tinjau ruang nota PDF, foto, dan lembar kerja konteks.',
    path: '/files',
    icon: 'folder',
  },
  {
    id: 'quick-approvals',
    label: 'Tinjau Approval',
    description: 'Periksa usulan aksi aktif yang menunggu keputusan manusia.',
    path: '/approvals',
    icon: 'check-square',
  },
];
