import { getRouteApi } from '@tanstack/react-router';
import { useState } from 'react';

import { useSignInWithApple, useSignInWithEmail, useSignInWithGoogle } from '@/hooks/use-auth';
import { copy } from '@/locales';
import { classifyAuthError } from '@/utils/auth';

const loginRoute = getRouteApi('/login');

export function useLoginForm() {
  // Where to land after signing in (an invite link); already sanitised by the route.
  const { redirect: redirectPath } = loginRoute.useSearch();
  const signInWithEmail = useSignInWithEmail();
  const signInWithGoogle = useSignInWithGoogle();
  const signInWithApple = useSignInWithApple();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The address Supabase said is not confirmed yet, so the resend button targets it even if
  // the field is edited afterwards.
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);

  const isSubmitting =
    signInWithEmail.isPending || signInWithGoogle.isPending || signInWithApple.isPending;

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
    signInWithGoogle.mutate({ redirectPath }, { onError: (err) => handleError(err) });
  };

  const submitApple = () => {
    setError(null);
    setUnconfirmedEmail(null);
    signInWithApple.mutate({ redirectPath }, { onError: (err) => handleError(err) });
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
    submitApple,
  };
}
