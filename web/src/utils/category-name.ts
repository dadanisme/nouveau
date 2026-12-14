import { copy } from '@/locales';

/**
 * The default categories are stored in English, as the server's sign-up trigger writes them. The
 * web app shows them in the app language instead, at display time, like the mobile app
 * (`utils/category-name.ts`): the stored name never changes, so a language switch and the
 * mobile app keep working. Only an untouched default is translated (`is_default` and a stored
 * name that is still the English one): a category the person created or renamed keeps exactly
 * the name they gave it.
 */
const DEFAULT_CATEGORY_KEYS = {
  'Food & Drinks': 'foodDrinks',
  Transportation: 'transportation',
  Shopping: 'shopping',
  'Bills & Utilities': 'billsUtilities',
  Entertainment: 'entertainment',
  Health: 'health',
  Education: 'education',
  Groceries: 'groceries',
  Transfer: 'transfer',
  Other: 'other',
  Salary: 'salary',
  Freelance: 'freelance',
  Investment: 'investment',
  Gift: 'gift',
  Refund: 'refund',
} as const satisfies Record<string, keyof typeof copy.defaultCategories>;

export interface NamedCategory {
  name: string;
  is_default?: boolean | null;
}

/** The `copy.defaultCategories` key for an untouched default category, otherwise null. */
export function getDefaultCategoryKey(
  category: NamedCategory,
): keyof typeof copy.defaultCategories | null {
  if (!category.is_default) return null;
  return Object.hasOwn(DEFAULT_CATEGORY_KEYS, category.name)
    ? DEFAULT_CATEGORY_KEYS[category.name as keyof typeof DEFAULT_CATEGORY_KEYS]
    : null;
}

/**
 * The name to show, in the active language: the translated name for an untouched default
 * category, otherwise the stored name. Read it when rendering or exporting, not into a constant.
 */
export function getCategoryDisplayName(category: NamedCategory): string {
  const key = getDefaultCategoryKey(category);
  return key ? copy.defaultCategories[key] : category.name;
}

/**
 * Whether saving `name` for `category` changes it. A default category is shown translated, so
 * committing the text the person saw (or the stored name) is not a rename and must not write
 * the translation over the English name in the database.
 */
export function isCategoryRename(category: NamedCategory, name: string): boolean {
  return name !== category.name && name !== getCategoryDisplayName(category);
}
