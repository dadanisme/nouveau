import { CopyIcon, XIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { ConfirmDialog } from '@/components/workspaces/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCopyFeedback } from '@/hooks/use-invite-form';
import { useRevokeInvite, useWorkspaceInvites } from '@/hooks/use-workspace-invites';
import { copy } from '@/locales';
import type { Tables } from '@/types/supabase';
import { formatDateTime } from '@/utils/date';
import { buildInviteLink } from '@/utils/invite';
import { interpolate } from '@/utils/string';
import { workspaceErrorMessage } from '@/utils/workspace-errors';

const t = copy.workspaces;

type SentInvite = Tables<'workspace_invites'>;

/** Pending invites the workspace has sent, with revoke. */
export function SentInvitesSection({ workspaceId }: { workspaceId: string }) {
  const invites = useWorkspaceInvites(workspaceId);
  const revokeInvite = useRevokeInvite();
  const clipboard = useCopyFeedback();
  const [revoking, setRevoking] = useState<SentInvite | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const confirmRevoke = async () => {
    if (!revoking) return;
    setRevokeError(null);
    try {
      await revokeInvite.mutateAsync({ id: revoking.id, workspaceId });
      toast.success(interpolate(t.revoked, { email: revoking.email }));
      setRevoking(null);
    } catch (err) {
      setRevokeError(workspaceErrorMessage(err));
    }
  };

  return (
    <section aria-labelledby="sent-invites-heading" className="flex flex-col gap-2">
      <h2 id="sent-invites-heading" className="flex items-center gap-2 font-semibold">
        {t.sentInvites}
        {invites.data && (
          <span className="text-xs font-normal text-muted-foreground tabular-nums">
            {invites.data.length}
          </span>
        )}
      </h2>

      {invites.isPending && <Skeleton aria-hidden className="h-10 w-full" />}

      {invites.error && (
        <div role="alert" className="flex flex-wrap items-center gap-2">
          <p className="text-destructive">{t.sentInvitesLoadFailed}</p>
          <Button variant="outline" size="sm" onClick={() => void invites.refetch()}>
            {t.retry}
          </Button>
        </div>
      )}

      {invites.data?.length === 0 && <p className="text-muted-foreground">{t.noSentInvites}</p>}

      {!!invites.data?.length && (
        <ul className="divide-y rounded-lg border">
          {invites.data.map((invite) => (
            <li key={invite.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{invite.email}</p>
                <p className="text-xs text-muted-foreground">
                  {interpolate(t.expiresAt, { date: formatDateTime(invite.expires_at) })}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`${t.copyLink}: ${invite.email}`}
                title={t.copyLink}
                onClick={() =>
                  void clipboard.copyText(
                    'link',
                    buildInviteLink(window.location.origin, invite.token),
                  )
                }
              >
                <CopyIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={interpolate(t.revokeNamed, { email: invite.email })}
                title={t.revoke}
                onClick={() => {
                  setRevokeError(null);
                  setRevoking(invite);
                }}
              >
                <XIcon />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <p role="status" aria-live="polite" className="min-h-5 text-muted-foreground">
        {clipboard.copied ? t.copied : clipboard.copyFailed ? t.copyFailed : ''}
      </p>

      <ConfirmDialog
        open={!!revoking}
        title={interpolate(t.confirmRevoke, { email: revoking?.email ?? '' })}
        description={t.confirmRevokeMessage}
        confirmLabel={t.revoke}
        isPending={revokeInvite.isPending}
        error={revokeError}
        onCancel={() => setRevoking(null)}
        onConfirm={() => void confirmRevoke()}
      />
    </section>
  );
}
