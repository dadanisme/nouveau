export const PDF_CACHE_DIR_NAME = 'proof-pdf-cache';

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d] as const; // "%PDF-"
const PDF_HEADER_SCAN_BYTES = 1024;

export interface PdfDownloadResult {
  uri: string;
  size: number;
  headerBytes: Uint8Array;
}

export interface PdfDownloader {
  download(url: string, filename: string, signal?: AbortSignal): Promise<PdfDownloadResult>;
  remove?(filename: string): void;
}

export function isLocalPdfUri(uri: string): boolean {
  const trimmed = uri.trim();
  return /^file:\/\//i.test(trimmed) && trimmed.length > 'file://'.length;
}

export function isDownloadablePdfUri(uri: string): boolean {
  const trimmed = uri.trim();
  return /^https?:\/\/[^/\s]+/i.test(trimmed);
}

/** Cache key combining proof ID and URL so URL refreshes invalidate prior cache state. */
export function getPdfCacheKey(proofId: string, url: string): string {
  return `${proofId}\0${url.trim()}`;
}

function hashPairHex(input: string): string {
  // Two independent 32-bit FNV-1a passes avoid collisions without relying on async native crypto.
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/** Safe, deterministic cache filename derived from proof ID and URL. */
export function buildPdfCacheFilename(proofId: string, url: string): string {
  const sanitizedId = proofId
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const prefix = sanitizedId || 'proof';
  const hash = hashPairHex(getPdfCacheKey(proofId, url));
  return `${prefix}-${hash}.pdf`;
}

/** PDF 1.x/2.0 files place `%PDF-` within the first 1024 bytes. */
export function hasPdfMagicHeader(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, PDF_HEADER_SCAN_BYTES);
  if (limit < PDF_MAGIC.length) return false;
  for (let i = 0; i <= limit - PDF_MAGIC.length; i++) {
    let matched = true;
    for (let j = 0; j < PDF_MAGIC.length; j++) {
      if (bytes[i + j] !== PDF_MAGIC[j]) {
        matched = false;
        break;
      }
    }
    if (matched) return true;
  }
  return false;
}

export function createAbortError(message = 'The operation was aborted.'): Error {
  const error = new Error(message);
  error.name = 'AbortError';
  return error;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

/**
 * Resolves a PDF proof URI to a local `file://` URI for native `PdfView`.
 * Local `file://` URIs pass straight through; remote `http(s)://` URIs are downloaded and validated.
 */
export async function resolvePdfProofUri(
  proof: { id: string; url: string },
  downloader: PdfDownloader,
  signal?: AbortSignal,
): Promise<string> {
  if (signal?.aborted) {
    throw createAbortError();
  }

  const trimmed = proof.url.trim();
  if (isLocalPdfUri(trimmed)) {
    return trimmed;
  }
  if (!isDownloadablePdfUri(trimmed)) {
    throw new Error('Unsupported PDF URI');
  }

  const filename = buildPdfCacheFilename(proof.id, trimmed);
  const result = await downloader.download(trimmed, filename, signal);

  if (signal?.aborted) {
    downloader.remove?.(filename);
    throw createAbortError();
  }

  if (!isLocalPdfUri(result.uri) || result.size <= 0 || !hasPdfMagicHeader(result.headerBytes)) {
    downloader.remove?.(filename);
    throw new Error('Downloaded PDF file is empty or invalid');
  }

  return result.uri;
}
