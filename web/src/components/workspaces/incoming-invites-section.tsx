import { useId } from 'react';

import { FormMessage } from '@/components/auth/form-message';
import { ConfirmDialog } from '@/components/workspaces/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useIncomingInvites } from '@/hooks/use-incoming-invites';
import { copy } from '@/locales';
import { formatDateTime } from '@/utils/date';
import { interpolate } from '@/utils/string';

const t = copy.workspaces;

/** Invitations addressed to my email, plus a way to join with a pasted link or token. */
export function IncomingInvitesSection() {
  const incoming = useIncomingInvites();
  const codeId = useId();
  const anyBusy = incoming.busyToken !== null;

  return (
    <section aria-labelledby="incoming-invites-heading" className="flex flex-col gap-3">
      <h2 id="incoming-invites-heading" className="flex items-center gap-2 font-semibold">
        {t.invitations}
        {incoming.invites.length > 0 && (
          <span className="rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground tabular-nums">
            {incoming.invites.length}
          </span>
        )}
      </h2>

      {incoming.isLoading && <Skeleton aria-hidden className="h-12 w-full" />}

      {incoming.loadError && (
        <div role="alert" className="flex flex-wrap items-center gap-2">
          <p className="text-destructive">{t.invitationsLoadFailed}</p>
          <Button variant="outline" size="sm" onClick={incoming.retry}>
            {t.retry}
          </Button>
        </div>
      )}

      {!incoming.isLoading && !incoming.loadError && incoming.invites.length === 0 && (
        <div>
          <p className="font-medium">{t.noInvites}</p>
          <p className="text-muted-foreground">{t.noInvitesMessage}</p>
        </div>
      )}

      {incoming.error && (
        <FormMessage variant="error" title={t.acceptFailed} message={incoming.error} />
      )}

      {incoming.invites.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {incoming.invites.map((invite) => {
            const name = invite.workspaces?.name ?? t.joinedGeneric;
            const isBusy = incoming.busyToken === invite.token;
            return (
              <li key={invite.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{interpolate(t.invitedTo, { name })}</p>
                  <p className="text-xs text-muted-foreground">
                    {interpolate(t.expiresAt, { date: formatDateTime(invite.expires_at) })}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button
                    variant="outline"
                    disabled={anyBusy}
                    onClick={() => incoming.startDecline(invite)}
                  >
                    {t.decline}
                  </Button>
                  <Button disabled={anyBusy} onClick={() => void incoming.accept(invite)}>
                    {isBusy ? t.accepting : t.accept}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <form
        noValidate
        className="flex max-w-md flex-col gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          void incoming.joinWithCode();
        }}
      >
        <Label htmlFor={codeId}>{t.joinWithCode}</Label>
        <div className="flex gap-2">
          <Input
            id={codeId}
            value={incoming.code}
            placeholder={t.joinPlaceholder}
            autoComplete="off"
            spellCheck={false}
            aria-label={t.joinLabel}
            disabled={incoming.isJoiningCode}
            aria-invalid={incoming.codeError ? true : undefined}
            onChange={(event) => incoming.setCode(event.target.value)}
          />
          <Button
            type="submit"
            variant="outline"
            disabled={incoming.isJoiningCode || !incoming.code.trim()}
          >
            {incoming.isJoiningCode ? t.accepting : t.joinAction}
          </Button>
        </div>
        {incoming.codeError && (
          <p role="alert" className="text-destructive">
            {incoming.codeError}
          </p>
        )}
      </form>

      <ConfirmDialog
        open={!!incoming.declining}
        title={interpolate(t.confirmDecline, {
          name: incoming.declining?.workspaces?.name ?? t.joinedGeneric,
        })}
        description={t.confirmDeclineMessage}
        confirmLabel={t.decline}
        isPending={incoming.isDeclining}
        error={incoming.declineError}
        onCancel={incoming.cancelDecline}
        onConfirm={() => void incoming.confirmDecline()}
      />
    </section>
  );
}
