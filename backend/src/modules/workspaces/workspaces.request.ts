import type { Context } from 'hono';
import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import {
  DEFAULT_WORKSPACE_ICON,
  WORKSPACE_ICONS,
  type CreateWorkspaceDto,
  type UpdateWorkspaceDto,
  type WorkspaceIdParamDto,
} from './workspaces.dto.js';

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const workspaceIdSchema = z.uuid('ID workspace harus berupa UUID yang valid.');

export const workspaceIdParamSchema = z.object({
  id: workspaceIdSchema,
});

export const workspaceSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Slug workspace tidak boleh kosong.')
  .max(80, 'Slug workspace maksimal 80 karakter.')
  .regex(SLUG_REGEX, 'Slug workspace hanya boleh berisi huruf kecil, angka, dan tanda hubung.');

export const workspaceIconSchema = z.enum(WORKSPACE_ICONS, {
  message: 'Ikon workspace tidak valid.',
});

export const createWorkspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Nama workspace wajib diisi.')
    .max(80, 'Nama workspace maksimal 80 karakter.'),
  slug: workspaceSlugSchema.nullable().optional(),
  icon: workspaceIconSchema.optional(),
});

export const updateWorkspaceSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Nama workspace tidak boleh kosong.')
      .max(80, 'Nama workspace maksimal 80 karakter.')
      .optional(),
    slug: workspaceSlugSchema.nullable().optional(),
    icon: workspaceIconSchema.optional(),
    is_default: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.slug !== undefined ||
      data.icon !== undefined ||
      data.is_default !== undefined,
    'Minimal satu field harus diubah.',
  );

export function deriveWorkspaceSlug(name: string): string {
  const normalized = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
  return normalized === '' ? 'workspace' : normalized;
}

function formatValidationMessage(error: z.ZodError): string {
  const firstIssue = error.issues[0];
  if (firstIssue === undefined) {
    return 'Validasi data workspace gagal.';
  }
  return firstIssue.message;
}

async function readJsonBody(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new AppException(400, 'Body permintaan harus berupa JSON yang valid.');
  }
}

export function parseWorkspaceIdParam(c: Context): WorkspaceIdParamDto {
  const parsed = workspaceIdParamSchema.safeParse({ id: c.req.param('id') });
  if (!parsed.success) {
    throw new AppException(400, formatValidationMessage(parsed.error));
  }
  return parsed.data;
}

export async function parseCreateWorkspaceRequest(c: Context): Promise<CreateWorkspaceDto> {
  const rawBody = await readJsonBody(c);
  const parsed = createWorkspaceSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new AppException(400, formatValidationMessage(parsed.error));
  }
  return {
    name: parsed.data.name,
    slug:
      parsed.data.slug === undefined
        ? deriveWorkspaceSlug(parsed.data.name)
        : parsed.data.slug,
    icon: parsed.data.icon ?? DEFAULT_WORKSPACE_ICON,
  };
}

export async function parseUpdateWorkspaceRequest(c: Context): Promise<UpdateWorkspaceDto> {
  const rawBody = await readJsonBody(c);
  const parsed = updateWorkspaceSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new AppException(400, formatValidationMessage(parsed.error));
  }
  return parsed.data;
}
