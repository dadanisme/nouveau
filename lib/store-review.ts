import 'expo-sqlite/localStorage/install';

import { AppState } from 'react-native';

import {
  REVIEW_INSTALLED_AT_KEY,
  REVIEW_LAST_REQUESTED_AT_KEY,
  REVIEW_SAVED_COUNT_KEY,
} from '@/constants/storage-keys';
import {
  parseCount,
  parseTimestamp,
  shouldRequestReview,
  type ReviewState,
} from '@/utils/store-review';

/**
 * The native rating prompt (`SKStoreReviewController` on iOS, Play In-App Review on Android) after
 * someone has saved a few transactions. Everything it needs is counted on the device (localStorage,
 * like the guest id): no analytics and no network. When it may ask is `utils/store-review.ts`.
 */

function read(key: string): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(key);
  } catch {
    // An unreadable store means no prompt, never a crash.
    return null;
  }
}

function write(key: string, value: string): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    // Best effort: a full or locked store only means the prompt may not be asked.
    return false;
  }
}

/** Remembers when the app was first launched here. Later launches leave it alone. */
export function recordFirstLaunch(now: number = Date.now()): void {
  if (parseTimestamp(read(REVIEW_INSTALLED_AT_KEY)) === null) {
    write(REVIEW_INSTALLED_AT_KEY, String(now));
  }
}

/** Counts a new transaction saved on this device (not an edit, a delete or a share). */
export function recordSavedTransaction(): void {
  write(REVIEW_SAVED_COUNT_KEY, String(parseCount(read(REVIEW_SAVED_COUNT_KEY)) + 1));
}

export function readReviewState(): ReviewState {
  return {
    installedAt: parseTimestamp(read(REVIEW_INSTALLED_AT_KEY)),
    savedCount: parseCount(read(REVIEW_SAVED_COUNT_KEY)),
    lastRequestedAt: parseTimestamp(read(REVIEW_LAST_REQUESTED_AT_KEY)),
  };
}

let pendingAt: number | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

/**
 * Queues a prompt after a new transaction was saved (the form is closing). `useReviewPrompt`
 * fires it once the tab shell is back in view, so it never lands over the sheet, a paywall,
 * onboarding or an alert.
 */
export function queueReviewPrompt(now: number = Date.now()): void {
  pendingAt = now;
  emit();
}

/** The time a prompt was queued, or null. For `useSyncExternalStore`. */
export function getPendingReviewAt(): number | null {
  return pendingAt;
}

export function subscribePendingReview(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Drops the queued prompt (fired, or no longer wanted). */
export function clearPendingReview(): void {
  if (pendingAt === null) return;
  pendingAt = null;
  emit();
}

/**
 * Asks for the review if the guardrails allow it. Never throws: the native module may be missing
 * (an older dev client), unavailable (an Android device without Play services) or refuse; the
 * app goes on either way. The request time is stored first, so a failure can't make it ask again
 * on the very next save. Returns whether the native request was made.
 */
export async function requestReviewIfEligible(now: number = Date.now()): Promise<boolean> {
  try {
    if (AppState.currentState !== 'active') return false;
    if (!shouldRequestReview(readReviewState(), now)) return false;
    const StoreReview = await import('expo-store-review');
    if (!(await StoreReview.isAvailableAsync())) return false;
    if (!write(REVIEW_LAST_REQUESTED_AT_KEY, String(now))) return false;
    await StoreReview.requestReview();
    return true;
  } catch (error) {
    console.warn('Rating prompt skipped', error);
    return false;
  }
}
