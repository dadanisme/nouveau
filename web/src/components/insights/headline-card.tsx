import type { InsightsSummary } from '@/utils/insights';

interface HeadlineCardProps {
  summary: InsightsSummary;
}

/**
 * The period's main message, before any figures. The sentence uses compact amounts ("Rp4.2M"),
 * which screen readers read badly, so they get the same sentence with full amounts instead.
 */
export function HeadlineCard({ summary }: HeadlineCardProps) {
  return (
    <section className="rounded-lg border bg-card p-4">
      <p className="text-lg font-semibold tracking-tight text-balance">
        <span aria-hidden>{summary.headline}</span>
        <span className="sr-only">{summary.spokenHeadline}</span>
      </p>
      {summary.detail && (
        <p className="mt-1 text-muted-foreground">
          <span aria-hidden>{summary.detail}</span>
          <span className="sr-only">{summary.spokenDetail}</span>
        </p>
      )}
    </section>
  );
}
