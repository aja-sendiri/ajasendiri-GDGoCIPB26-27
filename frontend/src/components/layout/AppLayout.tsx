import {
  CheckSquare,
  FileUp,
  LayoutDashboard,
  LogIn,
  LogOut,
  Package,
  ShieldCheck,
} from 'lucide-react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/auth-context';
import { cn } from '@/lib/utils';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/approvals', label: 'Approval Queue', icon: CheckSquare, end: false },
  { to: '/ingest', label: 'Ingest AI', icon: FileUp, end: false },
  { to: '/inventory', label: 'Stok & Kontak', icon: Package, end: false },
];

export function AppLayout() {
  const { user, signOut } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 md:flex">
      <aside className="border-b border-slate-200 bg-white md:flex md:w-64 md:shrink-0 md:flex-col md:border-r md:border-b-0">
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
          <Link to="/" className="flex items-center gap-2.5 font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div className="leading-tight">
              <span className="block text-base tracking-tight text-slate-900">
                Artha
              </span>
              <span className="block text-[11px] font-normal text-slate-500">
                AI Copilot UMKM
              </span>
            </div>
          </Link>
        </div>

        <nav className="flex gap-1 overflow-x-auto p-3 md:flex-1 md:flex-col">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  )
                }
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-3">
          {user ? (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-800">
                  {user.email ?? 'Akun UMKM'}
                </p>
                <p className="text-[11px] text-emerald-600">Terhubung</p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void signOut()}
                title="Keluar"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <Link to="/auth" className="block">
              <Button variant="outline" className="w-full justify-start">
                <LogIn className="h-4 w-4" />
                Masuk / Daftar
              </Button>
            </Link>
          )}
        </div>
      </aside>

      <main className="flex-1 p-4 md:p-8">
        <div className="mx-auto max-w-5xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
