import { copy } from '@/locales';
import type { DateRange, TransactionWithCategory } from '@/types/transaction';
import { getCategoryDisplayName } from '@/utils/category-name';
import { currencyDecimals } from '@/utils/currency';
import { getDaysInMonth, toDateKey } from '@/utils/date';
import { interpolate } from '@/utils/string';

/** Excel reads a CSV as UTF-8 (instead of the local code page) only when it starts with this. */
export const CSV_BOM = '﻿';
const CRLF = '\r\n';

/**
 * Header cells of the export in the app language. The home-currency column is named after the
 * workspace currency.
 */
export function csvHeaders(home: string | null): string[] {
  const t = copy.transactions.csv;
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

/** Characters that make a spreadsheet read a text cell as a formula (OWASP CSV injection). */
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

/** RFC 4180 field: quoted when it holds a comma, quote or line break, with quotes doubled. */
export function escapeCsvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function textCell(value: string | null | undefined): string {
  return escapeCsvField(neutralizeFormula(value ?? ''));
}

/** Plain machine-readable number: dot decimal, no grouping, the currency's own decimals. */
export function formatCsvAmount(value: number, currency: string): string {
  if (!Number.isFinite(value)) return '';
  const text = value.toFixed(currencyDecimals(currency));
  // `-0.00` is how a tiny negative rounds; it is just zero.
  return /^-0(\.0+)?$/.test(text) ? text.slice(1) : text;
}

/** The type as the person reads it in the app language; anything unexpected is written as is. */
function typeLabel(type: string): string {
  if (type === 'income') return copy.transactions.csv.income;
  if (type === 'expense') return copy.transactions.csv.expense;
  return type;
}

/**
 * CSV text for the given rows, in the order given: UTF-8 BOM, a header row, then one CRLF
 * terminated row each, worded in the app language. Columns: Date (YYYY-MM-DD), Description, Category, Type, Amount and
 * Currency (the amount as entered), and the amount in the workspace's currency. The latter is
 * the conversion stored on the transaction when it was saved, so no extra lookup is needed.
 */
export function buildTransactionsCsv(
  transactions: TransactionWithCategory[],
  homeCurrency: string | null,
): string {
  const home = homeCurrency ?? transactions[0]?.home_currency ?? null;
  // A currency code cannot start a formula, but the header is escaped the same way anyway.
  const header = csvHeaders(home).map(textCell);

  const rows = transactions.map((tx) => {
    const homeAmount =
      home && tx.home_currency === home ? formatCsvAmount(tx.home_amount, home) : '';
    return [
      toDateKey(tx.date),
      textCell(tx.description),
      textCell(getCategoryDisplayName(tx.category)),
      textCell(typeLabel(tx.type)),
      formatCsvAmount(tx.amount, tx.currency),
      textCell(tx.currency),
      homeAmount,
    ].join(',');
  });

  return CSV_BOM + [header.join(','), ...rows].join(CRLF) + CRLF;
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
 * `nouveau-transactions-2026-12.csv` for one month, `...-2026-12-05.csv` for one day and
 * `...-2026-12-01_to_2026-12-20.csv` for any other range. Only digits and dashes survive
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
  return `nouveau-transactions-${period}.csv`;
}
