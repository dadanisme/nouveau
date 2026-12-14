import type { Cell, Row, SheetOptions } from 'write-excel-file/universal-single-thread';

import { copy } from '@/locales';
import type { DateRange, TransactionWithCategory } from '@/types/transaction';
import { getCategoryDisplayName } from '@/utils/category-name';
import { currencyDecimals } from '@/utils/currency';
import { getDaysInMonth, parseDateKey, toDateKey } from '@/utils/date';
import { interpolate } from '@/utils/string';

export const XLSX_DATE_FORMAT = 'yyyy-mm-dd';

/** Characters that make a spreadsheet read a text cell as a formula (OWASP formula injection). */
const FORMULA_TRIGGER = /^[=+\-@\t\r]/;

/**
 * Neutralises a user-entered text cell. One that would start a formula (after leading
 * whitespace is ignored, as some spreadsheets do) gets a leading apostrophe, which
 * spreadsheets treat as "this is text" and do not display. Numbers must not go through here:
 * a negative amount is a number, not a formula.
 */
export function neutralizeFormula(text: string): string {
  // Checked before trimming too: tab and CR are themselves whitespace that `trimStart` removes.
  return FORMULA_TRIGGER.test(text) || FORMULA_TRIGGER.test(text.trimStart()) ? `'${text}` : text;
}

/**
 * Header cells of the export in the app language. The home-currency column is named after the
 * workspace currency.
 */
export function excelHeaders(home: string | null): string[] {
  const t = copy.transactions.excel;
  return [
    t.date,
    t.description,
    t.category,
    t.type,
    t.amount,
    t.currency,
    home ? interpolate(t.amountHome, { currency: home }) : t.amountHomeUnknown,
  ];
}

/** Excel number format matching the currency's minor units (0 for IDR/JPY, 2 for USD/SGD). */
export function excelNumberFormat(decimals: number): string {
  return decimals > 0 ? `#,##0.${'0'.repeat(decimals)}` : '#,##0';
}

/** Rounds to the currency's decimals and collapses `-0` to `0`, or returns null when non-finite. */
export function normalizeExcelNumber(value: number, decimals: number): number | null {
  if (!Number.isFinite(value)) return null;
  const rounded = Number(value.toFixed(decimals));
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * UTC midnight Date for a `YYYY-MM-DD` key, or null when invalid.
 * `write-excel-file` derives Excel serial numbers from `date.getTime()`, so UTC midnight avoids
 * shifting the calendar day in non-UTC timezones.
 */
export function toExcelDate(value: string): Date | null {
  const parsed = parseDateKey(value);
  if (!parsed) return null;
  return new Date(Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()));
}

function textCell(value: string | null | undefined): Cell {
  return { type: String, value: neutralizeFormula(value ?? '') };
}

function dateCell(value: string): Cell {
  const date = toExcelDate(value);
  if (date) return { type: Date, value: date, format: XLSX_DATE_FORMAT };
  return textCell(toDateKey(value));
}

function amountCell(value: number, currency: string): Cell {
  const decimals = currencyDecimals(currency);
  const numeric = normalizeExcelNumber(value, decimals);
  if (numeric === null) return null;
  return { type: Number, value: numeric, format: excelNumberFormat(decimals) };
}

/** The type as the person reads it in the app language; anything unexpected is written as is. */
function typeLabel(type: string): string {
  if (type === 'income') return copy.transactions.excel.income;
  if (type === 'expense') return copy.transactions.excel.expense;
  return type;
}

function sanitizeSheetName(name: string): string {
  const cleaned = name
    .replace(/[\\/?*[\]:]/g, ' ')
    .trim()
    .slice(0, 31);
  return cleaned || 'Transactions';
}

export interface BuiltTransactionsSheet {
  rows: Row[];
  sheetOptions: SheetOptions<never>;
}

/**
 * Pure sheet representation for the given rows in order: bold header row, native Date cells,
 * native numeric cells with per-currency decimal format, translated default category names and
 * type labels, and formula-neutralised text cells.
 */
