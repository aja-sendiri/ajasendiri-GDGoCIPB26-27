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
      issueLabel="#17"
      moduleSummary="Halaman pengaturan lengkap akan ditambahkan pada task #17."
      plannedItems={PLANNED_ITEMS}
    />
  );
}
