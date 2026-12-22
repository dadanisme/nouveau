import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';

import { DraftRow } from '@/components/transactions/draft-row';
import { TypeLabel } from '@/components/transactions/transaction-row';
import { TransactionsTable } from '@/components/transactions/transactions-table';
import type { DraftRow as DraftRowState } from '@/hooks/use-draft-row';
import { useTransactionsTable } from '@/hooks/use-transactions-table';
import { setLanguage } from '@/locales';
import type { Category, DraftTransaction, TransactionWithCategory } from '@/types/transaction';

const noop = () => {};

function mockDraftState(draft: DraftTransaction | null): DraftRowState {
  return {
    draft,
    isOpen: draft !== null,
    position: 'top',
    returnFocusToNewRow: false,
    invalid: [],
    focusRequest: { field: 'description', token: 0 },
    focus: noop,
    openAtTop: noop,
    openAtBottom: noop,
    discard: noop,
    submit: noop,
    selectCategory: noop,
    toggleType: noop,
    setDateText: noop,
    setDescription: noop,
    setAmountText: noop,
  };
}

const sampleCategory: Category = {
  id: 'cat-food',
  name: 'Food & Dining',
  type: 'expense',
  color: '#EF4444',
  icon: 'Ionicons/fast-food',
  is_default: true,
  created_at: null,
  updated_at: null,
  user_id: 'user-1',
  workspace_id: 'ws-1',
};

const sampleTransactions: TransactionWithCategory[] = [
  {
    id: 'tx-expense',
    amount: 45000,
    home_amount: 45000,
    currency: 'IDR',
    home_currency: 'IDR',
    category_id: sampleCategory.id,
    order_id: null,
    date: '2026-12-22',
    description: 'Makan siang',
    type: 'expense',
    user_id: 'user-1',
    workspace_id: 'ws-1',
    created_at: '2026-12-22T05:00:00+00:00',
    updated_at: '2026-12-22T05:00:00+00:00',
    category: sampleCategory,
  },
  {
    id: 'tx-income',
    amount: 1000000,
    home_amount: 1000000,
    currency: 'IDR',
    home_currency: 'IDR',
    category_id: 'cat-salary',
    order_id: null,
    date: '2026-12-21',
    description: 'Gaji',
    type: 'income',
    user_id: 'user-1',
    workspace_id: 'ws-1',
    created_at: '2026-12-21T05:00:00+00:00',
    updated_at: '2026-12-21T05:00:00+00:00',
    category: {
      ...sampleCategory,
      id: 'cat-salary',
      name: 'Salary',
      type: 'income',
      color: '#16A34A',
    },
  },
];

function TableHarness({ draft }: { draft: DraftTransaction | null }) {
  const { table } = useTransactionsTable(sampleTransactions);
  return createElement(TransactionsTable, {
    table,
    categories: [sampleCategory],
    editingCell: null,
    openId: null,
    draftRow: mockDraftState(draft),
    homeCurrency: 'IDR',
    isLoading: false,
    error: null,
    hasFilters: false,
    canCreate: true,
    onRetry: noop,
    onClearFilters: noop,
    onStartEdit: noop,
    onStopEdit: noop,
    onEditDate: noop,
    onEditDescription: noop,
    onEditCategory: noop,
    onEditAmount: noop,
    onDelete: noop,
    onOpen: noop,
  });
}

describe('TypeLabel', () => {
  afterEach(() => setLanguage('id', { persist: false }));

  it('keeps the indicator dot non-shrinking for Indonesian expense and income labels', () => {
    setLanguage('id', { persist: false });

    const expenseHtml = renderToStaticMarkup(createElement(TypeLabel, { type: 'expense' }));
    expect(expenseHtml).toContain('bg-expense');
    expect(expenseHtml).toContain('size-1.5');
    expect(expenseHtml).toContain('shrink-0');
    expect(expenseHtml).toContain('Pengeluaran');

    const incomeHtml = renderToStaticMarkup(createElement(TypeLabel, { type: 'income' }));
    expect(incomeHtml).toContain('bg-income');
    expect(incomeHtml).toContain('size-1.5');
    expect(incomeHtml).toContain('shrink-0');
    expect(incomeHtml).toContain('Pemasukan');
  });

  it('renders localized English labels and accepts extra classes', () => {
    setLanguage('en', { persist: false });

    const html = renderToStaticMarkup(
      createElement(TypeLabel, { type: 'expense', className: 'shrink-0' }),
    );
    expect(html).toContain('Expense');
    expect(html).toContain('bg-expense');
    expect(html).toContain('shrink-0');
  });
});

describe('DraftRow type switch', () => {
  afterEach(() => setLanguage('id', { persist: false }));

  it('marks both the type indicator dot and swap icon as shrink-0', () => {
    setLanguage('id', { persist: false });
    const draft: DraftTransaction = {
      dateText: '2026-12-22',
      description: '',
      categoryId: null,
      type: 'expense',
      amountText: '',
    };

    const html = renderToStaticMarkup(
      createElement(
        'table',
        null,
        createElement(
          'tbody',
          null,
          createElement(DraftRow, {
            draft,
            state: mockDraftState(draft),
            categories: [sampleCategory],
            homeCurrency: 'IDR',
            rowCount: 0,
          }),
        ),
      ),
    );

    expect(html).toContain('Pengeluaran');
    expect(html).toContain('bg-expense');
    expect(html).toMatch(/class="[^"]*size-1\.5[^"]*shrink-0[^"]*bg-expense[^"]*"/);
    expect(html).toMatch(/class="[^"]*lucide-arrow-left-right[^"]*size-3[^"]*shrink-0[^"]*"/);
  });
});

describe('TransactionsTable type column', () => {
  afterEach(() => setLanguage('id', { persist: false }));

  it('widens the type column beyond 104px and renders non-shrinking dots in rows and draft', () => {
    setLanguage('id', { persist: false });
    const draft: DraftTransaction = {
      dateText: '2026-12-22',
      description: '',
      categoryId: null,
      type: 'expense',
      amountText: '',
    };

    const html = renderToStaticMarkup(createElement(TableHarness, { draft }));
    const colWidths = [...html.matchAll(/<col style="width:([^"]+)"/g)].map((m) => m[1]);
    // Columns with fixed widths: select, date, category, type, amount, actions (description is auto).
    const typeWidth = Number.parseInt(colWidths[3] ?? '0', 10);
    expect(typeWidth).toBeGreaterThanOrEqual(136);
    expect(html).toContain('Pengeluaran');
    expect(html).toContain('Pemasukan');
    expect(html).toContain('bg-expense');
    expect(html).toContain('bg-income');
  });
});
