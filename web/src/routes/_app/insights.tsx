import { createFileRoute } from '@tanstack/react-router';

import { InsightsPage } from '@/components/insights/insights-page';
import { type InsightsSearch, parseInsightsSearch } from '@/utils/insights';

// The period lives in the URL: `?mode=year&year=2026&month=10` (month is 1 to 12). Anything
// missing or invalid falls back to the current month.
export const Route = createFileRoute('/_app/insights')({
  validateSearch: (search: Record<string, unknown>): InsightsSearch => parseInsightsSearch(search),
  component: InsightsPage,
});
