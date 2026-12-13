/**
 * Which re-authentication a device uses before an account deletion. Pure (no React Native), so
 * `scripts/check-account-deletion.ts` runs it under Bun.
 */

/** How the person confirms it's them before the account is deleted. */
export type ReauthProvider = 'apple' | 'google' | 'email';

/** How this device re-authenticates. `unsupported`: no method it can do (see `resolveReauthProvider`). */
export type DeviceReauth = ReauthProvider | 'unsupported';

/**
 * The re-authentication this device can do. Sign in with Apple is iOS-only here, so on Android an
 * Apple-linked account confirms with a method it also has, never one it lacks: the password for a
 * password session (`amr` `password`) when an email identity is linked, else Google when a Google
 * identity is linked, else the password. An account linked only to Apple has none of these, so it is
 * `unsupported` there: it is deleted from an iPhone or iPad, or by emailing support (the web page).
 *
 * Apple limitation: revoking the app's Apple tokens needs the authorization code that only the
 * Sign in with Apple sheet returns. Android never shows it, so the server skips the revoke (it
 * revokes only when given a code) and the deletion proceeds. Apple's Sign in with Apple
 * connection to Nouveau then stays until the person removes it in their Apple Account settings.
 */
export function resolveReauthProvider(
  serverProvider: ReauthProvider,
  os: string,
  sessionMethods: readonly string[],
  linkedProviders: readonly string[],
): DeviceReauth {
  if (serverProvider !== 'apple' || os === 'ios') return serverProvider;
  const hasEmail = linkedProviders.includes('email');
  if (hasEmail && sessionMethods.includes('password')) return 'email';
  if (linkedProviders.includes('google')) return 'google';
  if (hasEmail) return 'email';
  return 'unsupported';
}

/** Whether Apple's tokens stay valid after deleting this account here (Apple-linked, not on iOS). */
export function isAppleRevokeSkipped(serverProvider: ReauthProvider, os: string): boolean {
  return serverProvider === 'apple' && os !== 'ios';
}
