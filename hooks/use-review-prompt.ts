import { useSegments } from 'expo-router';
import { useEffect, useSyncExternalStore } from 'react';

import {
  clearPendingReview,
  getPendingReviewAt,
  recordFirstLaunch,
  requestReviewIfEligible,
  subscribePendingReview,
} from '@/lib/store-review';
import { REVIEW_PENDING_TTL_MS, shouldFirePendingReview } from '@/utils/store-review';

/** Lets the closing sheet's animation and the tab shell's first frame settle before the prompt. */
const PROMPT_DELAY_MS = 1200;

/**
 * Mounted once in the root layout. Records the first launch (for the "a week since install"
 * guardrail) and fires the rating prompt queued by a saved transaction once the tab shell is the
 * focused screen again, after a short delay (a screen opened meanwhile cancels it; the prompt stays
 * queued until it is fresh no more).
 */
export function useReviewPrompt() {
  const segments = useSegments();
  const pendingAt = useSyncExternalStore(subscribePendingReview, getPendingReviewAt);
  const firstSegment = segments[0];

  useEffect(() => {
    recordFirstLaunch();
  }, []);

  useEffect(() => {
    if (pendingAt === null) return;
    if (Date.now() - pendingAt > REVIEW_PENDING_TTL_MS) {
      clearPendingReview();
      return;
    }
    if (!shouldFirePendingReview(pendingAt, Date.now(), firstSegment ? [firstSegment] : [])) return;
    const timeout = setTimeout(() => {
      // The tabs must still be in front, and fresh, after the delay.
      if (getPendingReviewAt() !== pendingAt) return;
      clearPendingReview();
      void requestReviewIfEligible();
    }, PROMPT_DELAY_MS);
    return () => clearTimeout(timeout);
  }, [pendingAt, firstSegment]);
}
