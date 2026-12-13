import { copy, getLocaleTag, type Translations } from '@/locales';
import type { DateRange, TransactionWithCategory, YearMonth } from '@/types/transaction';
import { currencyDecimals, formatAmount, getCurrencySymbol } from '@/utils/currency';
import { monthRange, shiftMonth, toDateKey, yearRange } from '@/utils/date';
import { interpolate } from '@/utils/string';
import { type CategorySpend, computeCategoryBreakdown } from '@/utils/summary';

/** Copy the pure functions here read; tests pass one language's copy explicitly. */
export type InsightsText = Translations['insights'];

// ---------------------------------------------------------------------------------------------
// Period: a month or a year, kept in the URL (`?mode=year&year=2026&month=10`).
// ---------------------------------------------------------------------------------------------

export type PeriodMode = 'month' | 'year';

export interface InsightsPeriod {
  mode: PeriodMode;
  year: number;
  /** Zero-based. Kept in year mode too, so switching back to months lands on the same month. */
  month: number;
}

/** What the URL carries. `month` is 1 to 12 there; every field is optional (current month). */
export interface InsightsSearch {
  mode?: PeriodMode;
  year?: number;
  month?: number;
}

// Years the date helpers accept (see `parseDateKey`).
const MIN_YEAR = 1900;
const MAX_YEAR = 2999;

function toInteger(value: unknown): number | undefined {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof number === 'number' && Number.isInteger(number) ? number : undefined;
}

/** Keeps what is a valid mode, year and month in the URL and drops the rest. */
export function parseInsightsSearch(search: Record<string, unknown>): InsightsSearch {
  const year = toInteger(search.year);
  const month = toInteger(search.month);
  return {
    mode: search.mode === 'month' || search.mode === 'year' ? search.mode : undefined,
    year: year !== undefined && year >= MIN_YEAR && year <= MAX_YEAR ? year : undefined,
    month: month !== undefined && month >= 1 && month <= 12 ? month : undefined,
  };
}

/** The period the URL asks for, with the current month filling in what it leaves out. */
export function resolvePeriod(search: InsightsSearch, now: YearMonth): InsightsPeriod {
  return {
    mode: search.mode ?? 'month',
    year: search.year ?? now.year,
    month: search.month !== undefined ? search.month - 1 : now.month,
  };
}

export function periodToSearch(period: InsightsPeriod): Required<InsightsSearch> {
  return { mode: period.mode, year: period.year, month: period.month + 1 };
}

/** The inclusive date range the period covers. */
export function periodRange(period: InsightsPeriod): DateRange {
  return period.mode === 'year'
    ? yearRange(period.year)
    : monthRange({ year: period.year, month: period.month });
}

/** The month or year `delta` periods away (the year when in year mode). */
export function shiftPeriod(period: InsightsPeriod, delta: number): InsightsPeriod {
  return period.mode === 'year'
    ? { ...period, year: period.year + delta }
    : { ...period, ...shiftMonth(period, delta) };
}

export function isCurrentPeriod(period: InsightsPeriod, now: YearMonth): boolean {
  return period.year === now.year && (period.mode === 'year' || period.month === now.month);
}

// ---------------------------------------------------------------------------------------------
// Aggregation
// ---------------------------------------------------------------------------------------------

export interface MonthlyPoint {
  /** Zero-based. */
  month: number;
  income: number;
  expense: number;
}

/**
 * Twelve months of income and expense (`home_amount`) for the transactions of one year. A
 * transaction's month is read from its date key (`2026-03-31T17:00:00+00:00` is March), never
 * through a `Date` in the device timezone, so a late-evening row cannot slip into the next month.
 * Rows without a valid date are skipped. Type `income` counts as income, anything else as expense.
 */
