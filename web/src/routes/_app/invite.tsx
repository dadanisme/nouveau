import { createFileRoute } from '@tanstack/react-router';

import { InviteAcceptPage } from '@/components/workspaces/invite-accept-page';
import { readInviteToken } from '@/utils/invite';

export const Route = createFileRoute('/_app/invite')({
  // The router turns an all-digit value into a number; `readInviteToken` accepts both.
  validateSearch: (search: Record<string, unknown>): { token?: string } => ({
    token: readInviteToken(search.token),
  }),
  component: InvitePage,
});

function InvitePage() {
  const { token } = Route.useSearch();
  return <InviteAcceptPage token={token} />;
}
