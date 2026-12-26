import { useCallback } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { PublicOnlyRoute } from '@/components/auth/PublicOnlyRoute';
import { TopProgressBar } from '@/components/custom/top-progress-bar';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { findNavItemByPath } from '@/config/navigation';
import { useAuth } from '@/context/auth-context';
import { useApprovals } from '@/features/approvals';
import { AuthCallbackPage, AuthPage } from '@/features/auth';
import { LegalRouteLayout, PrivacyContent, TermsContent } from '@/features/legal';
import {
  NotificationBellPopover,
  useNotifications,
  useNotificationsRealtime,
} from '@/features/notifications';
import { WorkspaceProvider, useWorkspace } from '@/features/workspaces';
import { useTheme } from '@/hooks/useTheme';
import { useThemePreferenceSync } from '@/hooks/useThemePreferenceSync';
import { MainLayout } from '@/layouts/main.layout';
import { AppRoutes } from '@/routes';

function resolvePageTitle(pathname: string): string {
  if (pathname === '/notifications' || pathname.startsWith('/notifications/')) {
    return 'Notifikasi';
  }
  if (pathname === '/settings' || pathname.startsWith('/settings/')) {
    return 'Pengaturan';
  }
  return findNavItemByPath(pathname)?.label ?? 'Artha';
}

function AuthenticatedShell() {
  const { pathname } = useLocation();
  const isApprovalsRoute = pathname === '/approvals' || pathname === '/approvals/';
  const isChatRoute = pathname === '/chat' || pathname === '/chat/';
  const { user, signOut } = useAuth();
  useThemePreferenceSync(user?.id ?? null);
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
    onChange: notifications.refreshSilent,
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
      user={user}
      onSignOut={user !== null ? handleSignOut : undefined}
      fullHeight={isChatRoute}
    >
      <AppRoutes approvals={approvals} notifications={notifications} />
    </MainLayout>
  );
}

function App() {
  const { theme } = useTheme();

  return (
    <TooltipProvider>
      <TopProgressBar />
      <Routes>
        <Route element={<PublicOnlyRoute />}>
          <Route path="/auth" element={<AuthPage />} />
        </Route>
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route element={<LegalRouteLayout />}>
          <Route path="/terms" element={<TermsContent />} />
          <Route path="/privacy" element={<PrivacyContent />} />
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route
            path="/*"
            element={
              <WorkspaceProvider>
                <AuthenticatedShell />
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
