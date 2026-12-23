import { z } from 'zod';
import { timestampSchema } from '../../lib/db-helpers.js';
import { getSupabaseAdmin } from '../../lib/supabase.js';
import { isDeletableContextStoragePath } from '../contexts/contexts.service.js';
import type { ActionDraftRowDto } from './approvals.dto.js';
import { throwSanitizedApprovalsDbError } from './approvals.mapper.js';

export const CONTEXT_FILES_BUCKET = 'context-files';
export const CONTEXT_SIGNED_URL_TTL_SECONDS = 300;
export const AUDIT_TRAIL_LIMIT = 20;

export interface ApprovalContactSummaryDto {
  readonly id: string;
  readonly name: string;
  readonly phone: string | null;
  readonly email: string | null;
  readonly type: 'supplier' | 'customer';
}

export interface ApprovalContextFileRowDto {
  readonly id: string;
  readonly file_name: string;
  readonly mime_type: string | null;
  readonly file_size: number | null;
  readonly source_type: string;
  readonly storage_path: string | null;
}

export interface ApprovalContextFileSummaryDto {
  readonly id: string;
  readonly file_name: string;
  readonly mime_type: string | null;
  readonly file_size: number | null;
  readonly source_type: string;
  readonly signed_url: string | null;
}

export interface ApprovalAuditTrailItemDto {
  readonly id: string;
  readonly event: string;
  readonly metadata: Record<string, unknown>;
  readonly created_at: string;
}

export interface ApprovalDetailRelationsDto {
  readonly contact: ApprovalContactSummaryDto | null;
  readonly context_file: ApprovalContextFileSummaryDto | null;
  readonly audit_trail: ApprovalAuditTrailItemDto[];
}

export interface ApprovalDetailRepository {
  findContact(
    contactId: string,
    userId: string,
    workspaceId: string,
  ): Promise<ApprovalContactSummaryDto | null>;
  findContextFile(
    contextFileId: string,
    userId: string,
    workspaceId: string,
  ): Promise<ApprovalContextFileRowDto | null>;
  createContextSignedUrl(
    storagePath: string,
    expiresInSeconds: number,
  ): Promise<string | null>;
  listAuditTrail(
    draftId: string,
    userId: string,
    workspaceId: string,
    limit: number,
  ): Promise<ApprovalAuditTrailItemDto[]>;
}

const contactRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  type: z.enum(['supplier', 'customer']),
});

const contextFileRowSchema = z.object({
  id: z.string(),
  file_name: z.string(),
  mime_type: z.string().nullable(),
  file_size: z
    .union([z.number(), z.string()])
    .nullable()
    .transform((value) => {
      if (value === null) {
        return null;
      }
      const parsed = typeof value === 'number' ? value : Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    }),
  source_type: z.string(),
  storage_path: z.string().nullable(),
});

const auditLogRowSchema = z.object({
  id: z.string(),
  event: z.string(),
  metadata: z.record(z.string(), z.unknown()).default({}),
  created_at: timestampSchema,
});

const auditLogRowsSchema = z.array(auditLogRowSchema);

const FORBIDDEN_AUDIT_METADATA_KEYS = new Set([
  'user_id',
  'workspace_id',
  'idempotency_key',
  'storage_path',
  'password',
  'token',
  'secret',
  '__proto__',
  'constructor',
  'prototype',
]);

function sanitizeAuditValue(value: unknown, depth = 0): unknown {
  if (depth > 4) {
    return null;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => sanitizeAuditValue(entry, depth + 1));
  }
  if (typeof value === 'object' && value !== null) {
    const proto: unknown = Object.getPrototypeOf(value);
    if (proto === Object.prototype || proto === null) {
      return sanitizeAuditMetadata(value as Record<string, unknown>, depth + 1);
    }
    return null;
  }
  return value;
}

export function sanitizeAuditMetadata(
  metadata: Record<string, unknown>,
  depth = 0,
): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (FORBIDDEN_AUDIT_METADATA_KEYS.has(key)) {
      continue;
    }
    sanitized[key] = sanitizeAuditValue(value, depth);
  }
  return sanitized;
}

