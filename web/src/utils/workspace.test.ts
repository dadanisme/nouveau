import { describe, expect, it } from 'vitest';

import {
  DEFAULT_HOME_CURRENCY,
  getHomeCurrencyOptions,
  HOME_CURRENCIES,
  pickFallbackWorkspaceId,
  resolveActiveWorkspaceId,
} from '@/utils/workspace';

describe('resolveActiveWorkspaceId', () => {
  const ids = ['personal', 'shared'];

  it('prefers the stored id, then the profile id, then the first workspace', () => {
    expect(resolveActiveWorkspaceId(ids, 'shared', 'personal')).toBe('shared');
    expect(resolveActiveWorkspaceId(ids, null, 'shared')).toBe('shared');
    expect(resolveActiveWorkspaceId(ids, null, null)).toBe('personal');
  });

  it('skips ids the user is no longer a member of', () => {
    expect(resolveActiveWorkspaceId(ids, 'deleted', 'shared')).toBe('shared');
    expect(resolveActiveWorkspaceId(ids, 'deleted', 'also-deleted')).toBe('personal');
  });

  it('returns null when there are no workspaces', () => {
    expect(resolveActiveWorkspaceId([], 'stored', 'profile')).toBeNull();
  });
});

describe('getHomeCurrencyOptions', () => {
  it('lists the standard currencies with IDR as the default', () => {
    const values = getHomeCurrencyOptions().map((option) => option.value);
    expect(values).toEqual([...HOME_CURRENCIES]);
    expect(values).toContain(DEFAULT_HOME_CURRENCY);
    expect(DEFAULT_HOME_CURRENCY).toBe('IDR');
  });

  it('keeps an unusual current currency first', () => {
    const options = getHomeCurrencyOptions('CHF');
    expect(options[0].value).toBe('CHF');
    expect(options).toHaveLength(HOME_CURRENCIES.length + 1);
  });

  it('does not duplicate a standard current currency', () => {
    expect(getHomeCurrencyOptions('USD')).toHaveLength(HOME_CURRENCIES.length);
  });

  it('labels each option with its code', () => {
    for (const option of getHomeCurrencyOptions(null, 'id')) {
      expect(option.label.startsWith(option.value)).toBe(true);
    }
  });
});

describe('pickFallbackWorkspaceId', () => {
  const personal = { id: 'p', is_personal: true };
  const a = { id: 'a', is_personal: false };
  const b = { id: 'b', is_personal: false };

  it('prefers the personal workspace', () => {
    expect(pickFallbackWorkspaceId([a, personal, b], 'a')).toBe('p');
  });

  it('falls back to any other workspace, never the removed one', () => {
    expect(pickFallbackWorkspaceId([a, b], 'a')).toBe('b');
  });

  it('returns null when nothing is left', () => {
    expect(pickFallbackWorkspaceId([a], 'a')).toBeNull();
    expect(pickFallbackWorkspaceId([], 'a')).toBeNull();
  });
});
