import { Navigate, Outlet, useLocation } from 'react-router';
import { AuthLoadingCard } from '@/components/auth/AuthLoadingCard';
import { useAuth } from '@/context/auth-context';
import { getSafeRedirectPath } from '@/lib/auth-redirect';

export function PublicOnlyRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <AuthLoadingCard />;
  }

  if (user !== null) {
    const redirectPath = getSafeRedirectPath(location.state, '/');
    return <Navigate to={redirectPath} replace />;
  }

  return <Outlet />;
}
