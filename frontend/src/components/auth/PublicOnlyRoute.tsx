import { Navigate, Outlet, useLocation } from 'react-router';
import { useOptimisticSearchParams } from 'nuqs/adapters/react-router/v8';
import { AuthLoadingCard } from '@/components/auth/AuthLoadingCard';
import { useAuth } from '@/context/auth-context';
import { resolvePublicRedirectTarget } from '@/lib/auth-redirect';

export function PublicOnlyRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();
  const nextParam = useOptimisticSearchParams().get('next');

  if (loading) {
    return <AuthLoadingCard />;
  }

  if (user !== null) {
    const redirectPath = resolvePublicRedirectTarget(location.state, nextParam, '/');
    return <Navigate to={redirectPath} replace />;
  }

  return <Outlet />;
}
