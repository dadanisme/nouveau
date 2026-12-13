import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LANGUAGE_STORAGE_KEY, readLanguage, writeLanguage } from '@/lib/language-storage';

function stubStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  });
  return data;
}

describe('language storage', () => {
  beforeEach(() => stubStorage());
  afterEach(() => vi.unstubAllGlobals());

  it('defaults to Indonesian when nothing is stored', () => {
    expect(readLanguage()).toBe('id');
  });

  it('persists the choice', () => {
    const data = stubStorage();
    writeLanguage('en');
    expect(data.get(LANGUAGE_STORAGE_KEY)).toBe('en');
    expect(readLanguage()).toBe('en');
    writeLanguage('id');
    expect(readLanguage()).toBe('id');
  });

  it('falls back to Indonesian for an invalid stored value', () => {
    stubStorage({ [LANGUAGE_STORAGE_KEY]: 'klingon' });
    expect(readLanguage()).toBe('id');
    stubStorage({ [LANGUAGE_STORAGE_KEY]: '' });
    expect(readLanguage()).toBe('id');
  });

  it('survives storage that throws', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
    });
    expect(readLanguage()).toBe('id');
    expect(() => writeLanguage('en')).not.toThrow();
  });

  it('survives storage that does not exist', () => {
    vi.unstubAllGlobals();
    vi.stubGlobal('localStorage', undefined);
    expect(readLanguage()).toBe('id');
    expect(() => writeLanguage('en')).not.toThrow();
  });
});
