import { tool } from 'ai';
import { z } from 'zod';
import { AppException } from '../../../exceptions/app-exception.js';
import type { ActionDraftRowDto, ApprovalsRepository } from '../../approvals/approvals.dto.js';
import { approvalActionTypeSchema } from '../../approvals/approvals.request.js';
import type { ContactsReadRepository } from './read-tools.js';

export interface DraftToolContext {
  readonly userId: string;
  readonly workspaceId: string;
  readonly sessionId: string;
  readonly messageId: string;
  readonly runId: string;
  readonly approvalsRepo: ApprovalsRepository;
  readonly contactsRepo: Pick<ContactsReadRepository, 'existsForUser'>;
}

export const createActionDraftInputSchema = z.object({
  action_type: approvalActionTypeSchema,
  title: z.string().trim().min(1, 'Judul draf wajib diisi.').max(200),
  summary: z.string().trim().max(1000).nullable().optional(),
  total_amount: z
    .number()
    .finite('Nominal harus berupa angka valid.')
    .positive('Nominal harus lebih besar dari nol.')
    .nullable()
    .optional(),
  confidence_score: z
    .number()
    .finite()
    .min(0, 'Skor keyakinan minimal 0.')
    .max(100, 'Skor keyakinan maksimal 100.')
    .nullable()
    .optional(),
  contact_id: z.uuid('ID kontak tidak valid.').nullable().optional(),
  context_file_id: z.uuid('ID berkas konteks tidak valid.').nullable().optional(),
  payload: z.record(z.string(), z.unknown()).default({}),
});

const FORBIDDEN_PAYLOAD_KEYS = new Set([
  'user_id',
  'workspace_id',
  'status',
  'approved_at',
  'reviewed_at',
  'executed_at',
  'idempotency_key',
  'agent_run_id',
  'session_id',
  'message_id',
  '__proto__',
  'constructor',
  'prototype',
]);

function sanitizeDraftValue(value: unknown, depth = 0): unknown {
  if (depth > 8) {
    return null;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeDraftValue(item, depth + 1));
  }
  if (typeof value === 'object' && value !== null) {
    const proto: unknown = Object.getPrototypeOf(value);
    if (proto === Object.prototype || proto === null) {
      return sanitizeDraftPayload(value as Record<string, unknown>, depth + 1);
    }
  }
  return value;
}

export function sanitizeDraftPayload(
  payload: Record<string, unknown>,
  depth = 0,
): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (FORBIDDEN_PAYLOAD_KEYS.has(key)) {
      continue;
    }
    sanitized[key] = sanitizeDraftValue(value, depth);
  }
  return sanitized;
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function findDuplicateWarning(
  existingPending: readonly ActionDraftRowDto[],
  actionType: string,
  title: string,
  totalAmount: number | null,
): string | null {
  const normalizedTitle = normalizeText(title);
  for (const row of existingPending) {
    if (row.action_type !== actionType) {
      continue;
    }
    const sameTitle = normalizeText(row.title) === normalizedTitle;
    const existingAmount = row.total_amount === null ? null : Number(row.total_amount);
    const sameAmount =
      totalAmount !== null &&
      existingAmount !== null &&
      Number.isFinite(existingAmount) &&
      existingAmount === totalAmount;

    if (sameTitle || sameAmount) {
      return `Terindikasi mirip dengan draf menunggu review: "${row.title}".`;
    }
  }
  return null;
}

export function createActionDraftTool(context: DraftToolContext) {
  return tool({
    description:
      'Membuat draf aksi berstatus pending_review untuk ditinjau dan disetujui manusia. Tool ini tidak mengeksekusi transaksi atau mengubah stok secara langsung.',
    inputSchema: createActionDraftInputSchema,
    execute: async (input, options) => {
      const parsed = createActionDraftInputSchema.safeParse(input);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        return {
          ok: false,
          error:
            firstIssue !== undefined
              ? firstIssue.message
              : 'Masukan draf aksi tidak valid.',
        };
      }

      const data = parsed.data;
      const toolCallId = options.toolCallId.trim() === '' ? 'default' : options.toolCallId.trim();
      const idempotencyKey = `${context.runId}:${toolCallId}`;

      const existing = await context.approvalsRepo.findByIdempotencyKey(
        idempotencyKey,
        context.userId,
        context.workspaceId,
      );
      if (existing !== null) {
        return {
          ok: true,
          idempotent_replay: true,
          draft_id: existing.id,
          status: existing.status,
          duplicate_warning: existing.duplicate_warning,
          message: 'Draf aksi ini sudah pernah dibuat sebelumnya dan menunggu persetujuan.',
        };
      }

      if (data.contact_id !== undefined && data.contact_id !== null) {
        const owned = await context.contactsRepo.existsForUser(
          data.contact_id,
          context.userId,
          context.workspaceId,
        );
        if (!owned) {
          return {
            ok: false,
            error: 'Kontak yang dirujuk tidak ditemukan pada workspace aktif.',
          };
        }
      }

      if (
        data.context_file_id !== undefined &&
        data.context_file_id !== null &&
        context.approvalsRepo.contextFileExists !== undefined
      ) {
        const owned = await context.approvalsRepo.contextFileExists(
          data.context_file_id,
          context.userId,
          context.workspaceId,
        );
        if (!owned) {
          return {
            ok: false,
            error: 'Berkas konteks yang dirujuk tidak ditemukan pada workspace aktif.',
          };
        }
      }

      const pendingDrafts = await context.approvalsRepo.list(
        { status: 'pending_review' },
        context.userId,
        context.workspaceId,
      );
      const totalAmount = data.total_amount ?? null;
      const duplicateWarning = findDuplicateWarning(
        pendingDrafts,
        data.action_type,
        data.title,
        totalAmount,
      );

      try {
        const created = await context.approvalsRepo.create(
          {
            action_type: data.action_type,
            title: data.title,
            summary: data.summary ?? null,
            payload: sanitizeDraftPayload(data.payload),
            confidence_score: data.confidence_score ?? null,
            total_amount: totalAmount,
            idempotency_key: idempotencyKey,
            duplicate_warning: duplicateWarning,
            contact_id: data.contact_id ?? null,
            context_file_id: data.context_file_id ?? null,
            session_id: context.sessionId,
            message_id: context.messageId,
            agent_run_id: context.runId,
          },
          context.userId,
          context.workspaceId,
        );

        return {
          ok: true,
          idempotent_replay: false,
          draft_id: created.id,
          status: created.status,
          duplicate_warning: created.duplicate_warning,
          message:
            'Draf aksi berhasil dibuat dengan status pending_review untuk ditinjau pengguna.',
        };
      } catch (error: unknown) {
        if (error instanceof AppException && error.statusCode === 409) {
          const raced = await context.approvalsRepo.findByIdempotencyKey(
            idempotencyKey,
            context.userId,
            context.workspaceId,
          );
          if (raced !== null) {
            return {
              ok: true,
              idempotent_replay: true,
              draft_id: raced.id,
              status: raced.status,
              duplicate_warning: raced.duplicate_warning,
              message: 'Draf aksi ini sudah pernah dibuat sebelumnya dan menunggu persetujuan.',
            };
          }
        }
        throw error;
      }
    },
  });
}
