import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useAuth } from '@/context/auth-context';
import { supabase } from '@/lib/supabase';

export function AuthPage() {
  const navigate = useNavigate();
  const { isConfigured, user } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isConfigured || !supabase) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader>
          <CardTitle>Konfigurasi Supabase Belum Diisi</CardTitle>
          <CardDescription>
            Salin <code>frontend/.env.example</code> menjadi{' '}
            <code>frontend/.env</code>, lalu isi <code>VITE_SUPABASE_URL</code>{' '}
            dan <code>VITE_SUPABASE_ANON_KEY</code> agar fitur login & register
            aktif.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (user) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardHeader>
          <CardTitle>Sudah Masuk</CardTitle>
          <CardDescription>
            Kamu masuk sebagai <strong>{user.email}</strong>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={() => navigate('/')}>Kembali ke Dashboard</Button>
        </CardContent>
      </Card>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setSubmitting(true);
    setErrorMsg(null);
    setFeedback(null);

    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        navigate('/');
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              business_name: businessName,
            },
          },
        });
        if (error) throw error;
        setFeedback(
          'Pendaftaran berhasil. Cek inbox email untuk verifikasi (jika Confirm Email aktif di Supabase) atau langsung masuk.',
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Terjadi kesalahan autentikasi.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="mx-auto max-w-md">
      <CardHeader>
        <CardTitle>
          {mode === 'login' ? 'Masuk ke Artha' : 'Daftar Akun UMKM'}
        </CardTitle>
        <CardDescription>
          Gunakan akun Supabase Auth untuk mengakses workspace bisnis Anda.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' ? (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">
                Nama Usaha / UMKM
              </label>
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Contoh: Toko Kopi Nusantara"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@umkm.id"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          {errorMsg ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {errorMsg}
            </p>
          ) : null}

          {feedback ? (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
              {feedback}
            </p>
          ) : null}

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting
              ? 'Memproses...'
              : mode === 'login'
                ? 'Masuk'
                : 'Buat Akun'}
          </Button>
        </form>

        <div className="mt-4 text-center text-xs text-slate-500">
          {mode === 'login' ? (
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
              }}
              className="font-medium text-emerald-700 hover:underline"
            >
              Belum punya akun? Daftar sekarang
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              className="font-medium text-emerald-700 hover:underline"
            >
              Sudah punya akun? Masuk di sini
            </button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
