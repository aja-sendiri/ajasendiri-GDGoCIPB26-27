import { FileUp, Image, MessageSquareText } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export function IngestPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Ingest AI (Nota & Chat)
          </h1>
          <p className="text-sm text-slate-600">
            Ubah nota foto/PDF atau chat supplier/pelanggan menjadi draf aksi
            terstruktur melalui Gemini AI.
          </p>
        </div>
        <Badge variant="secondary">Target Minggu 2</Badge>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Image className="h-4 w-4 text-emerald-600" />
              Upload Nota Foto / PDF
            </CardTitle>
            <CardDescription>
              File diunggah langsung ke bucket privat Supabase Storage (
              <code>receipts</code>) agar aman dari batas payload 4.5 MB Vercel,
              lalu dikirim ke <code>POST /api/ingest</code>.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Hasil ekstraksi akan dicek terhadap <code>content_hash</code> untuk
            mencegah nota ganda masuk dua kali.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageSquareText className="h-4 w-4 text-emerald-600" />
              Tempel Chat Pesanan / Supplier
            </CardTitle>
            <CardDescription>
              Tempel teks chat WhatsApp/Telegram untuk mengekstrak item, qty,
              nominal, dan membuat draf Invoice, PO, atau pesan follow-up.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center gap-2 text-xs text-slate-500">
            <FileUp className="h-4 w-4 shrink-0" />
            Semua hasil masuk ke Approval Queue terlebih dahulu.
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
