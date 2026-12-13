import { Link } from '@tanstack/react-router';

import { FormMessage } from '@/components/auth/form-message';
import { Page } from '@/components/page';
import { Button } from '@/components/ui/button';
import { useAcceptInviteLink } from '@/hooks/use-accept-invite-link';
import { copy } from '@/locales';
import { interpolate } from '@/utils/string';

const t = copy.workspaces;
const page = t.invitePage;

/** `/invite?token=`: shows what the link is for and joins only when the person confirms. */
export function InviteAcceptPage({ token }: { token: string | undefined }) {
  const invite = useAcceptInviteLink(token);

  if (!token) {
    return (
      <Page title={page.title}>
        <div className="flex max-w-md flex-col gap-3">
          <div>
            <p className="font-medium">{page.missingTitle}</p>
            <p className="text-muted-foreground">{page.missingBody}</p>
          </div>
          <div>
            <Button asChild>
              <Link to="/workspaces">{page.viewInvitations}</Link>
            </Button>
          </div>
        </div>
      </Page>
    );
  }

  return (
    <Page title={page.title}>
      <div className="flex max-w-md flex-col gap-4">
        <div>
          <p className="text-base font-semibold">
            {invite.workspaceName
              ? interpolate(page.body, { name: invite.workspaceName })
              : page.bodyUnknown}
          </p>
          {invite.email && (
            <p className="text-muted-foreground">
              {interpolate(page.signedInAs, { email: invite.email })}
            </p>
          )}
        </div>

        {invite.notFoundForYou && (
          <p role="status" className="text-muted-foreground">
            {page.notFoundForYou}
          </p>
        )}
        {invite.error && <FormMessage variant="error" title={page.failed} message={invite.error} />}

        <div className="flex flex-wrap gap-2">
          <Button disabled={invite.isAccepting} onClick={() => void invite.accept()}>
            {invite.isAccepting ? t.accepting : page.accept}
          </Button>
          <Button variant="outline" disabled={invite.isAccepting} onClick={invite.dismiss}>
            {page.notNow}
          </Button>
          <Button variant="ghost" asChild>
            <Link to="/workspaces">{page.viewInvitations}</Link>
          </Button>
        </div>
      </div>
    </Page>
  );
}
