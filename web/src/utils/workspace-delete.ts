import type { QueryClient } from '@tanstack/react-query';

import { NoRowsAffectedError } from './workspace-errors';

/** The slice of the Supabase client that deleting a workspace uses, so a test can fake it. */
export interface WorkspaceDeleteClient {
  from(table: 'workspaces'): {
    delete(options: { count: 'exact' }): {
      eq(column: 'id', value: string): PromiseLike<{ error: unknown; count: number | null }>;
    };
  };
}

/**
 * Deletes a workspace the caller owns. A database trigger removes the workspace's empty
 * default categories first and raises `23503` while it still has transactions, so that error
 * is passed on as is. Row-level security turns a delete by a non-owner into "0 rows".
 */
export async function deleteWorkspace(client: WorkspaceDeleteClient, id: string): Promise<void> {
  const { error, count } = await client.from('workspaces').delete({ count: 'exact' }).eq('id', id);
  if (error) throw error;
  if (count === 0) throw new NoRowsAffectedError();
}

/** Query keys that belong to one workspace and become stale once it is deleted. */
export function workspaceScopedQueryKeys(id: string): readonly (readonly [string, string])[] {
  return [
    ['workspace-members', id],
    ['workspace-invites', id],
    ['categories', id],
  ];
}

export function clearDeletedWorkspaceCaches(queryClient: QueryClient, id: string): void {
  for (const queryKey of workspaceScopedQueryKeys(id)) {
    queryClient.removeQueries({ queryKey });
  }
}
