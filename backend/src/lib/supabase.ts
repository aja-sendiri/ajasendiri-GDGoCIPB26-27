import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';
import { AppException } from '../exceptions/app-exception.js';

let cachedAdminClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (cachedAdminClient !== null) {
    return cachedAdminClient;
  }

  if (env.supabaseUrl === '' || env.supabaseServiceRoleKey === '') {
    throw new AppException(
      500,
      'Supabase server configuration missing. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env.',
    );
  }

  cachedAdminClient = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return cachedAdminClient;
}

export function createSupabaseUserClient(accessToken: string): SupabaseClient {
  if (env.supabaseUrl === '' || env.supabaseAnonKey === '') {
    throw new AppException(
      500,
      'Supabase user client configuration missing. Set SUPABASE_URL and SUPABASE_ANON_KEY in backend/.env.',
    );
  }

  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
