import { afterEach, describe, expect, it } from 'vitest';

import { setLanguage } from '@/locales';
import type { TransactionWithCategory } from '@/types/transaction';
import {
  buildTransactionsCsv,
  CSV_BOM,
  escapeCsvField,
  exportFilename,
  formatCsvAmount,
  neutralizeFormula,
} from '@/utils/csv';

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

/** Data rows without the BOM, header and the trailing line break. */
function bodyLines(csv: string): string[] {
  return csv.slice(CSV_BOM.length).split('\r\n').slice(1, -1);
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

describe('escapeCsvField', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(escapeCsvField('a,b')).toBe('"a,b"');
    expect(escapeCsvField('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvField('one\ntwo')).toBe('"one\ntwo"');
    expect(escapeCsvField('one\r\ntwo')).toBe('"one\r\ntwo"');
  });

  it('keeps plain and Unicode text unquoted', () => {
    expect(escapeCsvField('Makan siang 🍜 café')).toBe('Makan siang 🍜 café');
  });
});

describe('formatCsvAmount', () => {
  it('writes plain numbers with the currency decimals and no grouping', () => {
    expect(formatCsvAmount(1250000, 'IDR')).toBe('1250000');
    expect(formatCsvAmount(1234.5, 'USD')).toBe('1234.50');
    expect(formatCsvAmount(0.1 + 0.2, 'USD')).toBe('0.30');
  });

  it('keeps a genuine negative sign and never writes -0', () => {
    expect(formatCsvAmount(-12.5, 'USD')).toBe('-12.50');
    expect(formatCsvAmount(-0.001, 'USD')).toBe('0.00');
  });

  it('is empty for a non-finite number', () => {
    expect(formatCsvAmount(Number.NaN, 'USD')).toBe('');
  });
});

describe('buildTransactionsCsv', () => {
  it('starts with a BOM and a header, and ends every row with CRLF', () => {
    const csv = buildTransactionsCsv([tx()], 'IDR');
    expect(
      csv.startsWith(CSV_BOM + 'Date,Description,Category,Type,Amount,Currency,Amount (IDR)\r\n'),
    ).toBe(true);
    expect(csv.endsWith('\r\n')).toBe(true);
    expect(bodyLines(csv)).toEqual(['2026-12-05,Lunch,Food,Expense,25000,IDR,25000']);
  });

  it('writes only the header for no rows', () => {
    expect(buildTransactionsCsv([], 'IDR')).toBe(
      CSV_BOM + 'Date,Description,Category,Type,Amount,Currency,Amount (IDR)\r\n',
    );
  });

  it('keeps the order it was given', () => {
    const csv = buildTransactionsCsv(
      [tx({ id: 'a', description: 'first' }), tx({ id: 'b', description: 'second' })],
      'IDR',
    );
    expect(bodyLines(csv).map((line) => line.split(',')[1])).toEqual(['first', 'second']);
  });

  it('writes the original and the home amount for a foreign currency', () => {
    const csv = buildTransactionsCsv(
      [tx({ amount: 12.5, currency: 'USD', home_amount: 195000.4, type: 'income' })],
      'IDR',
    );
    expect(bodyLines(csv)).toEqual(['2026-12-05,Lunch,Food,Income,12.50,USD,195000']);
  });

  it('leaves the home amount empty when it is not in the workspace currency', () => {
    const csv = buildTransactionsCsv([tx({ home_currency: 'USD', home_amount: 1 })], 'IDR');
    expect(bodyLines(csv)[0].endsWith(',IDR,')).toBe(true);
  });

  it('neutralises formulas in description and category but not in amounts', () => {
    const csv = buildTransactionsCsv(
      [
        tx({ description: '=cmd|calc' }),
        tx({ description: '+1' }),
        tx({ description: '-1+1' }),
        tx({ description: '@SUM(A1)' }),
        tx({ description: '\tTAB' }),
        tx({ category: { ...tx().category, name: '=HYPERLINK("x")' } }),
        tx({ amount: -5, currency: 'USD', home_amount: -5, home_currency: 'USD' }),
      ],
      'IDR',
    );
    const lines = bodyLines(csv);
    expect(lines[0]).toContain(",'=cmd|calc,");
    expect(lines[1]).toContain(",'+1,");
    expect(lines[2]).toContain(",'-1+1,");
    expect(lines[3]).toContain(",'@SUM(A1),");
    expect(csv).toContain(",'\tTAB,");
    expect(lines.some((line) => line.includes(`"'=HYPERLINK(""x"")"`))).toBe(true);
    expect(lines.at(-1)).toContain(',-5.00,USD,');
  });

  it('escapes commas, quotes and newlines in a description', () => {
    const csv = buildTransactionsCsv(
      [
        tx({ description: 'Nasi, ayam' }),
        tx({ description: 'He said "hi"' }),
        tx({ description: 'line1\nline2' }),
      ],
      'IDR',
    );
    expect(csv).toContain('"Nasi, ayam"');
    expect(csv).toContain('"He said ""hi"""');
    expect(csv).toContain('"line1\nline2"');
  });

  it('keeps emoji and Unicode and handles an empty or missing description', () => {
    const csv = buildTransactionsCsv(
      [tx({ description: 'Bakso 🍜 日本' }), tx({ description: '' }), tx({ description: null })],
      'IDR',
    );
    const lines = bodyLines(csv);
    expect(lines[0]).toContain('Bakso 🍜 日本');
    expect(lines[1]).toBe('2026-12-05,,Food,Expense,25000,IDR,25000');
    expect(lines[2]).toBe('2026-12-05,,Food,Expense,25000,IDR,25000');
  });
});

