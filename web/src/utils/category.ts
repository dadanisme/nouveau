import type { Category, TransactionType } from '@/types/transaction';
import { getCategoryDisplayName } from '@/utils/category-name';

/**
 * Categories matching a search, ordered for the picker: the preferred type's categories
 * first, then the rest, each alphabetically.
 */
export function filterCategories(
  categories: Category[],
  query: string,
  preferredType: TransactionType = 'expense',
): Category[] {
  const needle = query.trim().toLowerCase();
  return categories
    .filter(
      (category) => !needle || getCategoryDisplayName(category).toLowerCase().includes(needle),
    )
    .sort((a, b) => {
      const rank = Number(a.type !== preferredType) - Number(b.type !== preferredType);
      if (rank !== 0) return rank;
      return (
        a.type.localeCompare(b.type) ||
        getCategoryDisplayName(a).localeCompare(getCategoryDisplayName(b))
      );
    });
}

/** Same limit as the name field of mobile's category form. */
export const CATEGORY_NAME_MAX_LENGTH = 50;

/** The name as it is stored, or null when it is empty (mobile's only validation rule). */
export function normalizeCategoryName(input: string): string | null {
  const name = input.trim().slice(0, CATEGORY_NAME_MAX_LENGTH);
  return name || null;
}

/** `categories.icon` holds "Library/name"; mobile only ever writes Ionicons. */
export function toIconValue(name: string | null): string | null {
  return name ? `Ionicons/${name}` : null;
}

export interface CategoryGroup {
  type: TransactionType;
  categories: Category[];
}

/** Expense first, then income, as on mobile's categories screen; each in the given order. */
export function groupCategoriesByType(categories: Category[]): CategoryGroup[] {
  return (['expense', 'income'] as const).map((type) => ({
    type,
    categories: categories.filter((category) => category.type === type),
  }));
}
