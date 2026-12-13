import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { track } from '@/lib/analytics';
import { LANGUAGE_STORAGE_KEY } from '@/lib/language-storage';
import { getLanguage, setLanguage, subscribeLanguage } from '@/locales';
import { parseLanguage, type Language } from '@/utils/language';

/**
 * The app language (Indonesian or English, kept in localStorage). Changing it switches all copy
 * and date formats at once, without a reload: the root remounts its tree (see `RootLayout`).
 */
export function useLanguage() {
  const language = useSyncExternalStore(subscribeLanguage, getLanguage);

  const changeLanguage = useCallback((next: Language) => {
    if (next === getLanguage()) return;
    setLanguage(next);
    track('language_changed', { language: next });
  }, []);

  return { language, setLanguage: changeLanguage };
}

/** Picks up a language change made in another tab. Mounted once, at the root. */
export function useLanguageSync() {
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      // `key` is null when the whole storage was cleared.
      if (event.key !== null && event.key !== LANGUAGE_STORAGE_KEY) return;
      setLanguage(parseLanguage(event.key === null ? null : event.newValue), { persist: false });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
}
