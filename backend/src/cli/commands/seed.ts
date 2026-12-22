import { getSupabaseAdmin } from '../../lib/supabase.js';

const DEFAULT_TEST_EMAIL = 'demo@artha.local';
const DEFAULT_TEST_PASSWORD = 'ArthaDemo123!';
const DEFAULT_FULL_NAME = 'Artha Test Owner';
const DEFAULT_BUSINESS_NAME = 'Artha Test Store';

export interface SeedCredentials {
  readonly email: string;
  readonly password: string;
}

function resolveSeedCredentials(): SeedCredentials {
  const email = (process.env.SEED_TEST_EMAIL?.trim() || DEFAULT_TEST_EMAIL).toLowerCase();
  const password = process.env.SEED_TEST_PASSWORD?.trim() || DEFAULT_TEST_PASSWORD;
  if (password.length < 6) {
    throw new Error('SEED_TEST_PASSWORD must be at least 6 characters.');
  }
  return { email, password };
}

export async function runSeed(): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { email, password } = resolveSeedCredentials();

  const { data: listData, error: listError } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });
  if (listError !== null) {
    throw new Error(`Failed to list auth users: ${listError.message}`);
  }

  const existingUser = listData.users.find((user) => user.email?.toLowerCase() === email);
  let userId: string;
  let action: 'created' | 'updated';

  if (existingUser !== undefined) {
    const { data: updatedData, error: updateError } = await supabase.auth.admin.updateUserById(
      existingUser.id,
      {
        password,
        email_confirm: true,
        user_metadata: {
          full_name: DEFAULT_FULL_NAME,
          business_name: DEFAULT_BUSINESS_NAME,
        },
      },
    );
    if (updateError !== null || updatedData.user === null) {
      throw new Error(`Failed to update test user: ${updateError?.message ?? 'Unknown error'}`);
    }
    userId = updatedData.user.id;
    action = 'updated';
  } else {
    const { data: createdData, error: createError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: DEFAULT_FULL_NAME,
        business_name: DEFAULT_BUSINESS_NAME,
      },
    });
    if (createError !== null || createdData.user === null) {
      throw new Error(`Failed to create test user: ${createError?.message ?? 'Unknown error'}`);
    }
    userId = createdData.user.id;
    action = 'created';
  }

  const { error: profileError } = await supabase.from('profiles').upsert(
    {
      id: userId,
      full_name: DEFAULT_FULL_NAME,
      business_name: DEFAULT_BUSINESS_NAME,
    },
    { onConflict: 'id' },
  );
  if (profileError !== null) {
    throw new Error(`Failed to upsert test profile: ${profileError.message}`);
  }

  console.log(`Test user ${action}:`);
  console.log(`  ID:       ${userId}`);
  console.log(`  Email:    ${email}`);
  console.log(`  Password: ${password}`);
}
