import { SQL } from 'bun';
import { AppException } from '../exceptions/app-exception.js';
import type { JobQueue } from './job-queue.dto.js';
import { createBunSqlExecutor, createPostgresJobQueue } from './postgres-job-queue.js';

let cachedSqlClient: SQL | null = null;
let cachedJobQueue: JobQueue | null = null;

function resolveDatabaseUrl(): string {
  const rawUrl = process.env.DATABASE_URL?.trim() ?? '';
  if (rawUrl === '') {
    throw new AppException(503, 'DATABASE_URL is not configured on this server.');
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new AppException(503, 'DATABASE_URL is not a valid postgres URI.');
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new AppException(503, 'DATABASE_URL must use postgres or postgresql protocol.');
  }

  return rawUrl;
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
