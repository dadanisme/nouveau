import type { QueryClient } from '@tanstack/react-query';

/**
 * Refreshes what a category write changes. The returned promise settles once the category list has
 * refetched, so a mutation that returns it from `onSuccess` keeps `mutate`'s own `onSuccess` (the
 * category sheet closing) waiting until the list behind the sheet is current. Without that the
 * sheet closed while the refetch was still in flight (or, for a list not mounted/active at that
 * moment, never started), and the person could land on a stale list.
 *
 * `refetchType: 'all'` also refetches categories queries with no active observer (a list frozen
 * under the sheet), which `invalidateQueries` would only mark stale. With `transactions` (an edit),
 * the transaction caches that embed the category's name, icon and color are marked stale too.
 */
export async function refreshCategories(
  queryClient: QueryClient,
  { transactions = false }: { transactions?: boolean } = {},
): Promise<void> {
  if (transactions) {
    void queryClient.invalidateQueries({ queryKey: ['transactions'] });
    void queryClient.invalidateQueries({ queryKey: ['transactions-year'] });
    void queryClient.invalidateQueries({ queryKey: ['transaction'] });
  }
  await queryClient.invalidateQueries({ queryKey: ['categories'], refetchType: 'all' });
}
