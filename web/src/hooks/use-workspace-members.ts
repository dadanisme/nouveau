import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useSession } from '@/hooks/use-auth';
import { useRefreshWorkspaces } from '@/hooks/use-workspace-mutations';
import { supabase } from '@/lib/supabase';
import { toWorkspaceMembers } from '@/utils/workspace-member';
import { NoRowsAffectedError } from '@/utils/workspace-errors';

export const WORKSPACE_MEMBERS_QUERY_KEY = 'workspace-members';

/**
 * A workspace's members with their names, read through the `workspace_member_profiles` view
 * (`users` only lets a person read their own row).
 */
export function useWorkspaceMembers(workspaceId: string | null | undefined) {
  return useQuery({
    queryKey: [WORKSPACE_MEMBERS_QUERY_KEY, workspaceId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('workspace_member_profiles')
        .select('*')
        .eq('workspace_id', workspaceId!)
        .order('joined_at', { ascending: true });
      if (error) throw error;
      return toWorkspaceMembers(data ?? []);
    },
    enabled: !!workspaceId,
  });
}

/** Owner removes someone. */
export function useRemoveMember() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ workspaceId, userId }: { workspaceId: string; userId: string }) => {
      const { error, count } = await supabase
        .from('workspace_members')
        .delete({ count: 'exact' })
        .match({ workspace_id: workspaceId, user_id: userId });
      if (error) throw error;
      if (count === 0) throw new NoRowsAffectedError();
    },
    onSuccess: (_data, { workspaceId }) =>
      queryClient.invalidateQueries({ queryKey: [WORKSPACE_MEMBERS_QUERY_KEY, workspaceId] }),
  });
}

/** A member removes themselves. */
export function useLeaveWorkspace() {
  const queryClient = useQueryClient();
  const { session } = useSession();
  const userId = session?.user.id;
  const refreshWorkspaces = useRefreshWorkspaces();

  return useMutation({
    mutationFn: async ({ workspaceId }: { workspaceId: string }) => {
      if (!userId) throw new Error('Not authenticated');
      const { error, count } = await supabase
        .from('workspace_members')
        .delete({ count: 'exact' })
        .match({ workspace_id: workspaceId, user_id: userId });
      if (error) throw error;
      if (count === 0) throw new NoRowsAffectedError();
    },
    onSuccess: async (_data, { workspaceId }) => {
      queryClient.removeQueries({ queryKey: [WORKSPACE_MEMBERS_QUERY_KEY, workspaceId] });
      queryClient.removeQueries({ queryKey: ['workspace-invites', workspaceId] });
      await refreshWorkspaces();
    },
  });
}