export function computeMonthlyTrend(
  transactions: TransactionWithCategory[] | undefined,
): MonthlyPoint[] {
  const points: MonthlyPoint[] = Array.from({ length: 12 }, (_, month) => ({
    month,
    income: 0,
    expense: 0,
  }));
  for (const tx of transactions ?? []) {
    const match = /^\d{4}-(\d{2})-\d{2}$/.exec(toDateKey(tx.date));
    const month = match ? Number(match[1]) - 1 : -1;
    if (month < 0 || month > 11) continue;
    if (tx.type === 'income') points[month].income += tx.home_amount;
    else points[month].expense += tx.home_amount;
  }
  return points;
}

/**
 * Evenly spaced ticks from zero that cover `max` in at most three steps of a familiar size
 * (1, 2, 2.5 or 5 times a power of ten), e.g. 1.3M gives 0, 500K, 1M, 1.5M. `[0]` for no data.
 */
export function niceAxisTicks(max: number): number[] {
  if (!(max > 0)) return [0];
  const rough = max / 3;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ?? rough;
  const steps = Math.ceil(max / step);
  return Array.from({ length: steps + 1 }, (_, i) => i * step);
}

// ---------------------------------------------------------------------------------------------
// Compact amounts
// ---------------------------------------------------------------------------------------------

/** `value / unit` to at most one decimal, written the JS way ("1.2"). */
function compactNumber(value: number, unit: number): string {
  const compact = value / unit;
  return compact % 1 === 0 ? `${compact}` : `${parseFloat(compact.toFixed(1))}`;
}

/**
 * A short amount in the home currency: "Rp1.2M" / "Rp1.2Jt", "$1.5K", "$950.25", "$50". From a
 * thousand up it is `value / unit` with the language's suffix (`suffixes`, `insights.compact`);
 * below that a currency with minor units shows them unless the amount is whole, and one without
 * them is rounded. `localeTag` gives the decimal mark of those small amounts. A negative value
 * keeps its minus in front of the symbol.
 */
export function formatCompactAmount(
  value: number,
  currency: string,
  suffixes: InsightsText['compact'] = copy.insights.compact,
  localeTag: string = getLocaleTag(),
): string {
  if (value < 0) return `-${formatCompactAmount(-value, currency, suffixes, localeTag)}`;
  const symbol = getCurrencySymbol(currency);
  if (value >= 1_000_000_000) {
    return `${symbol}${compactNumber(value, 1_000_000_000)}${suffixes.billion}`;
  }
  if (value >= 1_000_000) return `${symbol}${compactNumber(value, 1_000_000)}${suffixes.million}`;
  if (value >= 1_000) return `${symbol}${compactNumber(value, 1_000)}${suffixes.thousand}`;

  const decimals = currencyDecimals(currency);
  if (decimals === 0) return `${symbol}${Math.round(value)}`;
  const minor = 10 ** decimals;
  const isWhole = Math.round(value * minor) % minor === 0;
  const amount = value.toLocaleString(localeTag, {
    minimumFractionDigits: isWhole ? 0 : decimals,
    maximumFractionDigits: decimals,
    useGrouping: false,
  });
  return `${symbol}${amount}`;
}

// ---------------------------------------------------------------------------------------------
// Headline
// ---------------------------------------------------------------------------------------------

/** The period's main message, stated before the details. */
export interface InsightsSummary {
  /** "You spent Rp4.2M, 12% less than October". */
  headline: string;
  /** "Food was your top category; Transport rose the most (+Rp300K)". Absent with no spending. */
  detail?: string;
  /** The headline with full amounts, for screen readers ("Rp4.2M" is read badly). */
  spokenHeadline: string;
  /** The detail with full amounts. */
  spokenDetail?: string;
}

export interface InsightsSummaryInput {
  period: InsightsPeriod;
  /** The period's transactions. */
  current: TransactionWithCategory[] | undefined;
  /** The previous month's (or year's) transactions; undefined while unknown, which skips the comparison. */
  previous: TransactionWithCategory[] | undefined;
  /** The workspace's home currency. */
  currency: string;
}

export interface InsightsSummaryOptions {
  text?: InsightsText;
  /** BCP 47 tag for month names; defaults to the active language. */
  localeTag?: string;
}

/** A category's change in spending against the previous period. */
export interface CategoryChange {
  id: string;
  name: string;
  /** This period's amount minus the previous period's. */
  delta: number;
}

