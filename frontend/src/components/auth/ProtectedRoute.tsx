import { Navigate, Outlet, useLocation } from 'react-router';
import { AuthLoadingCard } from '@/components/auth/AuthLoadingCard';
import { SupabaseConfigNotice } from '@/components/auth/SupabaseConfigNotice';
import { useAuth } from '@/context/auth-context';

export function ProtectedRoute() {
  const { user, loading, isConfigured } = useAuth();
  const location = useLocation();

  if (loading) {
    return <AuthLoadingCard />;
  }

  if (!isConfigured) {
    return <SupabaseConfigNotice />;
  }

  if (user === null) {
    const from = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/auth" replace state={{ from }} />;
  }

  return <Outlet />;
}
