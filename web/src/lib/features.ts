/**
 * Sign in with Apple stays hidden until the Apple Services ID and the Supabase Apple provider
 * are set up. Vite inlines this at build time, so flipping it needs a redeploy.
 */
export const APPLE_SIGNIN_ENABLED = import.meta.env.VITE_APPLE_SIGNIN_ENABLED === 'true';
