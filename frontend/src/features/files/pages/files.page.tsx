import { FolderIcon } from 'lucide-react';
import { FeaturePlaceholder } from '@/components/custom/feature-placeholder';

const PLANNED_ITEMS = [
  'Unggah nota PDF, foto transaksi, dan spreadsheet stok secara aman.',
  'Pemeriksaan hash berkas untuk membantu mendeteksi dokumen ganda.',
  'Daftar dokumen konteks yang dapat dirujuk saat berdiskusi di Chat AI.',
] as const;

export function FilesPage() {
  return (
    <FeaturePlaceholder
      title="Files"
      description="Kelola dokumen operasional, nota, dan spreadsheet sebagai konteks kerja AI."
      icon={FolderIcon}
      issueLabel="#15"
      moduleSummary="Modul unggah dan pengelolaan konteks berkas akan dihubungkan pada task #15."
      plannedItems={PLANNED_ITEMS}
    />
  );
}
