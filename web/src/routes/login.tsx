import { createFileRoute, redirect } from '@tanstack/react-router';

import { LoginForm } from '@/components/auth/login-form';
import { sessionQueryOptions } from '@/hooks/use-auth';
import { parseRedirectTarget, sanitizeRedirect } from '@/utils/redirect';

export const Route = createFileRoute('/login')({
  // `redirect` is where to go after signing in. It is user-controlled input, so only a
  // same-origin relative path survives `sanitizeRedirect`.
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({
    redirect: sanitizeRedirect(search.redirect),
  }),
  beforeLoad: async ({ context, search }) => {
    const session = await context.queryClient.ensureQueryData(sessionQueryOptions);
    if (!session) return;
    const target = search.redirect ? parseRedirectTarget(search.redirect) : undefined;
    // Paths come from `sanitizeRedirect`, but are not known to the router's typed route list.
    if (target) throw redirect({ ...target } as never);
    throw redirect({ to: '/' });
  },
  component: LoginForm,
});
