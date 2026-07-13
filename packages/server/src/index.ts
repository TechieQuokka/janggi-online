import { gradeOf } from '@janggi/protocol';
import { exchangeCode, googleAuthUrl } from './auth/google.js';
import { verifyTurnstile } from './auth/turnstile.js';
import {
  clearCookie,
  readCookie,
  sessionCookie,
  signSession,
  verifySession,
} from './auth/session.js';
import { createUser, getRating, getUserByGoogleSub, getUserById, leaderboard } from './db/queries.js';
import type { Env, Identity } from './env.js';

export { GameRoom } from './do/GameRoom.js';
export { Lobby } from './do/Lobby.js';

function cors(env: Env): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': env.APP_URL,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

function json(data: unknown, env: Env, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...cors(env) },
  });
}

async function identity(request: Request, env: Env): Promise<Identity | null> {
  const token = readCookie(request);
  if (!token) return null;
  const claims = await verifySession(token, env.JWT_SECRET);
  if (!claims) return null;
  return { userId: claims.sub, nickname: claims.nick, rating: claims.rating };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: cors(env) });
    }

    // ---- Google OAuth ----
    // Sign-in is the only door into the service, and it is bot-gated: the
    // client must present a fresh Turnstile token before we start OAuth.
    if (path === '/auth/google/login') {
      const tsToken = url.searchParams.get('cf_turnstile');
      const ip = request.headers.get('CF-Connecting-IP');
      if (!tsToken || !(await verifyTurnstile(env, tsToken, ip))) {
        return new Response(null, {
          status: 302,
          headers: { Location: `${env.APP_URL.replace(/\/$/, '')}/?auth=bot_check_failed` },
        });
      }
      const state = crypto.randomUUID();
      return new Response(null, {
        status: 302,
        headers: {
          Location: googleAuthUrl(env, state),
          'Set-Cookie': `oauth_state=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
        },
      });
    }

    if (path === '/auth/google/callback') {
      const code = url.searchParams.get('code');
      const state = url.searchParams.get('state');
      const cookieState = (request.headers.get('Cookie') ?? '')
        .split(';')
        .map((s) => s.trim())
        .find((s) => s.startsWith('oauth_state='))
        ?.slice('oauth_state='.length);
      if (!code || !state || state !== cookieState) {
        return new Response('invalid oauth state', { status: 400 });
      }
      const profile = await exchangeCode(env, code);
      let user = await getUserByGoogleSub(env.DB, profile.sub);
      if (!user) {
        const nickname = (profile.name ?? profile.email ?? 'Player') + '#' + profile.sub.slice(-4);
        user = await createUser(env.DB, profile.sub, profile.email, nickname, profile.picture);
      }
      const rating = await getRating(env.DB, user.id);
      const token = await signSession({ sub: user.id, nick: user.nickname, rating }, env.JWT_SECRET);
      return new Response(null, {
        status: 302,
        headers: { Location: env.APP_URL, 'Set-Cookie': sessionCookie(token) },
      });
    }

    if (path === '/auth/logout') {
      return new Response(null, {
        status: 302,
        headers: { Location: env.APP_URL, 'Set-Cookie': clearCookie() },
      });
    }

    // ---- API ----
    if (path === '/api/me') {
      const id = await identity(request, env);
      if (!id) return json({ user: null }, env);
      const user = await getUserById(env.DB, id.userId);
      const rating = await getRating(env.DB, id.userId);
      return json(
        {
          user: user
            ? { id: user.id, nickname: user.nickname, avatar: user.avatar_url, rating, grade: gradeOf(rating) }
            : null,
        },
        env,
      );
    }

    // Members only, like everything except /api/me and the auth routes: the
    // free tier is protected by never serving anonymous traffic.
    if (path === '/api/ranking') {
      const id = await identity(request, env);
      if (!id) return json({ error: 'unauthorized' }, env, 401);
      const rows = await leaderboard(env.DB);
      return json({ ranking: rows }, env);
    }

    // ---- WebSocket routes (authenticated via session cookie) ----
    if (path === '/ws/lobby' || path.startsWith('/ws/game/')) {
      const id = await identity(request, env);
      if (!id) return new Response('unauthorized', { status: 401 });

      const headers = new Headers(request.headers);
      headers.set('X-User-Id', id.userId);
      headers.set('X-Nickname', id.nickname);
      headers.set('X-Rating', String(id.rating));
      const fwd = new Request(request.url, { method: request.method, headers, body: request.body });

      if (path === '/ws/lobby') {
        const stub = env.LOBBY.get(env.LOBBY.idFromName('global'));
        return stub.fetch(fwd);
      }
      const gameId = path.slice('/ws/game/'.length);
      const stub = env.GAME_ROOM.get(env.GAME_ROOM.idFromName(gameId));
      return stub.fetch(fwd);
    }

    // Anything else is a client-side route or a static file: hand it to the
    // assets binding (single-page-application fallback serves index.html).
    return env.ASSETS.fetch(request);
  },
};
