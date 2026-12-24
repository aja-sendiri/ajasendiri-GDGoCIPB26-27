import { useCallback } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { PublicOnlyRoute } from '@/components/auth/PublicOnlyRoute';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { findNavItemByPath } from '@/config/navigation';
import { useAuth } from '@/context/auth-context';
import { useApprovals } from '@/features/approvals';
import { AuthCallbackPage, AuthPage } from '@/features/auth';
import {
  NotificationBellPopover,
  useNotifications,
  useNotificationsRealtime,
} from '@/features/notifications';
import { WorkspaceProvider, useWorkspace } from '@/features/workspaces';
import { useTheme, type ThemeMode } from '@/hooks/useTheme';
import { MainLayout } from '@/layouts/main.layout';
import { AppRoutes } from '@/routes';

interface AuthenticatedShellProps {
  readonly theme: ThemeMode;
  readonly onToggleTheme: () => void;
}

function resolvePageTitle(pathname: string): string {
  if (pathname === '/notifications' || pathname.startsWith('/notifications/')) {
    return 'Notifikasi';
  }
  return findNavItemByPath(pathname)?.label ?? 'Artha';
}

function AuthenticatedShell({ theme, onToggleTheme }: AuthenticatedShellProps) {
  const { pathname } = useLocation();
  const isApprovalsRoute = pathname === '/approvals' || pathname === '/approvals/';
  const isChatRoute = pathname === '/chat' || pathname === '/chat/';
  const { user, signOut } = useAuth();
  const {
    activeWorkspaceId,
    error: workspaceError,
    loading: workspaceLoading,
    refreshWorkspaces,
  } = useWorkspace();
  const approvals = useApprovals(activeWorkspaceId, {
    deferListFetch: isApprovalsRoute,
    workspaceError:
      workspaceError ??
      (!workspaceLoading && activeWorkspaceId === null
        ? 'Workspace aktif belum tersedia. Muat ulang untuk mencoba lagi.'
        : null),
    onRetryWorkspace: () => {
      void refreshWorkspaces();
    },
  });
  const notifications = useNotifications(activeWorkspaceId);
  useNotificationsRealtime({
    activeWorkspaceId,
    onChange: notifications.refresh,
  });
  const pageTitle = resolvePageTitle(pathname);

  const handleSignOut = useCallback(() => {
    void signOut();
  }, [signOut]);

  return (
    <MainLayout
      pageTitle={pageTitle}
      pendingApprovalCount={approvals.pendingCount}
      notificationsSlot={<NotificationBellPopover notifications={notifications} />}
      theme={theme}
      onToggleTheme={onToggleTheme}
      onSignOut={user !== null ? handleSignOut : undefined}
      fullHeight={isChatRoute}
      hideSidebar={isChatRoute}
    >
      <AppRoutes approvals={approvals} notifications={notifications} />
    </MainLayout>
  );
}

function App() {
  const { pathname } = useLocation();
  const isAuthRoute = pathname === '/auth' || pathname.startsWith('/auth/');
  const { theme, toggleTheme } = useTheme({ followSystem: isAuthRoute });

  return (
    <TooltipProvider>
      <Routes>
        <Route element={<PublicOnlyRoute />}>
          <Route path="/auth" element={<AuthPage />} />
        </Route>
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route element={<ProtectedRoute />}>
          <Route
            path="/*"
            element={
              <WorkspaceProvider>
                <AuthenticatedShell theme={theme} onToggleTheme={toggleTheme} />
              </WorkspaceProvider>
            }
          />
        </Route>
      </Routes>
      <Toaster theme={theme} />
    </TooltipProvider>
  );
}

export default App;
