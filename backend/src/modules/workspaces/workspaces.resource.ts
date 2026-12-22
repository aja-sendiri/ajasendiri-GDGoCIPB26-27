import type {
  WorkspaceResource,
  WorkspaceRowDto,
  WorkspacesListResource,
} from './workspaces.dto.js';

export function toWorkspaceResource(row: WorkspaceRowDto): WorkspaceResource {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    icon: row.icon,
    is_default: row.is_default,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function toWorkspacesListResource(
  rows: readonly WorkspaceRowDto[],
): WorkspacesListResource {
  return {
    items: rows.map(toWorkspaceResource),
  };
}
