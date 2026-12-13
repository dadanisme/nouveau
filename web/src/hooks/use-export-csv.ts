import { toast } from 'sonner';

import { track } from '@/lib/analytics';
import { copy } from '@/locales';
import type { DateRange, TransactionWithCategory } from '@/types/transaction';
import { buildTransactionsCsv, exportFilename } from '@/utils/csv';
import { saveBlob } from '@/utils/dom';
import { interpolate } from '@/utils/string';

interface UseExportCsvOptions {
  /** The rows the table shows, after search, filters and sort. */
  transactions: TransactionWithCategory[];
  homeCurrency: string | null;
  /** The period in effect, used for the file name. */
  range: DateRange;
  /** Called once per successful export. */
  onExported?: (info: { rowCount: number }) => void;
}

/** Downloads the rows on screen as a CSV file. Nothing is queried: it only reads what the table shows. */
export function useExportCsv({
  transactions,
  homeCurrency,
  range,
  onExported,
}: UseExportCsvOptions) {
  const rowCount = transactions.length;

  const exportCsv = () => {
    if (rowCount === 0) return;
    const csv = buildTransactionsCsv(transactions, homeCurrency);
    saveBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), exportFilename(range));
    toast.success(
      rowCount === 1
        ? copy.transactions.exportCsvSuccessOne
        : interpolate(copy.transactions.exportCsvSuccess, { count: rowCount }),
    );
    track('export_csv', { row_count: rowCount });
    onExported?.({ rowCount });
  };

  return { exportCsv, canExport: rowCount > 0 };
}
