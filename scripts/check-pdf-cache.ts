/**
 * Checks PDF proof URI resolution and temporary cache isolation (`utils/pdf-cache.ts`,
 * `hooks/use-proof-pdf-cache.ts`, `app/proof-viewer.tsx`):
 * - local `file://` URIs pass straight through without downloading;
 * - remote `http(s)://` URIs download to a safe, deterministic cache filename keyed by
 *   `(proof.id, proof.url)`;
 * - URL changes/refreshes invalidate the cache key and produce a distinct filename;
 * - empty files, non-PDF payloads, unsupported schemes, download failures, and aborted downloads
 *   fail cleanly and clean up any written temp file;
 * - PDF cache directory (`proof-pdf-cache`) stays isolated from `proof-downloads`
 *   (`cleanupTempDownloads` in `utils/file.ts`) so Share/Save never removes a rendered PDF;
 * - `app/proof-viewer.tsx` resolves PDFs via `useProofPdfCache` and is the only non-web `PdfView`
 *   caller.
 *
 * Run: bun scripts/check-pdf-cache.ts (exits 1 on any failure).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildPdfCacheFilename,
  getPdfCacheKey,
  hasPdfMagicHeader,
  isAbortError,
  isDownloadablePdfUri,
  isLocalPdfUri,
  PDF_CACHE_DIR_NAME,
  resolvePdfProofUri,
  type PdfDownloader,
} from '../utils/pdf-cache';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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

async function checkRejects(
  name: string,
  fn: () => Promise<unknown>,
  match?: (e: unknown) => boolean,
) {
  try {
    await fn();
    failures += 1;
    console.error(`FAIL ${name}: expected rejection, resolved instead`);
  } catch (error) {
    if (match && !match(error)) {
      failures += 1;
      console.error(`FAIL ${name}: unexpected error ${String(error)}`);
    } else {
      passes += 1;
    }
  }
}

// 1. URI classification.
check('local file:// URI passes', isLocalPdfUri('file:///var/mobile/proof.pdf'));
check('local FILE:// URI is case-insensitive', isLocalPdfUri('FILE:///tmp/proof.pdf'));
check('bare file:// is not a valid file URI', !isLocalPdfUri('file://'));
check('https:// is not local', !isLocalPdfUri('https://api.example.com/proof.pdf'));
check('https:// is downloadable', isDownloadablePdfUri('https://api.example.com/proof.pdf'));
check('http://127.0.0.1 is downloadable', isDownloadablePdfUri('http://127.0.0.1:8080/proof.pdf'));
check('file:// is not downloadable', !isDownloadablePdfUri('file:///tmp/proof.pdf'));
check('ftp:// is not downloadable', !isDownloadablePdfUri('ftp://example.com/a.pdf'));
check('empty string is not downloadable', !isDownloadablePdfUri(''));

// 2. Cache key and filename safety/uniqueness.
const key1 = getPdfCacheKey('proof-1', 'https://api.example.com/a?t=1');
const key2 = getPdfCacheKey('proof-1', 'https://api.example.com/a?t=2');
check('URL refresh changes cache key', key1 !== key2);

const file1 = buildPdfCacheFilename('proof-1', 'https://api.example.com/a?t=1');
const file2 = buildPdfCacheFilename('proof-1', 'https://api.example.com/a?t=2');
const file1Repeat = buildPdfCacheFilename('proof-1', 'https://api.example.com/a?t=1');
check('filename is deterministic', file1 === file1Repeat);
check('URL refresh changes cache filename', file1 !== file2);
check('filename matches safe pattern', /^[a-zA-Z0-9_-]+-[0-9a-f]{16}\.pdf$/.test(file1), file1);

const traversalFile = buildPdfCacheFilename('../../etc/passwd?x=1', 'https://api.example.com/p');
check(
  'traversal proof id is sanitized',
  !traversalFile.includes('/') && !traversalFile.includes('\\') && !traversalFile.includes('..'),
  traversalFile,
);
check('sanitized filename still ends with .pdf', traversalFile.endsWith('.pdf'), traversalFile);

// 3. PDF header check.
const enc = new TextEncoder();
check('valid %PDF-1.7 header', hasPdfMagicHeader(enc.encode('%PDF-1.7\n1 0 obj')));
check(
  'valid %PDF-1.4 with leading BOM/whitespace within 1024B',
  hasPdfMagicHeader(enc.encode('\uFEFF   \n%PDF-1.4\n')),
);
const lateHeader = new Uint8Array(1100);
lateHeader.set(enc.encode('%PDF-1.7'), 1050);
check('%PDF- past 1024B is rejected', !hasPdfMagicHeader(lateHeader));
check('empty buffer rejected', !hasPdfMagicHeader(new Uint8Array(0)));
check(
  'HTML error body rejected',
  !hasPdfMagicHeader(enc.encode('<!doctype html><html>error</html>')),
);

// 4. resolvePdfProofUri behaviors.
const validPdfHeader = enc.encode('%PDF-1.7\n');

{
  let downloaded = false;
  const downloader: PdfDownloader = {
    async download() {
      downloaded = true;
      return { uri: 'file:///cache/unused.pdf', size: 100, headerBytes: validPdfHeader };
    },
  };
  const resolved = await resolvePdfProofUri(
    { id: 'local-1', url: '  file:///tmp/local.pdf  ' },
    downloader,
  );
  check('local file:// bypasses downloader', !downloaded && resolved === 'file:///tmp/local.pdf');
}

{
  let seenFilename = '';
  const downloader: PdfDownloader = {
    async download(url, filename) {
      seenFilename = filename;
      check('download receives original https URL', url === 'https://api.example.com/api/proofs/1');
      return {
        uri: `file:///cache/${PDF_CACHE_DIR_NAME}/s1/${filename}`,
        size: 1234,
        headerBytes: validPdfHeader,
      };
    },
  };
  const resolved = await resolvePdfProofUri(
    { id: 'p-1', url: 'https://api.example.com/api/proofs/1' },
    downloader,
  );
  check(
    'remote https downloads to local file:// cache URI',
    resolved.startsWith(`file:///cache/${PDF_CACHE_DIR_NAME}/`) && resolved.endsWith('.pdf'),
    resolved,
  );
  check(
    'downloader receives deterministic filename',
    seenFilename === buildPdfCacheFilename('p-1', 'https://api.example.com/api/proofs/1'),
  );
}

{
  const removed: string[] = [];
  const downloader: PdfDownloader = {
    async download(_url, filename) {
      return {
        uri: `file:///cache/${filename}`,
        size: 0,
        headerBytes: new Uint8Array(0),
      };
    },
    remove(filename) {
      removed.push(filename);
    },
  };
  await checkRejects('empty downloaded file rejects', () =>
    resolvePdfProofUri({ id: 'empty', url: 'https://api.example.com/empty.pdf' }, downloader),
  );
  check('empty downloaded file is removed', removed.length === 1);
}

{
  const removed: string[] = [];
  const downloader: PdfDownloader = {
    async download(_url, filename) {
      return {
        uri: `file:///cache/${filename}`,
        size: 512,
        headerBytes: enc.encode('<html>502 Bad Gateway</html>'),
      };
    },
    remove(filename) {
      removed.push(filename);
    },
  };
  await checkRejects('non-PDF downloaded payload rejects', () =>
    resolvePdfProofUri({ id: 'html', url: 'https://api.example.com/bad.pdf' }, downloader),
  );
  check('non-PDF downloaded file is removed', removed.length === 1);
}

{
  const downloader: PdfDownloader = {
    async download() {
      throw new Error('response has status 404');
    },
  };
  await checkRejects('HTTP error rejects', () =>
    resolvePdfProofUri({ id: 'err', url: 'https://api.example.com/missing.pdf' }, downloader),
  );
  await checkRejects('unsupported scheme rejects without download', () =>
    resolvePdfProofUri({ id: 'bad', url: 'ftp://example.com/proof.pdf' }, downloader),
  );
}

{
  const controller = new AbortController();
  const removed: string[] = [];
  const downloader: PdfDownloader = {
    async download(_url, filename) {
      controller.abort();
      return {
        uri: `file:///cache/${filename}`,
        size: 100,
        headerBytes: validPdfHeader,
      };
    },
    remove(filename) {
      removed.push(filename);
    },
  };
  await checkRejects(
    'aborted signal rejects with AbortError and removes file',
    () =>
      resolvePdfProofUri(
        { id: 'abort', url: 'https://api.example.com/slow.pdf' },
        downloader,
        controller.signal,
      ),
    isAbortError,
  );
  check('aborted download cleans up file', removed.length === 1);
}

// 5. Cache isolation and proof-viewer wiring guards.
const fileUtilSrc = fs.readFileSync(path.join(ROOT, 'utils/file.ts'), 'utf8');
check(
  'cleanupTempDownloads uses proof-downloads, distinct from PDF_CACHE_DIR_NAME',
  fileUtilSrc.includes("'proof-downloads'") &&
    (PDF_CACHE_DIR_NAME as string) !== 'proof-downloads' &&
    !fileUtilSrc.includes(PDF_CACHE_DIR_NAME),
);

const viewerSrc = fs.readFileSync(path.join(ROOT, 'app/proof-viewer.tsx'), 'utf8');
check('proof-viewer uses useProofPdfCache', viewerSrc.includes('useProofPdfCache'));
check(
  'proof-viewer does not pass proof.url directly to PdfView',
  !/<PdfView[\s\S]*?uri=\{proof\.url\}/.test(viewerSrc),
);

// Verify no other non-web file imports @kishannareshpal/expo-pdf or renders <PdfView>.
const skipDirs = new Set(['node_modules', 'web', '.git', '.expo', 'ios', 'android', 'dist']);
const pdfCallers: string[] = [];
function scanDir(dir: string) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanDir(full);
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      const rel = path.relative(ROOT, full);
      if (rel === 'scripts/check-pdf-cache.ts') continue;
      const src = fs.readFileSync(full, 'utf8');
      if (src.includes('@kishannareshpal/expo-pdf') || src.includes('<PdfView')) {
        pdfCallers.push(rel);
      }
    }
  }
}
scanDir(ROOT);
check(
  'app/proof-viewer.tsx is the sole non-web PdfView caller',
  pdfCallers.length === 1 && pdfCallers[0] === 'app/proof-viewer.tsx',
  pdfCallers.join(', '),
);

if (failures > 0) process.exit(1);
console.log(`ok: ${passes} pdf cache checks passed`);
