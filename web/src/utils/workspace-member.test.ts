import { describe, expect, it } from 'vitest';

import type { Tables } from '@/types/supabase';

import { isOwnerRole, memberDisplayName, toWorkspaceMembers } from './workspace-member';

const row = (over: Partial<Tables<'workspace_member_profiles'>>) => ({
  workspace_id: 'w1',
  user_id: 'u1',
  role: 'member',
  joined_at: '2026-01-01T00:00:00Z',
  display_name: 'Ayu',
  email: 'ayu@example.com',
  profile_image: null,
  ...over,
});

describe('toWorkspaceMembers', () => {
  it('maps view rows and drops rows without a user id', () => {
    const members = toWorkspaceMembers([row({}), row({ user_id: null })]);
    expect(members).toEqual([
      {
        userId: 'u1',
        role: 'member',
        joinedAt: '2026-01-01T00:00:00Z',
        name: 'Ayu',
        email: 'ayu@example.com',
        imageUrl: null,
      },
    ]);
  });

  it('defaults a missing role to member and blank names to null', () => {
    const [member] = toWorkspaceMembers([row({ role: null, display_name: '  ', email: '' })]);
    expect(member.role).toBe('member');
    expect(member.name).toBeNull();
    expect(member.email).toBeNull();
  });
});

describe('memberDisplayName', () => {
  it('prefers the name, then the email, then the label', () => {
    expect(memberDisplayName({ name: 'Ayu', email: 'a@b.co' }, '?')).toBe('Ayu');
    expect(memberDisplayName({ name: null, email: 'a@b.co' }, '?')).toBe('a@b.co');
    expect(memberDisplayName({ name: null, email: null }, '?')).toBe('?');
  });
});

describe('isOwnerRole', () => {
  it('only the owner role is the owner', () => {
    expect(isOwnerRole('owner')).toBe(true);
    expect(isOwnerRole('member')).toBe(false);
  });
});
