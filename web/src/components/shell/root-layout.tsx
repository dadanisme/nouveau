import { Outlet } from '@tanstack/react-router';
import { Fragment } from 'react';

import { useAuthListener } from '@/hooks/use-auth-listener';
import { useLanguage, useLanguageSync } from '@/hooks/use-language';
import { useThemeSync } from '@/hooks/use-theme';

export function RootLayout() {
  useAuthListener();
  useThemeSync();
  useLanguageSync();
  const { language } = useLanguage();
  // Remounting the pages on a language change re-reads every string and date format, including
  // memoised ones, so a switch in Profile updates the whole UI at once without a reload.
  return (
    <Fragment key={language}>
      <Outlet />
    </Fragment>
  );
}
