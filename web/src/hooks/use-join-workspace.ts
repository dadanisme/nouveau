import { toast } from 'sonner';

import { useWorkspace } from '@/contexts/workspace-context';
import { useAcceptInvite } from '@/hooks/use-workspace-invites';
import { copy } from '@/locales';
import { interpolate } from '@/utils/string';
import { workspaceErrorMessage } from '@/utils/workspace-errors';

export type JoinResult = { ok: true; workspaceId: string | null } | { ok: false; message: string };

/**
 * Accepts an invite token and makes the joined workspace the active one. Shared by the
 * Invitations list, "join with a link or token" and the `/invite` page.
 */
export function useJoinWorkspace() {
  const { switchWorkspace } = useWorkspace();
  const acceptInvite = useAcceptInvite();

  const join = async (token: string, workspaceName?: string | null): Promise<JoinResult> => {
    try {
      const workspaceId = await acceptInvite.mutateAsync({ token });
      toast.success(
        workspaceName
          ? interpolate(copy.workspaces.joinedWorkspace, { name: workspaceName })
          : copy.workspaces.joinedGeneric,
      );
      // The workspace list has been refetched, so the new id resolves as the active workspace.
      if (workspaceId) switchWorkspace(workspaceId);
      return { ok: true, workspaceId: workspaceId ?? null };
    } catch (err) {
      return { ok: false, message: workspaceErrorMessage(err) };
    }
  };

  return { join, isJoining: acceptInvite.isPending };
}
