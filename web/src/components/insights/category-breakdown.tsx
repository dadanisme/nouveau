import { useId } from 'react';

import { CategoryIcon } from '@/components/transactions/category-label';
import { formatAmount } from '@/utils/currency';
import { type CategorySpend, formatPercentage } from '@/utils/summary';

interface CategoryBreakdownProps {
  title: string;
  /** The type's categories, largest first. */
  rows: CategorySpend[];
  currency: string;
}

/**
 * One type's categories: icon, name, "amount · percent" and a bar whose fill is the category's
 * share of that type's total. Rows are not links: the Transactions page keeps its category
 * filter in local state, so there is no URL to drill down to.
 */
export function CategoryBreakdown({ title, rows, currency }: CategoryBreakdownProps) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="min-w-0 rounded-lg border bg-card p-4">
      <h2 id={headingId} className="mb-3 font-semibold">
        {title}
      </h2>
      <ul className="flex flex-col gap-3">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <CategoryIcon icon={row.icon} color={row.color} className="size-6" />
              <span className="min-w-0 flex-1 truncate">{row.name}</span>
              <span className="shrink-0 tabular-nums">
                <span className="font-medium">{formatAmount(row.amount, currency)}</span>
                <span className="text-muted-foreground">
                  {' · '}
                  {formatPercentage(row.percentage)}
                </span>
              </span>
            </div>
            <div aria-hidden className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="category-ink h-full rounded-full bg-(--category-ink)"
                style={
                  {
                    width: `${Math.min(100, Math.max(0, row.percentage))}%`,
                    '--category-color': row.color,
                  } as React.CSSProperties
                }
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
