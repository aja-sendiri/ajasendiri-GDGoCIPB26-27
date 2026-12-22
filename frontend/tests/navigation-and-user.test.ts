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
  test('exposes the 6 approved sidebar items in order', () => {
    const items = getOrderedSidebarItems();
    expect(SIDEBAR_NAV_ITEMS).toHaveLength(6);
    expect(items.map((item) => item.id)).toEqual([
      'dashboard',
      'chat',
      'approvals',
      'files',
      'notifications',
      'settings',
    ]);
    expect(items.map((item) => item.label)).toEqual([
      'Dashboard',
      'Chat AI',
      'Approval',
      'Files',
      'Notifikasi',
      'Pengaturan',
    ]);
    expect(getDefaultRoutePath()).toBe('/');
  });

  test('matches active nav items accurately without root false positives', () => {
    expect(isNavItemActive('/', '/')).toBe(true);
    expect(isNavItemActive('/approvals', '/')).toBe(false);
    expect(isNavItemActive('//evil', '/')).toBe(false);
    expect(isNavItemActive('/approvals', '/approvals')).toBe(true);
    expect(isNavItemActive('/approvals/draft-1', '/approvals')).toBe(true);
    expect(isNavItemActive('/approvals-extra', '/approvals')).toBe(false);
    expect(findNavItemByPath('/')?.id).toBe('dashboard');
    expect(findNavItemByPath('/files/upload')?.id).toBe('files');
    expect(findNavItemByPath('/unknown')).toBeUndefined();
  });
});

describe('user display helpers', () => {
  test('allows https and localhost http avatar URLs only', () => {
    expect(getSafeAvatarUrl('https://cdn.example.com/avatar.png')).toBe(
      'https://cdn.example.com/avatar.png',
    );
    expect(getSafeAvatarUrl('http://localhost:54321/storage/avatar.png')).toBe(
      'http://localhost:54321/storage/avatar.png',
    );
    expect(getSafeAvatarUrl('http://example.com/avatar.png')).toBeNull();
    expect(getSafeAvatarUrl('javascript:alert(1)')).toBeNull();
    expect(getSafeAvatarUrl('data:image/svg+xml;base64,abc')).toBeNull();
    expect(getSafeAvatarUrl('https://user:pass@example.com/avatar.png')).toBeNull();
    expect(getSafeAvatarUrl('')).toBeNull();
    expect(getSafeAvatarUrl(undefined)).toBeNull();
  });

  test('computes initials and resolves fallbacks cleanly', () => {
    expect(getUserInitials('Sari Demo')).toBe('SD');
    expect(getUserInitials('Artha')).toBe('AR');
    expect(getUserInitials('   ')).toBe('A');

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
