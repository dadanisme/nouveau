import { INVITE_PATH } from '@/utils/redirect';

/** How long an invite stays valid (the value mobile sends to `create_workspace_invite`). */
export const INVITE_EXPIRES_IN_HOURS = 168;

const MAX_TOKEN_LENGTH = 512;

/** `https://app.example.com/invite?token=<token>`. The token is URL-encoded. */
export function buildInviteLink(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, '')}${INVITE_PATH}?token=${encodeURIComponent(token)}`;
}

/**
 * The invite token from a `?token=` value (a string; a number when the router parsed an
 * all-digit token as JSON). Blank, whitespace-containing or oversized values are not tokens.
 */
export function readInviteToken(value: unknown): string | undefined {
  const text = typeof value === 'number' ? String(value) : value;
  if (typeof text !== 'string') return undefined;
  const token = text.trim();
  if (!token || token.length > MAX_TOKEN_LENGTH || /\s/.test(token)) return undefined;
  return token;
}

/**
 * The token from what someone pastes: either the bare token or a whole invite link
 * (`.../invite?token=...`).
 */
export function extractInviteToken(input: string): string | undefined {
  const text = input.trim();
  if (/^https?:\/\//i.test(text)) {
    try {
      return readInviteToken(new URL(text).searchParams.get('token'));
    } catch {
      return undefined;
    }
  }
  return readInviteToken(text);
}

/** Invite emails are stored lowercased by the backend. */
export function normalizeInviteEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** A deliberately loose shape check (one `@`, a dot in the domain, no spaces); the server decides. */
export function isPlausibleEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
