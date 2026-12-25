import { env } from '@/config/env';
import { beginApiRequest, endApiRequest } from '@/lib/api-progress';
import { supabase } from '@/lib/supabase';
import type { ApiResponse } from '@/types/api';

export const WORKSPACE_HEADER_NAME = 'X-Workspace-Id';

export interface ApiRequestOptions {
  readonly method?: string;
  readonly headers?: HeadersInit;
  readonly body?: BodyInit | null;
  readonly signal?: AbortSignal;
  readonly credentials?: RequestCredentials;
  readonly workspaceId?: string | null;
  readonly skipWorkspaceHeader?: boolean;
  readonly silent?: boolean;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

const FORBIDDEN_KEYS = ['__proto__', 'constructor', 'prototype'] as const;

let activeWorkspaceIdProvider: (() => string | null) | null = null;

export function setActiveWorkspaceIdProvider(provider: (() => string | null) | null): void {
  activeWorkspaceIdProvider = provider;
}

export function getActiveWorkspaceId(): string | null {
  if (activeWorkspaceIdProvider === null) {
    return null;
  }
  const value = activeWorkspaceIdProvider();
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

export function shouldSkipWorkspaceHeader(path: string): boolean {
  const pathOnly = path.split('?')[0] ?? path;
  return (
    pathOnly === '/api/auth' ||
    pathOnly.startsWith('/api/auth/') ||
    pathOnly === '/api/workspaces' ||
    pathOnly.startsWith('/api/workspaces/') ||
    pathOnly === '/api/health' ||
    pathOnly.startsWith('/api/health/')
  );
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    return false;
  }

  for (const key of FORBIDDEN_KEYS) {
    if (Object.hasOwn(value, key)) {
      return false;
    }
  }

  return true;
}

export function isApiEnvelope(value: unknown): value is ApiResponse<unknown> {
  if (!isPlainObject(value)) {
    return false;
  }

  if (
    !Object.hasOwn(value, 'success') ||
    !Object.hasOwn(value, 'message') ||
    typeof value.success !== 'boolean' ||
    typeof value.message !== 'string'
  ) {
    return false;
  }

  if (value.success) {
    return Object.hasOwn(value, 'data');
  }

  return true;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function resolveHttpFallbackMessage(response: Response, defaultMessage: string): string {
  if (!response.ok && response.statusText.trim() !== '') {
    return response.statusText;
  }

  return defaultMessage;
}

function normalizeRequestPath(path: string): string {
  const trimmed = path.trim();
  if (trimmed === '' || trimmed.startsWith('//') || trimmed.includes('://')) {
    throw new ApiError('Invalid API request path', 0, 'INVALID_PATH');
  }

  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function attachWorkspaceHeader(
  headers: Headers,
  normalizedPath: string,
  options?: ApiRequestOptions,
): void {
  if (options?.skipWorkspaceHeader === true || headers.has(WORKSPACE_HEADER_NAME)) {
    return;
  }
  if (shouldSkipWorkspaceHeader(normalizedPath) && options?.workspaceId === undefined) {
    return;
  }

  const resolvedWorkspaceId =
    options?.workspaceId !== undefined ? options.workspaceId : getActiveWorkspaceId();
  if (typeof resolvedWorkspaceId === 'string' && resolvedWorkspaceId.trim() !== '') {
    headers.set(WORKSPACE_HEADER_NAME, resolvedWorkspaceId.trim());
  }
}

async function executeFetch(requestUrl: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(requestUrl, init);
  } catch (error: unknown) {
    if (isAbortError(error)) {
      throw error;
    }

    const message = error instanceof Error ? error.message : 'Network request failed';
    throw new ApiError(message, 0, 'NETWORK_ERROR');
  }
}

async function attachSupabaseSessionHeader(headers: Headers): Promise<boolean> {
  if (supabase === null || headers.has('Authorization')) {
    return false;
  }

  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (typeof accessToken !== 'string' || accessToken === '') {
    return false;
  }

  headers.set('Authorization', `Bearer ${accessToken}`);
  return true;
}

async function refreshSupabaseAccessToken(): Promise<string | null> {
  if (supabase === null) {
    return null;
  }

  try {
    const { data, error } = await supabase.auth.refreshSession();
    const accessToken = data.session?.access_token;
    if (error !== null || typeof accessToken !== 'string' || accessToken === '') {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
      return null;
    }

    return accessToken;
  } catch {
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
    return null;
  }
}

export async function apiRequest<T>(
  path: string,
  isValidData: (data: unknown) => data is T,
  options?: ApiRequestOptions,
): Promise<T> {
  const normalizedPath = normalizeRequestPath(path);
  const requestUrl = `${env.apiUrl}${normalizedPath}`;
  const headers = new Headers(options?.headers);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  attachWorkspaceHeader(headers, normalizedPath, options);
  const trackProgress = options?.silent !== true;
  if (trackProgress) {
    beginApiRequest();
  }

  try {
    const attachedSupabaseToken = await attachSupabaseSessionHeader(headers);

    const init: RequestInit = {
      method: options?.method ?? 'GET',
      headers,
    };

    if (options?.body !== undefined) {
      init.body = options.body;
    }

    if (options?.signal !== undefined) {
      init.signal = options.signal;
    }

    if (options?.credentials !== undefined) {
      init.credentials = options.credentials;
    }

    let response = await executeFetch(requestUrl, init);

    if (response.status === 401 && attachedSupabaseToken) {
      const refreshedToken = await refreshSupabaseAccessToken();
      if (refreshedToken !== null) {
        headers.set('Authorization', `Bearer ${refreshedToken}`);
        response = await executeFetch(requestUrl, { ...init, headers });
      }
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch (error: unknown) {
      if (isAbortError(error)) {
        throw error;
      }

      throw new ApiError(
        resolveHttpFallbackMessage(response, 'Invalid JSON response from server'),
        response.status,
        'INVALID_JSON',
      );
    }

    if (!isApiEnvelope(payload)) {
      throw new ApiError(
        resolveHttpFallbackMessage(response, 'Invalid API response envelope'),
        response.status,
        'INVALID_ENVELOPE',
      );
    }

    if (!response.ok || !payload.success) {
      throw new ApiError(payload.message, response.status, 'HTTP_ERROR');
    }

    if (!isValidData(payload.data)) {
      throw new ApiError(
        'Response data failed runtime validation',
        response.status,
        'INVALID_DATA',
      );
    }

    return payload.data;
  } finally {
    if (trackProgress) {
      endApiRequest();
    }
  }
}
