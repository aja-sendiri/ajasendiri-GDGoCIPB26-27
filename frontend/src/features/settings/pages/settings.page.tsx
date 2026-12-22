import { SettingsIcon } from 'lucide-react';
import { FeaturePlaceholder } from '@/components/custom/feature-placeholder';

const PLANNED_ITEMS = [
  'Preferensi profil usaha dan ambang batas pengingat operasional.',
  'Pengaturan kanal notifikasi serta preferensi tampilan.',
  'Kontrol keamanan akun dan riwayat aktivitas dasar.',
] as const;

export function SettingsPage() {
  return (
    <FeaturePlaceholder
      title="Pengaturan"
      description="Atur preferensi ruang kerja, profil usaha, dan kanal pemberitahuan Artha."
      icon={SettingsIcon}
      moduleSummary="Halaman pengaturan lengkap akan segera tersedia."
      plannedItems={PLANNED_ITEMS}
    />
  );
}
