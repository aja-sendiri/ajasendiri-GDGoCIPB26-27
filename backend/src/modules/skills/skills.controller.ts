import type { Context } from 'hono';
import { successResponse } from '../../helpers/response.js';
import type { WorkspaceVariables } from '../../middleware/workspace.js';
import {
  parseCreateSkillRequest,
  parseListSkillsQuery,
  parseSkillIdParam,
  parseUpdateSkillRequest,
} from './skills.request.js';
import { toSkillResource, toSkillsListResource } from './skills.resource.js';
import {
  createSkill,
  deleteSkill,
  getSkillById,
  listSkills,
  updateSkill,
} from './skills.service.js';

type ScopedContext = Context<{ Variables: WorkspaceVariables }>;

export async function handleListSkills(c: ScopedContext): Promise<Response> {
  const userId = c.get('user').id;
  const workspaceId = c.get('workspaceId');
  const query = parseListSkillsQuery(c);
  const rows = await listSkills(userId, workspaceId, query);
  return successResponse(c, toSkillsListResource(rows));
}

export async function handleGetSkill(c: ScopedContext): Promise<Response> {
  const userId = c.get('user').id;
  const workspaceId = c.get('workspaceId');
  const id = parseSkillIdParam(c);
  const row = await getSkillById(id, userId, workspaceId);
  return successResponse(c, toSkillResource(row));
}

export async function handleCreateSkill(c: ScopedContext): Promise<Response> {
  const userId = c.get('user').id;
  const workspaceId = c.get('workspaceId');
  const input = await parseCreateSkillRequest(c);
  const created = await createSkill(userId, workspaceId, input);
  return successResponse(c, toSkillResource(created), 'Skill berhasil dibuat.', 201);
}

export async function handleUpdateSkill(c: ScopedContext): Promise<Response> {
  const userId = c.get('user').id;
  const workspaceId = c.get('workspaceId');
  const id = parseSkillIdParam(c);
  const input = await parseUpdateSkillRequest(c);
  const updated = await updateSkill(id, userId, workspaceId, input);
  return successResponse(c, toSkillResource(updated), 'Skill berhasil diperbarui.');
}

export async function handleDeleteSkill(c: ScopedContext): Promise<Response> {
  const userId = c.get('user').id;
  const workspaceId = c.get('workspaceId');
  const id = parseSkillIdParam(c);
  await deleteSkill(id, userId, workspaceId);
  return successResponse(c, null, 'Skill berhasil dihapus.');
}
