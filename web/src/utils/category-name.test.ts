import { afterEach, describe, expect, it } from 'vitest';

import { copy, setLanguage } from '@/locales';
import { en } from '@/locales/en';
import { id } from '@/locales/id';
import {
  getCategoryDisplayName,
  getDefaultCategoryKey,
  isCategoryRename,
} from '@/utils/category-name';

const dflt = (name: string) => ({ name, is_default: true });

afterEach(() => setLanguage('id', { persist: false }));

describe('getCategoryDisplayName', () => {
  it('translates every untouched default category in Indonesian (same wording as mobile)', () => {
    const expected: Record<string, string> = {
      'Food & Drinks': 'Makanan & Minuman',
      Transportation: 'Transportasi',
      Shopping: 'Belanja',
      'Bills & Utilities': 'Tagihan & Utilitas',
      Entertainment: 'Hiburan',
      Health: 'Kesehatan',
      Education: 'Pendidikan',
      Groceries: 'Bahan Makanan',
      Transfer: 'Transfer',
      Other: 'Lainnya',
      Salary: 'Gaji',
      Freelance: 'Freelance',
      Investment: 'Investasi',
      Gift: 'Hadiah',
      Refund: 'Pengembalian Dana',
    };
    setLanguage('id', { persist: false });
    for (const [stored, shown] of Object.entries(expected)) {
      expect(getCategoryDisplayName(dflt(stored))).toBe(shown);
    }
  });

  it('shows the English names in English', () => {
    setLanguage('en', { persist: false });
    for (const stored of Object.values(en.defaultCategories)) {
      expect(getCategoryDisplayName(dflt(stored))).toBe(stored);
    }
    expect(getCategoryDisplayName(dflt('Groceries'))).toBe('Groceries');
  });

  it('follows a language switch without touching the stored name', () => {
    const category = dflt('Health');
    expect(getCategoryDisplayName(category)).toBe(id.defaultCategories.health);
    setLanguage('en', { persist: false });
    expect(getCategoryDisplayName(category)).toBe(copy.defaultCategories.health);
    expect(category.name).toBe('Health');
  });

  it('keeps a category that is not a default, even with an English default name', () => {
    expect(getCategoryDisplayName({ name: 'Health', is_default: false })).toBe('Health');
    expect(getCategoryDisplayName({ name: 'Health', is_default: null })).toBe('Health');
    expect(getCategoryDisplayName({ name: 'Health' })).toBe('Health');
  });

  it('keeps a default category the person renamed', () => {
    expect(getCategoryDisplayName(dflt('Kopi & Makan Siang'))).toBe('Kopi & Makan Siang');
    expect(getCategoryDisplayName(dflt('health'))).toBe('health');
    expect(getCategoryDisplayName(dflt('Kesehatan'))).toBe('Kesehatan');
  });

  it('ignores inherited object keys as names', () => {
    expect(getDefaultCategoryKey(dflt('constructor'))).toBeNull();
    expect(getCategoryDisplayName(dflt('toString'))).toBe('toString');
  });
});

describe('isCategoryRename', () => {
  it('is false when the shown (translated) name is committed unchanged', () => {
    expect(isCategoryRename(dflt('Food & Drinks'), 'Makanan & Minuman')).toBe(false);
  });

  it('is false for the stored name and true for a different one', () => {
    expect(isCategoryRename(dflt('Food & Drinks'), 'Food & Drinks')).toBe(false);
    expect(isCategoryRename(dflt('Food & Drinks'), 'Jajan')).toBe(true);
  });

  it('compares a custom category with its stored name only', () => {
    expect(isCategoryRename({ name: 'Jajan', is_default: false }, 'Jajan')).toBe(false);
    expect(isCategoryRename({ name: 'Health', is_default: false }, 'Kesehatan')).toBe(true);
  });
});
