import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';

import { useLanguage } from '@/contexts/language';
import { requireDataSource, useDataSource } from '@/hooks/use-data-source';
import type { DataSource } from '@/lib/data/types';
import type { Tables } from '@/types/supabase';
import { withDisplayName } from '@/utils/category-name';

/**
 * The workspace's categories, the untouched defaults named in the app language (the stored name
 * stays English, see `utils/category-name.ts`) and sorted by the shown name, ignoring case.
 */
export function useCategories(workspaceId: string | null | undefined) {
  const source = useDataSource();
  const { t } = useLanguage();
  // `t` changes with the language, so a switch re-selects from the cached stored rows.
  const select = useCallback(
    (categories: Tables<'categories'>[]) =>
      categories
        .map((category) => withDisplayName(category, t))
        .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase())),
    [t],
  );
  return useQuery({
    queryKey: ['categories', workspaceId],
    queryFn: () => source!.getCategories(workspaceId!),
    enabled: !!source && !!workspaceId,
    select,
  });
}

/**
 * How many transactions a category holds, i.e. how many deleting it would also delete (the FK
 * cascades). Fetched fresh at confirm time with `queryClient.fetchQuery`, from `useDataSource()`.
 */
export function categoryTransactionCountQuery(source: DataSource | null, categoryId: string) {
  return {
    queryKey: ['category-transaction-count', categoryId],
    queryFn: () => requireDataSource(source).countCategoryTransactions(categoryId),
    staleTime: 0,
  };
}
