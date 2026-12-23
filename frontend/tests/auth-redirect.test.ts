import { describe, expect, test } from 'bun:test';
import { getSafeRedirectPath, resolvePublicRedirectTarget } from '../src/lib/auth-redirect';

describe('getSafeRedirectPath', () => {
  test('allows safe relative paths and preserves query and hash', () => {
    expect(getSafeRedirectPath('/')).toBe('/');
    expect(getSafeRedirectPath('/approvals')).toBe('/approvals');
    expect(getSafeRedirectPath('/approvals?tab=approved')).toBe('/approvals?tab=approved');
    expect(getSafeRedirectPath('/approvals?tab=approved#latest')).toBe(
      '/approvals?tab=approved#latest',
    );
    expect(getSafeRedirectPath('/author')).toBe('/author');
    expect(getSafeRedirectPath('/auth-settings')).toBe('/auth-settings');
    expect(getSafeRedirectPath('/reports/2026')).toBe('/reports/2026');
  });

  test('supports state objects with from string or location-like object', () => {
    expect(getSafeRedirectPath({ from: '/approvals?tab=executed' })).toBe(
      '/approvals?tab=executed',
    );
    expect(
      getSafeRedirectPath({
        from: { pathname: '/approvals', search: '?tab=rejected', hash: '#top' },
      }),
    ).toBe('/approvals?tab=rejected#top');
    expect(getSafeRedirectPath({ from: '/auth' }, '/approvals')).toBe('/approvals');
    expect(getSafeRedirectPath({ from: 'https://evil.example' })).toBe('/');
    expect(getSafeRedirectPath({ from: null })).toBe('/');
    expect(getSafeRedirectPath({ other: '/approvals' })).toBe('/');
  });

  test('rejects missing, non-string, and relative inputs without leading slash', () => {
    expect(getSafeRedirectPath(undefined)).toBe('/');
    expect(getSafeRedirectPath(null, '/approvals')).toBe('/approvals');
    expect(getSafeRedirectPath(42)).toBe('/');
    expect(getSafeRedirectPath([])).toBe('/');
    expect(getSafeRedirectPath('')).toBe('/');
    expect(getSafeRedirectPath('   ')).toBe('/');
    expect(getSafeRedirectPath('approvals')).toBe('/');
    expect(getSafeRedirectPath('./approvals')).toBe('/');
    expect(getSafeRedirectPath('../approvals')).toBe('/');
  });

  test('rejects protocol-relative URLs, external schemes, and backslashes', () => {
    expect(getSafeRedirectPath('//evil.example')).toBe('/');
    expect(getSafeRedirectPath('///evil.example')).toBe('/');
    expect(getSafeRedirectPath('https://evil.example/approvals')).toBe('/');
    expect(getSafeRedirectPath('http://evil.example')).toBe('/');
    expect(getSafeRedirectPath('javascript:alert(1)')).toBe('/');
    expect(getSafeRedirectPath('/redirect?next=https://evil.example')).toBe('/');
    expect(getSafeRedirectPath('/\\evil.example')).toBe('/');
    expect(getSafeRedirectPath('/approvals\\nested')).toBe('/');
    expect(getSafeRedirectPath('/%2f/evil.example')).toBe('/');
    expect(getSafeRedirectPath('/%5cevil.example')).toBe('/');
  });

  test('rejects control characters', () => {
    expect(getSafeRedirectPath('/approvals\n')).toBe('/');
    expect(getSafeRedirectPath('/\r/evil.example')).toBe('/');
    expect(getSafeRedirectPath('/approvals\tpath')).toBe('/');
    expect(getSafeRedirectPath('/approvals\0')).toBe('/');
  });

  test('rejects auth routes and traversals or encodings resolving to them', () => {
    expect(getSafeRedirectPath('/auth')).toBe('/');
    expect(getSafeRedirectPath('/auth/')).toBe('/');
    expect(getSafeRedirectPath('/auth/callback')).toBe('/');
    expect(getSafeRedirectPath('/auth?next=/approvals')).toBe('/');
    expect(getSafeRedirectPath('/auth#login')).toBe('/');
    expect(getSafeRedirectPath('/AUTH')).toBe('/');
    expect(getSafeRedirectPath('/Auth/callback')).toBe('/');
    expect(getSafeRedirectPath('/foo/../auth')).toBe('/');
    expect(getSafeRedirectPath('/approvals/../auth/callback')).toBe('/');
    expect(getSafeRedirectPath('/approvals/%2e%2e/auth')).toBe('/');
    expect(getSafeRedirectPath('/%61uth')).toBe('/');
    expect(getSafeRedirectPath('/%61uth/callback')).toBe('/');
    expect(getSafeRedirectPath('/approvals/..//evil.example')).toBe('/');
    expect(getSafeRedirectPath('/%E0%A4%A')).toBe('/');
  });

  test('resolves safe traversal outside auth routes', () => {
    expect(getSafeRedirectPath('/foo/../approvals')).toBe('/approvals');
  });
});

describe('resolvePublicRedirectTarget', () => {
  test('prefers state.from over nextParam', () => {
    expect(resolvePublicRedirectTarget({ from: '/settings' }, '/approvals')).toBe('/settings');
  });

  test('falls back to sanitized nextParam when state is empty or invalid', () => {
    expect(resolvePublicRedirectTarget(null, '/approvals?tab=approved')).toBe(
      '/approvals?tab=approved',
    );
    expect(resolvePublicRedirectTarget({ other: '/settings' }, '/approvals?tab=approved')).toBe(
      '/approvals?tab=approved',
    );
    expect(resolvePublicRedirectTarget({ from: 'https://evil.example' }, '/approvals')).toBe(
      '/approvals',
    );
  });

  test('rejects dangerous nextParam values and falls back to root', () => {
    expect(resolvePublicRedirectTarget(null, 'https://evil.example')).toBe('/');
    expect(resolvePublicRedirectTarget(null, '//evil.example')).toBe('/');
    expect(resolvePublicRedirectTarget(null, '/auth')).toBe('/');
    expect(resolvePublicRedirectTarget(null, '/auth/callback')).toBe('/');
  });

  test('returns fallback when both state and nextParam are empty', () => {
    expect(resolvePublicRedirectTarget(null, null)).toBe('/');
    expect(resolvePublicRedirectTarget(undefined, null, '/settings')).toBe('/settings');
  });
});
