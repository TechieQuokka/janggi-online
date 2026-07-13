# Janggi Online

A Kakao-Janggi-style online Korean chess service. TypeScript monorepo: a shared
rules engine reused by the web client, a client-side AI, and an authoritative
Cloudflare Workers backend (Durable Objects + D1).

See [`docs/DESIGN.md`](docs/DESIGN.md) for the full architecture.

## Packages

| Package | What it is |
|---------|------------|
| `packages/engine` | Pure Janggi rules (moves, check/mate, bikjang, scoring). Zero deps, fully tested. |
| `packages/protocol` | Shared WebSocket message types + rating→grade mapping. |
| `packages/ai` | Alpha-beta search + evaluation, reusing the engine. |
| `packages/web` | React + Vite client. SVG board, local/AI/online play, chat. |
| `packages/server` | Cloudflare Worker: Google OAuth, WebSocket routing, `GameRoom` / `Lobby` Durable Objects, D1, ELO ranking. |

## Access model

The whole app is **members-only**: without a session the client shows only the
sign-in gate. Sign-in requires passing a Cloudflare **Turnstile** bot check,
then Google OAuth. Every API/WS route except `/api/me` and `/auth/*` rejects
anonymous requests — anonymous traffic never reaches D1 or the Durable
Objects, which protects the free-tier quota.

## Develop

```bash
npm install
npm test            # engine + AI unit tests and self-play

# Backend (http://localhost:8787)
cd packages/server
cp .dev.vars.example .dev.vars   # then fill in secrets (see below)
npm run db:init                  # create the local D1 schema
npx wrangler dev

# Frontend (http://localhost:5173) — separate terminal
npm run dev:web
```

The Vite dev server proxies `/api`, `/auth` and `/ws` to the Worker, mirroring
the single-domain production topology — no `VITE_API_URL` needed, cookies are
first-party, and Google OAuth works locally with the redirect URI
`http://localhost:5173/auth/google/callback`.

Turnstile in dev uses Cloudflare's official test keys by default (widget always
passes). For production set `VITE_TURNSTILE_SITE_KEY` at build time and the
`TURNSTILE_SECRET_KEY` Worker secret.

## Phases (all implemented)

0. **Engine** — rules + tests + random self-play stress test.
1. **Local game** — hot-seat two-player UI.
2. **AI** — alpha-beta in a Web Worker; difficulty = search depth.
3. **Online** — Workers + Durable Objects + D1 + Google OAuth + chat + ELO/grade ranked play.

## Deploy (Cloudflare)

```bash
cd packages/server
wrangler d1 create janggi-db            # put the id into wrangler.toml
wrangler d1 execute janggi-db --file=./src/db/schema.sql
wrangler secret put GOOGLE_CLIENT_ID
wrangler secret put GOOGLE_CLIENT_SECRET
wrangler secret put JWT_SECRET
wrangler secret put TURNSTILE_SECRET_KEY   # from the Cloudflare Turnstile dashboard
wrangler deploy
```

Build the web app (`npm run build --workspace @janggi/web`) and host `packages/web/dist`
on Cloudflare Pages. In production, serve the web app and the Worker on the same
domain so the session cookie is first-party.

Google OAuth: create an OAuth client, and register
`https://<your-domain>/auth/google/callback` as an authorized redirect URI.

## Verification status

- `engine`, `ai`: unit tests + 180-game random self-play (24 tests passing).
- `web`: type-checks and production-builds (all pages, AI worker bundled).
- `server`: type-checks, `wrangler deploy --dry-run` bundles cleanly, and boots under
  `wrangler dev` locally — `/api/me`, `/api/ranking`, `/auth/google/login`, CORS
  preflight, and the WS auth guard (401) all respond correctly.
- Full online play end-to-end additionally requires real Google OAuth credentials and a
  provisioned D1 instance.
