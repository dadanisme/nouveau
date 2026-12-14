import { useState } from 'react';
import { toast } from 'sonner';

import { track } from '@/lib/analytics';
import { copy } from '@/locales';
import type { DateRange, TransactionWithCategory } from '@/types/transaction';
import { saveBlob } from '@/utils/dom';
import { buildTransactionsExcel, exportFilename } from '@/utils/excel';
import { interpolate } from '@/utils/string';

interface UseExportExcelOptions {
  /** The rows the table shows, after search, filters and sort. */
  transactions: TransactionWithCategory[];
  homeCurrency: string | null;
  /** The period in effect, used for the file name. */
  range: DateRange;
  /** Called once per successful export. */
  onExported?: (info: { rowCount: number }) => void;
}

/**
 * Downloads the rows on screen as an Excel (`.xlsx`) file, loading the Excel writer chunk only
 * when clicked. Nothing is queried: it only reads what the table shows.
 */
export function useExportExcel({
  transactions,
  homeCurrency,
  range,
  onExported,
}: UseExportExcelOptions) {
  const [isExporting, setIsExporting] = useState(false);
  const rowCount = transactions.length;

  const exportExcel = async () => {
    if (rowCount === 0 || isExporting) return;
    setIsExporting(true);
    try {
      const blob = await buildTransactionsExcel(transactions, homeCurrency);
      saveBlob(blob, exportFilename(range));
      toast.success(
        rowCount === 1
          ? copy.transactions.exportExcelSuccessOne
          : interpolate(copy.transactions.exportExcelSuccess, { count: rowCount }),
      );
      track('export_excel', { row_count: rowCount });
      onExported?.({ rowCount });
    } catch {
      toast.error(copy.transactions.exportExcelError);
    } finally {
      setIsExporting(false);
    }
  };

  return { exportExcel, canExport: rowCount > 0, isExporting };
}
