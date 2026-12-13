import { createFileRoute, redirect } from '@tanstack/react-router';

import { AppShell } from '@/components/shell/app-shell';
import { sessionQueryOptions } from '@/hooks/use-auth';
import { loginRedirectFor } from '@/utils/redirect';

// Pathless layout: every route under `_app/` requires a session and renders inside the shell.
export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ context, location }) => {
    const session = await context.queryClient.ensureQueryData(sessionQueryOptions);
    // An invite link comes back after sign-in; `loginRedirectFor` is undefined for other pages.
    if (!session)
      throw redirect({ to: '/login', search: { redirect: loginRedirectFor(location) } });
  },
  component: AppShell,
});
