import { k } from '@/locales/keys';

/**
 * The default categories (`constants/default-categories.ts`) are stored in English, as the server's
 * sign-up trigger writes them and as guest upload matches them (by name and type). The app shows
 * them in the app language instead, at display time: the stored name never changes, so language
 * switches, guest upload and sync all keep working. Only an untouched default is translated
 * (`is_default` and a stored name that is still the English one): a category the person created
 * or renamed keeps exactly the name they gave it.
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
} as const satisfies Record<string, keyof typeof k.defaultCategories>;

type NamedCategory = { name: string; is_default?: boolean | null };

/** The `k.defaultCategories` key for an untouched default category, otherwise null. */
export function getDefaultCategoryKey(
  category: NamedCategory,
): keyof typeof k.defaultCategories | null {
  if (!category.is_default) return null;
  return Object.hasOwn(DEFAULT_CATEGORY_KEYS, category.name)
    ? DEFAULT_CATEGORY_KEYS[category.name as keyof typeof DEFAULT_CATEGORY_KEYS]
    : null;
}

/** The English names of the default categories that have a translation. */
export const DEFAULT_CATEGORY_NAMES: readonly string[] = Object.keys(DEFAULT_CATEGORY_KEYS);

/**
 * The name to show: the translated name for an untouched default category, otherwise the stored
 * name. `translate` takes a full key (`t` from `useLanguage()`, or `i18n.t` in a util).
 */
export function getCategoryDisplayName(
  category: NamedCategory,
  translate: (key: string) => string,
): string {
  const key = getDefaultCategoryKey(category);
  return key ? translate(k.defaultCategories[key]) : category.name;
}

/** `category` with its `name` replaced by {@link getCategoryDisplayName}; the same object if equal. */
export function withDisplayName<T extends NamedCategory>(
  category: T,
  translate: (key: string) => string,
): T {
  const name = getCategoryDisplayName(category, translate);
  return name === category.name ? category : { ...category, name };
}
