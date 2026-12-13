import { useElementWidth } from '@/hooks/use-element-width';
import { copy } from '@/locales';
import { cn } from '@/lib/utils';
import { type MonthlyChartModel, roundedTopBarPath } from '@/utils/insights';

const HEIGHT = 220;
/** Used until the container has been measured, and where there is no layout (tests). */
const FALLBACK_WIDTH = 640;
const AXIS_LABEL_WIDTH = 52;
const TOP_PADDING = 10;
const BOTTOM_PADDING = 24;
const BAR_FILL_RATIO = 0.6;

interface MonthlySpendingChartProps {
  chart: MonthlyChartModel;
}

/**
 * A year of expenses as twelve bars: a plain inline SVG (no chart library) sized to its container,
 * so text stays crisp. The SVG is one labelled image; the same figures are in a visually hidden
 * table for screen readers, and tooltips on each month's slot for the pointer.
 */
export function MonthlySpendingChart({ chart }: MonthlySpendingChartProps) {
  const t = copy.insights;
  const { ref, width: measured } = useElementWidth<HTMLDivElement>();
  const width = measured && measured > 0 ? measured : FALLBACK_WIDTH;

  const plotWidth = Math.max(0, width - AXIS_LABEL_WIDTH);
  const plotHeight = HEIGHT - TOP_PADDING - BOTTOM_PADDING;
  const upper = chart.ticks[chart.ticks.length - 1]?.value ?? 0;
  const yOf = (value: number) =>
    TOP_PADDING + plotHeight - (upper > 0 ? (value / upper) * plotHeight : 0);
  const slot = plotWidth / chart.bars.length;
  const barWidth = slot * BAR_FILL_RATIO;
  const label = `${t.monthlyTrend}. ${chart.summary}`;

  return (
    <section className="rounded-lg border bg-card p-4">
      <h2 className="mb-1 font-semibold">{t.monthlyTrend}</h2>
      <p aria-hidden className="mb-3 text-sm text-muted-foreground">
        {chart.summary}
      </p>

      <div ref={ref} className="w-full">
        <svg
          role="img"
          aria-label={label}
          width={width}
          height={HEIGHT}
          viewBox={`0 0 ${width} ${HEIGHT}`}
          className="block max-w-full overflow-visible"
        >
          {chart.ticks.map((tick) => (
            <g key={tick.value}>
              <line
                x1={0}
                x2={plotWidth}
                y1={yOf(tick.value)}
                y2={yOf(tick.value)}
                className="stroke-border"
                strokeWidth={1}
              />
              <text
                x={width}
                y={yOf(tick.value)}
                textAnchor="end"
                dominantBaseline="central"
                className="fill-muted-foreground text-[11px] tabular-nums"
              >
                {tick.label}
              </text>
            </g>
          ))}

          {chart.bars.map((bar, index) => {
            const x = index * slot + (slot - barWidth) / 2;
            const top = yOf(bar.value);
            const height = yOf(0) - top;
            return (
              <g key={bar.month}>
                {height > 0 && (
                  <path
                    d={roundedTopBarPath(x, top, barWidth, height, 4)}
                    className={bar.isHighlighted ? 'fill-primary' : 'fill-muted-foreground/40'}
                  />
                )}
                <text
                  x={index * slot + slot / 2}
                  y={HEIGHT - 6}
                  textAnchor="middle"
                  className={cn(
                    'text-[11px]',
                    bar.isHighlighted ? 'fill-foreground font-semibold' : 'fill-muted-foreground',
                  )}
                >
                  {bar.axisLabel}
                </text>
                <rect
                  x={index * slot}
                  y={TOP_PADDING}
                  width={slot}
                  height={HEIGHT - TOP_PADDING}
                  fill="transparent"
                >
                  <title>{`${bar.name}: ${bar.valueLabel}`}</title>
                </rect>
              </g>
            );
          })}
        </svg>
      </div>

      <table className="sr-only">
        <caption>{t.monthlyTrend}</caption>
        <thead>
          <tr>
            <th scope="col">{t.month}</th>
            <th scope="col">{copy.transactions.expense}</th>
          </tr>
        </thead>
        <tbody>
          {chart.bars.map((bar) => (
            <tr key={bar.month}>
              <th scope="row">
                {bar.name}
                {bar.isHighlighted ? ` (${t.chartCurrentMonth})` : ''}
              </th>
              <td>{bar.valueLabel}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
