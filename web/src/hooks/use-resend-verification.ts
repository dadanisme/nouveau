import { useMutation } from '@tanstack/react-query';

import { useCooldown } from '@/hooks/use-cooldown';
import { track } from '@/lib/analytics';
import { supabase } from '@/lib/supabase';
import { copy } from '@/locales';
import { classifyAuthError } from '@/utils/auth';

/**
 * Re-sends the sign-up confirmation email. Supabase answers the same way whether or not the
 * address has an account, and the UI copy stays neutral so it cannot be used to probe accounts.
 */
export function useResendVerification(email: string, source: 'login' | 'signup') {
  const cooldown = useCooldown();

  const mutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) throw error;
    },
    onSuccess: () => {
      track('verification_email_resent', { source });
      cooldown.start();
    },
    onError: (error) => {
      // A rate-limit answer means an email went out a moment ago: wait before trying again.
      if (classifyAuthError(error) === 'rate_limited') cooldown.start();
    },
  });

  const errorMessage = !mutation.error
    ? null
    : classifyAuthError(mutation.error) === 'rate_limited'
      ? copy.authErrors.rateLimited
      : mutation.error instanceof Error
        ? mutation.error.message
        : copy.common.unexpectedError;

  return {
    resend: () => mutation.mutate(),
    isSending: mutation.isPending,
    isSent: mutation.isSuccess,
    errorMessage,
    cooldownRemaining: cooldown.remaining,
    isCoolingDown: cooldown.isActive,
  };
}
