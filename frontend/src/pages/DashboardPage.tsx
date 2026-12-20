import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Bell,
  CheckCircle2,
  CheckSquare,
  FileUp,
  Package,
  XCircle,
} from 'lucide-react';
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
import { clientEnv } from '@/lib/env';

interface HealthResponse {
  status: string;
  service: string;
  timestamp: string;
  integrations: {
    supabase: boolean;
    supabaseAdmin: boolean;
    gemini: boolean;
    telegram: boolean;
  };
}

const modules = [
  {
    title: '1. Stok & Kontak',
    description:
      'Master produk, ambang stok minimum, impor CSV spreadsheet, serta daftar supplier & pelanggan.',
    to: '/inventory',
    icon: Package,
    status: 'Siap dikembangkan (Minggu 2)',
  },
  {
    title: '2. Ingest AI (Nota & Chat)',
    description:
      'Upload foto/PDF nota langsung ke Supabase Storage atau tempel chat untuk ekstraksi Gemini + cek duplikat.',
    to: '/ingest',
    icon: FileUp,
    status: 'Siap dikembangkan (Minggu 2)',
  },
  {
    title: '3. Approval Queue (HITL)',
    description:
      'Semua usulan catat transaksi, draf PO/Invoice, & follow-up wajib dicek dan disetujui manusia sebelum eksekusi.',
    to: '/approvals',
    icon: CheckSquare,
    status: 'Endpoint dasar tersedia',
  },
  {
    title: '4. Notifikasi & Audit Log',
    description:
      'Notifikasi In-App Supabase Realtime, Telegram Bot quick-approve, dan jejak audit anti transaksi ganda.',
    to: '/approvals',
    icon: Bell,
    status: 'Skema DB & helper siap',
  },
];

export function DashboardPage() {
  const { isConfigured, user } = useAuth();

  const healthQuery = useQuery({
    queryKey: ['backend-health'],
    queryFn: () => apiFetch<HealthResponse>('/api/health'),
  });

  const integrations = healthQuery.data?.integrations;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dashboard Artha
          </h1>
          <p className="text-sm text-slate-600">
            Human-in-the-Loop AI Operations Copilot untuk pencatatan & otomasi
            aman UMKM.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/ingest">
            <Button>
              <FileUp className="h-4 w-4" />
              Mulai Ingest
            </Button>
          </Link>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 pb-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-600" />
              Status Koneksi Fondasi (Minggu 1)
            </CardTitle>
            <CardDescription>
              Memeriksa koneksi Frontend ke Backend Hono ({clientEnv.apiUrl})
            </CardDescription>
          </div>
          {healthQuery.isPending ? (
            <Badge variant="secondary">Memeriksa...</Badge>
          ) : healthQuery.isError ? (
            <Badge variant="destructive">Backend Tidak Terjangkau</Badge>
          ) : (
            <Badge>Backend Terhubung</Badge>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          {healthQuery.isError ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              Pastikan backend berjalan di <code>{clientEnv.apiUrl}</code> (
              <code>npm run dev</code> di folder <code>backend/</code>). Detail:{' '}
              {healthQuery.error.message}
            </p>
          ) : null}

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <StatusTile
              label="Frontend Supabase"
              ready={isConfigured}
              detail={user ? `Login: ${user.email}` : 'Env siap / belum login'}
            />
            <StatusTile
              label="Backend Supabase"
              ready={Boolean(integrations?.supabase)}
              detail="Auth & RLS Client"
            />
            <StatusTile
              label="Gemini AI SDK"
              ready={Boolean(integrations?.gemini)}
              detail="Ekstraksi Nota & Chat"
            />
            <StatusTile
              label="Telegram Bot"
              ready={Boolean(integrations?.telegram)}
              detail="Alert & Quick Approve"
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {modules.map((mod) => {
          const Icon = mod.icon;
          return (
            <Card key={mod.title} className="flex flex-col justify-between">
              <CardHeader>
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                    <Icon className="h-4 w-4" />
                  </span>
                  <Badge variant="secondary">{mod.status}</Badge>
                </div>
                <CardTitle>{mod.title}</CardTitle>
                <CardDescription>{mod.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <Link to={mod.to}>
                  <Button variant="outline" size="sm">
                    Buka Modul
                  </Button>
                </Link>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function StatusTile({
  label,
  ready,
  detail,
}: {
  label: string;
  ready: boolean;
  detail: string;
}) {
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
      {ready ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
      ) : (
        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
      )}
      <div className="min-w-0">
        <p className="text-xs font-semibold text-slate-800">{label}</p>
        <p className="truncate text-[11px] text-slate-500">{detail}</p>
      </div>
    </div>
  );
}
