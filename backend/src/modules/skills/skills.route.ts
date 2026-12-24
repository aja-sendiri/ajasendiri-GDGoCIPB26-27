import { Hono } from 'hono';
import { requireAuth } from '../../middleware/auth.js';
import { requireWorkspace, type WorkspaceVariables } from '../../middleware/workspace.js';
import {
  handleCreateSkill,
  handleDeleteSkill,
  handleGetSkill,
  handleListSkills,
  handleUpdateSkill,
} from './skills.controller.js';

export const skillsRoute = new Hono<{ Variables: WorkspaceVariables }>();

skillsRoute.use('*', requireAuth, requireWorkspace);

skillsRoute.get('/', handleListSkills);
skillsRoute.get('/:id', handleGetSkill);
skillsRoute.post('/', handleCreateSkill);
skillsRoute.patch('/:id', handleUpdateSkill);
skillsRoute.delete('/:id', handleDeleteSkill);
