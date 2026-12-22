import { MessageSquareIcon } from 'lucide-react';
import { FeaturePlaceholder } from '@/components/custom/feature-placeholder';

const PLANNED_ITEMS = [
  'Percakapan dengan asisten AI operasional berbasis konteks dokumen bisnis.',
  'Pemecahan instruksi bertahap menjadi usulan aksi terstruktur.',
  'Pengiriman draf otomatis ke antrean Approval sebelum dieksekusi.',
] as const;

export function ChatPage() {
  return (
    <FeaturePlaceholder
      title="Chat AI"
      description="Ruang percakapan asisten operasional untuk analisis dan pembuatan draf aksi."
      icon={MessageSquareIcon}
      issueLabel="#13"
      moduleSummary="Antarmuka chat AI terintegrasi backend dan antrean Human-in-the-Loop akan ditambahkan pada task #13."
      plannedItems={PLANNED_ITEMS}
    />
  );
}
