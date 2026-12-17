import { Hono } from 'hono';
import { createSupabaseUserClient } from '../lib/supabase.js';
import { requireAuth, type AppVariables } from '../middleware/auth.js';

export const meRoutes = new Hono<{ Variables: AppVariables }>();

meRoutes.use('*', requireAuth);

meRoutes.get('/', async (c) => {
  const user = c.get('user');
  const accessToken = c.get('accessToken');
  const supabase = createSupabaseUserClient(accessToken);

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id, full_name, business_name, telegram_chat_id, created_at, updated_at')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    return c.json(
      {
        error: 'DATABASE_ERROR',
        message: error.message,
      },
      500,
    );
  }

  return c.json({
    user,
    profile,
  });
});
