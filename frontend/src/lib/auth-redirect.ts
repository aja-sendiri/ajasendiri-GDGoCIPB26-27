const DUMMY_ORIGIN = 'https://artha.local';
const MAX_DECODE_PASSES = 3;

function hasControlChars(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }

  return false;
}

function isAuthRoutePath(pathname: string): boolean {
  const normalized = pathname.toLowerCase();
  return normalized === '/auth' || normalized.startsWith('/auth/');
}

function extractRedirectCandidate(input: unknown): string | null {
  if (typeof input === 'string') {
    return input;
  }

  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return null;
  }

  if (!Object.hasOwn(input, 'from')) {
    return null;
  }

  const fromValue: unknown = (input as { readonly from?: unknown }).from;
  if (typeof fromValue === 'string') {
    return fromValue;
  }

  if (typeof fromValue !== 'object' || fromValue === null || Array.isArray(fromValue)) {
    return null;
  }

  const locationLike = fromValue as {
    readonly pathname?: unknown;
    readonly search?: unknown;
    readonly hash?: unknown;
  };
  if (typeof locationLike.pathname !== 'string') {
    return null;
  }

  const search = typeof locationLike.search === 'string' ? locationLike.search : '';
  const hash = typeof locationLike.hash === 'string' ? locationLike.hash : '';
  return `${locationLike.pathname}${search}${hash}`;
}

function decodeBounded(value: string): string | null {
  let current = value;

  for (let pass = 0; pass < MAX_DECODE_PASSES; pass += 1) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(current);
    } catch {
      return null;
    }

    if (decoded === current) {
      return decoded;
    }

    current = decoded;
  }

  return current;
}

function hasUnsafePathSequence(value: string): boolean {
  return (
    value === '' ||
    hasControlChars(value) ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    value.includes('://')
  );
}

export function getSafeRedirectPath(input: unknown, fallback = '/'): string {
  const raw = extractRedirectCandidate(input);
  if (raw === null || hasControlChars(raw)) {
    return fallback;
  }

  const candidate = raw.trim();
  if (hasUnsafePathSequence(candidate)) {
    return fallback;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate, DUMMY_ORIGIN);
  } catch {
    return fallback;
  }

  if (parsed.origin !== DUMMY_ORIGIN || parsed.pathname.startsWith('//')) {
    return fallback;
  }

  if (isAuthRoutePath(parsed.pathname)) {
    return fallback;
  }

  const decodedPathname = decodeBounded(parsed.pathname);
  if (decodedPathname === null || hasUnsafePathSequence(decodedPathname)) {
    return fallback;
  }

  let decodedResolved: URL;
  try {
    decodedResolved = new URL(decodedPathname, DUMMY_ORIGIN);
  } catch {
    return fallback;
  }

  if (
    decodedResolved.origin !== DUMMY_ORIGIN ||
    decodedResolved.pathname.startsWith('//') ||
    isAuthRoutePath(decodedResolved.pathname)
  ) {
    return fallback;
  }

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

export function resolvePublicRedirectTarget(
  state: unknown,
  nextParam: string | null,
  fallback = '/',
): string {
  const fromState = getSafeRedirectPath(state, '');
  if (fromState !== '') {
    return fromState;
  }
  if (nextParam !== null) {
    return getSafeRedirectPath(nextParam, fallback);
  }
  return fallback;
}

export function buildOAuthCallbackUrl(nextPath?: string): string {
  const safeNext = getSafeRedirectPath(nextPath, '/');
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;
}
