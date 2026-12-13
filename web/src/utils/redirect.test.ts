import { describe, expect, it } from 'vitest';

import {
  loginRedirectFor,
  oauthRedirectUrl,
  parseRedirectTarget,
  sanitizeRedirect,
} from './redirect';

describe('sanitizeRedirect', () => {
  it('accepts same-origin relative paths, with query and hash', () => {
    expect(sanitizeRedirect('/')).toBe('/');
    expect(sanitizeRedirect('/categories')).toBe('/categories');
    expect(sanitizeRedirect('/invite?token=abc-123')).toBe('/invite?token=abc-123');
    expect(sanitizeRedirect('/a/b?x=1&y=2#frag')).toBe('/a/b?x=1&y=2#frag');
  });

  it('rejects absolute and protocol-relative URLs', () => {
    expect(sanitizeRedirect('https://evil.example/invite')).toBeUndefined();
    expect(sanitizeRedirect('http://evil.example')).toBeUndefined();
    expect(sanitizeRedirect('//evil.example')).toBeUndefined();
    expect(sanitizeRedirect('//evil.example/invite?token=x')).toBeUndefined();
    expect(sanitizeRedirect('javascript:alert(1)')).toBeUndefined();
    expect(sanitizeRedirect('data:text/html,hi')).toBeUndefined();
  });

  it('rejects backslash and control-character tricks', () => {
    expect(sanitizeRedirect('/\\evil.example')).toBeUndefined();
    expect(sanitizeRedirect('/\\/evil.example')).toBeUndefined();
    expect(sanitizeRedirect('/a\\b')).toBeUndefined();
    expect(sanitizeRedirect('/\t/evil.example')).toBeUndefined();
    expect(sanitizeRedirect('/\n/evil.example')).toBeUndefined();
    expect(sanitizeRedirect('/ok\u0000')).toBeUndefined();
  });

  it('rejects paths that do not start with a slash, and non-strings', () => {
    expect(sanitizeRedirect('invite')).toBeUndefined();
    expect(sanitizeRedirect('')).toBeUndefined();
    expect(sanitizeRedirect(' /invite')).toBeUndefined();
    expect(sanitizeRedirect(undefined)).toBeUndefined();
    expect(sanitizeRedirect(null)).toBeUndefined();
    expect(sanitizeRedirect(42)).toBeUndefined();
    expect(sanitizeRedirect(['/invite'])).toBeUndefined();
  });

  it('rejects oversized values and the auth pages themselves', () => {
    expect(sanitizeRedirect(`/${'a'.repeat(3000)}`)).toBeUndefined();
    expect(sanitizeRedirect('/login')).toBeUndefined();
    expect(sanitizeRedirect('/login?redirect=/invite')).toBeUndefined();
    expect(sanitizeRedirect('/signup')).toBeUndefined();
    expect(sanitizeRedirect('/login-help')).toBe('/login-help');
  });
});

describe('parseRedirectTarget', () => {
  it('splits path, search and hash for the router', () => {
    expect(parseRedirectTarget('/invite?token=abc')).toEqual({
      to: '/invite',
      search: { token: 'abc' },
      hash: undefined,
    });
    expect(parseRedirectTarget('/a?x=1&y=%2F#top')).toEqual({
      to: '/a',
      search: { x: '1', y: '/' },
      hash: 'top',
    });
    expect(parseRedirectTarget('/')).toEqual({ to: '/', search: {}, hash: undefined });
  });
});

describe('loginRedirectFor', () => {
  it('returns the return path for the invite link only', () => {
    expect(loginRedirectFor({ pathname: '/invite', href: '/invite?token=abc' })).toBe(
      '/invite?token=abc',
    );
    expect(loginRedirectFor({ pathname: '/categories', href: '/categories' })).toBeUndefined();
    expect(loginRedirectFor({ pathname: '/', href: '/' })).toBeUndefined();
    expect(loginRedirectFor({ pathname: '/profile', href: '/profile' })).toBeUndefined();
  });
});

describe('oauthRedirectUrl', () => {
  it('appends a safe return path to the origin', () => {
    expect(oauthRedirectUrl('https://app.test', '/invite?token=abc')).toBe(
      'https://app.test/invite?token=abc',
    );
    expect(oauthRedirectUrl('https://app.test/', '/invite?token=abc')).toBe(
      'https://app.test/invite?token=abc',
    );
  });

  it('is just the origin without a path, or with an unsafe one', () => {
    expect(oauthRedirectUrl('https://app.test')).toBe('https://app.test');
    expect(oauthRedirectUrl('https://app.test', '//evil.test')).toBe('https://app.test');
    expect(oauthRedirectUrl('https://app.test', 'https://evil.test')).toBe('https://app.test');
  });
});
