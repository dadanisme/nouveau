/** Seconds the "send again" buttons stay disabled after an email went out. */
export const RESEND_COOLDOWN_SECONDS = 60;

export type AuthErrorKind = 'email_not_confirmed' | 'rate_limited' | 'other';

interface AuthErrorLike {
  message?: unknown;
  code?: unknown;
  status?: unknown;
}

/**
 * Sorts a Supabase auth error into the few cases the UI reacts to. Supabase sends a stable
 * `code` (`email_not_confirmed`, `over_email_send_rate_limit`, ...) and an HTTP `status`; the
 * message text is only a fallback for older servers.
 */
export function classifyAuthError(error: unknown): AuthErrorKind {
  if (typeof error !== 'object' || error === null) return 'other';
  const { message, code, status } = error as AuthErrorLike;
  const text = typeof message === 'string' ? message : '';

  if (code === 'email_not_confirmed' || /email not confirmed/i.test(text)) {
    return 'email_not_confirmed';
  }
  if (
    status === 429 ||
    (typeof code === 'string' && code.includes('rate_limit')) ||
    /rate limit|security purposes/i.test(text)
  ) {
    return 'rate_limited';
  }
  return 'other';
}

export type NewPasswordProblem = 'missing' | 'mismatch';

/**
 * Same rule as sign-up (it only requires a value; the length policy is enforced by Supabase),
 * plus the confirmation field matching.
 */
export function validateNewPassword(
  password: string,
  confirmation: string,
): NewPasswordProblem | null {
  if (!password.trim() || !confirmation.trim()) return 'missing';
  if (password !== confirmation) return 'mismatch';
  return null;
}

/** One second off a cooldown counter, never below zero. */
export function tickCooldown(remainingSeconds: number): number {
  return Math.max(0, remainingSeconds - 1);
}
