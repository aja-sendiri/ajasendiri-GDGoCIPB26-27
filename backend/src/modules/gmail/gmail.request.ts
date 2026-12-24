import type { Context } from 'hono';
import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import type {
  ConnectGmailDto,
  ListGmailMessagesQueryDto,
  UpdateGmailSettingsDto,
} from './gmail.dto.js';

const connectGmailSchema = z.object({
  code: z.string().min(1).max(2048),
  state: z.string().min(1).max(2048),
});

const updateGmailSettingsSchema = z
  .object({
    attachment_workspace_id: z.uuid('ID workspace tidak valid.').nullable().optional(),
    sync_enabled: z.boolean().optional(),
  })
  .refine(
    (data) => data.attachment_workspace_id !== undefined || data.sync_enabled !== undefined,
    { message: 'Minimal satu pengaturan Gmail harus diubah.' },
  );

const messageIdParamSchema = z.object({
  id: z.uuid('ID pesan Gmail tidak valid.'),
});

const listMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
  q: z.string().trim().max(100).optional(),
  has_attachments: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

export async function parseConnectGmailRequest(c: Context): Promise<ConnectGmailDto> {
  const body: unknown = await c.req.json().catch(() => null);
  const parsed = connectGmailSchema.safeParse(body);
  if (!parsed.success) {
    throw new AppException(400, 'Data koneksi Gmail tidak valid.');
  }
  return parsed.data;
}

export async function parseUpdateGmailSettingsRequest(
  c: Context,
): Promise<UpdateGmailSettingsDto> {
  const body: unknown = await c.req.json().catch(() => null);
  const parsed = updateGmailSettingsSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new AppException(400, firstIssue?.message ?? 'Pengaturan Gmail tidak valid.');
  }
  return parsed.data;
}

export function parseListGmailMessagesRequest(c: Context): ListGmailMessagesQueryDto {
  const rawLimit = c.req.query('limit');
  const rawOffset = c.req.query('offset');
  const rawQuery = c.req.query('q');
  const rawHasAttachments = c.req.query('has_attachments');

  const parsed = listMessagesQuerySchema.safeParse({
    limit: rawLimit === undefined || rawLimit === '' ? undefined : rawLimit,
    offset: rawOffset === undefined || rawOffset === '' ? undefined : rawOffset,
    q: rawQuery === undefined || rawQuery.trim() === '' ? undefined : rawQuery,
    has_attachments:
      rawHasAttachments === undefined || rawHasAttachments === '' ? undefined : rawHasAttachments,
  });

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new AppException(400, firstIssue?.message ?? 'Parameter daftar pesan tidak valid.');
  }
  return parsed.data;
}

export function parseGmailMessageIdParam(c: Context): string {
  const parsed = messageIdParamSchema.safeParse({ id: c.req.param('id') });
  if (!parsed.success) {
    throw new AppException(400, 'ID pesan Gmail tidak valid.');
  }
  return parsed.data.id;
}
