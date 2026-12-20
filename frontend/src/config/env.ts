export interface AppEnv {
  readonly apiUrl: string;
}

const DEFAULT_API_URL = 'http://localhost:3000';

function resolveApiUrl(): string {
  const rawUrl: unknown = import.meta.env.VITE_API_URL;
  if (typeof rawUrl !== 'string') {
    return DEFAULT_API_URL;
  }

  const trimmed = rawUrl.trim();
  if (trimmed === '') {
    return DEFAULT_API_URL;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return DEFAULT_API_URL;
    }

    if (parsed.username !== '' || parsed.password !== '') {
      return DEFAULT_API_URL;
    }

    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
  } catch {
    return DEFAULT_API_URL;
  }
}

export const env: AppEnv = {
  apiUrl: resolveApiUrl(),
};
