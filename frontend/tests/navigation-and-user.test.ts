import { describe, expect, test } from 'bun:test';
import {
  SIDEBAR_NAV_ITEMS,
  findNavItemByPath,
  getDefaultRoutePath,
  getOrderedSidebarItems,
  isNavItemActive,
} from '../src/config/navigation';
import {
  getSafeAvatarUrl,
  getUserInitials,
  resolveSidebarUserProfile,
} from '../src/lib/user-display';

describe('navigation config', () => {
  test('exposes the 5 approved sidebar items in order', () => {
    const items = getOrderedSidebarItems();
    expect(SIDEBAR_NAV_ITEMS).toHaveLength(5);
    expect(items.map((item) => item.id)).toEqual([
      'dashboard',
      'chat',
      'approvals',
      'files',
      'skills',
    ]);
    expect(items.map((item) => item.label)).toEqual([
      'Dashboard',
      'Chat AI',
      'Persetujuan',
      'Files',
      'Skills',
    ]);
    expect(getDefaultRoutePath()).toBe('/');
  });

  test('matches active nav items accurately without root false positives', () => {
    expect(isNavItemActive('/', '/')).toBe(true);
    expect(isNavItemActive('', '/')).toBe(false);
    expect(isNavItemActive('/approvals', '/')).toBe(false);
    expect(isNavItemActive('//evil', '/')).toBe(false);
    expect(isNavItemActive('/approvals', '/approvals')).toBe(true);
    expect(isNavItemActive('/approvals/', '/approvals')).toBe(true);
    expect(isNavItemActive('/approvals/draft-1', '/approvals')).toBe(true);
    expect(isNavItemActive('/approvals-extra', '/approvals')).toBe(false);
    expect(isNavItemActive('', '/approvals')).toBe(false);
  });

  test('finds nav items for every menu route', () => {
    expect(findNavItemByPath('/')?.id).toBe('dashboard');
    expect(findNavItemByPath('/chat')?.id).toBe('chat');
    expect(findNavItemByPath('/chat/session-1')?.id).toBe('chat');
    expect(findNavItemByPath('/approvals')?.id).toBe('approvals');
    expect(findNavItemByPath('/files')?.id).toBe('files');
    expect(findNavItemByPath('/files/upload')?.id).toBe('files');
    expect(findNavItemByPath('/skills')?.id).toBe('skills');
    expect(findNavItemByPath('/skills/new')?.id).toBe('skills');
    expect(findNavItemByPath('/notifications')).toBeUndefined();
    expect(findNavItemByPath('/settings')).toBeUndefined();
    expect(findNavItemByPath('/unknown')).toBeUndefined();
    expect(findNavItemByPath('')).toBeUndefined();
  });
});

