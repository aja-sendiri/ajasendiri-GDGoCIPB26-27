import { z } from 'zod';

const gmailStatusSchema = z.object({
  available: z.boolean(),
  email: z.string().nullable(),
});

const gmailAuthUrlSchema = z.object({
  url: z.string().startsWith('https://accounts.google.com/'),
});

const notificationPreferencesSchema = z.object({ notify_email: z.boolean() });

export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;
export type GmailStatus = z.infer<typeof gmailStatusSchema>;
export type GmailAuthUrl = z.infer<typeof gmailAuthUrlSchema>;

export function isNotificationPreferences(value: unknown): value is NotificationPreferences {
  return notificationPreferencesSchema.safeParse(value).success;
}

export function isGmailStatus(value: unknown): value is GmailStatus {
  return gmailStatusSchema.safeParse(value).success;
}

export function isGmailAuthUrl(value: unknown): value is GmailAuthUrl {
  return gmailAuthUrlSchema.safeParse(value).success;
}
