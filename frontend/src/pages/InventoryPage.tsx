import { FileSpreadsheet, Package, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export function InventoryPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Stok & Kontak UMKM
          </h1>
          <p className="text-sm text-slate-600">
            Kelola master produk, stok minimum, impor spreadsheet CSV, serta
            daftar supplier dan pelanggan.
          </p>
        </div>
        <Badge variant="secondary">Target Minggu 2</Badge>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-4 w-4 text-emerald-600" />
              Master Stok
            </CardTitle>
            <CardDescription>
              Tabel <code>products</code> & buku besar mutasi{' '}
              <code>stock_movements</code> sudah siap di skema Supabase.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Mendukung peringatan stok menipis berdasarkan{' '}
            <code>min_stock_threshold</code>.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              Impor CSV Spreadsheet
            </CardTitle>
            <CardDescription>
              Migrasi cepat data stok & pesanan UMKM yang sebelumnya tersebar di
              file Excel/Google Sheets.
            </CardDescription>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-600" />
              Supplier & Pelanggan
            </CardTitle>
            <CardDescription>
              Tabel <code>contacts</code> untuk menautkan draf PO, Invoice, dan
              follow-up ke pihak terkait.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </div>
  );
}
