import { SQL } from 'bun';

const MIGRATION_ADVISORY_LOCK_ID = 748291645;

export function resolveDatabaseUrl(): string {
  const rawUrl = process.env.DATABASE_URL?.trim() ?? '';
  if (rawUrl === '') {
    throw new Error(
      'Missing DATABASE_URL in backend/.env. Copy the Session pooler URI (port 5432) from Supabase Dashboard -> Connect -> Session pooler.',
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid DATABASE_URL format. Expected a valid postgres:// or postgresql:// URI.');
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('Invalid DATABASE_URL protocol. Expected postgres:// or postgresql://.');
  }

  return rawUrl;
}

export function getSanitizedTarget(databaseUrl: string): string {
  const parsed = new URL(databaseUrl);
  const port = parsed.port === '' ? '5432' : parsed.port;
  const database = parsed.pathname.replace(/^\/+/, '') || 'postgres';
  return `${parsed.hostname}:${port}/${database}`;
}

export function createMigrationSqlClient(databaseUrl: string): SQL {
  return new SQL(databaseUrl, {
    prepare: false,
    max: 1,
  });
}

export async function withMigrationLock<T>(sql: SQL, task: () => Promise<T>): Promise<T> {
  await sql`select pg_advisory_lock(${MIGRATION_ADVISORY_LOCK_ID})`;
  try {
    return await task();
  } finally {
    try {
      await sql`select pg_advisory_unlock(${MIGRATION_ADVISORY_LOCK_ID})`;
    } catch {
      void 0;
    }
  }
}
