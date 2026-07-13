/** Base URL of the Cloudflare Worker API. Empty string = same origin: in
 *  production the web app and the Worker share a domain, and in dev the Vite
 *  proxy forwards /api, /auth and /ws to `wrangler dev`. Override with
 *  VITE_API_URL only for a split-domain setup. */
export const API_BASE: string = (import.meta.env.VITE_API_URL as string | undefined) ?? '';

export const WS_BASE: string = API_BASE
  ? API_BASE.replace(/^http/, 'ws')
  : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;

export const LOGIN_URL = `${API_BASE}/auth/google/login`;
export const LOGOUT_URL = `${API_BASE}/auth/logout`;

/** Cloudflare Turnstile site key. The default is the official "always passes"
 *  visible test widget — replace via VITE_TURNSTILE_SITE_KEY in production. */
export const TURNSTILE_SITE_KEY: string =
  (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) ?? '1x00000000000000000000AA';
