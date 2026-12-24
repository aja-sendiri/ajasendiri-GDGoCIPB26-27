import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import { getJobSqlClient } from '../../jobs/job-queue.js';
import { createBunSqlExecutor } from '../../jobs/postgres-job-queue.js';
import { getSupabaseAdmin } from '../../lib/supabase.js';
import {
  DEFAULT_WORKSPACE_ICON,
  type CreateWorkspaceDto,
  type DeleteWorkspaceResult,
  type UpdateWorkspaceDto,
  type WorkspaceRowDto,
  type WorkspacesRepository,
} from './workspaces.dto.js';
import { deriveWorkspaceSlug } from './workspaces.request.js';
import {
  WORKSPACE_COLUMNS,
  parseStoragePaths,
  parseWorkspaceRow,
  parseWorkspaceRows,
} from './workspaces.row-mappers.js';
import { removeContextFilesInChunks } from './workspaces.storage.js';

export const supabaseWorkspacesRepository: WorkspacesRepository = {
  async listByOwner(ownerId: string): Promise<WorkspaceRowDto[]> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('workspaces')
      .select(WORKSPACE_COLUMNS)
      .eq('owner_id', ownerId)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: true });

    if (error !== null) {
      throw new AppException(500, 'Gagal memuat daftar workspace.');
    }

    return parseWorkspaceRows(data ?? []);
  },

  async findByIdForOwner(
    workspaceId: string,
    ownerId: string,
  ): Promise<WorkspaceRowDto | null> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('workspaces')
      .select(WORKSPACE_COLUMNS)
      .eq('id', workspaceId)
      .eq('owner_id', ownerId)
      .maybeSingle();

    if (error !== null) {
      throw new AppException(500, 'Gagal memverifikasi akses workspace.');
    }

    if (data === null) {
      return null;
    }

    return parseWorkspaceRow(data);
  },

  async ensureDefaultForOwner(
    ownerId: string,
    defaultName: string,
  ): Promise<WorkspaceRowDto> {
    const sql = getJobSqlClient();
    return sql.begin(async (tx) => {
      const executor = createBunSqlExecutor(tx);
      await executor.query(
        'select pg_advisory_xact_lock(hashtextextended($1, 0))',
        [`workspace:default:${ownerId}`],
      );

      const existingDefault = await executor.query(
        `select ${WORKSPACE_COLUMNS}
         from public.workspaces
         where owner_id = $1 and is_default = true
         limit 1`,
        [ownerId],
      );
      if (existingDefault[0] !== undefined) {
        return parseWorkspaceRow(existingDefault[0]);
      }

      const existingAny = await executor.query(
        `select ${WORKSPACE_COLUMNS}
         from public.workspaces
         where owner_id = $1
         order by created_at asc
         limit 1`,
        [ownerId],
      );
      if (existingAny[0] !== undefined) {
        const existingRow = parseWorkspaceRow(existingAny[0]);
        const promoted = await executor.query(
          `update public.workspaces
           set is_default = true
           where id = $1 and owner_id = $2
           returning ${WORKSPACE_COLUMNS}`,
          [existingRow.id, ownerId],
        );
        return parseWorkspaceRow(promoted[0] ?? existingRow);
      }

      let resolvedName = defaultName.trim().slice(0, 80);
      if (resolvedName === '' || resolvedName === 'Workspace Utama') {
        const profileRows = await executor.query(
          `select business_name
           from public.profiles
           where id = $1
           limit 1`,
          [ownerId],
        );
        const parsedProfile = z
          .array(z.object({ business_name: z.string().nullable() }))
          .safeParse(profileRows);
        const rawBusinessName = parsedProfile.success
          ? (parsedProfile.data[0]?.business_name ?? null)
          : null;
        if (rawBusinessName !== null && rawBusinessName.trim() !== '') {
          resolvedName = rawBusinessName.trim().slice(0, 80);
        }
      }
      const normalizedName = resolvedName || 'Workspace Utama';
      const slug = deriveWorkspaceSlug(normalizedName);
      const inserted = await executor.query(
        `insert into public.workspaces (owner_id, name, slug, icon, is_default)
         values ($1, $2, $3, $4, true)
         on conflict (owner_id) where is_default = true do nothing
         returning ${WORKSPACE_COLUMNS}`,
        [ownerId, normalizedName, slug, DEFAULT_WORKSPACE_ICON],
      );
      if (inserted[0] !== undefined) {
        return parseWorkspaceRow(inserted[0]);
      }

      const raced = await executor.query(
        `select ${WORKSPACE_COLUMNS}
         from public.workspaces
         where owner_id = $1 and is_default = true
         limit 1`,
        [ownerId],
      );
      if (raced[0] === undefined) {
        throw new AppException(500, 'Gagal menyiapkan workspace default.');
      }
      return parseWorkspaceRow(raced[0]);
    });
  },

  async create(ownerId: string, input: CreateWorkspaceDto): Promise<WorkspaceRowDto> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('workspaces')
      .insert({
        owner_id: ownerId,
        name: input.name,
        slug: input.slug,
        icon: input.icon,
        is_default: false,
      })
      .select(WORKSPACE_COLUMNS)
      .single();

    if (error !== null) {
      throw new AppException(500, 'Gagal membuat workspace baru.');
    }

    return parseWorkspaceRow(data);
  },

  async updateAtomic(
    workspaceId: string,
    ownerId: string,
    input: UpdateWorkspaceDto,
  ): Promise<WorkspaceRowDto | null> {
    const sql = getJobSqlClient();
    return sql.begin(async (tx) => {
      const executor = createBunSqlExecutor(tx);
      await executor.query(
        'select pg_advisory_xact_lock(hashtextextended($1, 0))',
        [`workspace:default:${ownerId}`],
      );

      const currentRows = await executor.query(
        `select ${WORKSPACE_COLUMNS}
         from public.workspaces
         where id = $1 and owner_id = $2
         for update`,
        [workspaceId, ownerId],
      );
      if (currentRows[0] === undefined) {
        return null;
      }

      if (input.is_default === true) {
        await executor.query(
          `update public.workspaces
           set is_default = false
           where owner_id = $1
             and id <> $2
             and is_default = true`,
          [ownerId, workspaceId],
        );
      }

      const assignments: string[] = [];
      const values: unknown[] = [];

      if (input.name !== undefined) {
        values.push(input.name);
        assignments.push(`name = $${values.length}`);
      }
      if (input.slug !== undefined) {
        values.push(input.slug);
        assignments.push(`slug = $${values.length}`);
      }
      if (input.icon !== undefined) {
        values.push(input.icon);
        assignments.push(`icon = $${values.length}`);
      }
      if (input.is_default !== undefined) {
        values.push(input.is_default);
        assignments.push(`is_default = $${values.length}`);
      }

      if (assignments.length === 0) {
        return parseWorkspaceRow(currentRows[0]);
      }

      values.push(workspaceId, ownerId);
      const updatedRows = await executor.query(
        `update public.workspaces
         set ${assignments.join(', ')}
         where id = $${values.length - 1} and owner_id = $${values.length}
         returning ${WORKSPACE_COLUMNS}`,
        values,
      );

      if (updatedRows[0] === undefined) {
        return null;
      }
      return parseWorkspaceRow(updatedRows[0]);
    });
  },

  async deleteAtomic(
    workspaceId: string,
    ownerId: string,
  ): Promise<DeleteWorkspaceResult> {
    const sql = getJobSqlClient();
    return sql.begin(async (tx) => {
      const executor = createBunSqlExecutor(tx);
      await executor.query(
        'select pg_advisory_xact_lock(hashtextextended($1, 0))',
        [`workspace:default:${ownerId}`],
      );

      const lockedRows = await executor.query(
        `select ${WORKSPACE_COLUMNS}
         from public.workspaces
         where owner_id = $1
         for update`,
        [ownerId],
      );
      const workspaces = parseWorkspaceRows(lockedRows);
      const target = workspaces.find((row) => row.id === workspaceId);
      if (target === undefined) {
        return { outcome: 'not_found', storagePaths: [] };
      }
      if (workspaces.length <= 1) {
        return { outcome: 'last_workspace', storagePaths: [] };
      }
      if (target.is_default) {
        return { outcome: 'is_default', storagePaths: [] };
      }

      const fileRows = await executor.query(
        `select cf.storage_path
         from public.context_files cf
         where cf.user_id = $1
           and cf.workspace_id = $2
           and cf.storage_path is not null
           and not exists (
             select 1
             from public.context_files other
             where other.user_id = $1
               and other.workspace_id <> $2
               and other.storage_path = cf.storage_path
           )`,
        [ownerId, workspaceId],
      );
      const storagePaths = parseStoragePaths(fileRows, workspaceId);

      const deletedRows = await executor.query(
        `delete from public.workspaces
         where id = $1 and owner_id = $2
         returning id`,
        [workspaceId, ownerId],
      );
      if (deletedRows.length === 0) {
        return { outcome: 'not_found', storagePaths: [] };
      }
      return { outcome: 'deleted', storagePaths };
    });
  },

  async removeContextFilesFromStorage(paths: readonly string[]): Promise<void> {
    await removeContextFilesInChunks(paths);
  },
};
