import { Platform, useWindowDimensions } from 'react-native';

import { useLanguage } from '@/contexts/language';
import type { PeriodNavigation } from '@/hooks/use-period-navigation';
import { formatPeriodLabel } from '@/utils/date';
import { isHeaderTitleTight } from '@/utils/period-title';

/**
 * The header title for a period: the full label ("December 2026"), or on Android the short one
 * ("Dec 2026") when the full one would be cut off beside `actionCount` header actions (a narrow
 * window or a large system font; Transactions has four). iOS lays its title out itself and keeps
 * the full label.
 */
export function usePeriodTitle(nav: PeriodNavigation, actionCount: number): string {
  const { locale } = useLanguage();
  const { width, fontScale } = useWindowDimensions();

  if (Platform.OS !== 'android' || nav.mode !== 'month') return nav.label;
  if (!isHeaderTitleTight(nav.label, { windowWidth: width, fontScale, actionCount })) {
    return nav.label;
  }
  return formatPeriodLabel(nav.mode, nav.period.year, nav.period.month, { short: true, locale });
}
