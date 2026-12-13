import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ShareIntentFile } from 'expo-share-intent';

import { API_BASE_URL, authenticatedFetch } from '@/lib/api';
import i18n from '@/lib/i18n';
import { k } from '@/locales/keys';
import { getFileSize, readFileAsBase64 } from '@/utils/file';
import {
  findSizeProblem,
  formatLimitMb,
  MAX_FILE_BYTES,
  MAX_TOTAL_BYTES,
  selectScanFiles,
} from '@/utils/share-scan';

const RECEIPT_API_URL = `${API_BASE_URL}/api/receipts`;

interface ScanReceiptInput {
  files: ShareIntentFile[];
  text?: string;
}

interface ScanReceiptResponse {
  data: unknown;
}

export function useScanReceipt() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ files, text }: ScanReceiptInput) => {
      // Only formats the API accepts, at most the first MAX_SCAN_FILES (the screen says so).
      const { scannable } = selectScanFiles(files);

      // Sizes first, so an oversized file is refused before any of them is read into memory. The
      // size the share reported covers a file the device can't stat.
      const sizes = scannable.map((file) => getFileSize(file.path) || file.size || 0);
      const problem = findSizeProblem(sizes);
      if (problem?.kind === 'file') {
        throw new Error(
          i18n.t(k.shareIntent.fileTooLarge, {
            name: scannable[problem.index].fileName ?? '',
            limit: formatLimitMb(MAX_FILE_BYTES),
          }),
        );
      }
      if (problem?.kind === 'total') {
        throw new Error(
          i18n.t(k.shareIntent.filesTooLarge, { limit: formatLimitMb(MAX_TOTAL_BYTES) }),
        );
      }

      const encoded = await Promise.all(
        scannable.map(async (file) => {
          try {
            return { data: await readFileAsBase64(file.path), mimeType: file.mimeType };
          } catch {
            throw new Error(i18n.t(k.shareIntent.fileUnreadable, { name: file.fileName ?? '' }));
          }
        }),
      );

      return authenticatedFetch<ScanReceiptResponse>(RECEIPT_API_URL, {
        method: 'POST',
        body: JSON.stringify({
          files: encoded,
          ...(text ? { text } : {}),
        }),
      });
    },
    // The server saves the transaction (and its proof), so refresh the same
    // queries `useAddTransaction` does, plus the proofs lists.
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['transactions-year'] });
      queryClient.invalidateQueries({ queryKey: ['balance'] });
      queryClient.invalidateQueries({ queryKey: ['monthly-totals'] });
      queryClient.invalidateQueries({ queryKey: ['recent-transactions'] });
      queryClient.invalidateQueries({ queryKey: ['proofs'] });
    },
  });
}
