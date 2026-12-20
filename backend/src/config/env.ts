import { z } from 'zod';

const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val && val.length > 0 ? val : undefined));

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  FRONTEND_URL: z.string().trim().min(1).default('http://localhost:5173'),
  SUPABASE_URL: optionalString,
  SUPABASE_ANON_KEY: optionalString,
  SUPABASE_SERVICE_ROLE_KEY: optionalString,
  GOOGLE_GENERATIVE_AI_API_KEY: optionalString,
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-2.5-flash'),
  TELEGRAM_BOT_TOKEN: optionalString,
  TELEGRAM_WEBHOOK_SECRET: optionalString,
});

export const env = envSchema.parse(process.env);

export function getAllowedOrigins(): string[] {
  return env.FRONTEND_URL.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

export function getIntegrationStatus() {
  return {
    supabase: Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
    supabaseAdmin: Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY),
    gemini: Boolean(env.GOOGLE_GENERATIVE_AI_API_KEY),
    telegram: Boolean(env.TELEGRAM_BOT_TOKEN),
  };
}
