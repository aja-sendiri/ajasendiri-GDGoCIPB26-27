import { z } from 'zod';

const gmailStatusSchema = z.object({
  available: z.boolean(),
  email: z.string().nullable(),
  can_read_inbox: z.boolean().default(false),
  needs_reconnect: z.boolean().default(false),
  granted_scopes: z.array(z.string()).default([]),
  attachment_workspace_id: z.string().nullable().default(null),
  sync_enabled: z.boolean().default(false),
  last_synced_at: z.string().nullable().default(null),
  last_sync_error: z.string().nullable().default(null),
});

const gmailAuthUrlSchema = z.object({
  url: z.string().startsWith('https://accounts.google.com/'),
});

const gmailSyncResponseSchema = z.object({
  job_id: z.string().min(1),
  status: z.enum(['queued', 'already_queued']),
});

const gmailAttachmentSchema = z.object({
  id: z.string(),
  gmail_attachment_id: z.string(),
  file_name: z.string(),
  mime_type: z.string(),
  file_size: z.number().int().nonnegative(),
  context_file_id: z.string().nullable(),
  extraction_status: z.enum(['pending', 'extracted', 'skipped', 'failed']),
  created_at: z.string(),
});

const gmailMessageSummarySchema = z.object({
  id: z.string(),
  gmail_message_id: z.string(),
  gmail_thread_id: z.string(),
  sender: z.string(),
  subject: z.string(),
  snippet: z.string(),
  received_at: z.string(),
  has_attachments: z.boolean(),
  created_at: z.string(),
});

const gmailMessagesListSchema = z.object({
  items: z.array(gmailMessageSummarySchema),
  meta: z.object({
    total: z.number().int().nonnegative(),
    limit: z.number().int().positive(),
    offset: z.number().int().nonnegative(),
  }),
});

const gmailMessageDetailSchema = gmailMessageSummarySchema.extend({
  body_text: z.string(),
  attachments: z.array(gmailAttachmentSchema),
});

const notificationPreferencesSchema = z.object({ notify_email: z.boolean() });

const auditLogsSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      entity_type: z.string(),
      entity_id: z.string().nullable(),
      event: z.string(),
      created_at: z.string(),
    }),
  ),
});

export type AuditLogs = z.infer<typeof auditLogsSchema>;
export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;
export type GmailStatus = z.infer<typeof gmailStatusSchema>;
export type GmailAuthUrl = z.infer<typeof gmailAuthUrlSchema>;
export type GmailSyncResponse = z.infer<typeof gmailSyncResponseSchema>;
export type GmailAttachment = z.infer<typeof gmailAttachmentSchema>;
export type GmailMessageSummary = z.infer<typeof gmailMessageSummarySchema>;
export type GmailMessagesList = z.infer<typeof gmailMessagesListSchema>;
export type GmailMessageDetail = z.infer<typeof gmailMessageDetailSchema>;

export function isAuditLogs(value: unknown): value is AuditLogs {
  return auditLogsSchema.safeParse(value).success;
}

export function isNotificationPreferences(value: unknown): value is NotificationPreferences {
  return notificationPreferencesSchema.safeParse(value).success;
}

export function isGmailStatus(value: unknown): value is GmailStatus {
  return gmailStatusSchema.safeParse(value).success;
}

export function isGmailAuthUrl(value: unknown): value is GmailAuthUrl {
  return gmailAuthUrlSchema.safeParse(value).success;
}

export function isGmailSyncResponse(value: unknown): value is GmailSyncResponse {
  return gmailSyncResponseSchema.safeParse(value).success;
}

export function isGmailMessagesList(value: unknown): value is GmailMessagesList {
  return gmailMessagesListSchema.safeParse(value).success;
}

export function isGmailMessageDetail(value: unknown): value is GmailMessageDetail {
  return gmailMessageDetailSchema.safeParse(value).success;
}
