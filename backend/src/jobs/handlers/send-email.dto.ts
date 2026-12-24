import type { ApprovalActionType } from '../../modules/approvals/approvals.dto.js';
import type { SendEmailJobPayload } from '../job-queue.dto.js';

export interface ContactEmailContext {
  readonly action_type: ApprovalActionType;
  readonly title: string;
  readonly payload: Record<string, unknown>;
  readonly total_amount: number | null;
  readonly workspace_name: string;
  readonly contact_name: string | null;
  readonly contact_email: string | null;
  readonly owner_email: string | null;
  readonly gmail_email: string | null;
  readonly gmail_refresh_token: string | null;
  readonly already_handled: boolean;
}

export interface OwnerEmailContext {
  readonly title: string;
  readonly body: string;
  readonly owner_email: string | null;
  readonly notify_email: boolean;
  readonly already_sent: boolean;
}

export interface ContactEmailResult {
  readonly event: 'email_sent' | 'email_skipped' | 'email_failed';
  readonly metadata: Record<string, unknown>;
  readonly title: string;
  readonly body: string;
}

export interface SendEmailRepository {
  findContactEmail(job: SendEmailJobPayload): Promise<ContactEmailContext | null>;
  findOwnerEmail(job: SendEmailJobPayload): Promise<OwnerEmailContext | null>;
  recordContactResult(job: SendEmailJobPayload, result: ContactEmailResult): Promise<void>;
  recordOwnerEmailSent(job: SendEmailJobPayload, messageId: string): Promise<void>;
  updateProgress(jobId: string, workerId: string, progress: number): Promise<void>;
}
