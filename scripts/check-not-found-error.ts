/**
 * Checks `isNotFoundError` (`utils/error.ts`), which tells the edit-transaction screen a missing
 * transaction (show the not-found state, don't retry) from a failed load:
 * - the guest store's `NotFoundError` (by name, as `lib/local-db/queries.ts` throws it);
 * - PostgREST `PGRST116` (`.single()` matched no row) and Postgres `22P02` (an id that isn't a uuid);
 * - not a network failure, a permission error, an empty value or a plain error.
 *
 * Run: bun scripts/check-not-found-error.ts (exits 1 on any failure).
 */
import { isNotFoundError } from '../utils/error';

let failures = 0;

function check(name: string, actual: boolean, expected: boolean) {
  if (actual !== expected) {
    failures += 1;
    console.error(`FAIL ${name}: got ${actual}, want ${expected}`);
  }
}

const localNotFound = new Error('Transaction not found');
localNotFound.name = 'NotFoundError';

check('local NotFoundError', isNotFoundError(localNotFound), true);
check('PGRST116 (no row)', isNotFoundError({ code: 'PGRST116', message: 'no rows' }), true);
check('22P02 (invalid uuid)', isNotFoundError({ code: '22P02', message: 'invalid input' }), true);
check('network failure', isNotFoundError(new TypeError('Network request failed')), false);
check('permission denied (42501)', isNotFoundError({ code: '42501', message: 'denied' }), false);
check('plain Error', isNotFoundError(new Error('Transaction not found')), false);
check('null', isNotFoundError(null), false);
check('undefined', isNotFoundError(undefined), false);
check('string', isNotFoundError('PGRST116'), false);

if (failures > 0) process.exit(1);
console.log('ok: not-found error checks passed');
