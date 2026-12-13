export const LANGUAGES = ['id', 'en'] as const;

/** The languages the web app is translated into. */
export type Language = (typeof LANGUAGES)[number];

/** Indonesian, like the mobile app. The browser's own language is deliberately not consulted. */
export const DEFAULT_LANGUAGE: Language = 'id';

/** Each language named in itself, so a reader can find theirs whatever the app currently shows. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  id: 'Indonesia',
  en: 'English',
};

/** The BCP 47 tag used for dates (`Intl`) and the `lang` attribute of `<html>`. */
export const LANGUAGE_TAGS: Record<Language, string> = {
  id: 'id-ID',
  en: 'en-US',
};

/** A stored language, or the default when nothing (or something unknown) is stored. */
export function parseLanguage(value: string | null | undefined): Language {
  return LANGUAGES.find((language) => language === value) ?? DEFAULT_LANGUAGE;
}
