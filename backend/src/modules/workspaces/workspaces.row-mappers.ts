import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import { timestampSchema } from '../../lib/db-helpers.js';
import { WORKSPACE_ICONS, type WorkspaceRowDto } from './workspaces.dto.js';

export const WORKSPACE_COLUMNS =
  'id, owner_id, name, slug, icon, is_default, created_at, updated_at';

export const workspaceRowSchema = z.object({
  id: z.string(),
  owner_id: z.string(),
  name: z.string(),
  slug: z.string().nullable(),
  icon: z.enum(WORKSPACE_ICONS),
  is_default: z.boolean(),
  created_at: timestampSchema,
  updated_at: timestampSchema,
});

const workspaceRowsSchema = z.array(workspaceRowSchema);
const storagePathRowsSchema = z.array(z.object({ storage_path: z.string() }));

export function parseWorkspaceRow(raw: unknown): WorkspaceRowDto {
  const parsed = workspaceRowSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppException(500, 'Data workspace dari database tidak valid.');
  }
  return parsed.data;
}

export function parseWorkspaceRows(raw: unknown): WorkspaceRowDto[] {
  const parsed = workspaceRowsSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppException(500, 'Daftar workspace dari database tidak valid.');
  }
  return parsed.data;
}

export function parseStoragePaths(raw: unknown, workspaceId: string): string[] {
  const parsed = storagePathRowsSchema.safeParse(raw);
  if (!parsed.success) {
    console.error(
      JSON.stringify({
        event: 'workspace_storage_paths_parse_failed',
        workspace_id: workspaceId,
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          code: issue.code,
          message: issue.message,
        })),
      }),
    );
    return [];
  }
  return parsed.data.map((row) => row.storage_path);
}
