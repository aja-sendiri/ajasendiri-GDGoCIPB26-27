import { AppException } from '../../exceptions/app-exception.js';
import { isUniqueViolation } from '../../lib/db-helpers.js';
import type {
  CreateSkillDto,
  ListSkillsQueryDto,
  SkillRecord,
  SkillsRepository,
  UpdateSkillDto,
} from './skills.dto.js';
import { defaultSkillsRepository } from './skills.repository.js';

export { defaultSkillsRepository } from './skills.repository.js';

const BUILTIN_SLUG_ORDER = new Map<string, number>([
  ['stok', 1],
  ['pembelian', 2],
  ['penjualan', 3],
  ['invoice', 4],
  ['tagihan', 5],
]);

function compareSkills(left: SkillRecord, right: SkillRecord): number {
  if (left.is_builtin !== right.is_builtin) {
    return left.is_builtin ? -1 : 1;
  }
  if (left.is_builtin && right.is_builtin) {
    const leftRank = BUILTIN_SLUG_ORDER.get(left.slug) ?? 999;
    const rightRank = BUILTIN_SLUG_ORDER.get(right.slug) ?? 999;
    if (leftRank !== rightRank) {
      return leftRank - rightRank;
    }
    return left.slug.localeCompare(right.slug);
  }
  return right.updated_at.localeCompare(left.updated_at);
}

function resolveVisibleSkills(rows: readonly SkillRecord[]): SkillRecord[] {
  const shadowedBuiltinSlugs = new Set<string>();
  for (const row of rows) {
    if (!row.is_builtin) {
      if (typeof row.overrides_builtin_slug === 'string' && row.overrides_builtin_slug !== '') {
        shadowedBuiltinSlugs.add(row.overrides_builtin_slug);
      }
      shadowedBuiltinSlugs.add(row.slug);
    }
  }
  return rows.filter((row) => !row.is_builtin || !shadowedBuiltinSlugs.has(row.slug));
}

async function assertSlugAvailable(
  userId: string,
  workspaceId: string,
  slug: string,
  repo: SkillsRepository,
  excludeId?: string,
  allowBuiltinSlug?: string,
): Promise<void> {
  const builtin = await repo.findBuiltinBySlug(slug);
  if (builtin !== null && builtin.slug !== allowBuiltinSlug) {
    throw new AppException(409, 'Skill sudah ada.');
  }

  const existing = await repo.findCustomBySlug(userId, workspaceId, slug);
  if (existing !== null && existing.id !== excludeId) {
    throw new AppException(409, 'Skill sudah ada.');
  }
}

export async function listSkills(
  userId: string,
  workspaceId: string,
  query: ListSkillsQueryDto,
  repo: SkillsRepository = defaultSkillsRepository,
): Promise<SkillRecord[]> {
  const visibleRows = resolveVisibleSkills(await repo.listAccessible(userId, workspaceId));
  const searchTerm = query.q?.toLowerCase();

  return visibleRows
    .filter((row) => {
      if (query.enabled !== undefined && row.is_enabled !== query.enabled) {
        return false;
      }
      if (searchTerm !== undefined && searchTerm !== '') {
        const matchesSlug = row.slug.toLowerCase().includes(searchTerm);
        const matchesName = row.name.toLowerCase().includes(searchTerm);
        const matchesDescription = row.description.toLowerCase().includes(searchTerm);
        return matchesSlug || matchesName || matchesDescription;
      }
      return true;
    })
    .sort(compareSkills);
}

export async function getSkillById(
  id: string,
  userId: string,
  workspaceId: string,
  repo: SkillsRepository = defaultSkillsRepository,
): Promise<SkillRecord> {
  const row = await repo.findByIdForAccess(id, userId, workspaceId);
  if (row === null) {
    throw new AppException(404, 'Skill tidak ditemukan.');
  }
  return row;
}

