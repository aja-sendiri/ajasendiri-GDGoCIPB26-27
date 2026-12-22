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
      moduleSummary="Antarmuka percakapan AI yang terhubung ke sistem belakang dan antrean tinjauan manusia akan segera tersedia."
      plannedItems={PLANNED_ITEMS}
    />
  );
}
