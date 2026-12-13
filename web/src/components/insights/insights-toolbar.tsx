import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';

import { SegmentedControl, type SegmentedOption } from '@/components/segmented-control';
import { Button } from '@/components/ui/button';
import { copy } from '@/locales';
import type { PeriodMode } from '@/utils/insights';

const t = copy.insights;

interface InsightsToolbarProps {
  mode: PeriodMode;
  periodLabel: string;
  isCurrentPeriod: boolean;
  onModeChange: (mode: PeriodMode) => void;
  onPrevious: () => void;
  onNext: () => void;
  onCurrent: () => void;
}

/** Previous / next with the period's name, a jump back to now, and the Month / Year switch. */
export function InsightsToolbar({
  mode,
  periodLabel,
  isCurrentPeriod,
  onModeChange,
  onPrevious,
  onNext,
  onCurrent,
}: InsightsToolbarProps) {
  const isYear = mode === 'year';
  const previousLabel = isYear ? t.previousYear : copy.transactions.previousMonth;
  const nextLabel = isYear ? t.nextYear : copy.transactions.nextMonth;
  const modeOptions: SegmentedOption<PeriodMode>[] = [
    { value: 'month', label: t.month },
    { value: 'year', label: t.year },
  ];

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={previousLabel}
          title={previousLabel}
          onClick={onPrevious}
        >
          <ChevronLeftIcon />
        </Button>
        <p aria-live="polite" className="min-w-36 text-center font-semibold tabular-nums">
          {periodLabel}
        </p>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={nextLabel}
          title={nextLabel}
          onClick={onNext}
        >
          <ChevronRightIcon />
        </Button>
        {!isCurrentPeriod && (
          <Button variant="ghost" size="sm" onClick={onCurrent}>
            {isYear ? t.thisYear : copy.transactions.thisMonth}
          </Button>
        )}
      </div>

      <SegmentedControl
        label={t.period}
        options={modeOptions}
        value={mode}
        onChange={onModeChange}
        className="ml-auto"
      />
    </div>
  );
}
