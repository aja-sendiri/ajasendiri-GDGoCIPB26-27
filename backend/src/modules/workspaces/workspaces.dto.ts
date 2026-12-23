export const WORKSPACE_ICONS = [
  'store',
  'coffee',
  'utensils',
  'shopping-bag',
  'warehouse',
  'building-2',
  'briefcase',
  'factory',
  'truck',
  'package',
  'sparkles',
  'layers',
] as const;

export type WorkspaceIcon = (typeof WORKSPACE_ICONS)[number];

export const DEFAULT_WORKSPACE_ICON: WorkspaceIcon = 'store';

export interface WorkspaceRowDto {
  readonly id: string;
  readonly owner_id: string;
  readonly name: string;
  readonly slug: string | null;
  readonly icon: WorkspaceIcon;
  readonly is_default: boolean;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface WorkspaceResource {
  readonly id: string;
  readonly name: string;
  readonly slug: string | null;
  readonly icon: WorkspaceIcon;
  readonly is_default: boolean;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface WorkspacesListResource {
  readonly items: readonly WorkspaceResource[];
}

export interface WorkspaceIdParamDto {
  readonly id: string;
}

export interface CreateWorkspaceDto {
  readonly name: string;
  readonly slug: string | null;
  readonly icon: WorkspaceIcon;
}

export interface UpdateWorkspaceDto {
  readonly name?: string | undefined;
  readonly slug?: string | null | undefined;
  readonly icon?: WorkspaceIcon | undefined;
  readonly is_default?: boolean | undefined;
}

export type DeleteWorkspaceOutcome =
  | 'deleted'
  | 'not_found'
  | 'is_default'
  | 'last_workspace';

export interface DeleteWorkspaceResult {
  readonly outcome: DeleteWorkspaceOutcome;
  readonly storagePaths: readonly string[];
}

export interface WorkspacesRepository {
  listByOwner(ownerId: string): Promise<WorkspaceRowDto[]>;
  findByIdForOwner(workspaceId: string, ownerId: string): Promise<WorkspaceRowDto | null>;
  ensureDefaultForOwner(ownerId: string, defaultName: string): Promise<WorkspaceRowDto>;
  create(ownerId: string, input: CreateWorkspaceDto): Promise<WorkspaceRowDto>;
  updateAtomic(
    workspaceId: string,
    ownerId: string,
    input: UpdateWorkspaceDto,
  ): Promise<WorkspaceRowDto | null>;
  deleteAtomic(workspaceId: string, ownerId: string): Promise<DeleteWorkspaceResult>;
  removeContextFilesFromStorage(paths: readonly string[]): Promise<void>;
}
