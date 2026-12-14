import { describe, expect, it } from 'vitest';

import { en } from '@/locales/en';
import { id } from '@/locales/id';
import type { TransactionCategory, TransactionWithCategory } from '@/types/transaction';
import {
  buildInsightsSummary,
  computeMonthlyTrend,
  findBiggestChange,
  formatCompactAmount,
  type InsightsPeriod,
  isCurrentPeriod,
  niceAxisTicks,
  parseInsightsSearch,
  periodRange,
  periodToSearch,
  resolvePeriod,
  roundedTopBarPath,
  shiftPeriod,
  toMonthlyChartModel,
} from '@/utils/insights';
import { computeCategoryBreakdown } from '@/utils/summary';

const food: TransactionCategory = {
  id: 'cat-food',
  name: 'Food',
  type: 'expense',
  color: '#EF4444',
  icon: null,
  is_default: false,
};
const transport: TransactionCategory = {
  id: 'cat-transport',
  name: 'Transport',
  type: 'expense',
  color: '#3B82F6',
  icon: null,
  is_default: false,
};
const salary: TransactionCategory = {
  id: 'cat-salary',
  name: 'Salary',
  type: 'income',
  color: '#16A34A',
  icon: null,
  is_default: false,
};

let nextId = 1;
function tx(
  category: TransactionCategory,
  homeAmount: number,
  date = '2026-10-01',
  overrides: Partial<TransactionWithCategory> = {},
): TransactionWithCategory {
  return {
    id: `tx-${nextId++}`,
    amount: homeAmount,
    home_amount: homeAmount,
    currency: 'IDR',
    home_currency: 'IDR',
    category_id: category.id,
    order_id: null,
    date,
    description: null,
    type: category.type,
    user_id: 'user-1',
    workspace_id: 'ws-1',
    created_at: '2026-10-01T00:00:00Z',
    updated_at: '2026-10-01T00:00:00Z',
    category,
    ...overrides,
  };
}

const EN = { text: en.insights, localeTag: 'en-US' };
const ID = { text: id.insights, localeTag: 'id-ID' };

