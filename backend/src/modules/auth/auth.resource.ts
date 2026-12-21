import type { AuthenticatedUser } from '../../middleware/auth.js';
import type { ProfileResource, ProfileRowDto, SessionResource } from './auth.dto.js';

export function toProfileResource(row: ProfileRowDto): ProfileResource {
  return {
    id: row.id,
    full_name: row.full_name,
    business_name: row.business_name,
    avatar_url: row.avatar_url,
    telegram_chat_id: row.telegram_chat_id,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function toSessionResource(user: AuthenticatedUser): SessionResource {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
  };
}
