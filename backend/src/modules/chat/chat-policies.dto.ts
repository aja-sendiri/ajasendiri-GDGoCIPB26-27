import { z } from 'zod';
import type { ApprovalActionType } from '../approvals/approvals.dto.js';

export const AGENT_MODES = ['plan', 'manual', 'auto', 'allow'] as const;
export type AgentMode = (typeof AGENT_MODES)[number];
export const agentModeSchema = z.enum(AGENT_MODES);

export interface WorkspaceActionPolicyRecord {
  readonly id: string;
  readonly user_id: string;
  readonly workspace_id: string;
  readonly action_type: ApprovalActionType;
  readonly allow_mode: 'always';
  readonly created_at: string;
  readonly updated_at: string;
}

export interface ChatSessionPolicyRecord {
  readonly id: string;
  readonly user_id: string;
  readonly workspace_id: string;
  readonly conversation_id: string;
  readonly action_type: ApprovalActionType;
  readonly created_at: string;
}

export interface ActionPolicyRepository {
  listWorkspacePolicies(
    userId: string,
    workspaceId: string,
  ): Promise<WorkspaceActionPolicyRecord[]>;
  isActionAllowed(
    userId: string,
    workspaceId: string,
    conversationId: string,
    actionType: ApprovalActionType,
  ): Promise<boolean>;
  deleteWorkspacePolicy(
    userId: string,
    workspaceId: string,
    actionType: ApprovalActionType,
  ): Promise<boolean>;
}
