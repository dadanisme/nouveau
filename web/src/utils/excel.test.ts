import readXlsxFile from 'read-excel-file/node';
import { afterEach, describe, expect, it } from 'vitest';

import { setLanguage } from '@/locales';
import type { TransactionWithCategory } from '@/types/transaction';
import {
  buildTransactionsExcel,
  buildTransactionsExcelBuffer,
  buildTransactionsSheet,
  excelNumberFormat,
  exportFilename,
  neutralizeFormula,
  normalizeExcelNumber,
  toExcelDate,
  XLSX_DATE_FORMAT,
} from '@/utils/excel';

function tx(overrides: Partial<TransactionWithCategory> = {}): TransactionWithCategory {
  return {
    id: 'tx-1',
    date: '2026-12-05T00:00:00+00:00',
    description: 'Lunch',
    amount: 25000,
    home_amount: 25000,
    currency: 'IDR',
    home_currency: 'IDR',
    type: 'expense',
    category_id: 'cat-food',
    category: {
      id: 'cat-food',
      name: 'Food',
      type: 'expense',
      color: '#EF4444',
      icon: 'x',
      is_default: false,
    },
    created_at: null,
    updated_at: null,
    user_id: 'user-1',
    workspace_id: 'ws-1',
    ...overrides,
  } as TransactionWithCategory;
}

async function readWorkbook(transactions: TransactionWithCategory[], homeCurrency: string | null) {
  const buffer = await buildTransactionsExcelBuffer(transactions, homeCurrency);
  const sheets = await readXlsxFile(buffer);
  return { buffer, sheets, sheet: sheets[0] };
}

// The export follows the app language: pin it so the tests do not depend on the default.
setLanguage('en', { persist: false });
afterEach(() => setLanguage('en', { persist: false }));

describe('neutralizeFormula', () => {
  it.each(['=cmd|calc', '+1', '-1+1', '@SUM(A1)', '\tTAB', '\rCR', '  =1+1', ' \t-2'])(
    'prefixes %j with an apostrophe',
    (text) => {
      expect(neutralizeFormula(text)).toBe(`'${text}`);
    },
  );

  it.each(['Lunch', '', 'a=b', 'x-1', '5 + 5', '😀 =ok', 'Kopi, susu', 'résumé'])(
    'leaves %j alone',
    (text) => {
      expect(neutralizeFormula(text)).toBe(text);
    },
  );
});

describe('excelNumberFormat and normalizeExcelNumber', () => {
  it('uses 0 decimals for zero-decimal currencies and 2 decimals otherwise', () => {
    expect(excelNumberFormat(0)).toBe('#,##0');
    expect(excelNumberFormat(2)).toBe('#,##0.00');
  });

  it('rounds to currency decimals, preserves genuine negatives and drops -0', () => {
    expect(normalizeExcelNumber(1250000, 0)).toBe(1250000);
    expect(normalizeExcelNumber(195000.4, 0)).toBe(195000);
    expect(normalizeExcelNumber(0.1 + 0.2, 2)).toBe(0.3);
    expect(normalizeExcelNumber(-12.5, 2)).toBe(-12.5);
    expect(Object.is(normalizeExcelNumber(-0.001, 2), 0)).toBe(true);
    expect(normalizeExcelNumber(Number.NaN, 2)).toBeNull();
  });
});

describe('toExcelDate', () => {
  it('converts a date string to UTC midnight so timezones never shift the day', () => {
    const date = toExcelDate('2026-12-05T18:30:00+07:00');
    expect(date).toBeInstanceOf(Date);
    expect(date?.toISOString()).toBe('2026-12-05T00:00:00.000Z');
  });

  it('returns null for invalid calendar dates', () => {
    expect(toExcelDate('2026-02-30')).toBeNull();
    expect(toExcelDate('not-a-date')).toBeNull();
  });
});

describe('buildTransactionsSheet cell types and formats', () => {
  it('builds native Date and Number cells with currency-specific decimal formats', () => {
    const { rows, sheetOptions } = buildTransactionsSheet(
      [
        tx({ amount: 25000, currency: 'IDR', home_amount: 25000, home_currency: 'IDR' }),
        tx({
          id: 'tx-2',
          date: '2026-12-06T00:00:00+00:00',
          amount: 12.5,
          currency: 'USD',
          home_amount: 195000.4,
          home_currency: 'IDR',
        }),
      ],
      'IDR',
    );

    expect(sheetOptions.sheet).toBe('Transactions');
    expect(sheetOptions.stickyRowsCount).toBe(1);

    const row1 = rows[1];
    expect(row1[0]).toEqual({
      type: Date,
      value: new Date(Date.UTC(2026, 11, 5)),
      format: XLSX_DATE_FORMAT,
    });
    expect(row1[4]).toEqual({ type: Number, value: 25000, format: '#,##0' });
    expect(row1[6]).toEqual({ type: Number, value: 25000, format: '#,##0' });

    const row2 = rows[2];
    expect(row2[4]).toEqual({ type: Number, value: 12.5, format: '#,##0.00' });
    expect(row2[6]).toEqual({ type: Number, value: 195000, format: '#,##0' });
  });
});

