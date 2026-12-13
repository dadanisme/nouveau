import { readLanguage, writeLanguage } from '@/lib/language-storage';
import { LANGUAGE_TAGS, type Language } from '@/utils/language';

import { en, type Translations } from './en';
import { id } from './id';

export type { Language, Translations };

const dictionaries: Record<Language, Translations> = { id, en };

type Tree = { [key: string]: string | Tree };

function copyInto(target: Tree, source: Tree) {
  for (const key of Object.keys(source)) {
    const value = source[key];
    const current = target[key];
    if (typeof value === 'string') target[key] = value;
    else if (typeof current === 'object') copyInto(current, value);
    else target[key] = structuredClone(value);
  }
}

/**
 * The copy of the active language. One object that lives for the whole session: switching
 * language rewrites its strings in place, so `const t = copy.summary` at the top of a file stays
 * current, and non-React code (utils, mutation callbacks) reads the active language too. Read
 * it when you need the text (in a render or a callback), not into a module-level constant.
 * Components re-render on a switch because the root remounts its tree (see `RootLayout`).
 */
export const copy: Translations = structuredClone(id);

let currentLanguage: Language = readLanguage();
const listeners = new Set<() => void>();

function apply(language: Language) {
  currentLanguage = language;
  copyInto(copy as unknown as Tree, dictionaries[language] as unknown as Tree);
  if (typeof document !== 'undefined') document.documentElement.lang = language;
}

// Applied on import, before the first render, so the page never shows the wrong language.
apply(currentLanguage);

export function getLanguage(): Language {
  return currentLanguage;
}

/** For `useSyncExternalStore`. */
export function subscribeLanguage(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Switches the language everywhere and remembers it. `persist: false` is for a change that
 * already came from storage (another tab), which must not be written back.
 */
export function setLanguage(language: Language, { persist = true } = {}): void {
  if (persist) writeLanguage(language);
  if (language === currentLanguage) return;
  apply(language);
  for (const listener of listeners) listener();
}

/** The BCP 47 tag for formatting dates in the active language. */
export function getLocaleTag(): string {
  return LANGUAGE_TAGS[currentLanguage];
}
