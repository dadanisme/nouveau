/** The page that receives an invite link (`/invite?token=...`). */
export const INVITE_PATH = '/invite';

const MAX_REDIRECT_LENGTH = 2048;
// Any control character (including tab and newline, which browsers strip from URLs) or backslash
// (browsers read `/\host` as `//host`).
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARS = /[\u0000-\u001f\u007f\\]/;
const PLACEHOLDER_ORIGIN = 'http://redirect.invalid';
/** Auth pages are never a place to come back to after signing in. */
const AUTH_PATHS = new Set(['/login', '/signup']);

/**
 * Accepts a post-sign-in return path only if it is a same-origin relative path: it starts with a
 * single `/` (so not `//host`, not `https://host`, not `javascript:`), has no control characters
 * or backslashes, and is not an auth page. Anything else gives `undefined`.
 */
export function sanitizeRedirect(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  if (value.length === 0 || value.length > MAX_REDIRECT_LENGTH) return undefined;
  if (!value.startsWith('/') || value.startsWith('//')) return undefined;
  if (UNSAFE_CHARS.test(value)) return undefined;
  try {
    const url = new URL(value, PLACEHOLDER_ORIGIN);
    if (url.origin !== PLACEHOLDER_ORIGIN) return undefined;
    if (AUTH_PATHS.has(url.pathname.replace(/\/+$/, ''))) return undefined;
  } catch {
    return undefined;
  }
  return value;
}

export interface RedirectTarget {
  to: string;
  search: Record<string, string>;
  hash?: string;
}

/** Splits a sanitised return path into what the router's `redirect()` takes. */
export function parseRedirectTarget(path: string): RedirectTarget {
  const url = new URL(path, PLACEHOLDER_ORIGIN);
  return {
    to: url.pathname,
    search: Object.fromEntries(url.searchParams),
    hash: url.hash.length > 1 ? url.hash.slice(1) : undefined,
  };
}

/**
 * The `redirect` search param to put on the login URL when a signed-out visitor hits `location`.
 * Only the invite link comes back after sign-in; every other page keeps landing on `/`, as before.
 */
export function loginRedirectFor(location: { pathname: string; href: string }): string | undefined {
  if (location.pathname !== INVITE_PATH) return undefined;
  return sanitizeRedirect(location.href);
}

/**
 * The OAuth `redirectTo`: the site origin, plus the return path when it passes `sanitizeRedirect`.
 * If Supabase's redirect allow-list rejects the longer URL it falls back to its Site URL, so the
 * person still ends up signed in.
 */
export function oauthRedirectUrl(origin: string, redirectPath?: string): string {
  const base = origin.replace(/\/+$/, '');
  const path = sanitizeRedirect(redirectPath);
  return path ? `${base}${path}` : base;
}
