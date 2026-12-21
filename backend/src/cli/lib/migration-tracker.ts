import type { SQL, TransactionSQL } from 'bun';

export interface AppliedMigration {
  readonly id: number;
  readonly migration: string;
  readonly batch: number;
  readonly checksum: string;
  readonly executed_at: Date | string;
}

interface RawAppliedMigrationRow {
  readonly id: number | string;
  readonly migration: string;
  readonly batch: number | string;
  readonly checksum: string;
  readonly executed_at: Date | string;
}

interface RawMaxBatchRow {
  readonly max_batch: number | string | null;
}

const RESET_PUBLIC_SCHEMA_SQL = `
do $$
declare
  obj record;
begin
  for obj in
    select quote_ident(c.relname) as obj_name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'm'
      and not exists (
        select 1 from pg_depend d
        where d.classid = 'pg_class'::regclass
          and d.objid = c.oid
          and d.deptype = 'e'
      )
  loop
    execute 'drop materialized view if exists public.' || obj.obj_name || ' cascade';
  end loop;

  for obj in
    select quote_ident(c.relname) as obj_name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'v'
      and not exists (
        select 1 from pg_depend d
        where d.classid = 'pg_class'::regclass
          and d.objid = c.oid
          and d.deptype = 'e'
      )
  loop
    execute 'drop view if exists public.' || obj.obj_name || ' cascade';
  end loop;

  for obj in
    select quote_ident(t.tablename) as obj_name
    from pg_tables t
    join pg_class c on c.relname = t.tablename
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = t.schemaname
    where t.schemaname = 'public'
      and not exists (
        select 1 from pg_depend d
        where d.classid = 'pg_class'::regclass
          and d.objid = c.oid
          and d.deptype = 'e'
      )
  loop
    execute 'drop table if exists public.' || obj.obj_name || ' cascade';
  end loop;

  for obj in
    select quote_ident(c.relname) as obj_name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'S'
      and not exists (
        select 1 from pg_depend d
        where d.classid = 'pg_class'::regclass
          and d.objid = c.oid
          and d.deptype = 'e'
      )
  loop
    execute 'drop sequence if exists public.' || obj.obj_name || ' cascade';
  end loop;

  for obj in
    select
      p.prokind,
      quote_ident(p.proname) as obj_name,
      pg_get_function_identity_arguments(p.oid) as obj_args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and not exists (
        select 1 from pg_depend d
        where d.classid = 'pg_proc'::regclass
          and d.objid = p.oid
          and d.deptype = 'e'
      )
      and not exists (
        select 1 from pg_event_trigger et
        where et.evtfoid = p.oid
      )
  loop
    if obj.prokind = 'p' then
      execute 'drop procedure if exists public.' || obj.obj_name || '(' || obj.obj_args || ') cascade';
    else
      execute 'drop function if exists public.' || obj.obj_name || '(' || obj.obj_args || ') cascade';
    end if;
  end loop;

  for obj in
    select quote_ident(t.typname) as obj_name
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
      and t.typtype in ('e', 'd')
      and not exists (
        select 1 from pg_depend d
        where d.classid = 'pg_type'::regclass
          and d.objid = t.oid
          and d.deptype = 'e'
      )
  loop
    execute 'drop type if exists public.' || obj.obj_name || ' cascade';
  end loop;
end $$;
`;

export async function ensureTrackerTable(sql: SQL): Promise<void> {
  await sql`create schema if not exists private`;
  await sql`
    create table if not exists private.schema_migrations (
      id bigserial primary key,
      migration text not null unique,
      batch integer not null,
      checksum text not null,
      executed_at timestamptz not null default now()
    )
  `;
}

export async function getAppliedMigrations(sql: SQL): Promise<AppliedMigration[]> {
  const rows = await sql<RawAppliedMigrationRow[]>`
    select id, migration, batch, checksum, executed_at
    from private.schema_migrations
    order by migration asc
  `;

  return rows.map((row) => ({
    id: Number(row.id),
    migration: row.migration,
    batch: Number(row.batch),
    checksum: row.checksum,
    executed_at: row.executed_at,
  }));
}

export async function getNextBatch(sql: SQL): Promise<number> {
  const rows = await sql<RawMaxBatchRow[]>`
    select max(batch) as max_batch
    from private.schema_migrations
  `;

  const currentMax = Number(rows[0]?.max_batch ?? 0);
  return currentMax + 1;
}

export async function recordMigration(
  tx: TransactionSQL,
  migration: string,
  batch: number,
  checksum: string,
): Promise<void> {
  await tx`
    insert into private.schema_migrations (migration, batch, checksum)
    values (${migration}, ${batch}, ${checksum})
  `;
}

export async function deleteMigrationRecord(
  tx: TransactionSQL,
  migration: string,
): Promise<void> {
  await tx`
    delete from private.schema_migrations
    where migration = ${migration}
  `;
}

export async function resetPublicSchemaForFresh(sql: SQL): Promise<void> {
  await sql.unsafe(RESET_PUBLIC_SCHEMA_SQL).simple();
  await ensureTrackerTable(sql);
  await sql`truncate table private.schema_migrations restart identity`;
}
