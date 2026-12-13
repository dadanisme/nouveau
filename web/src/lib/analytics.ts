import type { AnalyticsEvent, AnalyticsProps } from '@/utils/analytics';
import {
  PAGEVIEW_EVENT,
  resolveAnalyticsConfig,
  sanitizeOutgoingEvent,
  sanitizePath,
  sanitizeProps,
} from '@/utils/analytics';

export type { AnalyticsEvent, AnalyticsProps };

// The slim, no-external build ships no autocapture, session replay, surveys or CDN script
// loading, so none of that code can run even if the project settings enable it.
type PostHogModule = typeof import('posthog-js/dist/module.slim.no-external');
type PostHogClient = PostHogModule['default'];

let client: Promise<PostHogClient | null> | null = null;

/**
 * Starts cookieless PostHog analytics when VITE_POSTHOG_KEY is set. With no key nothing is
 * imported, so no PostHog code is downloaded. Safe to call more than once; never throws.
 */
export function initAnalytics(): void {
  if (client) return;
  const config = resolveAnalyticsConfig(import.meta.env);
  if (!config) return;

  client = import('posthog-js/dist/module.slim.no-external')
    .then(({ default: posthog }) => {
      posthog.init(config.key, {
        api_host: config.host,
        // No cookies, localStorage or sessionStorage; identity is a server-side daily hash.
        cookieless_mode: 'always',
        persistence: 'memory',
        // Never identify anyone; no person profiles.
        person_profiles: 'never',
        // Pageviews are sent by hand (see trackPageview) so URLs stay free of query strings.
        capture_pageview: false,
        capture_pageleave: false,
        autocapture: false,
        capture_heatmaps: false,
        capture_dead_clicks: false,
        capture_performance: false,
        rageclick: false,
        disable_session_recording: true,
        disable_surveys: true,
        advanced_disable_flags: true,
        disable_external_dependency_loading: true,
        before_send: sanitizeOutgoingEvent,
      });
      return posthog;
    })
    .catch(() => null);
}

function send(event: string, properties: Record<string, unknown>): void {
  if (!client) return;
  void client.then((posthog) => posthog?.capture(event, properties)).catch(() => undefined);
}

/** Sends a `$pageview` carrying the pathname only (no query string, no hash). */
export function trackPageview(pathname: string): void {
  const path = sanitizePath(pathname);
  send(PAGEVIEW_EVENT, { $current_url: `${window.location.origin}${path}`, $pathname: path });
}

/** Sends an allowed custom event. Props outside the whitelist are dropped. */
export function track(event: AnalyticsEvent, props?: AnalyticsProps): void {
  send(event, sanitizeProps(props));
}
