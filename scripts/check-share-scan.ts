/**
 * Checks what a share can send to Scan Receipt (`utils/share-scan.ts`):
 * - the mime kinds and the accepted formats (a missing mime type doesn't throw);
 * - the 5-file cap: which files go, how many are skipped, and the notice with its numbers;
 * - unsupported files (a .txt, a GIF) are dropped and noticed, alone or next to scannable ones;
 * - the size limits: one file over the limit, then all files together, found before any is read;
 * - the notice and error strings exist in en and id with the placeholders the code passes;
 * - the Android share of a text FILE (text/plain with a stream, B6) is kept in the patched native
 *   module, so it is a file, not an empty text share;
 * - the Android share from the Files app (internal storage) is copied into the cache by the patched
 *   native module, not reported as a raw /storage/emulated/0 path the app can't open (EACCES).
 *
 * Run: bun scripts/check-share-scan.ts (exits 1 on any failure).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import appJson from '../app.json';
import en from '../locales/en';
import id from '../locales/id';
import {
  ALLOWED_MIME_TYPES,
  findSizeProblem,
  formatLimitMb,
  getMimeKind,
  getShareNotices,
  isScannableMimeType,
  MAX_FILE_BYTES,
  MAX_SCAN_FILES,
  MAX_TOTAL_BYTES,
  selectScanFiles,
} from '../utils/share-scan';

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

const file = (mimeType: string | null, name = 'f') => ({ mimeType, name });
const many = (count: number, mimeType = 'image/png') =>
  Array.from({ length: count }, (_, i) => file(mimeType, `f${i}`));
const MB = 1024 * 1024;

// Mime kinds.
check('image kind', getMimeKind('image/gif') === 'image');
check('pdf kind', getMimeKind('application/pdf') === 'pdf');
check('txt is other', getMimeKind('text/plain') === 'other');
check('null mime is other', getMimeKind(null) === 'other');
check('undefined mime is other', getMimeKind(undefined) === 'other');
check('png scannable', isScannableMimeType('image/png'));
check('mime is case-insensitive', isScannableMimeType('IMAGE/JPEG'));
check('gif not scannable', !isScannableMimeType('image/gif'));
check('heic not scannable', !isScannableMimeType('image/heic'));
check('txt not scannable', !isScannableMimeType('text/plain'));
check('null not scannable', !isScannableMimeType(null));
check('accepted formats', ALLOWED_MIME_TYPES.length === 4);

// The cap.
check('cap is 5', MAX_SCAN_FILES === 5);
{
  const five = selectScanFiles(many(5));
  check('5 files: all sent', five.scannable.length === 5 && five.skippedByCap === 0);
  check('5 files: no notice', getShareNotices(five).length === 0);

  const seven = selectScanFiles(many(7));
  check('7 files: 5 sent', seven.scannable.length === 5);
  check('7 files: 2 skipped', seven.skippedByCap === 2);
  check(
    '7 files: the first 5 go',
    seven.scannable.every((f, i) => f.name === `f${i}`),
  );
  const [notice] = getShareNotices(seven);
  check('7 files: notice with numbers', notice?.kind === 'tooManyFiles' && notice.total === 7);
  check('7 files: notice max', notice?.max === 5);
}

// Unsupported files.
{
  const txtOnly = selectScanFiles([file('text/plain', 'a.txt')]);
  check('txt only: nothing scannable', txtOnly.scannable.length === 0 && txtOnly.unsupported === 1);
  check(
    'txt only: unsupportedOnly notice',
    getShareNotices(txtOnly)[0]?.kind === 'unsupportedOnly',
  );

  const mixed = selectScanFiles([file('image/png'), file('image/gif'), file(null)]);
  check('mixed: 1 sent, 2 dropped', mixed.scannable.length === 1 && mixed.unsupported === 2);
  check(
    'mixed: unsupportedSkipped notice',
    getShareNotices(mixed)[0]?.kind === 'unsupportedSkipped',
  );

  const both = selectScanFiles([...many(6), file('text/plain')]);
  check(
    'cap and unsupported: both notices, cap first',
    getShareNotices(both)
      .map((n) => n.kind)
      .join() === 'tooManyFiles,unsupportedSkipped',
  );

  check('no files: no notice', getShareNotices(selectScanFiles([])).length === 0);
}

// Size limits.
check('limit is 10 MB per file', MAX_FILE_BYTES === 10 * MB);
check('limit is 25 MB in total', MAX_TOTAL_BYTES === 25 * MB);
check('no sizes: ok', findSizeProblem([]) === null);
check('exactly the limit: ok', findSizeProblem([MAX_FILE_BYTES]) === null);
{
  const big = findSizeProblem([1 * MB, MAX_FILE_BYTES + 1, 2 * MB]);
  check('one file over: names its index', big?.kind === 'file' && big.index === 1);
  check('unknown size (0) passes', findSizeProblem([0, 0]) === null);
  const total = findSizeProblem([9 * MB, 9 * MB, 9 * MB]);
  check('each ok, together over: total', total?.kind === 'total' && total.bytes === 27 * MB);
  check('together at the limit: ok', findSizeProblem([10 * MB, 10 * MB, 5 * MB]) === null);
  check('file wins over total', findSizeProblem([11 * MB, 11 * MB, 11 * MB])?.kind === 'file');
}
check('limit label', formatLimitMb(MAX_FILE_BYTES) === '10 MB');

// Strings.
const NEW_KEYS = {
  tooManyFiles: ['max', 'total'],
  unsupportedSkipped: [],
  unsupportedOnly: [],
  fileTooLarge: ['name', 'limit'],
  filesTooLarge: ['limit'],
  fileUnreadable: ['name'],
} as const;
for (const [locale, strings] of Object.entries({ en, id })) {
  const section = strings.shareIntent as Record<string, unknown>;
  for (const [key, placeholders] of Object.entries(NEW_KEYS)) {
    const text = section[key];
    check(`${locale} shareIntent.${key} exists`, typeof text === 'string' && text.length > 0);
    if (typeof text !== 'string') continue;
    for (const name of placeholders) {
      check(`${locale} shareIntent.${key} uses %{${name}}`, text.includes(`%{${name}}`));
    }
    const used = [...text.matchAll(/%\{(\w+)\}/g)].map((m) => m[1]);
    check(
      `${locale} shareIntent.${key} has no other placeholder`,
      used.every((name) => (placeholders as readonly string[]).includes(name)),
      used.join(),
    );
  }
}

// B6: Android text/plain with a stream is a file. The native module is patched (patches/), and the
// manifest filters must still let text/plain in.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const patch = fs.readFileSync(path.join(root, 'patches', 'expo-share-intent+9.0.0.patch'), 'utf8');
check(
  'patch: text/plain with EXTRA_STREAM and no EXTRA_TEXT is a file',
  patch.includes('+            val isTextFile =') &&
    patch.includes('+                intent.hasExtra(Intent.EXTRA_STREAM)') &&
    patch.includes('startsWith("text/plain") && !isTextFile'),
);
const nativeModule = path.join(
  root,
  'node_modules/expo-share-intent/android/src/main/java/expo/modules/shareintent/ExpoShareIntentModule.kt',
);
if (fs.existsSync(nativeModule)) {
  check(
    'installed native module has the text-file fix (run bun install to apply the patch)',
    fs.readFileSync(nativeModule, 'utf8').includes('!isTextFile'),
  );
}

// A share from the Files app (browsing the internal storage) is an ExternalStorageProvider URI. The
// upstream module returned its raw /storage/emulated/0/... path, which the app can't open without
// READ_MEDIA_IMAGES (blank preview, Scan Receipt "unreadable"). The patch copies the stream instead.
check(
  'patch: an ExternalStorageProvider share is copied to the cache, not a raw storage path',
  patch.includes('-                        Environment.getExternalStorageDirectory().toString()') &&
    patch.includes('+                    return getDataColumn(uri, null, null)') &&
    !/^\+.*getExternalStorageDirectory/m.test(patch),
);
if (fs.existsSync(nativeModule)) {
  check(
    'installed native module never returns the raw external storage path',
    !fs.readFileSync(nativeModule, 'utf8').includes('getExternalStorageDirectory().toString()'),
  );
}
const shareIntentPlugin = (appJson.expo.plugins as unknown[]).find(
  (p) => Array.isArray(p) && p[0] === 'expo-share-intent',
) as [string, { androidIntentFilters: string[] }] | undefined;
check(
  'app.json: Android accepts text/*',
  shareIntentPlugin?.[1].androidIntentFilters.includes('text/*') === true,
);

if (failures > 0) {
  console.error(`${failures} failed, ${passes} passed`);
  process.exit(1);
}
console.log(`check-share-scan: ${passes} checks passed`);
