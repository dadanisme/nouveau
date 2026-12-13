import { Page } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useInsightsPage } from '@/hooks/use-insights-page';
import { useWorkspace } from '@/contexts/workspace-context';
import { copy } from '@/locales';

import { CategoryBreakdown } from './category-breakdown';
import { HeadlineCard } from './headline-card';
import { InsightsToolbar } from './insights-toolbar';
import { MonthlySpendingChart } from './monthly-spending-chart';
import { SummaryCard } from './summary-card';

/** Spending and income of a month or a year, with how it compares to the period before. */
export function InsightsPage() {
  const { currentWorkspaceId, isLoading } = useWorkspace();

  if (currentWorkspaceId || isLoading) {
    // Switching workspace starts the page afresh rather than flashing the old one's figures.
    return <InsightsView key={currentWorkspaceId ?? 'loading'} />;
  }

  return (
    <Page title={copy.insights.title}>
      <div className="py-16 text-center">
        <p className="font-medium">{copy.transactions.noWorkspace}</p>
        <p className="text-muted-foreground">{copy.workspace.noneMessage}</p>
      </div>
    </Page>
  );
}

function InsightsView() {
  const t = copy.insights;
  const page = useInsightsPage();
  const { figures, currency } = page;

  return (
    <Page title={t.title}>
      <div className="flex flex-col gap-4">
        <InsightsToolbar
          mode={page.period.mode}
          periodLabel={page.periodLabel}
          isCurrentPeriod={page.isCurrentPeriod}
          onModeChange={page.setMode}
          onPrevious={page.goToPrevious}
          onNext={page.goToNext}
          onCurrent={page.goToCurrent}
        />

        {page.error ? (
          <div role="alert" className="py-12 text-center">
            <p className="font-medium">{t.loadFailed}</p>
            <p className="mb-3 text-muted-foreground">{page.error.message}</p>
            <Button variant="outline" size="sm" onClick={page.retry}>
              {t.retry}
            </Button>
          </div>
        ) : page.isLoading || !figures || !currency ? (
          <InsightsSkeleton />
        ) : page.isEmpty ? (
          <div className="py-12 text-center">
            <p className="font-medium">{t.noData}</p>
            <p className="text-muted-foreground">{t.noDataMessage}</p>
          </div>
        ) : (
          <>
            <HeadlineCard summary={figures.headline} />
            <SummaryCard summary={figures.summary} currency={currency} />
            {figures.chart && <MonthlySpendingChart chart={figures.chart} />}
            {(figures.spending.length > 0 || figures.income.length > 0) && (
              <div className="grid gap-4 lg:grid-cols-[repeat(auto-fit,minmax(24rem,1fr))]">
                {figures.spending.length > 0 && (
                  <CategoryBreakdown
                    title={t.spendingByCategory}
                    rows={figures.spending}
                    currency={currency}
                  />
                )}
                {figures.income.length > 0 && (
                  <CategoryBreakdown
                    title={t.incomeByCategory}
                    rows={figures.income}
                    currency={currency}
                  />
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Page>
  );
}

function InsightsSkeleton() {
  return (
    <div role="status" aria-busy className="flex flex-col gap-4">
      <span className="sr-only">{copy.common.loading}</span>
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-56 w-full" />
    </div>
  );
}