export const supabaseApprovalDetailRepository: ApprovalDetailRepository = {
  async findContact(contactId, userId, workspaceId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('contacts')
      .select('id, name, phone, email, type')
      .eq('id', contactId)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .maybeSingle();

    if (error !== null) {
      throwSanitizedApprovalsDbError('findContact', error);
    }
    if (data === null) {
      return null;
    }
    const parsed = contactRowSchema.safeParse(data);
    return parsed.success ? parsed.data : null;
  },

  async findContextFile(contextFileId, userId, workspaceId) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('context_files')
      .select('id, file_name, mime_type, file_size, source_type, storage_path')
      .eq('id', contextFileId)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .maybeSingle();

    if (error !== null) {
      throwSanitizedApprovalsDbError('findContextFile', error);
    }
    if (data === null) {
      return null;
    }
    const parsed = contextFileRowSchema.safeParse(data);
    return parsed.success ? parsed.data : null;
  },

  async createContextSignedUrl(storagePath, expiresInSeconds) {
    try {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase.storage
        .from(CONTEXT_FILES_BUCKET)
        .createSignedUrl(storagePath, expiresInSeconds);

      if (error !== null || data === null) {
        console.error(
          JSON.stringify({
            scope: 'approvals_detail',
            operation: 'create_signed_url',
            ok: false,
          }),
        );
        return null;
      }

      return typeof data.signedUrl === 'string' && data.signedUrl.trim() !== ''
        ? data.signedUrl
        : null;
    } catch {
      console.error(
        JSON.stringify({
          scope: 'approvals_detail',
          operation: 'create_signed_url',
          ok: false,
        }),
      );
      return null;
    }
  },

  async listAuditTrail(draftId, userId, workspaceId, limit) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('audit_logs')
      .select('id, event, metadata, created_at')
      .eq('entity_type', 'action_draft')
      .eq('entity_id', draftId)
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error !== null) {
      throwSanitizedApprovalsDbError('listAuditTrail', error);
    }

    const parsed = auditLogRowsSchema.safeParse(data ?? []);
    if (!parsed.success) {
      return [];
    }
    return parsed.data.map((row) => ({
      id: row.id,
      event: row.event,
      metadata: sanitizeAuditMetadata(row.metadata),
      created_at: row.created_at,
    }));
  },
};

export interface ResolveApprovalDetailOptions {
  readonly isDefaultWorkspace?: boolean | undefined;
  readonly repo?: ApprovalDetailRepository | undefined;
}

export async function resolveApprovalDetailRelations(
  draft: Pick<ActionDraftRowDto, 'id' | 'contact_id' | 'context_file_id'>,
  userId: string,
  workspaceId: string,
  options: ResolveApprovalDetailOptions = {},
): Promise<ApprovalDetailRelationsDto> {
  const repo = options.repo ?? supabaseApprovalDetailRepository;
  const allowLegacyDefault = options.isDefaultWorkspace === true;

  const [contact, contextFileRow, auditTrail] = await Promise.all([
    draft.contact_id !== undefined && draft.contact_id !== null
      ? repo.findContact(draft.contact_id, userId, workspaceId)
      : Promise.resolve(null),
    draft.context_file_id !== undefined && draft.context_file_id !== null
      ? repo.findContextFile(draft.context_file_id, userId, workspaceId)
      : Promise.resolve(null),
    repo.listAuditTrail(draft.id, userId, workspaceId, AUDIT_TRAIL_LIMIT),
  ]);

  let contextFile: ApprovalContextFileSummaryDto | null = null;
  if (contextFileRow !== null) {
    let signedUrl: string | null = null;
    if (
      contextFileRow.storage_path !== null &&
      isDeletableContextStoragePath(
        contextFileRow.storage_path,
        userId,
        workspaceId,
        allowLegacyDefault,
      )
    ) {
      try {
        signedUrl = await repo.createContextSignedUrl(
          contextFileRow.storage_path,
          CONTEXT_SIGNED_URL_TTL_SECONDS,
        );
      } catch {
        console.error(
          JSON.stringify({
            scope: 'approvals_detail',
            operation: 'create_signed_url',
            ok: false,
          }),
        );
        signedUrl = null;
      }
    }

    contextFile = {
      id: contextFileRow.id,
      file_name: contextFileRow.file_name,
      mime_type: contextFileRow.mime_type,
      file_size: contextFileRow.file_size,
      source_type: contextFileRow.source_type,
      signed_url: signedUrl,
    };
  }

  return {
    contact,
    context_file: contextFile,
    audit_trail: auditTrail.map((entry) => ({
      id: entry.id,
      event: entry.event,
      metadata: sanitizeAuditMetadata(entry.metadata),
      created_at: entry.created_at,
    })),
  };
}
