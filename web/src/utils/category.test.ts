import { afterEach, describe, expect, it } from 'vitest';

import { setLanguage } from '@/locales';

import { CATEGORY_COLORS } from '@/lib/category-colors';
import { CATEGORY_ICON_GROUPS } from '@/lib/category-icon-groups';
import { getCategoryIconSvg } from '@/lib/category-icons';
import type { Category } from '@/types/transaction';
import {
  CATEGORY_NAME_MAX_LENGTH,
  filterCategories,
  groupCategoriesByType,
  normalizeCategoryName,
  toIconValue,
} from '@/utils/category';

function category(id: string, type: string): Category {
  return {
    id,
    name: id,
    type,
    color: '#EF4444',
    icon: null,
    is_default: false,
    created_at: null,
    updated_at: null,
    user_id: 'user-1',
    workspace_id: 'ws-1',
  };
}

describe('normalizeCategoryName', () => {
  it('trims, and rejects an empty name', () => {
    expect(normalizeCategoryName('  Groceries ')).toBe('Groceries');
    expect(normalizeCategoryName('   ')).toBeNull();
    expect(normalizeCategoryName('')).toBeNull();
  });

  it('caps the length like the mobile form', () => {
    expect(normalizeCategoryName('x'.repeat(80))).toHaveLength(CATEGORY_NAME_MAX_LENGTH);
  });
});

describe('toIconValue', () => {
  it('stores icons the way mobile does', () => {
    expect(toIconValue('fast-food')).toBe('Ionicons/fast-food');
    expect(toIconValue(null)).toBeNull();
  });
});

describe('groupCategoriesByType', () => {
  it('puts expense before income and keeps the order within a group', () => {
    const groups = groupCategoriesByType([
      category('salary', 'income'),
      category('food', 'expense'),
      category('transport', 'expense'),
    ]);
    expect(groups.map((group) => [group.type, group.categories.map((c) => c.id)])).toEqual([
      ['expense', ['food', 'transport']],
      ['income', ['salary']],
    ]);
  });
});

describe('category pickers', () => {
  it('can draw every icon the picker offers', () => {
    const missing = CATEGORY_ICON_GROUPS.flatMap((group) => group.icons).filter(
      (name) => !getCategoryIconSvg(toIconValue(name)),
    );
    expect(missing).toEqual([]);
  });

  it('offers colours as #RRGGBB, the form categories are stored in', () => {
    expect(CATEGORY_COLORS.length).toBeGreaterThan(0);
    for (const color of CATEGORY_COLORS) expect(color).toMatch(/^#[0-9A-F]{6}$/i);
  });
});

describe('filterCategories with default category names', () => {
  afterEach(() => setLanguage('id', { persist: false }));

  const list: Category[] = [
    { ...category('c-groc', 'expense'), name: 'Groceries', is_default: true },
    { ...category('c-trans', 'expense'), name: 'Transportation', is_default: true },
    { ...category('c-snack', 'expense'), name: 'Bahan snack', is_default: false },
    { ...category('c-salary', 'income'), name: 'Salary', is_default: true },
  ];

  it('searches and orders by the Indonesian display name', () => {
    setLanguage('id', { persist: false });
    expect(filterCategories(list, 'bahan').map((c) => c.id)).toEqual(['c-groc', 'c-snack']);
    expect(filterCategories(list, 'gaji').map((c) => c.id)).toEqual(['c-salary']);
    // "Salary" is no longer the shown name, so the English word finds nothing.
    expect(filterCategories(list, 'salary')).toEqual([]);
    // Expense first, alphabetical by shown name: Bahan Makanan, Bahan snack, Transportasi.
    expect(filterCategories(list, '').map((c) => c.id)).toEqual([
      'c-groc',
      'c-snack',
      'c-trans',
      'c-salary',
    ]);
  });

  it('searches the English names in English', () => {
    setLanguage('en', { persist: false });
    expect(filterCategories(list, 'salary').map((c) => c.id)).toEqual(['c-salary']);
    expect(filterCategories(list, 'gaji')).toEqual([]);
  });
});
