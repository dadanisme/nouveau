import { Directory, File, FileMode, Paths } from 'expo-file-system';

import { PDF_CACHE_DIR_NAME, type PdfDownloader } from '@/utils/pdf-cache';

const HEADER_READ_BYTES = 1024;

export interface PdfCacheSession {
  downloader: PdfDownloader;
  remove(filename: string): void;
  cleanup(): void;
}

function deleteFileBestEffort(file: File): void {
  try {
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Best-effort cache cleanup; OS clears Paths.cache when reclaiming space.
  }
}

/**
 * Isolated per-viewer session cache under `Paths.cache/proof-pdf-cache/<sessionId>`.
 * Separate from `proof-downloads` so `cleanupTempDownloads()` during Save/Share never deletes
 * PDFs currently rendered by PdfView.
 */
export function createPdfCacheSession(): PdfCacheSession {
  const sessionId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const sessionDir = new Directory(Paths.cache, PDF_CACHE_DIR_NAME, sessionId);

  const ensureSessionDir = () => {
    if (!sessionDir.exists) {
      sessionDir.create({ intermediates: true, idempotent: true });
    }
  };

  const remove = (filename: string) => {
    deleteFileBestEffort(new File(sessionDir, filename));
  };

  const downloader: PdfDownloader = {
    async download(url, filename, signal) {
      ensureSessionDir();
      const destinationFile = new File(sessionDir, filename);
      deleteFileBestEffort(destinationFile);

      try {
        const downloaded = await File.downloadFileAsync(url, destinationFile, {
          idempotent: true,
          signal,
        });
        const size = downloaded.exists ? downloaded.size : 0;
        if (size <= 0) {
          deleteFileBestEffort(downloaded);
          return { uri: downloaded.uri, size: 0, headerBytes: new Uint8Array(0) };
        }

        const handle = downloaded.open(FileMode.ReadOnly);
        try {
          const headerBytes = await handle.readBytes(Math.min(HEADER_READ_BYTES, size));
          return { uri: downloaded.uri, size, headerBytes };
        } finally {
          handle.close();
        }
      } catch (error) {
        deleteFileBestEffort(destinationFile);
        throw error;
      }
    },
    remove,
  };

  const cleanup = () => {
    try {
      if (sessionDir.exists) {
        sessionDir.delete();
      }
    } catch {
      // Best-effort cleanup on unmount.
    }
  };

  return { downloader, remove, cleanup };
}
