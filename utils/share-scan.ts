/**
 * What a share can send to Scan Receipt: the formats the receipt API accepts, the 5-file cap, and
 * the size limits. Pure (no React Native imports), so `scripts/check-share-scan.ts` runs it in bun.
 */

/** What the receipt API accepts; anything else shared (GIF, HEIC, plain text) is never sent. */
export const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];

/** The receipt API takes at most this many files per scan (moneymail `receipts` route). */
export const MAX_SCAN_FILES = 5;

/** The API sets no size limit, so this is ours: a file is base64-read into memory (+33%). */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** All files of one scan together, so five 10 MB files can't build a ~67 MB JSON body. */
export const MAX_TOTAL_BYTES = 25 * 1024 * 1024;

export type MimeKind = 'image' | 'pdf' | 'other';

export function getMimeKind(mimeType: string | null | undefined): MimeKind {
  const mime = (mimeType ?? '').toLowerCase();
  if (mime.startsWith('image/')) return 'image';
  if (mime === 'application/pdf') return 'pdf';
  return 'other';
}

export function isScannableMimeType(mimeType: string | null | undefined): boolean {
  return ALLOWED_MIME_TYPES.includes((mimeType ?? '').toLowerCase());
}

export interface ScanSelection<T> {
  /** The files that will be sent, in share order, at most {@link MAX_SCAN_FILES}. */
  scannable: T[];
  /** Scannable files left out because of the cap. */
  skippedByCap: number;
  /** Files whose type the API doesn't accept; dropped. */
  unsupported: number;
}

export function selectScanFiles<T extends { mimeType: string | null | undefined }>(
  files: readonly T[],
): ScanSelection<T> {
  const accepted = files.filter((file) => isScannableMimeType(file.mimeType));
  return {
    scannable: accepted.slice(0, MAX_SCAN_FILES),
    skippedByCap: Math.max(0, accepted.length - MAX_SCAN_FILES),
    unsupported: files.length - accepted.length,
  };
}

export type ShareNoticeKind = 'tooManyFiles' | 'unsupportedSkipped' | 'unsupportedOnly';

/**
 * The notices the share screen shows, in order: the cap (with its numbers), then unsupported files
 * (`unsupportedOnly` when nothing shared can be scanned, so there is no Scan Receipt).
 */
export function getShareNotices(selection: ScanSelection<unknown>): {
  kind: ShareNoticeKind;
  max: number;
  total: number;
}[] {
  const total = selection.scannable.length + selection.skippedByCap;
  const notices: { kind: ShareNoticeKind; max: number; total: number }[] = [];
  if (selection.skippedByCap > 0) {
    notices.push({ kind: 'tooManyFiles', max: MAX_SCAN_FILES, total });
  }
  if (selection.unsupported > 0) {
    notices.push({
      kind: selection.scannable.length === 0 ? 'unsupportedOnly' : 'unsupportedSkipped',
      max: MAX_SCAN_FILES,
      total,
    });
  }
  return notices;
}

export type SizeProblem =
  | { kind: 'file'; index: number; bytes: number }
  | { kind: 'total'; bytes: number };

/** The first size problem among the files' byte sizes (read before any file is read), or null. */
export function findSizeProblem(sizes: readonly number[]): SizeProblem | null {
  const index = sizes.findIndex((bytes) => bytes > MAX_FILE_BYTES);
  if (index !== -1) return { kind: 'file', index, bytes: sizes[index] };
  const total = sizes.reduce((sum, bytes) => sum + bytes, 0);
  if (total > MAX_TOTAL_BYTES) return { kind: 'total', bytes: total };
  return null;
}

/** "10 MB" for a limit in bytes. */
export function formatLimitMb(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}
