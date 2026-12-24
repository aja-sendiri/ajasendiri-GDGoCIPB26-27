import { tool } from 'ai';
import { z } from 'zod';
import { AppException } from '../../../exceptions/app-exception.js';
import type { JobQueue } from '../../../jobs/job-queue.dto.js';
import type {
  ActionDraftRowDto,
  ApprovalsRepository,
  AuditLogInputDto,
} from '../../approvals/approvals.dto.js';
import { approvalActionTypeSchema } from '../../approvals/approvals.request.js';
import type { ActionPolicyRepository, AgentMode } from '../chat-policies.dto.js';
import type { ContactsReadRepository } from './read-tools.js';

export interface DraftToolContext {
  readonly userId: string;
  readonly workspaceId: string;
  readonly sessionId: string;
  readonly messageId: string;
  readonly runId: string;
  readonly mode?: AgentMode | undefined;
  readonly approvalsRepo: ApprovalsRepository;
  readonly contactsRepo: Pick<ContactsReadRepository, 'existsForUser'>;
  readonly policyRepo?: Pick<ActionPolicyRepository, 'isActionAllowed'> | undefined;
  readonly jobQueue?: JobQueue | undefined;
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

function buildDraftToolResult(
  row: ActionDraftRowDto,
  idempotentReplay: boolean,
  autoApproved: boolean,
  message: string,
) {
  return {
    ok: true,
    idempotent_replay: idempotentReplay,
    draft_id: row.id,
    action_type: row.action_type,
    title: row.title,
    summary: row.summary,
    status: row.status,
    duplicate_warning: row.duplicate_warning,
    auto_approved: autoApproved,
    message,
  };
}

function isApprovedLikeStatus(status: ActionDraftRowDto['status']): boolean {
  return status === 'approved' || status === 'executing' || status === 'executed';
}

export function createActionDraftTool(context: DraftToolContext) {
  const mode: AgentMode = context.mode ?? 'manual';

  return tool({
    description:
      'Membuat draf aksi untuk ditinjau pengguna atau diproses sesuai mode izin aktif. Pada mode plan tool ini dinonaktifkan.',
    inputSchema: createActionDraftInputSchema,
    execute: async (input, options) => {
      if (mode === 'plan') {
        return {
          ok: false,
          error:
            'Mode Plan hanya menyusun rencana tanpa membuat draf aksi atau melakukan mutasi data.',
        };
      }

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
        return buildDraftToolResult(
          existing,
          true,
          isApprovedLikeStatus(existing.status),
          'Draf aksi ini sudah pernah dibuat sebelumnya.',
        );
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

      let created: ActionDraftRowDto;
      try {
        created = await context.approvalsRepo.create(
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
      } catch (error: unknown) {
        if (error instanceof AppException && error.statusCode === 409) {
          const raced = await context.approvalsRepo.findByIdempotencyKey(
            idempotencyKey,
            context.userId,
            context.workspaceId,
          );
          if (raced !== null) {
            return buildDraftToolResult(
              raced,
              true,
              isApprovedLikeStatus(raced.status),
              'Draf aksi ini sudah pernah dibuat sebelumnya.',
            );
          }
        }
        throw error;
      }

      let shouldAutoApprove = false;
      if (duplicateWarning === null) {
        if (mode === 'allow') {
          shouldAutoApprove = true;
        } else if (mode === 'auto' && context.policyRepo !== undefined) {
          shouldAutoApprove = await context.policyRepo.isActionAllowed(
            context.userId,
            context.workspaceId,
            context.sessionId,
            data.action_type,
          );
        }
      }

      if (shouldAutoApprove) {
        const reviewedAt = new Date().toISOString();
        const auditEntry: AuditLogInputDto = {
          user_id: context.userId,
          workspace_id: context.workspaceId,
          entity_type: 'action_draft',
          entity_id: created.id,
          event: 'approval_approved',
          metadata: {
            decision: 'approve',
            previous_status: 'pending_review',
            next_status: 'approved',
            reviewed_at: reviewedAt,
            auto_approved: true,
            mode,
          },
        };
        const approved = await context.approvalsRepo.decideWithOutbox(
          created.id,
          'approved',
          reviewedAt,
          context.userId,
          context.workspaceId,
          auditEntry,
          context.jobQueue,
          null,
        );
        if (approved !== null) {
          return buildDraftToolResult(
            approved,
            false,
            true,
            'Draf aksi dibuat dan disetujui otomatis sesuai mode izin aktif.',
          );
        }
      }

      return buildDraftToolResult(
        created,
        false,
        false,
        duplicateWarning !== null
          ? 'Draf aksi dibuat dengan status pending_review karena terindikasi duplikat.'
          : 'Draf aksi berhasil dibuat dengan status pending_review untuk ditinjau pengguna.',
      );
    },
  });
}