export function buildTransactionsSheet(
  transactions: TransactionWithCategory[],
  homeCurrency: string | null,
): BuiltTransactionsSheet {
  const home = homeCurrency ?? transactions[0]?.home_currency ?? null;
  const headers = excelHeaders(home);
  const headerRow: Row = headers.map((label) => ({
    type: String,
    value: neutralizeFormula(label),
    fontWeight: 'bold',
  }));

  let maxDescriptionWidth = Math.max(headers[1].length + 2, 18);
  let maxCategoryWidth = Math.max(headers[2].length + 2, 16);

  const dataRows: Row[] = transactions.map((tx) => {
    const description = neutralizeFormula(tx.description ?? '');
    const categoryName = neutralizeFormula(getCategoryDisplayName(tx.category));
    maxDescriptionWidth = Math.min(48, Math.max(maxDescriptionWidth, description.length + 2));
    maxCategoryWidth = Math.min(32, Math.max(maxCategoryWidth, categoryName.length + 2));

    const homeAmount = home && tx.home_currency === home ? amountCell(tx.home_amount, home) : null;

    return [
      dateCell(tx.date),
      { type: String, value: description },
      { type: String, value: categoryName },
      textCell(typeLabel(tx.type)),
      amountCell(tx.amount, tx.currency),
      textCell(tx.currency),
      homeAmount,
    ];
  });

  const sheetOptions: SheetOptions<never> = {
    sheet: sanitizeSheetName(copy.transactions.excel.sheetName),
    stickyRowsCount: 1,
    columns: [
      { width: Math.max(headers[0].length + 2, 12) },
      { width: maxDescriptionWidth },
      { width: maxCategoryWidth },
      { width: Math.max(headers[3].length + 2, 14) },
      { width: Math.max(headers[4].length + 2, 16) },
      { width: Math.max(headers[5].length + 2, 11) },
      { width: Math.max(headers[6].length + 2, 18) },
    ],
  };

  return { rows: [headerRow, ...dataRows], sheetOptions };
}

/** Generates the `.xlsx` workbook as an ArrayBuffer, loading the writer chunk dynamically. */
export async function buildTransactionsExcelBuffer(
  transactions: TransactionWithCategory[],
  homeCurrency: string | null,
): Promise<ArrayBuffer> {
  const { rows, sheetOptions } = buildTransactionsSheet(transactions, homeCurrency);
  const { default: writeXlsxFile } = await import('write-excel-file/universal-single-thread');
  return writeXlsxFile(rows, sheetOptions).toArrayBuffer();
}

/** Generates the `.xlsx` workbook as a downloadable Blob, loading the writer chunk dynamically. */
export async function buildTransactionsExcel(
  transactions: TransactionWithCategory[],
  homeCurrency: string | null,
): Promise<Blob> {
  const { rows, sheetOptions } = buildTransactionsSheet(transactions, homeCurrency);
  const { default: writeXlsxFile } = await import('write-excel-file/universal-single-thread');
  return writeXlsxFile(rows, sheetOptions).toBlob();
}

/** True when `range` is exactly one calendar month. */
function isWholeMonth({ from, to }: DateRange): boolean {
  const match = /^(\d{4})-(\d{2})-01$/.exec(from);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  return to === `${match[1]}-${match[2]}-${String(getDaysInMonth(year, month)).padStart(2, '0')}`;
}

/**
 * `nouveau-transactions-2026-12.xlsx` for one month, `...-2026-12-05.xlsx` for one day and
 * `...-2026-12-01_to_2026-12-20.xlsx` for any other range. Only digits and dashes survive
 * from the range, so the name is safe on every file system.
 */
export function exportFilename(range: DateRange): string {
  const clean = (key: string) => toDateKey(key).replace(/[^0-9-]/g, '');
  const from = clean(range.from);
  const to = clean(range.to);
  let period: string;
  if (isWholeMonth({ from, to })) period = from.slice(0, 7);
  else if (from === to) period = from;
  else period = `${from}_to_${to}`;
  return `nouveau-transactions-${period}.xlsx`;
}
