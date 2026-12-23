import { z } from 'zod';

const gmailStatusSchema = z.object({
  available: z.boolean(),
  email: z.string().nullable(),
});

const gmailAuthUrlSchema = z.object({
  url: z.string().startsWith('https://accounts.google.com/'),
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
