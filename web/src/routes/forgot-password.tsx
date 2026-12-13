import { createFileRoute, redirect } from '@tanstack/react-router';

import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';
import { sessionQueryOptions } from '@/hooks/use-auth';

export const Route = createFileRoute('/forgot-password')({
  beforeLoad: async ({ context }) => {
    const session = await context.queryClient.ensureQueryData(sessionQueryOptions);
    if (session) throw redirect({ to: '/' });
  },
  component: ForgotPasswordForm,
});
