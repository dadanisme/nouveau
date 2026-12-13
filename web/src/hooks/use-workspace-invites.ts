import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useSession } from '@/hooks/use-auth';
import { useRefreshWorkspaces } from '@/hooks/use-workspace-mutations';
import { supabase } from '@/lib/supabase';
import type { Tables } from '@/types/supabase';
import { INVITE_EXPIRES_IN_HOURS, normalizeInviteEmail } from '@/utils/invite';
import { NoRowsAffectedError } from '@/utils/workspace-errors';

export const MY_PENDING_INVITES_QUERY_KEY = 'my-pending-invites';
export const WORKSPACE_INVITES_QUERY_KEY = 'workspace-invites';

export type MyPendingInvite = Tables<'workspace_invites'> & {
  workspaces: { name: string; home_currency: string } | null;
};

/**
 * Pending invites addressed to me. Filtered on my email: row-level security also lets members
 * read the invites their workspace sent, which must not show up as mine. Invite emails are
 * stored lowercased.
 */
export function useMyPendingInvites() {
  const { session } = useSession();
  const userId = session?.user.id;
  const email = session?.user.email ? normalizeInviteEmail(session.user.email) : undefined;

  return useQuery({
    queryKey: [MY_PENDING_INVITES_QUERY_KEY, userId, email],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('workspace_invites')
        .select('*, workspaces(name, home_currency)')
        .eq('status', 'pending')
        .eq('email', email!)
        .order('created_at', { ascending: false })
        .returns<MyPendingInvite[]>();
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!userId && !!email,
  });
}

/** The invites a workspace has sent that are still pending. */
export function useWorkspaceInvites(workspaceId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: [WORKSPACE_INVITES_QUERY_KEY, workspaceId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('workspace_invites')
        .select('*')
        .eq('workspace_id', workspaceId!)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: enabled && !!workspaceId,
  });
}

/**
 * `create_workspace_invite`. Resolves to the new invite (`id`, `token`, `expires_at`), or
 * undefined if the server returned no row.
 */
export function useCreateInvite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ workspaceId, email }: { workspaceId: string; email: string }) => {
      const { data, error } = await supabase.rpc('create_workspace_invite', {
        workspace_id: workspaceId,
        email: normalizeInviteEmail(email),
        expires_in_hours: INVITE_EXPIRES_IN_HOURS,
      });
      if (error) throw error;
      return data?.[0];
    },
    onSuccess: (_data, { workspaceId }) =>
      queryClient.invalidateQueries({ queryKey: [WORKSPACE_INVITES_QUERY_KEY, workspaceId] }),
  });
}

/** `accept_workspace_invite`. Resolves to the joined workspace's id. */
export function useAcceptInvite() {
  const queryClient = useQueryClient();
  const refreshWorkspaces = useRefreshWorkspaces();

  return useMutation({
    mutationFn: async ({ token }: { token: string }) => {
      const { data, error } = await supabase.rpc('accept_workspace_invite', { token });
      if (error) throw error;
      return data;
    },
    onSuccess: async () => {
      void queryClient.invalidateQueries({ queryKey: [MY_PENDING_INVITES_QUERY_KEY] });
      await refreshWorkspaces();
    },
  });
}

/** `decline_workspace_invite`: the invitee turns an invite down. */
export function useDeclineInvite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ token }: { token: string }) => {
      const { error } = await supabase.rpc('decline_workspace_invite', { token });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [MY_PENDING_INVITES_QUERY_KEY] }),
  });
}

/** The owner cancels an invite they sent. */
export function useRevokeInvite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id }: { id: string; workspaceId: string }) => {
      const { error, count } = await supabase
        .from('workspace_invites')
        .update({ status: 'revoked' }, { count: 'exact' })
        .eq('id', id);
      if (error) throw error;
      if (count === 0) throw new NoRowsAffectedError();
    },
    onSuccess: (_data, { workspaceId }) =>
      queryClient.invalidateQueries({ queryKey: [WORKSPACE_INVITES_QUERY_KEY, workspaceId] }),
  });
}

/** How many invitations are waiting for me (for the badge in the workspace switcher). */
export function usePendingInviteCount(): number {
  return useMyPendingInvites().data?.length ?? 0;
}
