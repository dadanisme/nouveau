import { createFileRoute } from '@tanstack/react-router';

import { ResetPasswordForm } from '@/components/auth/reset-password-form';
import { sessionQueryOptions } from '@/hooks/use-auth';

// Public, with no signed-in redirect (unlike /login): the email link signs the user in with a
// recovery session, and that user must stay here to choose a new password. Waiting for the
// session query also waits for the client to consume the token in the URL.
export const Route = createFileRoute('/reset-password')({
  beforeLoad: async ({ context }) => {
    await context.queryClient.ensureQueryData(sessionQueryOptions);
  },
  component: ResetPasswordForm,
});
