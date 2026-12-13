import { cn } from '@/lib/utils';
import { copy } from '@/locales';
import { formatAmount, formatBalance } from '@/utils/currency';
import type { Summary } from '@/utils/summary';

interface SummaryCardProps {
  summary: Summary;
  currency: string;
}

function Figure({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn('truncate text-lg font-semibold tabular-nums', className)}>{value}</dd>
    </div>
  );
}

/** Income, expense and balance of the period, in the home currency. */
export function SummaryCard({ summary, currency }: SummaryCardProps) {
  return (
    <section aria-label={copy.summary.label} className="rounded-lg border bg-card p-4">
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-4">
        <Figure
          label={copy.transactions.income}
          value={formatAmount(summary.income, currency)}
          className="text-income"
        />
        <Figure
          label={copy.transactions.expense}
          value={formatAmount(summary.expense, currency)}
          className="text-expense"
        />
        <Figure label={copy.insights.balance} value={formatBalance(summary.net, currency)} />
      </dl>
    </section>
  );
}
