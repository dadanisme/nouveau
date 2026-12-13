import './index.css';

import { QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { initAnalytics, trackPageview } from '@/lib/analytics';
import { queryClient } from '@/lib/query-client';
import { routeTree } from '@/routeTree.gen';

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  // Route guards read the session from the query cache, which is always current.
  defaultPreloadStaleTime: 0,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

initAnalytics();
// Search-param-only navigations (e.g. ?tx=<id>) are not pageviews; only pathname changes are.
router.subscribe('onResolved', ({ toLocation, pathChanged, fromLocation }) => {
  if (pathChanged || !fromLocation) trackPageview(toLocation.pathname);
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