describe('computeMonthlyTrend', () => {
  it('returns twelve empty points for no data', () => {
    for (const data of [undefined, []]) {
      const points = computeMonthlyTrend(data);
      expect(points).toHaveLength(12);
      expect(points.map((p) => p.month)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
      expect(points.every((p) => p.income === 0 && p.expense === 0)).toBe(true);
    }
  });

  it('sums income and expense per month by home_amount; anything but income is an expense', () => {
    const points = computeMonthlyTrend([
      tx(food, 10_000, '2026-03-05'),
      tx(food, 5_000, '2026-03-20'),
      tx(salary, 900_000, '2026-03-25'),
      tx(transport, 7_000, '2026-04-01'),
      // Entered in USD: only the home amount counts.
      tx(food, 160_000, '2026-04-02', { amount: 10, currency: 'USD' }),
      // An unexpected type value still counts as spending, like mobile.
      tx(food, 1_000, '2026-05-02', { type: 'other' as 'expense' }),
    ]);
    expect(points[2]).toEqual({ month: 2, income: 900_000, expense: 15_000 });
    expect(points[3]).toEqual({ month: 3, income: 0, expense: 167_000 });
    expect(points[4].expense).toBe(1_000);
  });

  it('puts the first and the last day of the year in January and December', () => {
    const points = computeMonthlyTrend([
      tx(food, 1, '2026-01-01'),
      tx(food, 2, '2026-12-31'),
      tx(food, 4, '2026-12-01'),
    ]);
    expect(points[0].expense).toBe(1);
    expect(points[11].expense).toBe(6);
  });

  it('buckets the last day of every month into that month', () => {
    const lastDays = [
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
      '2026-05-31',
      '2026-06-30',
      '2026-07-31',
      '2026-08-31',
      '2026-09-30',
      '2026-10-31',
      '2026-11-30',
      '2026-12-31',
    ];
    const points = computeMonthlyTrend(lastDays.map((date) => tx(food, 100, date)));
    expect(points.map((p) => p.expense)).toEqual(Array(12).fill(100));
    // A leap year's February 29th.
    expect(computeMonthlyTrend([tx(food, 5, '2024-02-29')])[1].expense).toBe(5);
  });

  it('reads the month from the date key, not through the device timezone', () => {
    // These timestamps are late evening UTC: a Date in UTC-5 would read the day before and one in
    // UTC+8 the day after. The key is what is stored, so the month does not move.
    const points = computeMonthlyTrend([
      tx(food, 1, '2026-03-31T23:30:00+00:00'),
      tx(food, 2, '2026-04-01T00:30:00+00:00'),
      tx(food, 4, '2026-05-31T23:59:59.999Z'),
    ]);
    expect(points[2].expense).toBe(1);
    expect(points[3].expense).toBe(2);
    expect(points[4].expense).toBe(4);
    expect(points[5].expense).toBe(0);
  });

  it('skips rows with an unreadable date', () => {
    const points = computeMonthlyTrend([
      tx(food, 1, 'nonsense'),
      tx(food, 2, '2026-13-01'),
      tx(food, 3, ''),
    ]);
    expect(points.every((p) => p.expense === 0)).toBe(true);
  });
});

describe('niceAxisTicks', () => {
  it('is just zero for no data (or nonsense)', () => {
    expect(niceAxisTicks(0)).toEqual([0]);
    expect(niceAxisTicks(-5)).toEqual([0]);
    expect(niceAxisTicks(Number.NaN)).toEqual([0]);
  });

  it('picks a step of 1, 2, 2.5, 5 or 10 times a power of ten that covers the max in three steps', () => {
    expect(niceAxisTicks(3)).toEqual([0, 1, 2, 3]);
    expect(niceAxisTicks(1_300_000)).toEqual([0, 500_000, 1_000_000, 1_500_000]);
    expect(niceAxisTicks(10)).toEqual([0, 5, 10]);
    expect(niceAxisTicks(100)).toEqual([0, 50, 100]);
    expect(niceAxisTicks(4)).toEqual([0, 2, 4]);
    expect(niceAxisTicks(7)).toEqual([0, 2.5, 5, 7.5]);
    expect(niceAxisTicks(7_300_000)).toEqual([0, 2_500_000, 5_000_000, 7_500_000]);
  });

  it('always ends at or above the max and never needs more than four ticks', () => {
    for (const max of [0.5, 1, 1.01, 9.99, 99, 123, 4_567, 82_000, 1_000_000, 987_654_321]) {
      const ticks = niceAxisTicks(max);
      expect(ticks[0]).toBe(0);
      expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(max);
      expect(ticks.length).toBeLessThanOrEqual(4);
    }
  });

  it('handles amounts with minor units', () => {
    expect(niceAxisTicks(0.9)).toEqual([0, 0.5, 1]);
    expect(niceAxisTicks(12.5)).toEqual([0, 5, 10, 15]);
  });
});

describe('formatCompactAmount', () => {
  const en_ = en.insights.compact;
  const id_ = id.insights.compact;

  it('uses K, M and B in English', () => {
    expect(formatCompactAmount(1_500, 'USD', en_, 'en-US')).toBe('$1.5K');
    expect(formatCompactAmount(2_000_000, 'USD', en_, 'en-US')).toBe('$2M');
    expect(formatCompactAmount(1_250_000_000, 'USD', en_, 'en-US')).toBe('$1.3B');
  });

  it('uses Rb, Jt and M in Indonesian', () => {
    expect(formatCompactAmount(300_000, 'IDR', id_, 'id-ID')).toBe('Rp300Rb');
    expect(formatCompactAmount(1_200_000, 'IDR', id_, 'id-ID')).toBe('Rp1.2Jt');
    expect(formatCompactAmount(4_200_000_000, 'IDR', id_, 'id-ID')).toBe('Rp4.2M');
  });

  it('switches unit at exactly one thousand, one million and one billion', () => {
    expect(formatCompactAmount(999, 'IDR', id_, 'id-ID')).toBe('Rp999');
    expect(formatCompactAmount(1_000, 'IDR', id_, 'id-ID')).toBe('Rp1Rb');
    expect(formatCompactAmount(1_000_000, 'IDR', id_, 'id-ID')).toBe('Rp1Jt');
    expect(formatCompactAmount(1_000_000_000, 'IDR', id_, 'id-ID')).toBe('Rp1M');
  });

  it('rounds to one decimal and drops a trailing zero', () => {
    expect(formatCompactAmount(1_049, 'USD', en_, 'en-US')).toBe('$1K');
    expect(formatCompactAmount(1_051, 'USD', en_, 'en-US')).toBe('$1.1K');
  });

  it('shows minor units below a thousand unless the amount is whole, and rounds zero-decimal currencies', () => {
    expect(formatCompactAmount(950.25, 'USD', en_, 'en-US')).toBe('$950.25');
    expect(formatCompactAmount(50, 'USD', en_, 'en-US')).toBe('$50');
    expect(formatCompactAmount(0, 'USD', en_, 'en-US')).toBe('$0');
    expect(formatCompactAmount(12.5, 'USD', en_, 'id-ID')).toBe('$12,50');
    expect(formatCompactAmount(749.6, 'IDR', id_, 'id-ID')).toBe('Rp750');
    expect(formatCompactAmount(0, 'IDR', id_, 'id-ID')).toBe('Rp0');
  });

  it('keeps a negative sign in front of the symbol', () => {
    expect(formatCompactAmount(-1_200_000, 'IDR', id_, 'id-ID')).toBe('-Rp1.2Jt');
  });
});

describe('findBiggestChange', () => {
  const spend = (cat: TransactionCategory, amount: number) =>
    computeCategoryBreakdown([tx(cat, amount)], 'expense')[0];

  it('is undefined with nothing to compare', () => {
    expect(findBiggestChange([], [], 'IDR')).toBeUndefined();
  });

  it('picks the largest absolute change, a rise or a fall', () => {
    const change = findBiggestChange(
      [spend(food, 100_000), spend(transport, 50_000)],
      [spend(food, 120_000), spend(transport, 10_000)],
      'IDR',
    );
    expect(change).toEqual({ id: 'cat-transport', name: 'Transport', delta: 40_000 });

    const fell = findBiggestChange([spend(food, 20_000)], [spend(food, 120_000)], 'IDR');
    expect(fell?.delta).toBe(-100_000);
  });

  it('counts a category spent on in only one of the periods', () => {
    expect(findBiggestChange([spend(food, 10_000)], [spend(transport, 90_000)], 'IDR')).toEqual({
      id: 'cat-transport',
      name: 'Transport',
      delta: -90_000,
    });
    expect(findBiggestChange([spend(transport, 90_000)], [spend(food, 10_000)], 'IDR')?.id).toBe(
      'cat-transport',
    );
  });

  it('skips a category whose change is zero in the currency smallest unit', () => {
    // 0.4 rupiah rounds to nothing in IDR, so it is no change; in USD (cents) it is a change.
    expect(findBiggestChange([spend(food, 100_000.4)], [spend(food, 100_000)], 'IDR')).toBe(
      undefined,
    );
    expect(findBiggestChange([spend(food, 100.4)], [spend(food, 100)], 'USD')?.id).toBe('cat-food');
    expect(findBiggestChange([spend(food, 100.004)], [spend(food, 100)], 'USD')).toBe(undefined);
  });

  it('breaks a tie in favour of the first category seen (previous period first)', () => {
    const change = findBiggestChange(
      [spend(food, 150_000), spend(transport, 50_000)],
      [spend(food, 100_000), spend(transport, 100_000)],
      'IDR',
    );
    // food +50k and transport -50k tie: food comes first in the previous period.
    expect(change?.id).toBe('cat-food');
    const reversed = findBiggestChange(
      [spend(food, 150_000), spend(transport, 50_000)],
      [spend(transport, 100_000), spend(food, 100_000)],
      'IDR',
    );
    expect(reversed?.id).toBe('cat-transport');
  });
});

describe('buildInsightsSummary', () => {
  const october: InsightsPeriod = { mode: 'month', year: 2026, month: 9 };
  const year2026: InsightsPeriod = { mode: 'year', year: 2026, month: 9 };
  const build = (
    period: InsightsPeriod,
    current: TransactionWithCategory[] | undefined,
    previous: TransactionWithCategory[] | undefined,
    currency = 'IDR',
    options = EN,
  ) => buildInsightsSummary({ period, current, previous, currency }, options);

  it('says there was no spending, naming the month, with no detail', () => {
    for (const current of [undefined, [], [tx(salary, 5_000_000)]]) {
      const summary = build(october, current, [tx(food, 100_000)]);
      expect(summary).toEqual({
        headline: 'No spending in October 2026',
        spokenHeadline: 'No spending in October 2026',
      });
      expect(summary.detail).toBeUndefined();
    }
  });

  it('names the year for a year with no spending', () => {
    expect(build(year2026, [], []).headline).toBe('No spending in 2026');
    expect(build(year2026, [], [], 'IDR', ID).headline).toBe(
      'Tidak ada pengeluaran pada tahun 2026',
    );
  });

  it('treats spending that rounds to zero in the smallest unit as none', () => {
    expect(build(october, [tx(food, 0.4)], []).headline).toBe('No spending in October 2026');
    expect(build(october, [tx(food, 0.004)], [], 'USD').headline).toBe(
      'No spending in October 2026',
    );
    expect(build(october, [tx(food, 0.4)], [], 'USD').headline).toBe('You spent $0.40');
  });

  it('is a plain "spent" headline without a previous period to compare with', () => {
    const current = [tx(food, 3_000_000), tx(transport, 1_200_000)];
    for (const previous of [undefined, [], [tx(salary, 1_000)], [tx(food, 0.3)]]) {
      const summary = build(october, current, previous);
      expect(summary.headline).toBe('You spent Rp4.2M');
      expect(summary.detail).toBe('Food was your top category');
    }
  });

  it('compares with the previous month by name', () => {
    const previous = [tx(food, 4_000_000), tx(transport, 1_000_000)];
    expect(build(october, [tx(food, 4_000_000)], previous).headline).toBe(
      'You spent Rp4M, 20% less than September',
    );
    expect(build(october, [tx(food, 6_000_000)], previous).headline).toBe(
      'You spent Rp6M, 20% more than September',
    );
    expect(build(october, [tx(food, 5_000_000)], previous).headline).toBe(
      'You spent Rp5M, the same as September',
    );
  });

  it('compares a year with the previous year', () => {
    expect(build(year2026, [tx(food, 60)], [tx(food, 50)], 'USD').headline).toBe(
      'You spent $60, 20% more than 2025',
    );
    expect(build(year2026, [tx(food, 60)], [tx(food, 50)], 'USD', ID).headline).toBe(
      'Pengeluaran Anda $60, 20% lebih tinggi dari tahun 2025',
    );
  });

  it('wraps from January to December of the previous year', () => {
    const january: InsightsPeriod = { mode: 'month', year: 2026, month: 0 };
    expect(build(january, [tx(food, 50_000)], [tx(food, 100_000)]).headline).toBe(
      'You spent Rp50K, 50% less than December',
    );
  });

  it('says "about the same" when the change rounds to 0% but is not zero', () => {
    const previous = [tx(food, 1_000_000)];
    expect(build(october, [tx(food, 1_003_000)], previous).headline).toBe(
      'You spent Rp1M, about the same as September',
    );
    expect(build(october, [tx(food, 997_000)], previous).headline).toContain('about the same as');
  });

  it('rounds the percent to a whole number (half away from zero)', () => {
    // 1_005_000 / 1_000_000 is +0.5%, which rounds to 1%.
    expect(build(october, [tx(food, 1_005_000)], [tx(food, 1_000_000)]).headline).toContain(
      '1% more than September',
    );
    // 2_000_000 vs 3_000_000 is -33.33...%.
    expect(build(october, [tx(food, 2_000_000)], [tx(food, 3_000_000)]).headline).toContain(
      '33% less than September',
    );
    // +66.67% rounds up.
    expect(build(october, [tx(food, 5_000_000)], [tx(food, 3_000_000)]).headline).toContain(
      '67% more than September',
    );
  });

  it('treats a difference below the smallest unit as "the same"', () => {
    expect(build(october, [tx(food, 100_000.2)], [tx(food, 100_000)]).headline).toContain(
      'the same as September',
    );
  });

  it('detail: the top category alone when nothing changed or there is no comparison', () => {
    const rows = [tx(food, 50_000), tx(transport, 10_000)];
    expect(build(october, rows, rows).detail).toBe('Food was your top category');
  });

  it('detail: the top category that also rose or fell the most', () => {
    const rose = build(
      october,
      [tx(food, 300_000), tx(transport, 100_000)],
      [tx(food, 100_000), tx(transport, 100_000)],
    );
    expect(rose.detail).toBe('Food was your top category and rose the most (+Rp200K)');

    const fell = build(
      october,
      [tx(food, 300_000), tx(transport, 100_000)],
      [tx(food, 600_000), tx(transport, 100_000)],
    );
    expect(fell.detail).toBe('Food was your top category and fell the most (−Rp300K)');
  });

  it('detail: the top category, then a different category that changed the most', () => {
    const rose = build(
      october,
      [tx(food, 500_000), tx(transport, 400_000)],
      [tx(food, 490_000), tx(transport, 100_000)],
    );
    expect(rose.detail).toBe('Food was your top category; Transport rose the most (+Rp300K)');

    const fell = build(
      october,
      [tx(food, 500_000), tx(transport, 100_000)],
      [tx(food, 490_000), tx(transport, 400_000)],
    );
    expect(fell.detail).toBe('Food was your top category; Transport fell the most (−Rp300K)');
  });

  it('gives the same detail in Indonesian', () => {
    const summary = build(
      october,
      [tx(food, 500_000), tx(transport, 400_000)],
      [tx(food, 490_000), tx(transport, 100_000)],
      'IDR',
      ID,
    );
    expect(summary.headline).toBe('Pengeluaran Anda Rp900Rb, 53% lebih tinggi dari September');
    expect(summary.detail).toBe(
      'Food menjadi kategori teratas Anda, Transport naik paling banyak (+Rp300Rb)',
    );
  });

  it('spells out full amounts for screen readers', () => {
    const summary = build(
      october,
      [tx(food, 4_200_000), tx(transport, 300_000)],
      [tx(food, 3_000_000), tx(transport, 300_000)],
    );
    expect(summary.headline).toBe('You spent Rp4.5M, 36% more than September');
    expect(summary.spokenHeadline).toBe('You spent Rp4.500.000, 36% more than September');
    expect(summary.spokenDetail).toBe(
      'Food was your top category and rose the most (+Rp1.200.000)',
    );
  });

  it('counts only expenses: income never enters the comparison', () => {
    const summary = build(
      october,
      [tx(food, 100_000), tx(salary, 9_000_000)],
      [tx(food, 100_000), tx(salary, 1_000)],
    );
    expect(summary.headline).toBe('You spent Rp100K, the same as September');
  });
});

describe('toMonthlyChartModel', () => {
  const points = (expenses: Record<number, number>) =>
    Array.from({ length: 12 }, (_, month) => ({
      month,
      income: 7_777_777,
      expense: expenses[month] ?? 0,
    }));

  it('has twelve bars of expense only, with localized initials and names', () => {
    const model = toMonthlyChartModel(points({ 0: 100_000 }), undefined, 'IDR', EN);
    expect(model.bars.map((bar) => bar.axisLabel).join('')).toBe('JFMAMJJASOND');
    expect(model.bars[0]).toMatchObject({ name: 'January', value: 100_000 });
    expect(model.bars[0].valueLabel).toBe('Rp100.000');
    expect(model.bars[11].value).toBe(0);

    const indonesian = toMonthlyChartModel(points({}), undefined, 'IDR', ID);
    expect(indonesian.bars[7].name).toBe('Agustus');
    expect(indonesian.bars.map((bar) => bar.axisLabel).join('')).toBe('JFMAMJJASOND');
  });

  it('highlights only the given month, and nothing for a past or future year', () => {
    const highlighted = toMonthlyChartModel(points({}), 9, 'IDR', EN).bars;
    expect(highlighted.filter((bar) => bar.isHighlighted).map((bar) => bar.month)).toEqual([9]);
    expect(
      toMonthlyChartModel(points({}), undefined, 'IDR', EN).bars.some((b) => b.isHighlighted),
    ).toBe(false);
  });

  it('builds nice compact ticks from the largest month', () => {
    const model = toMonthlyChartModel(points({ 2: 1_300_000, 5: 400_000 }), undefined, 'IDR', EN);
    expect(model.ticks.map((tick) => tick.value)).toEqual([0, 500_000, 1_000_000, 1_500_000]);
    expect(model.ticks.map((tick) => tick.label)).toEqual(['Rp0', 'Rp500K', 'Rp1M', 'Rp1.5M']);
  });

  it('has the single tick zero when nothing was spent', () => {
    const model = toMonthlyChartModel(points({}), 3, 'IDR', EN);
    expect(model.ticks).toEqual([{ value: 0, label: 'Rp0' }]);
    expect(model.summary).toBe('Total: Rp0.');
  });

  it('summarizes the total and the highest month, the earlier one on a tie', () => {
    const model = toMonthlyChartModel(points({ 1: 200_000, 4: 500_000, 8: 500_000 }), 4, 'IDR', EN);
    expect(model.summary).toBe('Total: Rp1.200.000. Highest: May, Rp500.000.');
    expect(toMonthlyChartModel(points({ 1: 2 }), 4, 'IDR', ID).summary).toBe(
      'Total setahun: Rp2. Tertinggi: Februari, Rp2.',
    );
  });
});

describe('roundedTopBarPath', () => {
  it('draws a bar with rounded top corners and a square bottom', () => {
    expect(roundedTopBarPath(10, 20, 30, 40, 4)).toBe('M10 60V24Q10 20 14 20H36Q40 20 40 24V60Z');
  });

  it('caps the radius to half the width and to the height', () => {
    expect(roundedTopBarPath(0, 0, 6, 100, 10)).toBe('M0 100V3Q0 0 3 0H3Q6 0 6 3V100Z');
    expect(roundedTopBarPath(0, 98, 20, 2, 8)).toBe('M0 100V100Q0 98 2 98H18Q20 98 20 100V100Z');
  });

  it('stays valid for a zero-height bar', () => {
    expect(roundedTopBarPath(0, 50, 10, 0, 4)).toBe('M0 50V50Q0 50 0 50H10Q10 50 10 50V50Z');
  });
});

describe('period helpers', () => {
  const now = { year: 2026, month: 11 };

  it('keeps only valid search params', () => {
    expect(parseInsightsSearch({ mode: 'year', year: 2025, month: 3 })).toEqual({
      mode: 'year',
      year: 2025,
      month: 3,
    });
    expect(parseInsightsSearch({ year: '2024', month: '12' })).toEqual({
      mode: undefined,
      year: 2024,
      month: 12,
    });
    expect(parseInsightsSearch({ mode: 'week', year: 1800, month: 13 })).toEqual({
      mode: undefined,
      year: undefined,
      month: undefined,
    });
    expect(parseInsightsSearch({ year: 2026.5, month: 0 })).toEqual({
      mode: undefined,
      year: undefined,
      month: undefined,
    });
    expect(parseInsightsSearch({ year: '', month: 'abc', mode: 3 })).toEqual({
      mode: undefined,
      year: undefined,
      month: undefined,
    });
    expect(parseInsightsSearch({})).toEqual({
      mode: undefined,
      year: undefined,
      month: undefined,
    });
  });

  it('resolves to the current month when the URL says nothing', () => {
    expect(resolvePeriod({}, now)).toEqual({ mode: 'month', year: 2026, month: 11 });
    expect(resolvePeriod({ mode: 'year', year: 2024, month: 3 }, now)).toEqual({
      mode: 'year',
      year: 2024,
      month: 2,
    });
  });

  it('round-trips through the URL form (month is 1-based there)', () => {
    const period: InsightsPeriod = { mode: 'month', year: 2025, month: 0 };
    expect(periodToSearch(period)).toEqual({ mode: 'month', year: 2025, month: 1 });
    expect(resolvePeriod(periodToSearch(period), now)).toEqual(period);
  });

  it('turns a period into its date range', () => {
    expect(periodRange({ mode: 'month', year: 2026, month: 1 })).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    });
    expect(periodRange({ mode: 'year', year: 2026, month: 1 })).toEqual({
      from: '2026-01-01',
      to: '2026-12-31',
    });
  });

  it('shifts by month across the year boundary, and by year in year mode', () => {
    const january: InsightsPeriod = { mode: 'month', year: 2026, month: 0 };
    expect(shiftPeriod(january, -1)).toEqual({ mode: 'month', year: 2025, month: 11 });
    expect(shiftPeriod({ ...january, month: 11 }, 1)).toEqual({
      mode: 'month',
      year: 2027,
      month: 0,
    });
    expect(shiftPeriod({ mode: 'year', year: 2026, month: 4 }, -1)).toEqual({
      mode: 'year',
      year: 2025,
      month: 4,
    });
  });

  it('knows the current period', () => {
    expect(isCurrentPeriod({ mode: 'month', year: 2026, month: 11 }, now)).toBe(true);
    expect(isCurrentPeriod({ mode: 'month', year: 2026, month: 10 }, now)).toBe(false);
    expect(isCurrentPeriod({ mode: 'month', year: 2025, month: 11 }, now)).toBe(false);
    // Any month of the current year is "this year".
    expect(isCurrentPeriod({ mode: 'year', year: 2026, month: 0 }, now)).toBe(true);
    expect(isCurrentPeriod({ mode: 'year', year: 2025, month: 11 }, now)).toBe(false);
  });
});
