import type { Context } from 'hono';
import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import {
  themePreferenceSchema,
  type UpdateUserPreferenceDto,
  type UpdateWorkspacePreferenceDto,
} from './preferences.dto.js';

const workspaceIdSchema = z.uuid('ID workspace harus berupa UUID valid.');
const conversationIdSchema = z.uuid('ID percakapan harus berupa UUID valid.');

const updateUserPreferenceBodySchema = z
  .object({
    theme_preference: themePreferenceSchema,
  })
  .strict();

const updateWorkspacePreferenceBodySchema = z
  .object({
    workspace_id: workspaceIdSchema,
    last_conversation_id: conversationIdSchema.nullable(),
  })
  .strict();

function formatValidationMessage(error: z.ZodError): string {
  const firstIssue = error.issues[0];
  return firstIssue !== undefined ? firstIssue.message : 'Validasi gagal.';
}

async function readJsonBody(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new AppException(400, 'Body permintaan harus berupa JSON valid.');
  }
}

export async function parseUpdateUserPreferenceRequest(
  c: Context,
): Promise<UpdateUserPreferenceDto> {
  const body = await readJsonBody(c);
  const parsed = updateUserPreferenceBodySchema.safeParse(body);
  if (!parsed.success) {
    throw new AppException(400, formatValidationMessage(parsed.error));
  }
  return parsed.data;
}

export function parseWorkspacePreferenceQuery(c: Context): string {
  const rawWorkspaceId = c.req.query('workspace_id');
  const parsed = workspaceIdSchema.safeParse(rawWorkspaceId);
  if (!parsed.success) {
    throw new AppException(400, formatValidationMessage(parsed.error));
  }
  return parsed.data;
}

export async function parseUpdateWorkspacePreferenceRequest(
  c: Context,
): Promise<UpdateWorkspacePreferenceDto> {
  const body = await readJsonBody(c);
  const parsed = updateWorkspacePreferenceBodySchema.safeParse(body);
  if (!parsed.success) {
    throw new AppException(400, formatValidationMessage(parsed.error));
  }
  return parsed.data;
}
