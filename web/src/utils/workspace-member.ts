import type { Tables } from '@/types/supabase';

type MemberProfileRow = Tables<'workspace_member_profiles'>;

export interface WorkspaceMember {
  userId: string;
  role: string;
  joinedAt: string | null;
  name: string | null;
  email: string | null;
  imageUrl: string | null;
}

/**
 * Members from the view's rows. Every column of a generated view is nullable, but the view joins
 * `workspace_members` to `users`, so a row without a user id is not a member and is dropped.
 */
export function toWorkspaceMembers(rows: readonly MemberProfileRow[]): WorkspaceMember[] {
  return rows.flatMap((row) =>
    row.user_id
      ? [
          {
            userId: row.user_id,
            role: row.role ?? 'member',
            joinedAt: row.joined_at,
            name: row.display_name?.trim() || null,
            email: row.email?.trim() || null,
            imageUrl: row.profile_image,
          },
        ]
      : [],
  );
}

/** Display name, else email, else `unknownLabel`. */
export function memberDisplayName(
  member: Pick<WorkspaceMember, 'name' | 'email'>,
  unknownLabel: string,
): string {
  return member.name || member.email || unknownLabel;
}

export const isOwnerRole = (role: string): boolean => role === 'owner';