describe('buildTransactionsExcelBuffer round-trip (.xlsx read-back)', () => {
  it('produces a valid xlsx workbook with native Date and Number cells in English', async () => {
    const { buffer, sheet } = await readWorkbook([tx()], 'IDR');

    const magic = new Uint8Array(buffer.slice(0, 4));
    expect(Array.from(magic)).toEqual([0x50, 0x4b, 0x03, 0x04]);

    expect(sheet.sheet).toBe('Transactions');
    expect(sheet.data[0]).toEqual([
      'Date',
      'Description',
      'Category',
      'Type',
      'Amount',
      'Currency',
      'Amount (IDR)',
    ]);

    const row = sheet.data[1];
    expect(row[0]).toBeInstanceOf(Date);
    expect((row[0] as Date).toISOString()).toBe('2026-12-05T00:00:00.000Z');
    expect(row[1]).toBe('Lunch');
    expect(row[2]).toBe('Food');
    expect(row[3]).toBe('Expense');
    expect(typeof row[4]).toBe('number');
    expect(row[4]).toBe(25000);
    expect(row[5]).toBe('IDR');
    expect(typeof row[6]).toBe('number');
    expect(row[6]).toBe(25000);
  });

  it('writes only the header row when there are no transactions', async () => {
    const { sheet } = await readWorkbook([], 'IDR');
    expect(sheet.data).toEqual([
      ['Date', 'Description', 'Category', 'Type', 'Amount', 'Currency', 'Amount (IDR)'],
    ]);
  });

  it('preserves row order and handles foreign currency decimals and mismatched home currency', async () => {
    const { sheet } = await readWorkbook(
      [
        tx({
          id: 'a',
          description: 'first',
          amount: 12.5,
          currency: 'USD',
          home_amount: 195000.4,
          home_currency: 'IDR',
          type: 'income',
        }),
        tx({
          id: 'b',
          description: 'second',
          amount: 42.75,
          currency: 'SGD',
          home_amount: 31.2,
          home_currency: 'USD',
        }),
      ],
      'IDR',
    );

    expect(sheet.data[1]).toEqual([
      new Date(Date.UTC(2026, 11, 5)),
      'first',
      'Food',
      'Income',
      12.5,
      'USD',
      195000,
    ]);
    expect(sheet.data[2]).toEqual([
      new Date(Date.UTC(2026, 11, 5)),
      'second',
      'Food',
      'Expense',
      42.75,
      'SGD',
      null,
    ]);
  });

  it('neutralises formulas in text cells while keeping negative numbers numeric', async () => {
    const { sheet } = await readWorkbook(
      [
        tx({ description: '=cmd|calc' }),
        tx({ description: '+1' }),
        tx({ description: '-1+1' }),
        tx({ description: '@SUM(A1)' }),
        tx({ description: '\tTAB' }),
        tx({ description: '  =1+1' }),
        tx({ category: { ...tx().category, name: '=HYPERLINK("x")' } }),
        tx({ amount: -5, currency: 'USD', home_amount: -5, home_currency: 'USD' }),
      ],
      'USD',
    );

    expect(sheet.data[1][1]).toBe("'=cmd|calc");
    expect(sheet.data[2][1]).toBe("'+1");
    expect(sheet.data[3][1]).toBe("'-1+1");
    expect(sheet.data[4][1]).toBe("'@SUM(A1)");
    expect(sheet.data[5][1]).toBe("'\tTAB");
    expect(sheet.data[6][1]).toBe("'  =1+1");
    expect(sheet.data[7][2]).toBe('\'=HYPERLINK("x")');
    expect(typeof sheet.data[8][4]).toBe('number');
    expect(sheet.data[8][4]).toBe(-5);
    expect(typeof sheet.data[8][6]).toBe('number');
    expect(sheet.data[8][6]).toBe(-5);
  });

  it('keeps emoji, Unicode and empty or null descriptions intact', async () => {
    const { sheet } = await readWorkbook(
      [tx({ description: 'Bakso 🍜 日本' }), tx({ description: '' }), tx({ description: null })],
      'IDR',
    );

    expect(sheet.data[1][1]).toBe('Bakso 🍜 日本');
    expect(sheet.data[2][1]).toBeNull();
    expect(sheet.data[3][1]).toBeNull();
  });

  it('translates sheet name, headers, types and all 15 default categories in Indonesian', async () => {
    setLanguage('id', { persist: false });

    const defaultNames: Array<[string, 'income' | 'expense', string]> = [
      ['Food & Drinks', 'expense', 'Makanan & Minuman'],
      ['Transportation', 'expense', 'Transportasi'],
      ['Shopping', 'expense', 'Belanja'],
      ['Bills & Utilities', 'expense', 'Tagihan & Utilitas'],
      ['Entertainment', 'expense', 'Hiburan'],
      ['Health', 'expense', 'Kesehatan'],
      ['Education', 'expense', 'Pendidikan'],
      ['Groceries', 'expense', 'Bahan Makanan'],
      ['Transfer', 'expense', 'Transfer'],
      ['Other', 'expense', 'Lainnya'],
      ['Salary', 'income', 'Gaji'],
      ['Freelance', 'income', 'Freelance'],
      ['Investment', 'income', 'Investasi'],
      ['Gift', 'income', 'Hadiah'],
      ['Refund', 'income', 'Pengembalian Dana'],
    ];

    const rowsInput = [
      ...defaultNames.map(([name, type], index) =>
        tx({
          id: `tx-def-${index}`,
          type,
          category: { ...tx().category, name, type, is_default: true },
        }),
      ),
      tx({
        id: 'tx-custom',
        type: 'expense',
        category: { ...tx().category, name: 'Food & Drinks', is_default: false },
      }),
    ];

    const { sheet } = await readWorkbook(rowsInput, 'IDR');

    expect(sheet.sheet).toBe('Transaksi');
    expect(sheet.data[0]).toEqual([
      'Tanggal',
      'Deskripsi',
      'Kategori',
      'Tipe',
      'Jumlah',
      'Mata Uang',
      'Jumlah (IDR)',
    ]);

    defaultNames.forEach(([, type, expectedIndonesian], index) => {
      const row = sheet.data[index + 1];
      expect(row[2]).toBe(expectedIndonesian);
      expect(row[3]).toBe(type === 'income' ? 'Pemasukan' : 'Pengeluaran');
    });

    const customRow = sheet.data[defaultNames.length + 1];
    expect(customRow[2]).toBe('Food & Drinks');
    expect(customRow[3]).toBe('Pengeluaran');
  });

  it('uses generic home currency column header in Indonesian when home currency is null', async () => {
    setLanguage('id', { persist: false });
    const { sheet } = await readWorkbook([], null);
    expect(sheet.data[0][6]).toBe('Jumlah (mata uang utama)');
  });

  it('still neutralises a formula in a translated Indonesian export', async () => {
    setLanguage('id', { persist: false });
    const { sheet } = await readWorkbook(
      [tx({ category: { ...tx().category, name: '=HYPERLINK("x")', is_default: true } })],
      'IDR',
    );
    expect(sheet.data[1][2]).toBe('\'=HYPERLINK("x")');
  });

  it('returns an xlsx Blob with the Office Open XML MIME type', async () => {
    const blob = await buildTransactionsExcel([tx()], 'IDR');
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(blob.size).toBeGreaterThan(0);
  });
});