/**
 * Whether an amount is zero in the currency's smallest unit (a whole rupiah, a cent): a smaller
 * difference (floating-point sums) is no change.
 */
function isZero(amount: number, currency: string): boolean {
  return Math.round(Math.abs(amount) * 10 ** currencyDecimals(currency)) === 0;
}

function total(spends: CategorySpend[]): number {
  return spends.reduce((sum, spend) => sum + spend.amount, 0);
}

/**
 * The expense category whose spending changed the most in absolute terms (a rise or a fall,
 * including a category spent on in only one of the periods). Undefined when nothing changed.
 * On a tie the category seen first wins: the previous period's categories in their order, then
 * those new in this period.
 */
export function findBiggestChange(
  current: CategorySpend[],
  previous: CategorySpend[],
  currency: string,
): CategoryChange | undefined {
  const changes = new Map<string, CategoryChange>();
  for (const spend of previous) {
    changes.set(spend.id, { id: spend.id, name: spend.name, delta: -spend.amount });
  }
  for (const spend of current) {
    const change = changes.get(spend.id);
    if (change) {
      change.delta += spend.amount;
      change.name = spend.name;
    } else {
      changes.set(spend.id, { id: spend.id, name: spend.name, delta: spend.amount });
    }
  }

  let biggest: CategoryChange | undefined;
  for (const change of changes.values()) {
    if (isZero(change.delta, currency)) continue;
    if (!biggest || Math.abs(change.delta) > Math.abs(biggest.delta)) biggest = change;
  }
  return biggest;
}

function monthName(month: number, localeTag: string): string {
  return new Date(2000, month).toLocaleDateString(localeTag, { month: 'long' });
}

/**
 * The Insights headline and its second line for a month (compared with the previous month) or a
 * year (compared with the previous year), as mobile's `buildInsightsSummary`. The comparison and
 * the biggest change are left out when the previous period has no spending. With nothing spent
 * the headline says so and there is no second line.
 */
export function buildInsightsSummary(
  { period, current, previous, currency }: InsightsSummaryInput,
  { text = copy.insights, localeTag = getLocaleTag() }: InsightsSummaryOptions = {},
): InsightsSummary {
  const { headline: words } = text;
  const yearLabel = (year: number) => interpolate(words.yearLabel, { year });

  const spending = computeCategoryBreakdown(current, 'expense');
  const spent = total(spending);

  if (isZero(spent, currency)) {
    const periodName =
      period.mode === 'year'
        ? yearLabel(period.year)
        : new Date(period.year, period.month).toLocaleDateString(localeTag, {
            month: 'long',
            year: 'numeric',
          });
    const headline = interpolate(words.noSpending, { period: periodName });
    return { headline, spokenHeadline: headline };
  }

  const previousPeriod = shiftPeriod(period, -1);
  const previousName =
    period.mode === 'year'
      ? yearLabel(previousPeriod.year)
      : monthName(previousPeriod.month, localeTag);
  const previousSpending = computeCategoryBreakdown(previous, 'expense');
  const previousSpent = total(previousSpending);
  const hasComparison = !isZero(previousSpent, currency);

  const top = spending[0];
  const change = hasComparison
    ? findBiggestChange(spending, previousSpending, currency)
    : undefined;

  /** Both lines with amounts in `format`: compact on screen, full for screen readers. */
  function compose(format: (value: number) => string): [string, string] {
    const amount = format(spent);
    let headline: string;
    if (!hasComparison) {
      headline = interpolate(words.spent, { amount });
    } else if (isZero(spent - previousSpent, currency)) {
      headline = interpolate(words.spentSame, { amount, period: previousName });
    } else {
      const ratio = ((spent - previousSpent) / previousSpent) * 100;
      const percent = Math.round(Math.abs(ratio));
      const template =
        percent === 0 ? words.spentAboutSame : ratio < 0 ? words.spentLess : words.spentMore;
      headline = interpolate(template, { amount, percent: `${percent}%`, period: previousName });
    }

    let detail: string;
    if (!change) {
      detail = interpolate(words.topCategory, { name: top.name });
    } else {
      const rose = change.delta > 0;
      const delta = `${rose ? '+' : '−'}${format(Math.abs(change.delta))}`;
      if (change.id === top.id) {
        detail = interpolate(rose ? words.topAndRose : words.topAndFell, {
          name: top.name,
          amount: delta,
        });
      } else {
        detail = interpolate(words.detail, {
          top: interpolate(words.topCategory, { name: top.name }),
          change: interpolate(rose ? words.rose : words.fell, {
            name: change.name,
            amount: delta,
          }),
        });
      }
    }
    return [headline, detail];
  }

  const [headline, detail] = compose((value) =>
    formatCompactAmount(value, currency, text.compact, localeTag),
  );
  const [spokenHeadline, spokenDetail] = compose((value) => formatAmount(value, currency));
  return { headline, detail, spokenHeadline, spokenDetail };
}

