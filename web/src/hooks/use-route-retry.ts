import { useRouter } from '@tanstack/react-router';
import { useCallback } from 'react';

/** Retry for an error boundary: re-runs the route loaders, then clears the boundary. */
export function useRouteRetry(reset: () => void) {
  const router = useRouter();
  return useCallback(() => {
    void router.invalidate();
    reset();
  }, [router, reset]);
}
