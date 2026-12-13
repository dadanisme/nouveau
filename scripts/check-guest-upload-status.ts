/**
 * Checks what the guest upload (#100) tells the person (`utils/guest-upload-status.ts`):
 * - a failure alerts with Try Again and Not Now, says the data isn't in the account yet and that
 *   nothing was lost; a success alerts with no actions; no guest data (0) says nothing;
 * - the alert waits for the settled handover;
 * - a failed attempt never re-runs by itself, only a Try Again (a new attempt key) does, and the
 *   next sign-in starts again;
 * - the strings exist in en, id and the Android sentence-case overrides.
 *
 * Run: bun scripts/check-guest-upload-status.ts (exits 1 on any failure).
 */
import { androidOverrides } from '../locales/android';
import en from '../locales/en';
import id from '../locales/id';
import {
  FAILED_OUTCOME,
  getAttemptKey,
  getNoticeContent,
  getNoticeToShow,
  getOutcomeForCount,
  shouldRunUpload,
} from '../utils/guest-upload-status';

let passes = 0;
let failures = 0;

function check(name: string, ok: boolean, detail = '') {
  if (ok) {
    passes += 1;
  } else {
    failures += 1;
    console.error(`FAIL ${name}${detail ? `: ${detail}` : ''}`);
  }
}

function lookup(tree: unknown, key: string): unknown {
  let node: unknown = tree;
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return node;
}

// Outcomes.
check('count 0 is success with no notice', getOutcomeForCount(0) === null);
const three = getOutcomeForCount(3);
check('count 3 is an uploaded outcome', three?.kind === 'uploaded' && three.count === 3);
check('failure is its own outcome', FAILED_OUTCOME.kind === 'failed');

// When to show.
check('nothing to show without an outcome', getNoticeToShow(null, true) === null);
check('waits for the handover (failure)', getNoticeToShow(FAILED_OUTCOME, false) === null);
check('waits for the handover (success)', getNoticeToShow(three, false) === null);
check('shows once settled (failure)', getNoticeToShow(FAILED_OUTCOME, true) === FAILED_OUTCOME);
check('shows once settled (success)', getNoticeToShow(three, true) === three);

// Content.
const failed = getNoticeContent(FAILED_OUTCOME);
check('failure offers Not Now then Try Again', failed.actions.join() === 'dismiss,retry');
check('failure has no count param', failed.params === undefined);
const success = getNoticeContent(three!);
check('success has no actions', success.actions.length === 0);
check('success passes the count', success.params?.count === 3);

// Attempts: a failure ends its attempt and nothing re-runs until Try Again.
const first = getAttemptKey('user-1', 0);
check('no one pending, no attempt', getAttemptKey(null, 0) === null);
check('no attempt key, nothing runs', !shouldRunUpload(null, null));
check('first attempt runs', shouldRunUpload(first, null));
check('after the attempt ended, no re-run (no alert loop)', !shouldRunUpload(first, first));
const retry = getAttemptKey('user-1', 1);
check('Try Again makes a new attempt', retry !== first && shouldRunUpload(retry, first));
check('a retry that failed again does not loop', !shouldRunUpload(retry, retry));
check('another sign-in runs its own attempt', shouldRunUpload(getAttemptKey('user-2', 0), first));

// Strings.
const KEYS = [
  'guestUpload.failedTitle',
  'guestUpload.failedMessage',
  'guestUpload.tryAgain',
  'guestUpload.notNow',
];
for (const key of [failed.titleKey, failed.messageKey, success.titleKey, success.messageKey]) {
  check(`${key} is a string key or plural`, lookup(en, key) !== undefined, key);
  check(`${key} exists in id`, lookup(id, key) !== undefined, key);
}
for (const key of KEYS) {
  for (const [locale, strings] of Object.entries({ en, id })) {
    const text = lookup(strings, key);
    check(`${key} in ${locale}`, typeof text === 'string' && text.trim().length > 0);
  }
}
const message = (lookup(en, 'guestUpload.failedMessage') as string).toLowerCase();
check('failure message says nothing was lost', message.includes('nothing was lost'));
check('failure message says it is not in the account yet', message.includes("haven't been added"));
for (const key of ['guestUpload.failedTitle', 'guestUpload.tryAgain', 'guestUpload.notNow']) {
  for (const locale of ['en', 'id'] as const) {
    const text = lookup(androidOverrides[locale], key);
    check(`${key} Android line in ${locale}`, typeof text === 'string' && text.trim().length > 0);
    if (typeof text === 'string') {
      const sentence = text
        .split(/\s+/)
        .slice(1)
        .every((w) => w === 'Anda' || w[0] === w[0]?.toLowerCase());
      check(`${key} Android line in ${locale} is sentence case`, sentence, text);
    }
  }
}

if (failures > 0) {
  console.error(`${failures} failed, ${passes} passed`);
  process.exit(1);
}
console.log(`ok: guest upload status checks passed (${passes})`);
