import { useNavigate, useSearch } from '@tanstack/react-router';
import { useCallback, useMemo } from 'react';

import { useWorkspace } from '@/contexts/workspace-context';
import { usePendingDeleteIds } from '@/hooks/use-deferred-delete';
import { useTransactions } from '@/hooks/use-transactions';
import type { TransactionWithCategory } from '@/types/transaction';
import { currencyDecimals } from '@/utils/currency';
import { currentYearMonth, formatMonthLabel } from '@/utils/date';
import {
  buildInsightsSummary,
  computeMonthlyTrend,
  isCurrentPeriod,
  type InsightsPeriod,
  periodRange,
  periodToSearch,
  type PeriodMode,
  resolvePeriod,
  shiftPeriod,
  toMonthlyChartModel,
} from '@/utils/insights';
import { computeCategoryBreakdown, computeSummary } from '@/utils/summary';
import { removeFromTransactionList } from '@/utils/transaction';

// Stable fallback: a fresh array each render would rebuild every memo below.
const NO_TRANSACTIONS: TransactionWithCategory[] = [];

/**
 * Period, data and derived figures for the Insights page. The period (month or year) is in the
 * URL; the page reads the period's transactions and the previous period's (for the headline's
 * comparison) through the same query as the Transactions page, so a month already opened there
 * is a cache hit. Everything is aggregated here, in the browser.
 */
export function useInsightsPage() {
  const { currentWorkspaceId, currentWorkspace, isLoading: isWorkspaceLoading } = useWorkspace();
  const search = useSearch({ from: '/_app/insights' });
  const navigate = useNavigate({ from: '/insights' });

  const now = currentYearMonth();
  const { mode, year } = search;
  const searchMonth = search.month;
  const period = useMemo(
    () => resolvePeriod({ mode, year, month: searchMonth }, { year: now.year, month: now.month }),
    [mode, year, searchMonth, now.year, now.month],
  );

  const setPeriod = useCallback(
    (next: InsightsPeriod) => {
      // Replace, not push: stepping through months should not fill the back button's history.
      void navigate({ search: periodToSearch(next), replace: true });
    },
    [navigate],
  );

  const goToPrevious = useCallback(() => setPeriod(shiftPeriod(period, -1)), [period, setPeriod]);
  const goToNext = useCallback(() => setPeriod(shiftPeriod(period, 1)), [period, setPeriod]);
  const goToCurrent = useCallback(
    // Back to now in the same mode: the URL carries no year or month, which means "current".
    () => void navigate({ search: { mode: period.mode }, replace: true }),
    [navigate, period.mode],
  );
  const setMode = useCallback(
    (next: PeriodMode) => setPeriod({ ...period, mode: next }),
    [period, setPeriod],
  );

  const currentQuery = useTransactions(currentWorkspaceId, periodRange(period));
  const previousQuery = useTransactions(currentWorkspaceId, periodRange(shiftPeriod(period, -1)));

  // Rows waiting behind the Transactions page's Undo toast are gone as far as this page goes.
  const pendingDeleteIds = usePendingDeleteIds();
  const current = useMemo(
    () =>
      pendingDeleteIds.size === 0
        ? (currentQuery.data ?? NO_TRANSACTIONS)
        : removeFromTransactionList(currentQuery.data ?? NO_TRANSACTIONS, pendingDeleteIds),
    [currentQuery.data, pendingDeleteIds],
  );
  const previous = useMemo(
    () =>
      pendingDeleteIds.size === 0
        ? previousQuery.data
        : previousQuery.data && removeFromTransactionList(previousQuery.data, pendingDeleteIds),
    [previousQuery.data, pendingDeleteIds],
  );

  const currency = currentWorkspace?.home_currency ?? null;

  const figures = useMemo(() => {
    if (!currency) return null;
    const trend = period.mode === 'year' ? computeMonthlyTrend(current) : null;
    return {
      summary: computeSummary(current, currencyDecimals(currency)),
      headline: buildInsightsSummary({ period, current, previous, currency }),
      spending: computeCategoryBreakdown(current, 'expense'),
      income: computeCategoryBreakdown(current, 'income'),
      // The current month is only marked while looking at the current year.
      chart: trend
        ? toMonthlyChartModel(trend, period.year === now.year ? now.month : undefined, currency)
        : null,
    };
  }, [current, previous, currency, period, now.year, now.month]);

  // `isPending` stays true while a query is disabled (no workspace yet). The previous period is
  // awaited too, so the headline does not gain its comparison after it was shown; if that query
  // fails the headline simply goes without the comparison.
  const isLoading =
    isWorkspaceLoading ||
    (!!currentWorkspaceId && (currentQuery.isPending || previousQuery.isPending));

  return {
    hasWorkspace: !!currentWorkspaceId,
    currency,
    period,
    periodLabel: period.mode === 'year' ? String(period.year) : formatMonthLabel(period),
    isCurrentPeriod: isCurrentPeriod(period, now),
    setMode,
    goToPrevious,
    goToNext,
    goToCurrent,

    isLoading,
    error: currentQuery.error,
    retry: () => {
      void currentQuery.refetch();
      void previousQuery.refetch();
    },
    /** The period has no transactions at all (not even income). */
    isEmpty: !isLoading && !currentQuery.error && current.length === 0,
    figures,
  };
}
