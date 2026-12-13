import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, type ErrorComponentProps } from '@tanstack/react-router';

import { ErrorState, NotFoundState } from '@/components/route-states';
import { RootLayout } from '@/components/shell/root-layout';
import { useRouteRetry } from '@/hooks/use-route-retry';

export interface RouterContext {
  queryClient: QueryClient;
}

function RootError({ reset }: ErrorComponentProps) {
  return <ErrorState onRetry={useRouteRetry(reset)} />;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: NotFoundState,
  errorComponent: RootError,
});
