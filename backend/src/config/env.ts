export interface EnvConfig {
  readonly port: number;
  readonly frontendUrl: string;
  readonly supabaseUrl: string;
  readonly supabaseServiceRoleKey: string;
}

function parsePort(rawPort: string | undefined): number {
  const parsed = Number(rawPort ?? 3000);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 65535) {
    return 3000;
  }
  return parsed;
}

export const env: EnvConfig = {
  port: parsePort(process.env.PORT),
  frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:5173',
  supabaseUrl: process.env.SUPABASE_URL?.trim() ?? '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '',
};
