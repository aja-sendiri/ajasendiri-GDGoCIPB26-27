import { BellIcon } from 'lucide-react';
import { FeaturePlaceholder } from '@/components/custom/feature-placeholder';

const PLANNED_ITEMS = [
  'Pemberitahuan draf baru yang menunggu tinjauan manusia.',
  'Status eksekusi tugas pasca persetujuan dan peringatan duplikat.',
  'Riwayat notifikasi penting operasional harian.',
] as const;

export function NotificationsPage() {
  return (
    <FeaturePlaceholder
      title="Notifikasi"
      description="Pantau pembaruan persetujuan, hasil pemrosesan dokumen, dan peringatan sistem."
      icon={BellIcon}
      issueLabel="#16"
      moduleSummary="Pusat notifikasi waktu nyata akan diimplementasikan pada task #16."
      plannedItems={PLANNED_ITEMS}
    />
  );
}
