import { createContext, useContext } from 'react';
import type { UpdateWorkspacePayload, Workspace, WorkspaceIcon } from './workspaces.types';

export interface WorkspaceContextValue {
  readonly workspaces: readonly Workspace[];
  readonly activeWorkspace: Workspace | null;
  readonly activeWorkspaceId: string | null;
  readonly businessName: string | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly setActiveWorkspaceId: (workspaceId: string) => void;
  readonly refreshWorkspaces: () => Promise<void>;
  readonly createWorkspace: (name: string, icon?: WorkspaceIcon) => Promise<Workspace>;
  readonly updateWorkspace: (id: string, payload: UpdateWorkspacePayload) => Promise<Workspace>;
  readonly deleteWorkspace: (id: string) => Promise<void>;
}

export const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (context === undefined) {
    throw new Error('useWorkspace must be used within WorkspaceProvider');
  }
  return context;
}
