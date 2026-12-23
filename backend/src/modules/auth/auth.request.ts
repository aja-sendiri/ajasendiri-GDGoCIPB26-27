import type { Context } from 'hono';
import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import type { UpdateProfileDto } from './auth.dto.js';

export const updateProfileSchema = z
  .object({
    full_name: z.string().trim().min(1, 'Field "full_name" cannot be empty').max(120).optional(),
    business_name: z
      .string()
      .trim()
      .min(1, 'Field "business_name" cannot be empty')
      .max(120)
      .optional(),
    notify_in_app: z.boolean('Field "notify_in_app" must be a boolean').optional(),
    notify_email: z.boolean('Field "notify_email" must be a boolean').optional(),
  })
  .refine(
    (data) => Object.values(data).some((value) => value !== undefined),
    'At least one profile field must be provided',
  );

function formatValidationMessage(error: z.ZodError): string {
  const firstIssue = error.issues[0];
  if (firstIssue === undefined) {
    return 'Validation failed';
  }
  return firstIssue.message;
}

async function readJsonBody(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new AppException(400, 'Request body must be valid JSON');
  }
}

export async function parseUpdateProfileRequest(c: Context): Promise<UpdateProfileDto> {
  const rawBody = await readJsonBody(c);
  const parsed = updateProfileSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new AppException(400, formatValidationMessage(parsed.error));
  }
  return parsed.data;
}
