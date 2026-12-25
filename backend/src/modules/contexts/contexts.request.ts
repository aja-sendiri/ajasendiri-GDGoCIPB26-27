import type { Context } from 'hono';
import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import type {
  ContextFileScope,
  ContextIdParamDto,
  ContextSourceType,
  ListContextsQueryDto,
  RegisterContextDto,
  UploadContextDto,
} from './contexts.dto.js';

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const DEFAULT_CONTEXTS_LIMIT = 20;
export const MAX_CONTEXTS_LIMIT = 100;
export const MAX_CONTEXTS_OFFSET = 10_000;
export const MAX_CONTEXTS_SEARCH_LENGTH = 100;
export const SIGNED_DOWNLOAD_TTL_SECONDS = 300;

const RASTER_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/bmp',
]);

export const contextSourceTypeSchema = z.enum([
  'xlsx',
  'pdf',
  'image',
  'zip',
  'chat_text',
]);

export const contextFileScopeSchema = z.enum(['library', 'chat']);

export const contextAiStatusSchema = z.enum([
  'pending',
  'processing',
  'completed',
  'failed',
]);

const contextIdParamSchema = z.object({
  id: z.uuid('Parameter "id" must be a valid UUID'),
});

const STRICT_NON_NEGATIVE_INT_PATTERN = /^\d+$/;

const queryLimitSchema = z
  .string()
  .refine((val) => STRICT_NON_NEGATIVE_INT_PATTERN.test(val), {
    message: 'Query "limit" must be a positive integer',
  })
  .transform((val) => Number.parseInt(val, 10))
  .refine((num) => Number.isSafeInteger(num) && num >= 1 && num <= MAX_CONTEXTS_LIMIT, {
    message: `Query "limit" must be between 1 and ${MAX_CONTEXTS_LIMIT}`,
  });

const queryOffsetSchema = z
  .string()
  .refine((val) => STRICT_NON_NEGATIVE_INT_PATTERN.test(val), {
    message: 'Query "offset" must be a non-negative integer',
  })
  .transform((val) => Number.parseInt(val, 10))
  .refine((num) => Number.isSafeInteger(num) && num >= 0 && num <= MAX_CONTEXTS_OFFSET, {
    message: `Query "offset" must be between 0 and ${MAX_CONTEXTS_OFFSET}`,
  });

const listContextsQuerySchema = z.object({
  workspace_id: z.uuid('Query "workspace_id" must be a valid UUID').optional(),
  source_type: contextSourceTypeSchema.optional(),
  ai_status: contextAiStatusSchema.optional(),
  scope: contextFileScopeSchema.optional(),
  q: z.string().trim().max(MAX_CONTEXTS_SEARCH_LENGTH).optional(),
  limit: queryLimitSchema.optional(),
  offset: queryOffsetSchema.optional(),
});

const registerContextBodySchema = z
  .object({
    workspace_id: z.uuid('Field "workspace_id" must be a valid UUID').nullable().optional(),
    file_name: z.string().trim().min(1, 'Field "file_name" is required').max(255),
    source_type: contextSourceTypeSchema,
    storage_path: z.string().trim().min(1).max(500).nullable().optional(),
    mime_type: z.string().trim().min(1).max(150).nullable().optional(),
    file_size: z.number().int().nonnegative().max(MAX_UPLOAD_BYTES).nullable().optional(),
    content_hash: z
      .string()
      .trim()
      .regex(/^[a-f0-9]{64}$/i, 'Field "content_hash" must be a 64-char SHA-256 hex string')
      .optional(),
    raw_text: z.string().max(100_000).nullable().optional(),
    scope: contextFileScopeSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.source_type === 'chat_text') {
      if ((!data.raw_text || data.raw_text.trim() === '') && !data.storage_path) {
        ctx.addIssue({
          code: 'custom',
          path: ['raw_text'],
          message: 'Field "raw_text" is required when source_type is "chat_text"',
        });
      }
      return;
    }

    if (!data.storage_path) {
      ctx.addIssue({
        code: 'custom',
        path: ['storage_path'],
        message: `Field "storage_path" is required when source_type is "${data.source_type}"`,
      });
    }
    if (!data.content_hash) {
      ctx.addIssue({
        code: 'custom',
        path: ['content_hash'],
        message: `Field "content_hash" is required when source_type is "${data.source_type}"`,
      });
    }
  });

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

const SOURCE_TYPE_MIMES: Record<Exclude<ContextSourceType, 'image'>, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
  zip: 'application/zip',
  chat_text: 'text/plain; charset=utf-8',
};

export function resolveStoredMimeType(
  sourceType: ContextSourceType,
  fileName: string,
  mimeType: string,
): string {
  if (sourceType === 'image') return mimeType.toLowerCase();
  if (sourceType === 'xlsx' && fileName.toLowerCase().endsWith('.csv')) {
    return 'text/csv; charset=utf-8';
  }
  return SOURCE_TYPE_MIMES[sourceType];
}

