import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';

import { useLanguage } from '@/contexts/language';
import { useDataSource } from '@/hooks/use-data-source';
import type { TransactionWithCategory } from '@/lib/data/types';
import { withDisplayName } from '@/utils/category-name';

export type { TransactionWithCategory } from '@/lib/data/types';

/**
 * Names each transaction's untouched default category in the app language (stored names stay
 * English, see `utils/category-name.ts`). Re-selects when the language changes.
 */
function useLocalizedCategories() {
  const { t } = useLanguage();
  return useCallback(
    (transactions: TransactionWithCategory[]) =>
      transactions.map((tx) => {
        const category = withDisplayName(tx.category, t);
        return category === tx.category ? tx : { ...tx, category };
      }),
    [t],
  );
}

export function useTransactions(
  workspaceId: string | null | undefined,
  year: number,
  month: number,
  type?: 'income' | 'expense',
) {
  const source = useDataSource();
  const select = useLocalizedCategories();
  return useQuery({
    queryKey: ['transactions', workspaceId, year, month, type ?? 'all'],
    queryFn: () => source!.getTransactions(workspaceId!, year, month, type),
    enabled: !!source && !!workspaceId,
    select,
  });
}

export function useTransactionsByYear(
  workspaceId: string | null | undefined,
  year: number,
  enabled = true,
) {
  const source = useDataSource();
  const select = useLocalizedCategories();
  return useQuery({
    queryKey: ['transactions-year', workspaceId, year],
    queryFn: () => source!.getTransactionsByYear(workspaceId!, year),
    enabled: !!source && !!workspaceId && enabled,
    select,
  });
}
