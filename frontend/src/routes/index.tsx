import type { ComponentType } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { getDefaultRoutePath } from '@/config/navigation';
import { ApprovalsPage, type UseApprovalsResult } from '@/features/approvals';

export interface FeatureRouteEntry {
  readonly path: string;
  readonly Component: ComponentType;
}

const FEATURE_ROUTES: readonly FeatureRouteEntry[] = [];

export interface AppRoutesProps {
  readonly approvals: UseApprovalsResult;
}

export function AppRoutes({ approvals }: AppRoutesProps) {
  const defaultPath = getDefaultRoutePath();

  return (
    <Routes>
      <Route path="/" element={<Navigate to={defaultPath} replace />} />
      <Route path="/approvals" element={<ApprovalsPage approvals={approvals} />} />
      {FEATURE_ROUTES.map(({ path, Component }) => (
        <Route key={path} path={path} element={<Component />} />
      ))}
      <Route path="*" element={<Navigate to={defaultPath} replace />} />
    </Routes>
  );
}
