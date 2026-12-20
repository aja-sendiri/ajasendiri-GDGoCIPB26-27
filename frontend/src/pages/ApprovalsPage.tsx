import { useQuery } from '@tanstack/react-query';
import { CheckSquare, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useAuth } from '@/context/auth-context';
import { apiFetch } from '@/lib/api';

interface ActionDraft {
  id: string;
  action_type: string;
  title: string;
  summary: string | null;
  total_amount: number | null;
  status: 'pending_review' | 'approved' | 'rejected' | 'executed' | 'failed';
  duplicate_warning: string | null;
  created_at: string;
}

export function ApprovalsPage() {
  const { user } = useAuth();

  const approvalsQuery = useQuery({
    queryKey: ['approvals'],
    queryFn: () => apiFetch<{ items: ActionDraft[] }>('/api/approvals'),
    enabled: Boolean(user),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Approval Queue (Human-in-the-Loop)
        </h1>
        <p className="text-sm text-slate-600">
          Semua usulan aksi dari AI (catat transaksi, PO, invoice, & follow-up)
          wajib ditinjau di sini sebelum dieksekusi.
        </p>
      </div>

      {!user ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-slate-500" />
              Masuk Diperlukan
            </CardTitle>
            <CardDescription>
              Endpoint <code>GET /api/approvals</code> dilindungi Supabase JWT
              dan Row Level Security. Silakan masuk terlebih dahulu untuk
              memuat daftar antrean review.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link to="/auth">
              <Button>Buka Halaman Masuk</Button>
            </Link>
          </CardContent>
        </Card>
      ) : approvalsQuery.isPending ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-slate-500">
            Memuat antrean persetujuan...
          </CardContent>
        </Card>
      ) : approvalsQuery.isError ? (
        <Card>
          <CardContent className="py-6 text-sm text-red-600">
            Gagal memuat antrean: {approvalsQuery.error.message}
          </CardContent>
        </Card>
      ) : approvalsQuery.data.items.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckSquare className="h-4 w-4 text-emerald-600" />
              Belum Ada Draf Menunggu Review
            </CardTitle>
            <CardDescription>
              Draf dari modul Ingest AI akan muncul di sini lengkap dengan
              peringatan potensi duplikat dan tombol edit sebelum disetujui.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="space-y-3">
          {approvalsQuery.data.items.map((item) => (
            <Card key={item.id}>
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle>{item.title}</CardTitle>
                  <CardDescription>
                    {item.summary ?? item.action_type}
                  </CardDescription>
                </div>
                <Badge
                  variant={
                    item.status === 'pending_review' ? 'warning' : 'secondary'
                  }
                >
                  {item.status}
                </Badge>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
