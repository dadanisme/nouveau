import { useState } from 'react';

import { useSignUpWithEmail } from '@/hooks/use-auth';
import { copy } from '@/locales';

export function useSignupForm() {
  const signUpWithEmail = useSignUpWithEmail();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsEmailConfirmation, setNeedsEmailConfirmation] = useState(false);
  // The address the confirmation went to; the resend button keeps targeting it if the field changes.
  const [submittedEmail, setSubmittedEmail] = useState('');

  const submit = () => {
    if (!email.trim() || !password.trim()) {
      setError(copy.signup.missingFieldsMessage);
      return;
    }
    setError(null);
    setNeedsEmailConfirmation(false);
    const submitted = email.trim();
    signUpWithEmail.mutate(
      { email: submitted, password },
      {
        // If the project does not require confirmation, a session comes back straight away
        // and the route guard redirects to `/` instead.
        onSuccess: (result) => {
          setSubmittedEmail(submitted);
          setNeedsEmailConfirmation(result.needsEmailConfirmation);
        },
        onError: (err) =>
          setError(err instanceof Error ? err.message : copy.common.unexpectedError),
      },
    );
  };

  return {
    email,
    setEmail,
    password,
    setPassword,
    showPassword,
    toggleShowPassword: () => setShowPassword((value) => !value),
    error,
    needsEmailConfirmation,
    submittedEmail,
    isSubmitting: signUpWithEmail.isPending,
    submit,
  };
}
