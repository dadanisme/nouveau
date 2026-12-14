import { describe, expect, it } from 'vitest';

import {
  DEFAULT_POSTHOG_HOST,
  isAnalyticsEvent,
  resolveAnalyticsConfig,
  sanitizeOutgoingEvent,
  sanitizePath,
  sanitizeProps,
} from './analytics';

const UUID = '3f2b8c1e-9d4a-4e6b-8a57-1c2d3e4f5a6b';

describe('sanitizePath', () => {
  it('drops the query string and hash', () => {
    expect(sanitizePath(`/transactions?tx=${UUID}`)).toBe('/transactions');
    expect(sanitizePath('/profile#section')).toBe('/profile');
    expect(sanitizePath('/a?x=1#y')).toBe('/a');
  });

  it('strips origin and adds a leading slash', () => {
    expect(sanitizePath(`https://app.example.com/transactions?tx=${UUID}`)).toBe('/transactions');
    expect(sanitizePath('login')).toBe('/login');
    expect(sanitizePath('')).toBe('/');
  });

  it('replaces uuid segments', () => {
    expect(sanitizePath(`/categories/${UUID}/edit`)).toBe('/categories/:id/edit');
  });

  it('never keeps an invite token or a return path with one', () => {
    expect(sanitizePath('/invite?token=secret-token')).toBe('/invite');
    expect(sanitizePath('https://app.example.com/invite?token=secret-token')).toBe('/invite');
    expect(sanitizePath('/login?redirect=%2Finvite%3Ftoken%3Dsecret-token')).toBe('/login');
  });
});

describe('sanitizeProps', () => {
  it('keeps whitelisted, well-typed props', () => {
    expect(
      sanitizeProps({ row_count: 12, language: 'id', source: 'toolbar', success: true }),
    ).toEqual({
      row_count: 12,
      language: 'id',
      source: 'toolbar',
      success: true,
    });
  });

  it('drops unknown keys and free-form values', () => {
    expect(
      sanitizeProps({
        email: 'a@b.com',
        amount: 50000,
        description: 'lunch',
        language: 'fr',
        source: 'a@b.com',
        row_count: -1,
        success: 'yes',
      }),
    ).toEqual({});
    expect(sanitizeProps({ row_count: 1.5 })).toEqual({});
    expect(sanitizeProps({ row_count: Number.NaN })).toEqual({});
  });

  it('tolerates missing or non-object input', () => {
    expect(sanitizeProps(undefined)).toEqual({});
    expect(sanitizeProps(null)).toEqual({});
    expect(sanitizeProps('x')).toEqual({});
  });
});

describe('isAnalyticsEvent', () => {
  it('only accepts the allowed events', () => {
    expect(isAnalyticsEvent('export_excel')).toBe(true);
    expect(isAnalyticsEvent('$autocapture')).toBe(false);
    expect(isAnalyticsEvent('$identify')).toBe(false);
    expect(isAnalyticsEvent(undefined)).toBe(false);
  });
});

describe('resolveAnalyticsConfig', () => {
  it('is inactive without a key', () => {
    expect(resolveAnalyticsConfig({})).toBeNull();
    expect(resolveAnalyticsConfig({ VITE_POSTHOG_KEY: '' })).toBeNull();
    expect(resolveAnalyticsConfig({ VITE_POSTHOG_KEY: '   ' })).toBeNull();
  });

  it('defaults the host and trims', () => {
    expect(resolveAnalyticsConfig({ VITE_POSTHOG_KEY: ' phc_x ' })).toEqual({
      key: 'phc_x',
      host: DEFAULT_POSTHOG_HOST,
    });
  });

  it('accepts an https host override and rejects others', () => {
    expect(
      resolveAnalyticsConfig({
        VITE_POSTHOG_KEY: 'k',
        VITE_POSTHOG_HOST: 'https://eu.i.posthog.com/',
      }),
    ).toEqual({ key: 'k', host: 'https://eu.i.posthog.com' });
    expect(
      resolveAnalyticsConfig({ VITE_POSTHOG_KEY: 'k', VITE_POSTHOG_HOST: 'http://x.test' })?.host,
    ).toBe(DEFAULT_POSTHOG_HOST);
  });
});

describe('sanitizeOutgoingEvent', () => {
  it('drops events that are not allowed', () => {
    expect(sanitizeOutgoingEvent({ event: '$autocapture' })).toBeNull();
    expect(sanitizeOutgoingEvent({ event: '$identify' })).toBeNull();
    expect(sanitizeOutgoingEvent({ event: '$pageleave' })).toBeNull();
    expect(sanitizeOutgoingEvent({ event: 'custom' })).toBeNull();
  });

  it('strips query, referrers and person payloads from a pageview', () => {
    const result = sanitizeOutgoingEvent({
      event: '$pageview',
      properties: {
        $current_url: `https://app.example.com/transactions?tx=${UUID}#x`,
        $pathname: `/transactions?tx=${UUID}`,
        $referrer: 'https://mail.example.com/inbox/abc',
        $referring_domain: 'mail.example.com',
        $initial_current_url: `https://app.example.com/?tx=${UUID}`,
        $browser: 'Chrome',
      },
      $set: { email: 'a@b.com' },
      $set_once: { name: 'x' },
    });
    expect(result?.properties).toEqual({
      $current_url: 'https://app.example.com/transactions',
      $pathname: '/transactions',
      $browser: 'Chrome',
    });
    expect(result).not.toHaveProperty('$set');
    expect(result).not.toHaveProperty('$set_once');
  });

  it('strips an invite token from the pageview URL', () => {
    const result = sanitizeOutgoingEvent({
      event: '$pageview',
      properties: {
        $current_url: 'https://app.example.com/invite?token=secret-token',
        $pathname: '/invite?token=secret-token',
        $referrer: 'https://app.example.com/login?redirect=%2Finvite%3Ftoken%3Dsecret-token',
      },
    });
    expect(result?.properties).toEqual({
      $current_url: 'https://app.example.com/invite',
      $pathname: '/invite',
    });
    expect(JSON.stringify(result)).not.toContain('secret-token');
  });

  it('keeps allowed custom events', () => {
    const result = sanitizeOutgoingEvent({ event: 'export_excel', properties: { row_count: 3 } });
    expect(result?.properties).toEqual({ row_count: 3 });
  });
});
