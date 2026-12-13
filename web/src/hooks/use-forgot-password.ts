import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { useCooldown } from '@/hooks/use-cooldown';
import { track } from '@/lib/analytics';
import { supabase } from '@/lib/supabase';
import { copy } from '@/locales';
import { classifyAuthError } from '@/utils/auth';

export function useForgotPassword() {
  const cooldown = useCooldown();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const sendReset = useMutation({
    mutationFn: async (address: string) => {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(address, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (resetError) throw resetError;
    },
  });

  const submit = () => {
    if (!email.trim()) {
      setError(copy.forgotPassword.missingEmailMessage);
      return;
    }
    if (cooldown.isActive || sendReset.isPending) return;
    setError(null);
    sendReset.mutate(email.trim(), {
      // Supabase succeeds for unknown addresses too, so `sent` never reveals whether the
      // account exists.
      onSuccess: () => {
        track('password_reset_requested', { source: 'login' });
        setSent(true);
        cooldown.start();
      },
      onError: (err) => {
        if (classifyAuthError(err) === 'rate_limited') {
          setSent(true);
          cooldown.start();
          setError(copy.authErrors.rateLimited);
          return;
        }
        setError(err instanceof Error ? err.message : copy.common.unexpectedError);
      },
    });
  };

  return {
    email,
    setEmail,
    error,
    sent,
    isSubmitting: sendReset.isPending,
    cooldownRemaining: cooldown.remaining,
    isCoolingDown: cooldown.isActive,
    submit,
  };
}
