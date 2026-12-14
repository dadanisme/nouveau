import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';

import {
  clearDeletedWorkspaceCaches,
  deleteWorkspace,
  type WorkspaceDeleteClient,
} from './workspace-delete';
import { NoRowsAffectedError, workspaceErrorMessage } from './workspace-errors';
import { copy } from '@/locales';

type Result = { error: unknown; count: number | null };

function fakeClient(result: Result) {
  const calls: unknown[][] = [];
  const client: WorkspaceDeleteClient = {
    from(table) {
      calls.push(['from', table]);
      return {
        delete(options) {
          calls.push(['delete', options]);
          return {
            eq(column, value) {
              calls.push(['eq', column, value]);
              return Promise.resolve(result);
            },
          };
        },
      };
    },
  };
  return { client, calls };
}

describe('deleteWorkspace', () => {
  it("calls workspaces.delete({ count: 'exact' }).eq('id', id)", async () => {
    const { client, calls } = fakeClient({ error: null, count: 1 });
    await expect(deleteWorkspace(client, 'ws-1')).resolves.toBeUndefined();
    expect(calls).toEqual([
      ['from', 'workspaces'],
      ['delete', { count: 'exact' }],
      ['eq', 'id', 'ws-1'],
    ]);
  });

  it('throws NoRowsAffectedError when no row was deleted', async () => {
    const { client } = fakeClient({ error: null, count: 0 });
    await expect(deleteWorkspace(client, 'ws-1')).rejects.toBeInstanceOf(NoRowsAffectedError);
  });

  it('passes on the 23503 error while the workspace still has transactions', async () => {
    const dbError = { code: '23503', message: 'workspace still has transactions' };
    const { client } = fakeClient({ error: dbError, count: null });
    const failure = await deleteWorkspace(client, 'ws-1').catch((e: unknown) => e);
    expect(failure).toBe(dbError);
    expect(workspaceErrorMessage(failure)).toBe(copy.workspaces.errors.hasData);
  });

  it('does not treat a missing count as "no rows"', async () => {
    const { client } = fakeClient({ error: null, count: null });
    await expect(deleteWorkspace(client, 'ws-1')).resolves.toBeUndefined();
  });
});

describe('clearDeletedWorkspaceCaches', () => {
  const keys = ['workspace-members', 'workspace-invites', 'categories'] as const;

  it('removes members, invites and categories of the deleted workspace only', () => {
    const queryClient = new QueryClient();
    for (const key of keys) {
      queryClient.setQueryData([key, 'ws-1'], ['x']);
      queryClient.setQueryData([key, 'ws-2'], ['y']);
    }
    queryClient.setQueryData(['workspaces'], ['list']);

    clearDeletedWorkspaceCaches(queryClient, 'ws-1');

    for (const key of keys) {
      expect(queryClient.getQueryData([key, 'ws-1'])).toBeUndefined();
      expect(queryClient.getQueryData([key, 'ws-2'])).toEqual(['y']);
    }
    expect(queryClient.getQueryData(['workspaces'])).toEqual(['list']);
  });
});
