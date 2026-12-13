import { useQuery } from '@tanstack/react-query';

import { useDataSource } from '@/hooks/use-data-source';
import { isNotFoundError } from '@/utils/error';

export function useTransaction(id: string | undefined) {
  const source = useDataSource();
  return useQuery({
    queryKey: ['transaction', id],
    queryFn: () => source!.getTransaction(id!),
    enabled: !!source && !!id,
    // A missing transaction stays missing: show the not-found state now, not after the retries.
    retry: (failureCount, error) => !isNotFoundError(error) && failureCount < 3,
  });
}
