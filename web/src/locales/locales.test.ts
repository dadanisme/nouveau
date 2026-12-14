import { afterEach, describe, expect, it, vi } from 'vitest';

import { LANGUAGE_STORAGE_KEY } from '@/lib/language-storage';
import { copy, getLanguage, getLocaleTag, setLanguage, subscribeLanguage } from '@/locales';
import { interpolate } from '@/utils/string';

import { en } from './en';
import { id } from './id';

type Tree = { [key: string]: string | Tree };

/** Dot paths of every string in the tree, e.g. `transactions.columns.date`. */
function leaves(tree: Tree, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') out[path] = value;
    else Object.assign(out, leaves(value, path));
  }
  return out;
}

const placeholders = (text: string) => [...text.matchAll(/%\{\w+\}/g)].map((m) => m[0]).sort();

const enLeaves = leaves(en as unknown as Tree);
const idLeaves = leaves(id as unknown as Tree);

describe('Indonesian copy', () => {
  it('has exactly the keys of the English copy', () => {
    expect(Object.keys(idLeaves).sort()).toEqual(Object.keys(enLeaves).sort());
    expect(Object.keys(enLeaves).length).toBeGreaterThan(250);
  });

  it('has no empty strings', () => {
    for (const [path, text] of Object.entries(idLeaves)) expect(text.trim(), path).not.toBe('');
  });

  it('keeps the same %{...} placeholders as English in every string', () => {
    for (const path of Object.keys(enLeaves)) {
      expect(placeholders(idLeaves[path]), path).toEqual(placeholders(enLeaves[path]));
    }
  });

  it('uses no other placeholder syntax', () => {
    for (const [path, text] of [...Object.entries(enLeaves), ...Object.entries(idLeaves)]) {
      expect(text.replace(/%\{\w+\}/g, ''), path).not.toMatch(/[{}]/);
    }
  });

  it('actually translates (not a copy of English) apart from brand and shared words', () => {
    const same = Object.keys(enLeaves).filter((path) => enLeaves[path] === idLeaves[path]);
    // Brand names and words identical in both languages, e.g. "Nouveau" and "Email".
    // Two default category names ("Freelance", "Transfer") are the same word in both.
    expect(same.length).toBeLessThan(18);
    expect(idLeaves['common.appName']).toBe('Nouveau');
  });

  it('uses the mobile app terms for shared words', () => {
    expect(id.transactions.income).toBe('Pemasukan');
    expect(id.transactions.expense).toBe('Pengeluaran');
    expect(id.nav.categories).toBe('Kategori');
    expect(id.login.signIn).toBe('Masuk');
    expect(id.login.signUp).toBe('Daftar');
    expect(id.nav.transactions).toBe('Transaksi');
  });
});

describe('active language', () => {
  afterEach(() => setLanguage('id', { persist: false }));

  it('starts in Indonesian', () => {
    expect(getLanguage()).toBe('id');
    expect(copy.nav.transactions).toBe('Transaksi');
    expect(getLocaleTag()).toBe('id-ID');
  });

  it('rewrites the same copy object in place, so held references stay current', () => {
    const held = copy.transactions;
    setLanguage('en', { persist: false });
    expect(getLanguage()).toBe('en');
    expect(copy.transactions).toBe(held);
    expect(held.income).toBe('Income');
    expect(copy.profile.language).toBe('Language');
    expect(getLocaleTag()).toBe('en-US');
    setLanguage('id', { persist: false });
    expect(held.income).toBe('Pemasukan');
    expect(copy.panel.fields.homeAmount).toBe(id.panel.fields.homeAmount);
  });

  it('matches each dictionary exactly after a switch', () => {
    setLanguage('en', { persist: false });
    expect(leaves(copy as unknown as Tree)).toEqual(enLeaves);
    setLanguage('id', { persist: false });
    expect(leaves(copy as unknown as Tree)).toEqual(idLeaves);
  });

  it('notifies subscribers only when the language really changes', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeLanguage(listener);
    setLanguage('id', { persist: false });
    expect(listener).not.toHaveBeenCalled();
    setLanguage('en', { persist: false });
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    setLanguage('id', { persist: false });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('writes the choice to storage unless told not to', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    });
    try {
      setLanguage('en');
      expect(data.get(LANGUAGE_STORAGE_KEY)).toBe('en');
      setLanguage('id', { persist: false });
      expect(data.get(LANGUAGE_STORAGE_KEY)).toBe('en');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('interpolates the active language copy', () => {
    expect(interpolate(copy.transactions.exportExcelSuccess, { count: 3 })).toBe(
      '3 transaksi diekspor',
    );
    expect(interpolate(copy.forgotPassword.resendIn, { seconds: 42 })).toBe(
      'Kirim lagi dalam 42 dtk',
    );
    setLanguage('en', { persist: false });
    expect(interpolate(copy.transactions.exportExcelSuccess, { count: 3 })).toBe(
      'Exported 3 transactions',
    );
    expect(interpolate(copy.forgotPassword.resendIn, { seconds: 42 })).toBe('Send again in 42s');
  });
});
