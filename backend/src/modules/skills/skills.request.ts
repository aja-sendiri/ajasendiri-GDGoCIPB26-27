import type { Context } from 'hono';
import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import {
  MAX_SKILL_DESCRIPTION_CHARS,
  MAX_SKILL_INSTRUCTIONS_CHARS,
  MAX_SKILL_NAME_CHARS,
  MAX_SKILL_SLUG_CHARS,
  MIN_SKILL_NAME_CHARS,
  MIN_SKILL_SLUG_CHARS,
  skillIconSchema,
  type CreateSkillDto,
  type ListSkillsQueryDto,
  type UpdateSkillDto,
} from './skills.dto.js';

const SKILL_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const uuidParamSchema = z.uuid('ID skill harus berupa UUID valid.');

export function stripControlAndBidiChars(input: string, preserveNewlines: boolean): string {
  let result = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (
      code === 0x200e ||
      code === 0x200f ||
      (code >= 0x202a && code <= 0x202e) ||
      (code >= 0x2066 && code <= 0x2069)
    ) {
      continue;
    }
    if (preserveNewlines && (code === 0x0a || code === 0x09)) {
      result += input[i] ?? '';
      continue;
    }
    if (preserveNewlines && code === 0x0d) {
      continue;
    }
    if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) {
      continue;
    }
    result += input[i] ?? '';
  }
  return result;
}

const sanitizedSlugSchema = z
  .string()
  .transform((value) => stripControlAndBidiChars(value, false).trim().toLowerCase())
  .pipe(
    z
      .string()
      .min(MIN_SKILL_SLUG_CHARS, `Slug minimal ${MIN_SKILL_SLUG_CHARS} karakter.`)
      .max(MAX_SKILL_SLUG_CHARS, `Slug maksimal ${MAX_SKILL_SLUG_CHARS} karakter.`)
      .regex(
        SKILL_SLUG_REGEX,
        'Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung.',
      ),
  );

const sanitizedNameSchema = z
  .string()
  .transform((value) => stripControlAndBidiChars(value, false).trim())
  .pipe(
    z
      .string()
      .min(MIN_SKILL_NAME_CHARS, `Nama skill minimal ${MIN_SKILL_NAME_CHARS} karakter.`)
      .max(MAX_SKILL_NAME_CHARS, `Nama skill maksimal ${MAX_SKILL_NAME_CHARS} karakter.`),
  );

const sanitizedDescriptionSchema = z
  .string()
  .transform((value) => stripControlAndBidiChars(value, false).trim())
  .pipe(
    z
      .string()
      .max(
        MAX_SKILL_DESCRIPTION_CHARS,
        `Deskripsi maksimal ${MAX_SKILL_DESCRIPTION_CHARS} karakter.`,
      ),
  );

const sanitizedInstructionsSchema = z
  .string()
  .transform((value) => stripControlAndBidiChars(value, true).trim())
  .pipe(
    z
      .string()
      .min(1, 'Instruksi skill tidak boleh kosong.')
      .max(
        MAX_SKILL_INSTRUCTIONS_CHARS,
        `Instruksi maksimal ${MAX_SKILL_INSTRUCTIONS_CHARS} karakter.`,
      ),
  );

const createSkillBodySchema = z
  .object({
    slug: sanitizedSlugSchema,
    name: sanitizedNameSchema,
    description: sanitizedDescriptionSchema.optional().default(''),
    icon: skillIconSchema.optional().default('sparkles'),
    instructions: sanitizedInstructionsSchema,
    is_enabled: z.boolean().optional().default(true),
  })
  .strict();

const updateSkillBodySchema = z
  .object({
    slug: sanitizedSlugSchema.optional(),
    name: sanitizedNameSchema.optional(),
    description: sanitizedDescriptionSchema.optional(),
    icon: skillIconSchema.optional(),
    instructions: sanitizedInstructionsSchema.optional(),
    is_enabled: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.slug !== undefined ||
      data.name !== undefined ||
      data.description !== undefined ||
      data.icon !== undefined ||
      data.instructions !== undefined ||
      data.is_enabled !== undefined,
    'Minimal satu field harus diubah.',
  );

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

export function parseSkillIdParam(c: Context): string {
  const parsed = uuidParamSchema.safeParse(c.req.param('id'));
  if (!parsed.success) {
    throw new AppException(400, formatValidationMessage(parsed.error));
  }
  return parsed.data;
}

export function parseListSkillsQuery(c: Context): ListSkillsQueryDto {
  const rawQuery = c.req.query('q');
  const q = rawQuery !== undefined ? stripControlAndBidiChars(rawQuery, false).trim() : '';

  const rawEnabled = c.req.query('enabled')?.trim().toLowerCase();
  let enabled: boolean | undefined;
  if (rawEnabled === 'true') {
    enabled = true;
  } else if (rawEnabled === 'false') {
    enabled = false;
  } else if (rawEnabled !== undefined && rawEnabled !== '') {
    throw new AppException(400, 'Query "enabled" harus berupa true atau false.');
  }

  return {
    q: q !== '' ? q : undefined,
    enabled,
  };
}

export async function parseCreateSkillRequest(c: Context): Promise<CreateSkillDto> {
  const body = await readJsonBody(c);
  const parsed = createSkillBodySchema.safeParse(body);
  if (!parsed.success) {
    throw new AppException(400, formatValidationMessage(parsed.error));
  }
  return parsed.data;
}

export async function parseUpdateSkillRequest(c: Context): Promise<UpdateSkillDto> {
  const body = await readJsonBody(c);
  const parsed = updateSkillBodySchema.safeParse(body);
  if (!parsed.success) {
    throw new AppException(400, formatValidationMessage(parsed.error));
  }
  return parsed.data;
}
