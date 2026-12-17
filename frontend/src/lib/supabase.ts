import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { clientEnv, isSupabaseConfigured } from './env';

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(clientEnv.supabaseUrl!, clientEnv.supabaseAnonKey!)
  : null;
