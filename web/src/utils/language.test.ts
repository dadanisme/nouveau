import { describe, expect, it } from 'vitest';

import {
  DEFAULT_LANGUAGE,
  LANGUAGE_NAMES,
  LANGUAGE_TAGS,
  LANGUAGES,
  parseLanguage,
} from '@/utils/language';

describe('parseLanguage', () => {
  it('keeps a known language', () => {
    expect(parseLanguage('id')).toBe('id');
    expect(parseLanguage('en')).toBe('en');
  });

  it('falls back to Indonesian when nothing or something unknown is stored', () => {
    expect(parseLanguage(null)).toBe('id');
    expect(parseLanguage(undefined)).toBe('id');
    expect(parseLanguage('')).toBe('id');
    expect(parseLanguage('EN')).toBe('id');
    expect(parseLanguage('en-US')).toBe('id');
    expect(parseLanguage('fr')).toBe('id');
  });
});

describe('language constants', () => {
  it('defaults to Indonesian', () => {
    expect(DEFAULT_LANGUAGE).toBe('id');
  });

  it('names and tags every language', () => {
    for (const language of LANGUAGES) {
      expect(LANGUAGE_NAMES[language]).toBeTruthy();
      expect(LANGUAGE_TAGS[language]).toMatch(/^[a-z]{2}-[A-Z]{2}$/);
    }
    expect(LANGUAGE_NAMES).toEqual({ id: 'Indonesia', en: 'English' });
    expect(LANGUAGE_TAGS).toEqual({ id: 'id-ID', en: 'en-US' });
  });
});
