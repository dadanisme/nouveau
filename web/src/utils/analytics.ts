// Pure helpers for the privacy-safe analytics layer (lib/analytics.ts). Nothing here
// touches the network or the DOM, so the PII rules are unit-testable.

export const ANALYTICS_EVENTS = [
  'export_excel',
  'transaction_created',
  'language_changed',
  'password_reset_requested',
  'verification_email_resent',
] as const;

export type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[number];

export const PAGEVIEW_EVENT = '$pageview';

/**
 * Closed set of properties an event may carry: numbers, booleans and short enums only.
 * Free-form strings (emails, ids, names, descriptions, amounts) cannot be typed in.
 */
export interface AnalyticsProps {
  row_count?: number;
  language?: 'id' | 'en';
  source?: 'toolbar' | 'quick_add' | 'form' | 'login' | 'signup' | 'profile';
  success?: boolean;
}

const MAX_COUNT = 1_000_000;

const PROP_VALIDATORS: Record<keyof AnalyticsProps, (value: unknown) => boolean> = {
  row_count: (v) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_COUNT,
  language: (v) => v === 'id' || v === 'en',
  source: (v) =>
    v === 'toolbar' ||
    v === 'quick_add' ||
    v === 'form' ||
    v === 'login' ||
    v === 'signup' ||
    v === 'profile',
  success: (v) => typeof v === 'boolean',
};

const isOwn = (obj: object, key: string) => Object.prototype.hasOwnProperty.call(obj, key);

export function isAnalyticsEvent(value: unknown): value is AnalyticsEvent {
  return typeof value === 'string' && (ANALYTICS_EVENTS as readonly string[]).includes(value);
}

/** Keeps only whitelisted keys whose value passes its validator; everything else is dropped. */
export function sanitizeProps(props: unknown): Record<string, number | boolean | string> {
  const out: Record<string, number | boolean | string> = {};
  if (typeof props !== 'object' || props === null) return out;
  for (const key of Object.keys(PROP_VALIDATORS) as (keyof AnalyticsProps)[]) {
    if (!isOwn(props, key)) continue;
    const value = (props as Record<string, unknown>)[key];
    if (PROP_VALIDATORS[key](value)) out[key] = value as number | boolean | string;
  }
  return out;
}

const UUID_SEGMENT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Reduces a path or URL to its pathname: query string and hash are dropped (e.g. `?tx=<id>`),
 * and any UUID segment is replaced with `:id`.
 */
export function sanitizePath(input: string): string {
  let path = input;
  const scheme = /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i.exec(path);
  if (scheme) path = path.slice(scheme[0].length);
  path = path.split('#')[0].split('?')[0];
  if (!path.startsWith('/')) path = `/${path}`;
  return path
    .split('/')
    .map((segment) => (UUID_SEGMENT.test(segment) ? ':id' : segment))
    .join('/');
}

export const DEFAULT_POSTHOG_HOST = 'https://us.i.posthog.com';

export interface AnalyticsConfig {
  key: string;
  host: string;
}

/** Returns null (analytics off) unless a non-empty key is configured. */
export function resolveAnalyticsConfig(env: {
  VITE_POSTHOG_KEY?: string;
  VITE_POSTHOG_HOST?: string;
}): AnalyticsConfig | null {
  const key = env.VITE_POSTHOG_KEY?.trim();
  if (!key) return null;
  const host = env.VITE_POSTHOG_HOST?.trim().replace(/\/+$/, '');
  return { key, host: host && /^https:\/\//i.test(host) ? host : DEFAULT_POSTHOG_HOST };
}

export interface OutgoingEvent {
  event: string;
  properties?: Record<string, unknown>;
  $set?: unknown;
  $set_once?: unknown;
  $unset?: unknown;
}

const URL_PROPERTIES = ['$current_url', '$pathname'] as const;

function isUrlLeak(key: string): boolean {
  return (
    key.startsWith('$initial_') ||
    key.startsWith('$referrer') ||
    key.startsWith('$referring_domain') ||
    key.startsWith('utm_') ||
    key === '$ip'
  );
}

/**
 * Last line of defence, used as the SDK `before_send` hook. Drops every event that is not
 * a pageview or an allowed custom event, strips person payloads, referrers and query strings
 * from URL properties, and re-filters custom props through the whitelist.
 */
export function sanitizeOutgoingEvent<T extends OutgoingEvent>(event: T): T | null {
  const isPageview = event.event === PAGEVIEW_EVENT;
  if (!isPageview && !isAnalyticsEvent(event.event)) return null;

  const properties: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(event.properties ?? {})) {
    if (isUrlLeak(key)) continue;
    properties[key] = value;
  }
  for (const key of URL_PROPERTIES) {
    const value = properties[key];
    if (typeof value !== 'string') continue;
    const path = sanitizePath(value);
    if (key === '$current_url') {
      const origin = /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i.exec(value)?.[0] ?? '';
      properties[key] = `${origin}${path}`;
    } else {
      properties[key] = path;
    }
  }

  const sanitized = { ...event, properties } as T;
  delete sanitized.$set;
  delete sanitized.$set_once;
  delete sanitized.$unset;
  return sanitized;
}
