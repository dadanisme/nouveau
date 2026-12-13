import { useMutation, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import { NoRowsAffectedError } from '@/utils/workspace-errors';

/**
 * Waiting on the refetch keeps a caller that switches workspace right after a change from
 * seeing a list that still lacks (or still has) the workspace.
 */
export function useRefreshWorkspaces() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ['workspaces'] });
}

/** `create_workspace`: makes the workspace with the caller as owner and returns its id. */
export function useCreateWorkspace() {
  const refreshWorkspaces = useRefreshWorkspaces();

  return useMutation({
    mutationFn: async ({ name, homeCurrency }: { name: string; homeCurrency: string }) => {
      const { data, error } = await supabase.rpc('create_workspace', {
        name,
        home_currency: homeCurrency,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: refreshWorkspaces,
  });
}

export function useUpdateWorkspace() {
  const refreshWorkspaces = useRefreshWorkspaces();

  return useMutation({
    mutationFn: async ({
      id,
      name,
      homeCurrency,
    }: {
      id: string;
      name: string;
      homeCurrency: string;
    }) => {
      // Row-level security turns a change by a non-owner into "0 rows", not an error.
      const { error, count } = await supabase
        .from('workspaces')
        .update({ name, home_currency: homeCurrency }, { count: 'exact' })
        .eq('id', id);
      if (error) throw error;
      if (count === 0) throw new NoRowsAffectedError();
    },
    onSuccess: refreshWorkspaces,
  });
}

export function useDeleteWorkspace() {
  const queryClient = useQueryClient();
  const refreshWorkspaces = useRefreshWorkspaces();

  return useMutation({
    mutationFn: async ({ id }: { id: string }) => {
      const { error, count } = await supabase
        .from('workspaces')
        .delete({ count: 'exact' })
        .eq('id', id);
      if (error) throw error;
      if (count === 0) throw new NoRowsAffectedError();
    },
    onSuccess: async (_data, { id }) => {
      queryClient.removeQueries({ queryKey: ['workspace-members', id] });
      queryClient.removeQueries({ queryKey: ['workspace-invites', id] });
      await refreshWorkspaces();
    },
  });
}
