import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';

import { useSession } from '@/hooks/use-auth';
import { useJoinWorkspace } from '@/hooks/use-join-workspace';
import { useMyPendingInvites } from '@/hooks/use-workspace-invites';

/**
 * The `/invite?token=` page. Nothing is accepted on load: the person confirms. Afterwards the
 * route is replaced by the app root so the token does not stay in the address bar or history.
 */
export function useAcceptInviteLink(token: string | undefined) {
  const navigate = useNavigate();
  const { session } = useSession();
  const pendingInvites = useMyPendingInvites();
  const { join, isJoining } = useJoinWorkspace();
  const [error, setError] = useState<string | null>(null);

  const match = token ? pendingInvites.data?.find((invite) => invite.token === token) : undefined;
  const isMatchLoading =
    !!token && pendingInvites.isPending && pendingInvites.fetchStatus !== 'idle';

  const accept = async () => {
    if (!token) return;
    setError(null);
    const result = await join(token, match?.workspaces?.name);
    if (result.ok) void navigate({ to: '/', replace: true });
    else setError(result.message);
  };

  return {
    email: session?.user.email ?? null,
    workspaceName: match?.workspaces?.name ?? null,
    // The list loaded and has no invite for this token (other email, expired, revoked).
    notFoundForYou: !!token && !isMatchLoading && !pendingInvites.isError && !match,
    isMatchLoading,
    accept,
    isAccepting: isJoining,
    error,
    dismiss: () => void navigate({ to: '/', replace: true }),
  };
}
