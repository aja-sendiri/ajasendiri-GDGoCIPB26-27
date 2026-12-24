import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '@/config/env';

export const supabase: SupabaseClient | null =
  env.isSupabaseConfigured && env.supabaseUrl !== null && env.supabaseAnonKey !== null
    ? createClient(env.supabaseUrl, env.supabaseAnonKey, {
        auth: {
          flowType: 'pkce',
          detectSessionInUrl: globalThis.location?.pathname !== '/settings/gmail',
          persistSession: true,
          autoRefreshToken: true,
        },
      })
    : null;
