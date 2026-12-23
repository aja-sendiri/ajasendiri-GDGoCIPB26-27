import { z } from 'zod';

const gmailStatusSchema = z.object({
  available: z.boolean(),
  email: z.string().nullable(),
});

const gmailAuthUrlSchema = z.object({
  url: z.string().startsWith('https://accounts.google.com/'),
});

export type GmailStatus = z.infer<typeof gmailStatusSchema>;
export type GmailAuthUrl = z.infer<typeof gmailAuthUrlSchema>;

export function isGmailStatus(value: unknown): value is GmailStatus {
  return gmailStatusSchema.safeParse(value).success;
}

export function isGmailAuthUrl(value: unknown): value is GmailAuthUrl {
  return gmailAuthUrlSchema.safeParse(value).success;
}