export async function createSkill(
  userId: string,
  workspaceId: string,
  input: CreateSkillDto,
  repo: SkillsRepository = defaultSkillsRepository,
): Promise<SkillRecord> {
  await assertSlugAvailable(userId, workspaceId, input.slug, repo);

  try {
    return await repo.createCustom(userId, workspaceId, input);
  } catch (error: unknown) {
    if (isUniqueViolation(error)) {
      throw new AppException(409, 'Skill sudah ada.');
    }
    const code =
      typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
        ? error.code
        : null;
    console.error(JSON.stringify({ scope: 'skills_service', operation: 'createSkill', code }));
    throw new AppException(500, 'Gagal menyimpan skill.');
  }
}

export async function updateSkill(
  id: string,
  userId: string,
  workspaceId: string,
  input: UpdateSkillDto,
  repo: SkillsRepository = defaultSkillsRepository,
): Promise<SkillRecord> {
  const existing = await repo.findByIdForAccess(id, userId, workspaceId);
  if (existing === null) {
    throw new AppException(404, 'Skill tidak ditemukan.');
  }

  if (existing.is_builtin) {
    if (repo.createCustomOverride === undefined || repo.findCustomByOverrideSlug === undefined) {
      throw new AppException(403, 'Skill bawaan tidak dapat diubah.');
    }
    const existingOverride = await repo.findCustomByOverrideSlug(
      userId,
      workspaceId,
      existing.slug,
    );
    if (existingOverride !== null) {
      return updateSkill(existingOverride.id, userId, workspaceId, input, repo);
    }

    const nextSlug = input.slug ?? existing.slug;
    await assertSlugAvailable(userId, workspaceId, nextSlug, repo, undefined, existing.slug);

    const overridePayload: CreateSkillDto = {
      slug: nextSlug,
      name: input.name ?? existing.name,
      description: input.description ?? existing.description,
      icon: input.icon ?? existing.icon,
      instructions: input.instructions ?? existing.instructions,
      is_enabled: input.is_enabled ?? existing.is_enabled,
    };

    try {
      return await repo.createCustomOverride(userId, workspaceId, existing.slug, overridePayload);
    } catch (error: unknown) {
      if (isUniqueViolation(error)) {
        const retryOverride = await repo.findCustomByOverrideSlug(
          userId,
          workspaceId,
          existing.slug,
        );
        if (retryOverride !== null) {
          return updateSkill(retryOverride.id, userId, workspaceId, input, repo);
        }
        throw new AppException(409, 'Skill sudah ada.');
      }
      const code =
        typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
          ? error.code
          : null;
      console.error(JSON.stringify({ scope: 'skills_service', operation: 'updateSkillOverride', code }));
      throw new AppException(500, 'Gagal menyimpan skill.');
    }
  }

  if (input.slug !== undefined && input.slug !== existing.slug) {
    await assertSlugAvailable(
      userId,
      workspaceId,
      input.slug,
      repo,
      existing.id,
      existing.overrides_builtin_slug ?? undefined,
    );
  }

  try {
    const updated = await repo.updateCustom(id, userId, workspaceId, input);
    if (updated === null) {
      throw new AppException(404, 'Skill tidak ditemukan.');
    }
    return updated;
  } catch (error: unknown) {
    if (error instanceof AppException) {
      throw error;
    }
    if (isUniqueViolation(error)) {
      throw new AppException(409, 'Skill sudah ada.');
    }
    const code =
      typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
        ? error.code
        : null;
    console.error(JSON.stringify({ scope: 'skills_service', operation: 'updateSkill', code }));
    throw new AppException(500, 'Gagal menyimpan skill.');
  }
}

export async function deleteSkill(
  id: string,
  userId: string,
  workspaceId: string,
  repo: SkillsRepository = defaultSkillsRepository,
): Promise<void> {
  const existing = await repo.findByIdForAccess(id, userId, workspaceId);
  if (existing === null) {
    throw new AppException(404, 'Skill tidak ditemukan.');
  }
  if (existing.is_builtin) {
    throw new AppException(403, 'Skill bawaan tidak dapat dihapus.');
  }

  const deleted = await repo.deleteCustom(id, userId, workspaceId);
  if (!deleted) {
    throw new AppException(404, 'Skill tidak ditemukan.');
  }
}