// ---------------------------------------------------------------------------------------------
// Monthly chart
// ---------------------------------------------------------------------------------------------

export interface MonthlyChartBar {
  /** Zero-based. */
  month: number;
  /** The month's initial, under the bar ("J"). */
  axisLabel: string;
  /** The full month name ("January"). */
  name: string;
  /** The month's expense total. */
  value: number;
  /** The full amount ("Rp1.500.000"). */
  valueLabel: string;
  isHighlighted: boolean;
}

export interface MonthlyChartTick {
  value: number;
  /** Compact ("Rp500K"). */
  label: string;
}

export interface MonthlyChartModel {
  bars: MonthlyChartBar[];
  /** From zero up to the axis' upper bound, which is the last one. */
  ticks: MonthlyChartTick[];
  /** One line for the screen-reader label: the year's total and its highest month. */
  summary: string;
}

/**
 * The monthly spending chart's bars (expense only), ticks and summary for a year of data. Only
 * `highlightMonth` (the current month, when the year shown is the current one) is marked.
 */
export function toMonthlyChartModel(
  data: MonthlyPoint[],
  highlightMonth: number | undefined,
  currency: string,
  { text = copy.insights, localeTag = getLocaleTag() }: InsightsSummaryOptions = {},
): MonthlyChartModel {
  const bars = data.map((point): MonthlyChartBar => {
    const name = monthName(point.month, localeTag);
    return {
      month: point.month,
      axisLabel: name.charAt(0).toLocaleUpperCase(localeTag),
      name,
      value: point.expense,
      valueLabel: formatAmount(point.expense, currency),
      isHighlighted: point.month === highlightMonth,
    };
  });

  const max = Math.max(0, ...bars.map((bar) => bar.value));
  const ticks = niceAxisTicks(max).map((value) => ({
    value,
    label: formatCompactAmount(value, currency, text.compact, localeTag),
  }));

  const sum = bars.reduce((acc, bar) => acc + bar.value, 0);
  const highest = bars.reduce<MonthlyChartBar | undefined>(
    (top, bar) => (bar.value > (top?.value ?? 0) ? bar : top),
    undefined,
  );
  const summary = [
    interpolate(text.chartTotal, { amount: formatAmount(sum, currency) }),
    highest
      ? interpolate(text.chartHighest, { month: highest.name, amount: highest.valueLabel })
      : null,
  ]
    .filter(Boolean)
    .join(' ');

  return { bars, ticks, summary };
}

/**
 * An SVG path for a bar whose top corners are rounded to `radius` (capped by the bar's own
 * width and height) and whose bottom edge is square, so it sits flat on the axis.
 */
export function roundedTopBarPath(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): string {
  const r = Math.max(0, Math.min(radius, width / 2, height));
  const right = x + width;
  const bottom = y + height;
  return [
    `M${x} ${bottom}`,
    `V${y + r}`,
    `Q${x} ${y} ${x + r} ${y}`,
    `H${right - r}`,
    `Q${right} ${y} ${right} ${y + r}`,
    `V${bottom}`,
    'Z',
  ].join('');
}
