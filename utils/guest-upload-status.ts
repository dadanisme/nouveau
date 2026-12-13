import { k } from '@/locales/keys';

/**
 * What the guest upload (#100) tells the person once an attempt ends, and when an attempt may run.
 * Pure: `hooks/use-guest-upload.ts` holds the state and shows the alert, and
 * `scripts/check-guest-upload-status.ts` tests these rules.
 *
 * Every failure is treated alike (offline, a server error, a missing rate): the device data is
 * still there, so the message is the same and Try Again is always honest.
 */

/** How an attempt ended, until its notice is shown. */
export type GuestUploadOutcome = { kind: 'uploaded'; count: number } | { kind: 'failed' };

/** What an attempt that resolved `count` transactions says: nothing for a guest with none. */
export function getOutcomeForCount(count: number): GuestUploadOutcome | null {
  return count > 0 ? { kind: 'uploaded', count } : null;
}

/** What a failed attempt says. */
export const FAILED_OUTCOME: GuestUploadOutcome = { kind: 'failed' };

/** The outcome to alert now: only once the handover to the tabs is over, never before. */
export function getNoticeToShow(
  outcome: GuestUploadOutcome | null,
  isSettled: boolean,
): GuestUploadOutcome | null {
  return outcome !== null && isSettled ? outcome : null;
}

/** The alert's strings and which buttons it has. */
export interface GuestUploadNoticeContent {
  titleKey: string;
  messageKey: string;
  /** Interpolation values for the message. */
  params?: { count: number };
  /** `retry` is Try Again (runs the upload now), `dismiss` Not Now (the next launch retries). */
  actions: ('retry' | 'dismiss')[];
}

export function getNoticeContent(outcome: GuestUploadOutcome): GuestUploadNoticeContent {
  if (outcome.kind === 'uploaded') {
    return {
      titleKey: k.guestUpload.title,
      messageKey: k.guestUpload.message,
      params: { count: outcome.count },
      actions: [],
    };
  }
  return {
    titleKey: k.guestUpload.failedTitle,
    messageKey: k.guestUpload.failedMessage,
    actions: ['dismiss', 'retry'],
  };
}

/** One upload attempt: a sign-in's user and how many times they chose Try Again. */
export function getAttemptKey(pendingFor: string | null, retries: number): string | null {
  return pendingFor ? `${pendingFor}:${retries}` : null;
}

/**
 * Whether the upload effect should start an attempt: someone is pending and this attempt hasn't
 * ended. A failure marks its attempt ended, so nothing re-runs by itself (no alert loop); only a
 * new retry count (Try Again) makes a new attempt key.
 */
export function shouldRunUpload(attemptKey: string | null, lastEndedKey: string | null): boolean {
  return attemptKey !== null && attemptKey !== lastEndedKey;
}
