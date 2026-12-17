const rawApiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
const rawSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const rawSupabaseAnonKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
)?.trim();

export const clientEnv = {
  apiUrl: (rawApiUrl && rawApiUrl.length > 0 ? rawApiUrl : 'http://localhost:3000').replace(
    /\/+$/,
    '',
  ),
  supabaseUrl: rawSupabaseUrl && rawSupabaseUrl.length > 0 ? rawSupabaseUrl : null,
  supabaseAnonKey:
    rawSupabaseAnonKey && rawSupabaseAnonKey.length > 0 ? rawSupabaseAnonKey : null,
};

export const isSupabaseConfigured = Boolean(
  clientEnv.supabaseUrl && clientEnv.supabaseAnonKey,
);
