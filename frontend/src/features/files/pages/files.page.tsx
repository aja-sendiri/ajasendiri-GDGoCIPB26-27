import { FolderIcon } from 'lucide-react';
import { FeaturePlaceholder } from '@/components/custom/feature-placeholder';

const PLANNED_ITEMS = [
  'Unggah nota PDF, foto transaksi, dan lembar kerja stok secara aman.',
  'Pemeriksaan sidik jari berkas untuk membantu mendeteksi dokumen ganda.',
  'Daftar dokumen konteks yang dapat dirujuk saat berdiskusi di Chat AI.',
] as const;

export function FilesPage() {
  return (
    <FeaturePlaceholder
      title="Files"
      description="Kelola dokumen operasional, nota, dan lembar kerja sebagai konteks kerja AI."
      icon={FolderIcon}
      moduleSummary="Modul unggah dan pengelolaan konteks berkas akan segera tersedia."
      plannedItems={PLANNED_ITEMS}
    />
  );
}
