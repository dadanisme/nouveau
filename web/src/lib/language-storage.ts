import { DEFAULT_LANGUAGE, parseLanguage, type Language } from '@/utils/language';

export const LANGUAGE_STORAGE_KEY = 'language_preference';

/** The stored language; Indonesian when there is none or storage is unavailable. */
export function readLanguage(): Language {
  try {
    return parseLanguage(localStorage.getItem(LANGUAGE_STORAGE_KEY));
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

export function writeLanguage(language: Language): void {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Storage is blocked or full: the choice still applies to this page, it is just not kept.
  }
}