export function inferSourceType(fileName: string, mimeType: string): ContextSourceType {
  const lowerName = fileName.toLowerCase();
  const lowerMime = mimeType.toLowerCase();

  if (
    lowerName.endsWith('.xlsx') ||
    lowerName.endsWith('.csv') ||
    lowerMime.includes('spreadsheet') ||
    lowerMime.includes('excel') ||
    lowerMime === 'text/csv'
  ) {
    return 'xlsx';
  }

  if (lowerName.endsWith('.pdf') || lowerMime === 'application/pdf') {
    return 'pdf';
  }

  if (
    lowerName.endsWith('.zip') ||
    lowerMime === 'application/zip' ||
    lowerMime === 'application/x-zip-compressed'
  ) {
    return 'zip';
  }

  if (RASTER_IMAGE_MIMES.has(lowerMime)) {
    return 'image';
  }

  if (lowerMime.startsWith('text/') || /\.(txt|md|log)$/i.test(lowerName)) {
    return 'chat_text';
  }

  throw new AppException(
    400,
    'Format berkas tidak didukung. Gunakan Excel/CSV (.xlsx, .csv), PDF, gambar nota, ZIP, atau teks.',
  );
}

export function parseContextIdParam(c: Context): ContextIdParamDto {
  const parsed = contextIdParamSchema.safeParse({ id: c.req.param('id') });
  if (!parsed.success) {
    throw new AppException(400, formatValidationMessage(parsed.error));
  }
  return parsed.data;
}

export function parseListContextsRequest(c: Context): ListContextsQueryDto {
  const normalizeOptional = (raw: string | undefined): string | undefined => {
    if (raw === undefined) {
      return undefined;
    }
    const trimmed = raw.trim();
    return trimmed === '' ? undefined : trimmed;
  };

  const parsed = listContextsQuerySchema.safeParse({
    workspace_id: normalizeOptional(c.req.query('workspace_id')),
    source_type: normalizeOptional(c.req.query('source_type')),
    ai_status: normalizeOptional(c.req.query('ai_status')),
    scope: normalizeOptional(c.req.query('scope')),
    q: normalizeOptional(c.req.query('q')),
    limit: normalizeOptional(c.req.query('limit')),
    offset: normalizeOptional(c.req.query('offset')),
  });

  if (!parsed.success) {
    throw new AppException(400, formatValidationMessage(parsed.error));
  }

  return parsed.data;
}

export async function parseRegisterContextRequest(c: Context): Promise<RegisterContextDto> {
  const rawBody = await readJsonBody(c);
  const parsed = registerContextBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new AppException(400, formatValidationMessage(parsed.error));
  }

  const rawText = parsed.data.raw_text ?? null;
  let contentHash = parsed.data.content_hash?.toLowerCase();

  if (!contentHash && rawText !== null) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawText));
    contentHash = Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  }

  if (!contentHash) {
    throw new AppException(400, 'Unable to determine content_hash');
  }

  return {
    workspace_id: parsed.data.workspace_id ?? null,
    file_name: parsed.data.file_name,
    source_type: parsed.data.source_type,
    storage_path: parsed.data.storage_path ?? null,
    mime_type: parsed.data.mime_type ?? null,
    file_size: parsed.data.file_size ?? null,
    content_hash: contentHash,
    raw_text: rawText,
    scope: parsed.data.scope ?? 'library',
  };
}

export async function parseUploadContextRequest(c: Context): Promise<UploadContextDto> {
  let body: Record<string, string | File>;
  try {
    body = await c.req.parseBody();
  } catch {
    throw new AppException(400, 'Request body must be valid multipart/form-data');
  }

  const rawFile = body['file'];
  if (!(rawFile instanceof File)) {
    throw new AppException(400, 'Field "file" (multipart file) is required');
  }

  if (rawFile.size === 0) {
    throw new AppException(400, 'Uploaded file cannot be empty');
  }

  if (rawFile.size > MAX_UPLOAD_BYTES) {
    throw new AppException(413, 'Ukuran berkas melebihi batas maksimal 15 MB');
  }

  const rawWorkspaceId = body['workspace_id'];
  let workspaceId: string | null = null;
  if (typeof rawWorkspaceId === 'string' && rawWorkspaceId.trim() !== '') {
    const parsedWs = z.uuid('Field "workspace_id" must be a valid UUID').safeParse(
      rawWorkspaceId.trim(),
    );
    if (!parsedWs.success) {
      throw new AppException(400, formatValidationMessage(parsedWs.error));
    }
    workspaceId = parsedWs.data;
  }

  const rawScope = body['scope'];
  let scope: ContextFileScope = 'library';
  if (typeof rawScope === 'string' && rawScope.trim() !== '') {
    const parsedScope = contextFileScopeSchema.safeParse(rawScope.trim());
    if (!parsedScope.success) {
      throw new AppException(400, formatValidationMessage(parsedScope.error));
    }
    scope = parsedScope.data;
  }

  const fileName = rawFile.name.trim() || 'unnamed-file';
  const mimeType = rawFile.type || 'application/octet-stream';
  const sourceType = inferSourceType(fileName, mimeType);
  const bytes = new Uint8Array(await rawFile.arrayBuffer());

  return {
    workspace_id: workspaceId,
    file_name: fileName,
    mime_type: resolveStoredMimeType(sourceType, fileName, mimeType),
    file_size: rawFile.size,
    source_type: sourceType,
    scope,
    bytes,
  };
}