describe('exportFilename', () => {
  it('names a whole month by its year and month with .xlsx extension', () => {
    expect(exportFilename({ from: '2026-12-01', to: '2026-12-31' })).toBe(
      'nouveau-transactions-2026-12.xlsx',
    );
    expect(exportFilename({ from: '2024-02-01', to: '2024-02-29' })).toBe(
      'nouveau-transactions-2024-02.xlsx',
    );
  });

  it('names a single day by its date', () => {
    expect(exportFilename({ from: '2026-12-05', to: '2026-12-05' })).toBe(
      'nouveau-transactions-2026-12-05.xlsx',
    );
  });

  it('names any other range by both ends', () => {
    expect(exportFilename({ from: '2026-12-01', to: '2026-12-20' })).toBe(
      'nouveau-transactions-2026-12-01_to_2026-12-20.xlsx',
    );
    expect(exportFilename({ from: '2026-11-15', to: '2026-12-14' })).toBe(
      'nouveau-transactions-2026-11-15_to_2026-12-14.xlsx',
    );
  });

  it('drops anything that is not a digit or dash', () => {
    expect(exportFilename({ from: '2026-12-01/../x', to: '2026-12-02\\y' })).toBe(
      'nouveau-transactions-2026-12-01_to_2026-12-02.xlsx',
    );
  });
});
