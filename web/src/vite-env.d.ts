/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_KEY: string;
  /** Set to 'true' to show Sign in with Apple once the Apple provider is configured. */
  readonly VITE_APPLE_SIGNIN_ENABLED?: string;
  /** PostHog project key; analytics stay off when unset. */
  readonly VITE_POSTHOG_KEY?: string;
  /** PostHog ingestion host; defaults to https://us.i.posthog.com. */
  readonly VITE_POSTHOG_HOST?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
