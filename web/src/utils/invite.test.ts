import { describe, expect, it } from 'vitest';

import {
  buildInviteLink,
  extractInviteToken,
  isPlausibleEmail,
  normalizeInviteEmail,
  readInviteToken,
} from './invite';

describe('buildInviteLink', () => {
  it('points at /invite with the token', () => {
    expect(buildInviteLink('https://app.nouveau.my.id', 'abc-123')).toBe(
      'https://app.nouveau.my.id/invite?token=abc-123',
    );
  });

  it('drops a trailing slash on the origin and encodes the token', () => {
    expect(buildInviteLink('http://localhost:5173/', 'a+b/c=')).toBe(
      'http://localhost:5173/invite?token=a%2Bb%2Fc%3D',
    );
  });

  it('round-trips through extractInviteToken', () => {
    const token = 'a+b/c=d_e-f';
    expect(extractInviteToken(buildInviteLink('https://x.test', token))).toBe(token);
  });
});

describe('readInviteToken', () => {
  it('returns a trimmed token', () => {
    expect(readInviteToken('abc')).toBe('abc');
    expect(readInviteToken('  abc  ')).toBe('abc');
  });

  it('stringifies a token the router parsed as a number', () => {
    expect(readInviteToken(12345)).toBe('12345');
  });

  it('rejects blank, spaced, oversized and non-string values', () => {
    expect(readInviteToken(undefined)).toBeUndefined();
    expect(readInviteToken(null)).toBeUndefined();
    expect(readInviteToken('')).toBeUndefined();
    expect(readInviteToken('   ')).toBeUndefined();
    expect(readInviteToken('a b')).toBeUndefined();
    expect(readInviteToken('x'.repeat(513))).toBeUndefined();
    expect(readInviteToken(['a'])).toBeUndefined();
    expect(readInviteToken({ token: 'a' })).toBeUndefined();
  });
});

describe('extractInviteToken', () => {
  it('takes a bare token or the token of a pasted link', () => {
    expect(extractInviteToken(' abc ')).toBe('abc');
    expect(extractInviteToken('https://app.nouveau.my.id/invite?token=abc')).toBe('abc');
    expect(extractInviteToken('http://localhost:5173/invite?x=1&token=abc')).toBe('abc');
  });

  it('gives nothing for a link without a token or garbage', () => {
    expect(extractInviteToken('https://app.nouveau.my.id/invite')).toBeUndefined();
    expect(extractInviteToken('https://')).toBeUndefined();
    expect(extractInviteToken('')).toBeUndefined();
  });
});

describe('invite emails', () => {
  it('lowercases and trims', () => {
    expect(normalizeInviteEmail('  Foo@Example.COM ')).toBe('foo@example.com');
  });

  it('checks the rough shape only', () => {
    expect(isPlausibleEmail('a@b.co')).toBe(true);
    expect(isPlausibleEmail(' a@b.co ')).toBe(true);
    expect(isPlausibleEmail('a@b')).toBe(false);
    expect(isPlausibleEmail('a b@c.d')).toBe(false);
    expect(isPlausibleEmail('@b.co')).toBe(false);
    expect(isPlausibleEmail('')).toBe(false);
  });
});
