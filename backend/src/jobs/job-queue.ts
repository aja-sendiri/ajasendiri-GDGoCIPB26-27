import { SQL } from 'bun';
import { AppException } from '../exceptions/app-exception.js';
import { parsePostgresUrl } from '../lib/db-helpers.js';
import type { JobQueue } from './job-queue.dto.js';
import { createBunSqlExecutor, createPostgresJobQueue } from './postgres-job-queue.js';

let cachedSqlClient: SQL | null = null;
let cachedJobQueue: JobQueue | null = null;

function resolveDatabaseUrl(): string {
  const result = parsePostgresUrl(process.env.DATABASE_URL);
  if (!result.ok) {
    if (result.reason === 'missing') {
      throw new AppException(503, 'DATABASE_URL is not configured on this server.');
    }
    if (result.reason === 'invalid') {
      throw new AppException(503, 'DATABASE_URL is not a valid postgres URI.');
    }
    throw new AppException(503, 'DATABASE_URL must use postgres or postgresql protocol.');
  }

  return result.url;
}

export function getJobSqlClient(): SQL {
  if (cachedSqlClient !== null) {
    return cachedSqlClient;
  }

  cachedSqlClient = new SQL(resolveDatabaseUrl(), {
    prepare: false,
    max: 5,
  });

  return cachedSqlClient;
}

export function getJobQueue(): JobQueue {
  if (cachedJobQueue !== null) {
    return cachedJobQueue;
  }

  const executor = createBunSqlExecutor(getJobSqlClient());
  cachedJobQueue = createPostgresJobQueue(executor);
  return cachedJobQueue;
}

export async function closeJobQueue(): Promise<void> {
  const sql = cachedSqlClient;
  cachedSqlClient = null;
  cachedJobQueue = null;
  if (sql !== null) {
    await sql.close();
  }
}