describe('user display helpers', () => {
  test('allows https URLs and gates loopback http by dev flag', () => {
    expect(getSafeAvatarUrl('https://cdn.example.com/avatar.png')).toBe(
      'https://cdn.example.com/avatar.png',
    );
    expect(
      getSafeAvatarUrl('http://localhost:54321/storage/avatar.png', {
        allowLoopbackHttp: true,
      }),
    ).toBe('http://localhost:54321/storage/avatar.png');
    expect(
      getSafeAvatarUrl('http://127.0.0.1:54321/storage/avatar.png', {
        allowLoopbackHttp: true,
      }),
    ).toBe('http://127.0.0.1:54321/storage/avatar.png');
    expect(
      getSafeAvatarUrl('http://localhost:54321/storage/avatar.png', {
        allowLoopbackHttp: false,
      }),
    ).toBeNull();
    expect(
      getSafeAvatarUrl('http://127.0.0.1:54321/storage/avatar.png', {
        allowLoopbackHttp: false,
      }),
    ).toBeNull();
    expect(
      getSafeAvatarUrl('http://localhost.evil.com/avatar.png', {
        allowLoopbackHttp: true,
      }),
    ).toBeNull();
  });

  test('rejects unsafe, malformed, relative, non-string, and credentialed avatar URLs', () => {
    expect(getSafeAvatarUrl('http://example.com/avatar.png')).toBeNull();
    expect(getSafeAvatarUrl('javascript:alert(1)')).toBeNull();
    expect(getSafeAvatarUrl('data:image/svg+xml;base64,abc')).toBeNull();
    expect(getSafeAvatarUrl('ftp://cdn.example.com/avatar.png')).toBeNull();
    expect(getSafeAvatarUrl('blob:https://app.example.com/123')).toBeNull();
    expect(getSafeAvatarUrl('vbscript:msgbox(1)')).toBeNull();
    expect(getSafeAvatarUrl('https://user:pass@example.com/avatar.png')).toBeNull();
    expect(getSafeAvatarUrl('https://user@example.com/avatar.png')).toBeNull();
    expect(getSafeAvatarUrl('https://:pass@example.com/avatar.png')).toBeNull();
    expect(getSafeAvatarUrl('/relative/avatar.png')).toBeNull();
    expect(getSafeAvatarUrl('not a url')).toBeNull();
    expect(getSafeAvatarUrl('')).toBeNull();
    expect(getSafeAvatarUrl('   ')).toBeNull();
    expect(getSafeAvatarUrl(undefined)).toBeNull();
    expect(getSafeAvatarUrl(null)).toBeNull();
    expect(getSafeAvatarUrl(12345)).toBeNull();
    expect(getSafeAvatarUrl({ href: 'https://cdn.example.com/a.png' })).toBeNull();
  });

  test('computes initials across punctuation, word counts, digits, and unicode', () => {
    expect(getUserInitials('Sari Demo')).toBe('SD');
    expect(getUserInitials('Sari Dewi Nusantara')).toBe('SD');
    expect(getUserInitials('Artha')).toBe('AR');
    expect(getUserInitials('Z')).toBe('Z');
    expect(getUserInitials('   ')).toBe('A');
    expect(getUserInitials('--- ...')).toBe('A');
    expect(getUserInitials('Élodie Noël')).toBe('ÉN');
    expect(getUserInitials('42 Studio')).toBe('4S');
  });

  test('resolves profile display fallbacks cleanly including null user and empty emails', () => {
    expect(resolveSidebarUserProfile(null)).toEqual({
      displayName: 'Pengguna Artha',
      email: 'akun@contoh.local',
      initials: 'PA',
      avatarUrl: null,
      avatarUrls: [],
    });

    expect(
      resolveSidebarUserProfile({
        email: '',
        user_metadata: null,
      }),
    ).toEqual({
      displayName: 'Pengguna Artha',
      email: 'akun@contoh.local',
      initials: 'PA',
      avatarUrl: null,
      avatarUrls: [],
    });

    expect(
      resolveSidebarUserProfile({
        email: '@contoh.local',
        user_metadata: { full_name: '   ' },
      }),
    ).toEqual({
      displayName: 'Pengguna Artha',
      email: '@contoh.local',
      initials: 'PA',
      avatarUrl: null,
      avatarUrls: [],
    });

    expect(
      resolveSidebarUserProfile({
        email: 'tim@contoh.local',
        user_metadata: { full_name: '   ', name: 'Tim Operasional' },
      }),
    ).toEqual({
      displayName: 'Tim Operasional',
      email: 'tim@contoh.local',
      initials: 'TO',
      avatarUrl: null,
      avatarUrls: [],
    });

    expect(
      resolveSidebarUserProfile({
        email: 'sari@contoh.local',
        user_metadata: {
          full_name: 'Sari Demo',
          avatar_url: 'https://cdn.example.com/sari.png',
        },
      }),
    ).toEqual({
      displayName: 'Sari Demo',
      email: 'sari@contoh.local',
      initials: 'SD',
      avatarUrl: 'https://cdn.example.com/sari.png',
      avatarUrls: ['https://cdn.example.com/sari.png'],
    });

    expect(
      resolveSidebarUserProfile({
        email: 'kasir@contoh.local',
        user_metadata: { avatar_url: 'javascript:alert(1)' },
      }),
    ).toEqual({
      displayName: 'kasir',
      email: 'kasir@contoh.local',
      initials: 'KA',
      avatarUrl: null,
      avatarUrls: [],
    });
  });

  test('deduplicates and orders avatarUrls fallback list', () => {
    expect(
      resolveSidebarUserProfile({
        email: 'budi@contoh.local',
        user_metadata: {
          full_name: 'Budi Contoh',
          avatar_url: 'https://cdn.example.com/primary.png',
          picture: 'https://cdn.example.com/fallback.png',
        },
      }),
    ).toEqual({
      displayName: 'Budi Contoh',
      email: 'budi@contoh.local',
      initials: 'BC',
      avatarUrl: 'https://cdn.example.com/primary.png',
      avatarUrls: [
        'https://cdn.example.com/primary.png',
        'https://cdn.example.com/fallback.png',
      ],
    });

    expect(
      resolveSidebarUserProfile({
        email: 'budi@contoh.local',
        user_metadata: {
          full_name: 'Budi Contoh',
          avatar_url: 'https://cdn.example.com/same.png',
          picture: 'https://cdn.example.com/same.png',
        },
      }).avatarUrls,
    ).toEqual(['https://cdn.example.com/same.png']);

    expect(
      resolveSidebarUserProfile({
        email: 'budi@contoh.local',
        user_metadata: {
          full_name: 'Budi Contoh',
          avatar_url: 'javascript:alert(1)',
          picture: 'https://cdn.example.com/valid-picture.png',
        },
      }),
    ).toEqual({
      displayName: 'Budi Contoh',
      email: 'budi@contoh.local',
      initials: 'BC',
      avatarUrl: 'https://cdn.example.com/valid-picture.png',
      avatarUrls: ['https://cdn.example.com/valid-picture.png'],
    });
  });
});
