/**
 * Checks how default (seed) categories are named in the app language, and that a category save
 * refreshes the list before it resolves:
 * - every default category has a translation key, and an `en` locale name equal to the stored
 *   English name, so English users see no change;
 * - `id` has a different name for each (the guest seed stays English in the store, and shows in
 *   Indonesian), through i18n-js with the real locale files;
 * - only an untouched default is translated: a user-created category with a seed's name
 *   (`is_default` false or null) and a renamed default keep their stored name;
 * - `refreshCategories` resolves only after the categories queries have refetched, including one
 *   with no observer, so the category sheet (which closes on `onSuccess`) never beats the refetch.
 *
 * Run: bun scripts/check-category-name.ts (exits 1 on any failure).
 */
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { I18n } from 'i18n-js';

import { DEFAULT_CATEGORIES } from '../constants/default-categories';
import en from '../locales/en';
import id from '../locales/id';
import {
  DEFAULT_CATEGORY_NAMES,
  getCategoryDisplayName,
  getDefaultCategoryKey,
  withDisplayName,
} from '../utils/category-name';
import { refreshCategories } from '../utils/category-refresh';

let passes = 0;
let failures = 0;

function check(name: string, ok: boolean, detail = '') {
  if (ok) {
    passes += 1;
  } else {
    failures += 1;
    console.error(`FAIL ${name}${detail ? `: ${detail}` : ''}`);
  }
}

function eq(name: string, actual: unknown, expected: unknown) {
  check(name, actual === expected, `got ${String(actual)}, want ${String(expected)}`);
}

const i18n = new I18n({ en, id });
i18n.enableFallback = true;
const translateIn = (locale: 'en' | 'id') => (key: string) => i18n.t(key, { locale });

// --- Seed names ---------------------------------------------------------------------------------

const seedNames = [...new Set(DEFAULT_CATEGORIES.map((category) => category.name))];
eq('every distinct seed name is translatable', DEFAULT_CATEGORY_NAMES.length, seedNames.length);

for (const category of DEFAULT_CATEGORIES) {
  const seed = { name: category.name, is_default: true };
  check(`${category.type} ${category.name} has a key`, getDefaultCategoryKey(seed) !== null);
  eq(
    `en shows ${category.name} unchanged`,
    getCategoryDisplayName(seed, translateIn('en')),
    category.name,
  );
  const shown = getCategoryDisplayName(seed, translateIn('id'));
  check(`id shows ${category.name} as a non-empty string`, shown.length > 0);
  check(`id has no missing-translation marker for ${category.name}`, !shown.includes('[missing'));
}

const indonesian = (name: string) =>
  getCategoryDisplayName({ name, is_default: true }, translateIn('id'));
eq('id: Food & Drinks', indonesian('Food & Drinks'), 'Makanan & Minuman');
eq('id: Salary', indonesian('Salary'), 'Gaji');
eq('id: Other', indonesian('Other'), 'Lainnya');
check(
  'id translates the names that differ from English',
  seedNames.filter((name) => indonesian(name) !== name).length >= 12,
);

// --- Only untouched defaults are translated -----------------------------------------------------

const toId = translateIn('id');
eq(
  'a user category named like a seed (is_default false) keeps its name',
  getCategoryDisplayName({ name: 'Health', is_default: false }, toId),
  'Health',
);
eq(
  'a category with is_default null keeps its name',
  getCategoryDisplayName({ name: 'Health', is_default: null }, toId),
  'Health',
);
eq(
  'a renamed default keeps the name the person gave it',
  getCategoryDisplayName({ name: 'Doctor visits', is_default: true }, toId),
  'Doctor visits',
);
eq(
  'a name is matched exactly, not case-insensitively',
  getCategoryDisplayName({ name: 'health', is_default: true }, toId),
  'health',
);
eq(
  'a name like "constructor" is not a seed key',
  getCategoryDisplayName({ name: 'constructor', is_default: true }, toId),
  'constructor',
);

const stored = { id: 'c1', name: 'Gift', is_default: true as boolean | null };
const shownRow = withDisplayName(stored, toId);
eq('withDisplayName replaces only the name', shownRow.name, 'Hadiah');
eq('withDisplayName keeps the other fields', shownRow.id, 'c1');
eq('withDisplayName leaves the stored row untouched', stored.name, 'Gift');
check(
  'withDisplayName returns the same object when the name is unchanged',
  withDisplayName(stored, translateIn('en')) === stored,
);

// --- A category save resolves after the list has refetched --------------------------------------

async function checkRefresh() {
  const queryClient = new QueryClient();
  let serverName = 'Old';
  let fetchCount = 0;
  const queryFn = async () => {
    fetchCount += 1;
    await new Promise((resolve) => setTimeout(resolve, 30));
    return serverName;
  };

  // An observed list, as the screen behind the sheet.
  const observed = new QueryObserver(queryClient, { queryKey: ['categories', 'ws-1'], queryFn });
  const unsubscribe = observed.subscribe(() => {});
  await queryClient.fetchQuery({ queryKey: ['categories', 'ws-1'], queryFn });
  // A list nobody observes (frozen under the sheet), with data already cached.
  await queryClient.fetchQuery({ queryKey: ['categories', 'ws-2'], queryFn });
  const before = fetchCount;

  serverName = 'New';
  await refreshCategories(queryClient);
  eq(
    'the observed list shows the saved data once refresh resolves',
    observed.getCurrentResult().data,
    'New',
  );
  eq(
    'the unobserved list is refetched too',
    queryClient.getQueryData(['categories', 'ws-2']),
    'New',
  );
  eq('each categories query refetched once', fetchCount - before, 2);

  // An edit also marks the transactions that embed the category as stale.
  await queryClient.fetchQuery({ queryKey: ['transactions', 'ws-1'], queryFn: async () => 1 });
  await refreshCategories(queryClient, { transactions: true });
  eq(
    'an edit invalidates cached transactions',
    queryClient.getQueryState(['transactions', 'ws-1'])?.isInvalidated,
    true,
  );
  await queryClient.fetchQuery({ queryKey: ['transactions', 'ws-9'], queryFn: async () => 1 });
  await refreshCategories(queryClient);
  eq(
    'an add leaves transactions alone',
    queryClient.getQueryState(['transactions', 'ws-9'])?.isInvalidated,
    false,
  );

  unsubscribe();
  queryClient.clear();
}

await checkRefresh();

if (failures > 0) {
  console.error(`${failures} failed, ${passes} passed`);
  process.exit(1);
}
console.log(`ok: ${passes} checks passed`);
