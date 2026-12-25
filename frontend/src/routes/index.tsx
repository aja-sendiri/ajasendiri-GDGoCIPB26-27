import type { ComponentType } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { getDefaultRoutePath } from '@/config/navigation';
import { ApprovalsPage, type UseApprovalsResult } from '@/features/approvals';
import { ChatPage } from '@/features/chat';
import { DashboardPage } from '@/features/dashboard';
import { FilesPage } from '@/features/files';
import { NotificationsPage, type UseNotificationsResult } from '@/features/notifications';
import { GmailCallbackPage, SettingsPage } from '@/features/settings';
import { SkillsPage } from '@/features/skills';

export interface FeatureRouteEntry {
  readonly path: string;
  readonly Component: ComponentType;
}

const FEATURE_ROUTES: readonly FeatureRouteEntry[] = [
  { path: '/files', Component: FilesPage },
  { path: '/skills', Component: SkillsPage },
  { path: '/settings', Component: SettingsPage },
  { path: '/settings/gmail', Component: GmailCallbackPage },
];

export interface AppRoutesProps {
  readonly approvals: UseApprovalsResult;
  readonly notifications: UseNotificationsResult;
}

export function AppRoutes({ approvals, notifications }: AppRoutesProps) {
  const defaultPath = getDefaultRoutePath();

  return (
    <Routes>
      <Route path="/" element={<DashboardPage />} />
      <Route path="/approvals" element={<ApprovalsPage approvals={approvals} />} />
      <Route
        path="/notifications"
        element={<NotificationsPage notifications={notifications} />}
      />
      <Route
        path="/chat"
        element={<ChatPage onDraftCreated={approvals.refresh} />}
      />
      {FEATURE_ROUTES.map(({ path, Component }) => (
        <Route key={path} path={path} element={<Component />} />
      ))}
      <Route path="*" element={<Navigate to={defaultPath} replace />} />
    </Routes>
  );
}
