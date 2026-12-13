import { useState } from 'react';

import { useSignInWithEmail, useSignInWithGoogle } from '@/hooks/use-auth';
import { copy } from '@/locales';
import { classifyAuthError } from '@/utils/auth';

export function useLoginForm() {
  const signInWithEmail = useSignInWithEmail();
  const signInWithGoogle = useSignInWithGoogle();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The address Supabase said is not confirmed yet, so the resend button targets it even if
  // the field is edited afterwards.
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);

  const isSubmitting = signInWithEmail.isPending || signInWithGoogle.isPending;

  const handleError = (err: unknown, attemptedEmail?: string) => {
    setError(err instanceof Error ? err.message : copy.common.unexpectedError);
    if (attemptedEmail && classifyAuthError(err) === 'email_not_confirmed') {
      setUnconfirmedEmail(attemptedEmail);
    }
  };

  // On success the auth listener updates the session and the route guard redirects to `/`.
  const submit = () => {
    if (!email.trim() || !password.trim()) {
      setError(copy.login.missingFieldsMessage);
      return;
    }
    setError(null);
    setUnconfirmedEmail(null);
    const attemptedEmail = email.trim();
    signInWithEmail.mutate(
      { email: attemptedEmail, password },
      { onError: (err) => handleError(err, attemptedEmail) },
    );
  };

  const submitGoogle = () => {
    setError(null);
    setUnconfirmedEmail(null);
    signInWithGoogle.mutate(undefined, { onError: (err) => handleError(err) });
  };

  return {
    email,
    setEmail,
    password,
    setPassword,
    showPassword,
    toggleShowPassword: () => setShowPassword((value) => !value),
    error,
    unconfirmedEmail,
    isSubmitting,
    submit,
    submitGoogle,
  };
}