describe('buildTransactionsCsv in Indonesian', () => {
  it('writes Indonesian headers, type and default category names', () => {
    setLanguage('id', { persist: false });
    const csv = buildTransactionsCsv(
      [
        tx({ category: { ...tx().category, name: 'Food & Drinks', is_default: true } }),
        tx({
          type: 'income',
          category: { ...tx().category, name: 'Salary', type: 'income', is_default: true },
        }),
        tx({ category: { ...tx().category, name: 'Food', is_default: false } }),
      ],
      'IDR',
    );
    expect(
      csv.startsWith(CSV_BOM + 'Tanggal,Deskripsi,Kategori,Tipe,Jumlah,Mata Uang,Jumlah (IDR)\r\n'),
    ).toBe(true);
    expect(bodyLines(csv)).toEqual([
      '2026-12-05,Lunch,Makanan & Minuman,Pengeluaran,25000,IDR,25000',
      '2026-12-05,Lunch,Gaji,Pemasukan,25000,IDR,25000',
      '2026-12-05,Lunch,Food,Pengeluaran,25000,IDR,25000',
    ]);
    expect(csv.endsWith('\r\n')).toBe(true);
  });

  it('names the home column generically when there is no currency', () => {
    setLanguage('id', { persist: false });
    expect(buildTransactionsCsv([], null)).toBe(
      CSV_BOM + 'Tanggal,Deskripsi,Kategori,Tipe,Jumlah,Mata Uang,Jumlah (mata uang utama)\r\n',
    );
  });

  it('still neutralises a formula in a translated export', () => {
    setLanguage('id', { persist: false });
    const csv = buildTransactionsCsv(
      [tx({ category: { ...tx().category, name: '=HYPERLINK("x")', is_default: true } })],
      'IDR',
    );
    expect(bodyLines(csv)[0]).toContain(`"'=HYPERLINK(""x"")"`);
  });
});

describe('buildTransactionsCsv in English', () => {
  it('writes English headers, type and default category names', () => {
    const csv = buildTransactionsCsv(
      [tx({ category: { ...tx().category, name: 'Food & Drinks', is_default: true } })],
      'IDR',
    );
    expect(
      csv.startsWith(CSV_BOM + 'Date,Description,Category,Type,Amount,Currency,Amount (IDR)\r\n'),
    ).toBe(true);
    expect(bodyLines(csv)[0]).toBe('2026-12-05,Lunch,Food & Drinks,Expense,25000,IDR,25000');
  });
});

describe('exportFilename', () => {
  it('names a whole month by its year and month', () => {
    expect(exportFilename({ from: '2026-12-01', to: '2026-12-31' })).toBe(
      'nouveau-transactions-2026-12.csv',
    );
    expect(exportFilename({ from: '2024-02-01', to: '2024-02-29' })).toBe(
      'nouveau-transactions-2024-02.csv',
    );
  });

  it('names a single day by its date', () => {
    expect(exportFilename({ from: '2026-12-05', to: '2026-12-05' })).toBe(
      'nouveau-transactions-2026-12-05.csv',
    );
  });

  it('names any other range by both ends', () => {
    expect(exportFilename({ from: '2026-12-01', to: '2026-12-20' })).toBe(
      'nouveau-transactions-2026-12-01_to_2026-12-20.csv',
    );
    expect(exportFilename({ from: '2026-11-15', to: '2026-12-14' })).toBe(
      'nouveau-transactions-2026-11-15_to_2026-12-14.csv',
    );
  });

  it('drops anything that is not a digit or dash', () => {
    expect(exportFilename({ from: '2026-12-01/../x', to: '2026-12-02\\y' })).toBe(
      'nouveau-transactions-2026-12-01_to_2026-12-02.csv',
    );
  });
});
