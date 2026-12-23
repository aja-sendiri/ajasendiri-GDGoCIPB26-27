import type { GmailConnectionDto } from './gmail.dto.js';

export interface GmailStatusResource {
  readonly available: boolean;
  readonly email: string | null;
}

export function toGmailStatusResource(
  connection: GmailConnectionDto | null,
  available: boolean,
): GmailStatusResource {
  return { available, email: connection?.email ?? null };
}
