/** Base URL of the Cloudflare Worker API. In production the web app and the
 *  Worker share a domain, so cookies are first-party. Override for local dev. */
export const API_BASE: string =
  (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8787';

export const WS_BASE: string = API_BASE.replace(/^http/, 'ws');

export const LOGIN_URL = `${API_BASE}/auth/google/login`;
export const LOGOUT_URL = `${API_BASE}/auth/logout`;
