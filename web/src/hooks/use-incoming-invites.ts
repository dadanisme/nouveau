import { useState } from 'react';
import { toast } from 'sonner';

import { useJoinWorkspace } from '@/hooks/use-join-workspace';
import {
  type MyPendingInvite,
  useDeclineInvite,
  useMyPendingInvites,
} from '@/hooks/use-workspace-invites';
import { copy } from '@/locales';
import { extractInviteToken } from '@/utils/invite';
import { workspaceErrorMessage } from '@/utils/workspace-errors';

/** The invitations addressed to me: accept, decline (confirmed) and join with a link or token. */
export function useIncomingInvites() {
  const invitesQuery = useMyPendingInvites();
  const { join } = useJoinWorkspace();
  const declineInvite = useDeclineInvite();

  const [busyToken, setBusyToken] = useState<string | null>(null);
  const [declining, setDeclining] = useState<MyPendingInvite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [declineError, setDeclineError] = useState<string | null>(null);

  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [isJoiningCode, setIsJoiningCode] = useState(false);

  const accept = async (invite: MyPendingInvite) => {
    setError(null);
    setBusyToken(invite.token);
    const result = await join(invite.token, invite.workspaces?.name);
    setBusyToken(null);
    if (!result.ok) setError(result.message);
  };

  const confirmDecline = async () => {
    if (!declining) return;
    setDeclineError(null);
    try {
      await declineInvite.mutateAsync({ token: declining.token });
      toast.success(copy.workspaces.declined);
      setError(null);
      setDeclining(null);
    } catch (err) {
      setDeclineError(workspaceErrorMessage(err));
    }
  };

  const joinWithCode = async () => {
    const token = extractInviteToken(code);
    if (!token) {
      setCodeError(copy.workspaces.joinMissing);
      return;
    }
    setCodeError(null);
    setIsJoiningCode(true);
    const result = await join(token);
    setIsJoiningCode(false);
    if (result.ok) setCode('');
    else setCodeError(result.message);
  };

  return {
    invites: invitesQuery.data ?? [],
    isLoading: invitesQuery.isPending && invitesQuery.fetchStatus !== 'idle',
    loadError: invitesQuery.error,
    retry: () => void invitesQuery.refetch(),
    busyToken,
    error,
    accept,
    declining,
    startDecline: (invite: MyPendingInvite) => {
      setError(null);
      setDeclineError(null);
      setDeclining(invite);
    },
    cancelDecline: () => setDeclining(null),
    confirmDecline,
    isDeclining: declineInvite.isPending,
    declineError,
    code,
    setCode: (value: string) => {
      setCode(value);
      setCodeError(null);
    },
    codeError,
    isJoiningCode,
    joinWithCode,
  };
}
