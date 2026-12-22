export interface UserDisplaySource {
  readonly email?: string | null;
  readonly user_metadata?: Record<string, unknown> | null;
}

export interface SidebarUserProfile {
  readonly displayName: string;
  readonly email: string;
  readonly initials: string;
  readonly avatarUrl: string | null;
  readonly avatarUrls: readonly string[];
}

function getTrimmedString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function getSafeAvatarUrl(value: unknown): string | null {
  const raw = getTrimmedString(value);
  if (raw === null) {
    return null;
  }

  try {
    const parsed = new URL(raw);
    if (parsed.username !== '' || parsed.password !== '') {
      return null;
    }
    if (parsed.protocol === 'https:') {
      return parsed.href;
    }
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function getUserInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .map((part) => part.replace(/[^a-zA-Z0-9]/g, ''))
    .filter((part) => part.length > 0);

  if (parts.length === 0) {
    return 'A';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function resolveSidebarUserProfile(user: UserDisplaySource | null): SidebarUserProfile {
  const metadata = user?.user_metadata ?? null;
  const email = getTrimmedString(user?.email) ?? 'akun@contoh.local';
  const emailLocalPart = email.split('@')[0]?.trim() || null;

  const displayName =
    getTrimmedString(metadata?.full_name) ??
    getTrimmedString(metadata?.name) ??
    emailLocalPart ??
    'Pengguna Artha';

  const avatarUrls: string[] = [];
  for (const candidate of [metadata?.avatar_url, metadata?.picture]) {
    const safeUrl = getSafeAvatarUrl(candidate);
    if (safeUrl !== null && !avatarUrls.includes(safeUrl)) {
      avatarUrls.push(safeUrl);
    }
  }

  return {
    displayName,
    email,
    initials: getUserInitials(displayName),
    avatarUrl: avatarUrls[0] ?? null,
    avatarUrls,
  };
}
