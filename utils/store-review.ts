/**
 * When to ask for an App Store / Play rating. Pure (no react-native imports) so
 * `scripts/check-store-review.ts` runs it under bun. The native prompt itself lives in
 * `lib/store-review.ts`.
 *
 * Apple shows the system prompt at most 3 times per 365 days, so ours asks at most once per 120
 * days, and only from someone who has really used the app: enough saved transactions, and not in
 * the first week.
 */

export const REVIEW_MIN_TRANSACTIONS = 5;
export const REVIEW_MIN_DAYS_SINCE_INSTALL = 7;
export const REVIEW_MIN_DAYS_BETWEEN_REQUESTS = 120;

/** How long a saved transaction's pending prompt stays valid if the tabs aren't back in sight. */
export const REVIEW_PENDING_TTL_MS = 60_000;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ReviewState {
  /** When the app was first launched here (epoch ms); null if never recorded. */
  installedAt: number | null;
  /** New transactions saved on this device. */
  savedCount: number;
  /** When the review was last requested (epoch ms); null if never. */
  lastRequestedAt: number | null;
}

/** A stored epoch-ms timestamp, or null for anything that isn't a positive whole number. */
export function parseTimestamp(raw: string | null | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

/** A stored counter, or 0 for anything that isn't a non-negative whole number. */
export function parseCount(raw: string | null | undefined): number {
  if (!raw || !/^\d+$/.test(raw)) return 0;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : 0;
}

/**
 * Whether the rating prompt may be requested now. A clock that moved backwards (install or last
 * request "in the future") never allows it.
 */
export function shouldRequestReview(state: ReviewState, now: number): boolean {
  if (state.savedCount < REVIEW_MIN_TRANSACTIONS) return false;
  if (state.installedAt === null) return false;
  if (now - state.installedAt < REVIEW_MIN_DAYS_SINCE_INSTALL * DAY_MS) return false;
  if (state.lastRequestedAt !== null) {
    if (now - state.lastRequestedAt < REVIEW_MIN_DAYS_BETWEEN_REQUESTS * DAY_MS) return false;
  }
  return true;
}

/**
 * Whether a prompt queued by a saved transaction may fire now: it is still fresh and the tab shell
 * is the focused screen (the Add Transaction sheet closed, and no paywall, onboarding, sign-in or
 * other sheet is over it). `segments` are the focused route's segments (`useSegments()`).
 */
export function shouldFirePendingReview(
  pendingAt: number | null,
  now: number,
  segments: readonly string[],
): boolean {
  if (pendingAt === null) return false;
  if (now - pendingAt > REVIEW_PENDING_TTL_MS) return false;
  return segments[0] === '(tabs)';
}
