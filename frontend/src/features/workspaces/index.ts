export { WorkspaceProvider, type WorkspaceProviderProps } from './workspace-context';
export { useWorkspace, type WorkspaceContextValue } from './workspace-context-value';
export {
  WorkspaceIconBadge,
  WorkspaceIconPicker,
} from './workspace-icons';
export {
  getWorkspaceIconLabel,
  resolveWorkspaceIcon,
} from './workspace-icon-map';
export { WorkspaceSwitcher } from './components/workspace-switcher';
export {
  CreateWorkspaceDialog,
  type CreateWorkspaceDialogProps,
} from './components/create-workspace-dialog';
export { WorkspaceSettingsSection } from './components/workspace-settings-section';
export {
  DEFAULT_WORKSPACE_ICON,
  WORKSPACE_ICONS,
  type UpdateWorkspacePayload,
  type Workspace,
  type WorkspaceIcon,
} from './workspaces.types';
