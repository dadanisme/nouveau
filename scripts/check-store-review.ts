/**
 * Checks when the rating prompt may be requested (`utils/store-review.ts`):
 * - at least 5 saved transactions, at least 7 days since the first launch, at most once per
 *   120 days (each limit at its exact boundary);
 * - a missing install date, a clock that moved backwards and a last request "in the future" never
 *   allow it;
 * - stored values that aren't numbers read as "nothing";
 * - a queued prompt fires only while the tab shell is focused and the prompt is still fresh.
 *
 * Run: bun scripts/check-store-review.ts (exits 1 on any failure).
 */
import {
  parseCount,
  parseTimestamp,
  REVIEW_MIN_DAYS_BETWEEN_REQUESTS,
  REVIEW_MIN_DAYS_SINCE_INSTALL,
  REVIEW_MIN_TRANSACTIONS,
  REVIEW_PENDING_TTL_MS,
  shouldFirePendingReview,
  shouldRequestReview,
  type ReviewState,
} from '../utils/store-review';

let failures = 0;
let passes = 0;

function check<T>(name: string, actual: T, expected: T) {
  if (actual !== expected) {
    failures += 1;
    console.error(`FAIL ${name}: got ${String(actual)}, want ${String(expected)}`);
  } else {
    passes += 1;
  }
}

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2027, 0, 20, 12, 0, 0);

function state(overrides: Partial<ReviewState> = {}): ReviewState {
  return { installedAt: NOW - 30 * DAY, savedCount: 10, lastRequestedAt: null, ...overrides };
}

check(
  'limits are 5 / 7 / 120',
  [REVIEW_MIN_TRANSACTIONS, REVIEW_MIN_DAYS_SINCE_INSTALL, REVIEW_MIN_DAYS_BETWEEN_REQUESTS].join(
    '/',
  ),
  '5/7/120',
);

// The happy path and each limit at its boundary.
check('eligible', shouldRequestReview(state(), NOW), true);
check('4 transactions', shouldRequestReview(state({ savedCount: 4 }), NOW), false);
check('5 transactions', shouldRequestReview(state({ savedCount: 5 }), NOW), true);
check(
  '0 transactions (a guest with nothing real)',
  shouldRequestReview(state({ savedCount: 0 }), NOW),
  false,
);
check(
  'installed 6d 23h ago',
  shouldRequestReview(state({ installedAt: NOW - 7 * DAY + 1 }), NOW),
  false,
);
check(
  'installed exactly 7d ago',
  shouldRequestReview(state({ installedAt: NOW - 7 * DAY }), NOW),
  true,
);
check('installed just now', shouldRequestReview(state({ installedAt: NOW }), NOW), false);
check(
  'requested 119d 23h ago',
  shouldRequestReview(state({ lastRequestedAt: NOW - 120 * DAY + 1 }), NOW),
  false,
);
check(
  'requested exactly 120d ago',
  shouldRequestReview(state({ lastRequestedAt: NOW - 120 * DAY }), NOW),
  true,
);
check(
  'requested a day ago',
  shouldRequestReview(state({ lastRequestedAt: NOW - DAY }), NOW),
  false,
);

// Bad data and clock changes are never a reason to ask.
check('no install date', shouldRequestReview(state({ installedAt: null }), NOW), false);
check(
  'clock moved back before install',
  shouldRequestReview(state({ installedAt: NOW + DAY }), NOW),
  false,
);
check(
  'last request in the future',
  shouldRequestReview(state({ lastRequestedAt: NOW + DAY }), NOW),
  false,
);

// Stored values.
check('timestamp ok', parseTimestamp('1768910400000'), 1768910400000);
check('timestamp null', parseTimestamp(null), null);
check('timestamp empty', parseTimestamp(''), null);
check('timestamp text', parseTimestamp('yesterday'), null);
check('timestamp negative', parseTimestamp('-5'), null);
check('timestamp decimal', parseTimestamp('1.5'), null);
check('timestamp zero', parseTimestamp('0'), null);
check('timestamp too large', parseTimestamp('99999999999999999999'), null);
check('count ok', parseCount('7'), 7);
check('count zero', parseCount('0'), 0);
check('count null', parseCount(null), 0);
check('count text', parseCount('many'), 0);
check('count negative', parseCount('-1'), 0);
check('count decimal', parseCount('2.5'), 0);

// A queued prompt.
check(
  'fires on tabs',
  shouldFirePendingReview(NOW, NOW + 1000, ['(tabs)', '(transactions)']),
  true,
);
check(
  'not while Add Transaction is open',
  shouldFirePendingReview(NOW, NOW + 1000, ['add-transaction']),
  false,
);
check(
  'not over a paywall sheet',
  shouldFirePendingReview(NOW, NOW + 1000, ['(sheets)', 'paywall']),
  false,
);
check('not during onboarding', shouldFirePendingReview(NOW, NOW + 1000, ['onboarding']), false);
check('not with no route yet', shouldFirePendingReview(NOW, NOW + 1000, []), false);
check('nothing queued', shouldFirePendingReview(null, NOW, ['(tabs)']), false);
check(
  'fresh at the limit',
  shouldFirePendingReview(NOW, NOW + REVIEW_PENDING_TTL_MS, ['(tabs)']),
  true,
);
check('stale', shouldFirePendingReview(NOW, NOW + REVIEW_PENDING_TTL_MS + 1, ['(tabs)']), false);

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log(`store-review: all ${passes} checks passed`);
