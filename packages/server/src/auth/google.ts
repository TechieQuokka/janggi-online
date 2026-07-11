import type { Env } from '../env.js';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

function redirectUri(env: Env): string {
  return `${env.APP_URL.replace(/\/$/, '')}/auth/google/callback`;
}

/** Builds the Google consent URL. `state` is an anti-CSRF token echoed back. */
export function googleAuthUrl(env: Env, state: string): string {
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(env),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    access_type: 'online',
    prompt: 'select_account',
  });
  return `${AUTH_URL}?${params.toString()}`;
}

export interface GoogleProfile {
  sub: string;
  email: string | null;
  name: string | null;
  picture: string | null;
}

/** Exchanges an auth code for tokens and decodes the id_token profile. The token
 *  comes straight from Google over TLS; we decode (not re-verify) its payload. */
export async function exchangeCode(env: Env, code: string): Promise<GoogleProfile> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri(env),
      grant_type: 'authorization_code',
    }),
  });
  if (!res.ok) throw new Error(`Google token exchange failed: ${res.status}`);
  const data = (await res.json()) as { id_token?: string };
  if (!data.id_token) throw new Error('No id_token in Google response');
  const payloadPart = data.id_token.split('.')[1];
  if (!payloadPart) throw new Error('Malformed id_token');
  const json = atob(payloadPart.replace(/-/g, '+').replace(/_/g, '/'));
  const claims = JSON.parse(json) as {
    sub: string;
    email?: string;
    name?: string;
    picture?: string;
  };
  return {
    sub: claims.sub,
    email: claims.email ?? null,
    name: claims.name ?? null,
    picture: claims.picture ?? null,
  };
}
