import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import { timestampSchema } from '../../lib/db-helpers.js';
import { getSupabaseAdmin } from '../../lib/supabase.js';
import { approvalActionTypeSchema } from '../approvals/approvals.request.js';
import type {
  ActionPolicyRepository,
  WorkspaceActionPolicyRecord,
} from './chat-policies.dto.js';

const WORKSPACE_POLICY_COLUMNS =
  'id, user_id, workspace_id, action_type, allow_mode, created_at, updated_at';

const workspacePolicyRowSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  workspace_id: z.string(),
  action_type: approvalActionTypeSchema,
  allow_mode: z.literal('always'),
  created_at: timestampSchema,
  updated_at: timestampSchema,
});

function logAndThrowPolicyError(
  operation: string,
  error: { readonly code?: string | null },
  publicMessage: string,
): never {
  console.error(
    JSON.stringify({
      scope: 'chat_policies',
      operation,
      code: error.code ?? null,
    }),
  );
  throw new AppException(500, publicMessage);
}

export function createSupabaseActionPolicyRepository(): ActionPolicyRepository {
  return {
    async listWorkspacePolicies(userId, workspaceId): Promise<WorkspaceActionPolicyRecord[]> {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('workspace_action_policies')
        .select(WORKSPACE_POLICY_COLUMNS)
        .eq('user_id', userId)
        .eq('workspace_id', workspaceId)
        .order('action_type', { ascending: true });

      if (error !== null) {
        logAndThrowPolicyError(
          'listWorkspacePolicies',
          error,
          'Gagal memuat daftar izin aksi workspace.',
        );
      }

      const parsed = z.array(workspacePolicyRowSchema).safeParse(data ?? []);
      if (!parsed.success) {
        throw new AppException(500, 'Data izin aksi workspace tidak valid.');
      }
      return parsed.data;
    },

    async isActionAllowed(userId, workspaceId, conversationId, actionType): Promise<boolean> {
      const supabase = getSupabaseAdmin();
      const [sessionRes, workspaceRes] = await Promise.all([
        supabase
          .from('chat_session_policies')
          .select('id')
          .eq('user_id', userId)
          .eq('workspace_id', workspaceId)
          .eq('conversation_id', conversationId)
          .eq('action_type', actionType)
          .maybeSingle(),
        supabase
          .from('workspace_action_policies')
          .select('id')
          .eq('user_id', userId)
          .eq('workspace_id', workspaceId)
          .eq('action_type', actionType)
          .maybeSingle(),
      ]);

      const policyError = sessionRes.error ?? workspaceRes.error;
      if (policyError !== null) {
        logAndThrowPolicyError(
          'isActionAllowed',
          policyError,
          'Gagal memeriksa izin aksi.',
        );
      }

      return sessionRes.data !== null || workspaceRes.data !== null;
    },

    async deleteWorkspacePolicy(userId, workspaceId, actionType): Promise<boolean> {
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase
        .from('workspace_action_policies')
        .delete()
        .eq('user_id', userId)
        .eq('workspace_id', workspaceId)
        .eq('action_type', actionType)
        .select('id');

      if (error !== null) {
        logAndThrowPolicyError(
          'deleteWorkspacePolicy',
          error,
          'Gagal mencabut izin aksi workspace.',
        );
      }

      return Array.isArray(data) && data.length > 0;
    },
  };
}

export const defaultActionPolicyRepository: ActionPolicyRepository =
  createSupabaseActionPolicyRepository();
