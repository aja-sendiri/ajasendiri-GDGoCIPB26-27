import type { ComponentType } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { getDefaultRoutePath } from '@/config/navigation';
import { ApprovalsPage, type UseApprovalsResult } from '@/features/approvals';
import { ChatPage } from '@/features/chat';
import { DashboardPage } from '@/features/dashboard';
import { FilesPage } from '@/features/files';
import { NotificationsPage } from '@/features/notifications';
import { SettingsPage } from '@/features/settings';

export interface FeatureRouteEntry {
  readonly path: string;
  readonly Component: ComponentType;
}

const FEATURE_ROUTES: readonly FeatureRouteEntry[] = [
  { path: '/chat', Component: ChatPage },
  { path: '/files', Component: FilesPage },
  { path: '/notifications', Component: NotificationsPage },
  { path: '/settings', Component: SettingsPage },
];

export interface AppRoutesProps {
  readonly approvals: UseApprovalsResult;
}

export function AppRoutes({ approvals }: AppRoutesProps) {
  const defaultPath = getDefaultRoutePath();

  return (
    <Routes>
      <Route path="/" element={<DashboardPage />} />
      <Route path="/approvals" element={<ApprovalsPage approvals={approvals} />} />
      {FEATURE_ROUTES.map(({ path, Component }) => (
        <Route key={path} path={path} element={<Component />} />
      ))}
      <Route path="*" element={<Navigate to={defaultPath} replace />} />
    </Routes>
  );
}
