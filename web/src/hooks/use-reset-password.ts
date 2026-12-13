import { useMutation } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import { useSession } from '@/hooks/use-auth';
import { supabase } from '@/lib/supabase';
import { copy } from '@/locales';
import { validateNewPassword } from '@/utils/auth';

const REDIRECT_DELAY_MS = 2500;

/**
 * The reset link in the email carries a recovery token. The Supabase client trades it for a
 * session while it initialises, which the route's `beforeLoad` waits for. So "has a session"
 * is the test for a usable link: with none, the link was expired, already used or never opened
 * from an email.
 */
export function useResetPassword() {
  const { session, isLoading } = useSession();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updatePassword = useMutation({
    mutationFn: async (newPassword: string) => {
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;
    },
  });
  const isUpdated = updatePassword.isSuccess;

  useEffect(() => {
    if (!isUpdated) return;
    const timer = setTimeout(() => void navigate({ to: '/' }), REDIRECT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isUpdated, navigate]);

  const submit = () => {
    const problem = validateNewPassword(password, confirmation);
    if (problem) {
      setError(
        problem === 'missing'
          ? copy.resetPassword.missingFieldsMessage
          : copy.resetPassword.mismatchMessage,
      );
      return;
    }
    setError(null);
    updatePassword.mutate(password, {
      onError: (err) => setError(err instanceof Error ? err.message : copy.common.unexpectedError),
    });
  };

  return {
    isLoading,
    hasValidLink: session !== null,
    password,
    setPassword,
    confirmation,
    setConfirmation,
    showPassword,
    toggleShowPassword: () => setShowPassword((value) => !value),
    error,
    isSubmitting: updatePassword.isPending,
    isUpdated,
    goToApp: () => void navigate({ to: '/' }),
    submit,
  };
}
