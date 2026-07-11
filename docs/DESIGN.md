# Janggi Online — Design Document

> Status: **Design / pre-implementation**
> Target: A Kakao-Janggi-style online service (play, AI, chat, Google login, grades & ranked).
> Deployment target: **Cloudflare (Wrangler)**.

---

## 1. Vision & Scope

Build an online **Janggi (Korean chess)** service modeled after Kakao Janggi:

- Real-time online matches with a game **clock**.
- **Free chat** (in-room and lobby).
- **Google sign-in** (OAuth2).
- **Grade (geup/dan)** display backed by a numeric **rating**.
- **Ranked** matchmaking that updates rating and records history.
- **AI opponent** for solo play (client-side).
- **Desktop-first** UI that also works on mobile phones (responsive).

### Non-goals (for now)
- Native mobile apps (web only, responsive).
- Tournaments, teams, paid features.
- Advanced anti-cheat beyond authoritative server-side validation.

---

## 2. Core Architecture Principle

**One rules engine, shared by three consumers.** The Janggi rules live in a single
dependency-free package (`packages/engine`) and are reused by:

1. **Server (authoritative)** — validates every move (anti-cheat).
2. **AI** — generates and searches legal moves.
3. **Web client** — legal-move highlighting and optimistic rendering.

If this is violated, we get "legal on the client, rejected by the server" bugs. The
engine is the single source of truth for what is a legal move and when a game ends.

---

## 3. Monorepo Layout

```
packages/
  engine/     Pure Janggi rules. Zero dependencies. Fully unit-tested.
  protocol/   Shared WebSocket message types & constants (server + web).
  ai/         Alpha-beta search + evaluation. Reuses engine.
  server/     Cloudflare Worker: routing, auth, Durable Objects, D1 access.
  web/        React + TypeScript + Vite client (SVG board).
```

Rationale for `protocol` as its own package: if the client and server define WS
message shapes independently they drift. Shared types make mismatches a compile error.

---

## 4. Roadmap (phased)

Each phase produces something that runs on its own.

| Phase | Deliverable | Notes |
|-------|-------------|-------|
| **0. Engine** | Tested rules package | Hardest & most important. No UI/network. |
| **1. Local game** | Playable hot-seat UI | Validates the engine visually. |
| **2. AI** | Solo vs computer | Client-side, Web Worker. A complete game with no server. |
| **3. Online** | Real service | Split into 3a–3d below. |

Phase 3 sub-steps:
- **3a. Auth & accounts** — Google OAuth, user DB, profile.
- **3b. Real-time play** — rooms, move sync, clock, reconnection.
- **3c. Chat** — in-room + lobby chat.
- **3d. Ranked & grades** — rating updates, matchmaking, history, grade display.

Engine is first because online **and** AI both depend on legal-move generation and
end-of-game detection. Network complexity is added last, on top of verified rules.

---

## 5. Rules Engine (`packages/engine`)

### Board & pieces
- Board: **9 files × 10 ranks**. Palace (gungseong) is a 3×3 area with diagonal lines per side.
- Sides: **Han (漢, red)** and **Cho (楚, green)**.
- Pieces: General (將/漢/楚), Guard ×2, Horse ×2, Elephant ×2, Chariot ×2,
  Cannon ×2, Soldier ×5.

### Move-generation difficulty (implementation risk)
- Easy: Chariot (orthogonal lines), Soldier.
- Medium: General/Guard (palace + diagonals), Horse (leg-block).
- **Hard: Cannon** (requires exactly one screen to jump; cannot jump over or capture
  another cannon) and **Elephant** (long path, blocked by intervening pieces).

### Special rules to implement
- Check / respond-to-check / **checkmate**.
- **Cho (楚) moves first**; **Han (漢)** gets a 1.5-point handicap (deom) as compensation.
- **Bikjang (facing generals)** — when the generals face on an open file, the side to move may break
  it or **pass**, and passing draws the game. Merely facing is a legal, continuable position.
- **Pass move** is legal.
- Repetition handling.
- **Point counting** for draws: Chariot 13, Cannon 7, Horse 5, Elephant 3,
  Guard 3, Soldier 2, General 0; Han gets the +1.5 deom (because Cho moves first).
- **Opening setup** — each side may choose Horse/Elephant arrangement (sangma-sangma / masang-masang, etc.).

### Design decisions
- Store **moves list**, derive board by replay. Single source of truth; free game record (gibo).
- Pure functions, exhaustive unit tests per piece and per special rule.

---

## 6. Backend (Cloudflare Workers)

Wrangler ⇒ Cloudflare Workers: **request-scoped V8 isolates**, not a long-lived Node
process. Stateful real-time play is solved with **Durable Objects (DO)**.

```
[Browser React]
    │  HTTPS / WSS
    ▼
┌──────────────────────────────────────────────┐
│ Worker (stateless router)                     │
│  /auth/google/*  → Google OAuth               │
│  /api/*          → profile, ranking, history  │
│  /matchmake      → Matchmaker DO              │
│  /ws/game/:id    → GameRoom DO (WS upgrade)   │
└──────┬──────────────┬───────────────┬─────────┘
       ▼              ▼               ▼
 [Matchmaker DO]  [GameRoom DO]   [Lobby DO]
  ranked/casual    board·clock·     lobby chat
  rating queue     validate·sync
       │              │  (on end: write record / update rating)
       ▼              ▼
   ┌──────────────────────────────────────┐
   │ D1 (SQLite)  users / ratings / games  │
   │ KV           sessions / cache (opt.)  │
   └──────────────────────────────────────┘
```

### Component responsibilities

**Worker (stateless):** entry point for all requests; checks auth; delegates real-time
work to the right DO. Holds no state.

**GameRoom DO — the heart of a match:**
- Holds authoritative board, both player WebSockets, and the clock.
- On `move`: **validate with engine** → apply + broadcast, or reject + rollback.
- Single-threaded ⇒ no move race conditions.
- Uses the **WebSocket Hibernation API** so idle games cost nothing.
- Uses **Alarms** for clock timeouts and disconnect-forfeit grace periods.
- Also relays chat messages on the same socket.
- On game end: writes the record to D1 and triggers rating update (ranked).

Persisted DO state (survives eviction):
```
gameId, mode, timeControl, setup
players: { han:{userId,connected}, cho:{userId,connected} }
turn: 'han' | 'cho'
moves: Move[]                 // board rebuilt by replay through engine
clocks: { han:ms, cho:ms }, turnStartedAt
status: waiting | playing | ended
```

**GameRoom state machine:**
```
 waiting --(both joined & ready)--> playing --(mate/resign/timeout/bikjang)--> ended
   ^                                   |
   |          (reconnect within grace) | (a side disconnects)
   +-----------------------------------+  playing kept, disconnect flag + grace Alarm
```

**Clock & timeout:** on each move, deduct the mover's time, set `turnStartedAt = now`,
and schedule an Alarm at the next player's remaining time. Alarm firing without a move
⇒ loss on time. Byo-yomi modeled as N-second periods after main time.

**Reconnection:** browser drop keeps game state in DO storage; the opponent's clock
keeps running server-side. On reconnect, the DO pushes a full `state` snapshot to resync.
Exceeding the grace period ⇒ forfeit by disconnect (Alarm).

**Matchmaker DO:** holds queues keyed by `mode:timeControl`. On join, find a rating-near
opponent; otherwise enqueue and widen the rating window over time (e.g. ±50, +50 every
10s). On a pair, create a GameRoom DO and notify both. Single DO is fine for MVP; shard
by time control later.

**Lobby DO:** online users, room list, lobby-wide chat.

### AI placement
Workers have CPU-time limits, so deep alpha-beta on the server is costly. **AI runs
client-side by default** (browser Web Worker) for solo play — zero server/DO cost and it
cleanly decouples the AI phase from online infra. Only run bounded-depth AI in a DO if a
server-authoritative computer opponent is ever required.

---

## 7. Database (D1 / SQLite)

Only **data that must outlive a match** lives here. In-progress games live in the DO.
Chat logs are ephemeral (not stored in D1 for MVP).

```sql
-- Users
CREATE TABLE users (
  id           TEXT PRIMARY KEY,        -- uuid
  google_sub   TEXT UNIQUE NOT NULL,    -- Google's stable id (not email)
  email        TEXT,
  nickname     TEXT UNIQUE NOT NULL,
  avatar_url   TEXT,
  status       TEXT NOT NULL DEFAULT 'active',  -- active | banned
  created_at   INTEGER NOT NULL,
  last_seen_at INTEGER
);

-- Ratings (per mode → only 'ranked' feeds the grade)
CREATE TABLE ratings (
  user_id    TEXT NOT NULL REFERENCES users(id),
  mode       TEXT NOT NULL DEFAULT 'ranked',
  rating     INTEGER NOT NULL DEFAULT 1500,
  wins       INTEGER NOT NULL DEFAULT 0,
  losses     INTEGER NOT NULL DEFAULT 0,
  draws      INTEGER NOT NULL DEFAULT 0,
  games      INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, mode)
);

-- Game history (includes move record)
CREATE TABLE games (
  id            TEXT PRIMARY KEY,
  mode          TEXT NOT NULL,          -- ranked | casual | ai
  han_id        TEXT REFERENCES users(id),   -- Han (red)
  cho_id        TEXT REFERENCES users(id),   -- Cho (green); NULL if AI
  setup         TEXT NOT NULL,          -- Horse/Elephant arrangement
  moves         TEXT NOT NULL,          -- move record (JSON)
  result        TEXT NOT NULL,          -- han_win | cho_win | draw | aborted
  result_reason TEXT,                   -- checkmate|resign|timeout|bikjang|score|disconnect
  time_control  TEXT NOT NULL,          -- e.g. "10+30"
  han_before INTEGER, han_after INTEGER,
  cho_before INTEGER, cho_after INTEGER,
  started_at    INTEGER NOT NULL,
  ended_at      INTEGER
);
CREATE INDEX idx_games_han ON games(han_id, started_at);
CREATE INDEX idx_games_cho ON games(cho_id, started_at);
CREATE INDEX idx_ratings_lb ON ratings(mode, rating DESC);  -- leaderboard
```

Key decisions:
- Identify users by **`google_sub`** (email can change); login = upsert by sub.
- `ratings` split out with `mode` → supports ranked/casual/blitz separately; grade uses `ranked`.
- In-progress games are **never** in D1 — only the DO. One row is written to `games` on end.
- Sessions: pure **JWT (HttpOnly cookie)** ⇒ no session table. Add a KV blocklist only if
  instant logout/ban is needed.

---

## 8. Authentication (Google OAuth on Workers)

No passport-style middleware on Workers; implement OAuth directly:

1. `/auth/google/login` → redirect to Google consent.
2. Google → `/auth/google/callback?code=...`.
3. Worker exchanges the code, verifies `id_token`, **upserts the user in D1**, issues a
   signed **session JWT** as an HttpOnly cookie.
4. WebSocket connections authenticate via that cookie; the DO verifies identity.

Guests may play **AI / local**; **ranked & chat** require login.

---

## 9. Rating & Grade

- **ELO** to start (simple, standard); swappable for Glicko-2 later.
- Grade (geup/dan) is a **display mapping** of the numeric rating, held as a code constant
  table (frequently tuned), not in the DB. Kakao-style dan/gup labels, e.g.:

```
   ~1000   18–13 geup      1400–1500  5–3 geup
1000–1200  12–9 geup       1500–1700  2–1 geup
1200–1400   8–6 geup       1700–1900  1–3 dan     1900+  4–9 dan
```

- On ranked game end, update both players' rating **atomically** and write `*_before` /
  `*_after` to the `games` row.

---

## 10. WebSocket Protocol (`packages/protocol`)

```
Client → Server:  join · move{from,to} · pass · resign · offerDraw · chat{text} · resync
Server → Client:  state{board,clocks,turn} · moveApplied · clock · chat
                  · gameOver{result,reason,ratingDelta} · error
                  · oppDisconnected / oppReconnected
```

The server is authoritative: it confirms progress via `state` / `moveApplied`. The client
renders optimistically and corrects on the server's confirmation.

---

## 11. Frontend (`packages/web`)

**Stack:** React + TypeScript + Vite · React Router · **Zustand** (state) · **Tailwind
CSS** · board drawn as **SVG** (no image assets) · AI in a **Web Worker** · Pointer Events
for unified mouse/touch input.

### Routes
| Route | Screen |
|-------|--------|
| `/` | Lobby: grade card, quick match (ranked/casual), room list, users, lobby chat |
| `/game/:id` | Match: board, both players' profiles & clocks, chat, pass/draw/resign |
| `/ai` | AI setup (difficulty) → local game, no server |
| `/profile/:id` | Grade, record, recent games |
| `/ranking` | Rating/grade leaderboard |
| `/replay/:gameId` | Game record playback (optional) |

Login is a **modal** (start with Google from anywhere).

### Board rendering (the core)
A single `<svg viewBox="0 0 900 1000">` contains everything:
```
<BoardSvg>
  <BoardLines/>       9×10 grid + palace diagonals (static)
  <HighlightLayer/>   selected cell · legal-move dots · last move · check
  {pieces.map(p => <Piece .../>)}   each piece = <g> polygon + hanja text + side color
  <ClickTargets/>     transparent hit areas at intersections
</BoardSvg>
```
Two coordinate transforms are the whole thing:
```
cell(file,rank) → svg(x,y)     // render
click(x,y)      → cell(file,rank)  // input
+ flip so the local player is always at the bottom
```
Pieces: octagon `<polygon>` + hanja `<text>` + side color. State prop switches rendering
(default / selected / general-in-check). Movement animated with CSS transitions.
Legal-move highlight calls `engine.legalMoves(board, cell)` — the engine reused on the client.

### State (Zustand stores)
```
authStore   current user, auth state
gameStore   board · turn · clocks · players · status (server mirror)
uiStore      selected piece, highlights, chat open
lobbyStore   rooms, online users
```
**Server is truth, client predicts:** apply my move locally via engine immediately
(`pending`), confirm on `moveApplied`, roll back on `error`.

### Real-time hook
```
useGameSocket(gameId):
  connect WSS /ws/game/:id (cookie JWT)
  recv state|moveApplied|clock|chat|gameOver → update gameStore
  send move|pass|resign|chat
  reconnect with backoff → request resync → overwrite with server state
```
Protocol types imported from `packages/protocol` (types match the server).

### AI hook (client-side)
```
useAiOpponent(difficulty):
  on my move → worker.postMessage(board)
  worker runs ai.search(board, depth) → best move
  apply AI move to gameStore
```
Same components as `/game/:id`, but the worker plays the opponent role. Difficulty = search depth.

---

## 12. Responsive Layout (desktop-first, mobile-capable)

One component tree, two arrangements via **CSS Grid + media queries**. The SVG board
scales with a single CSS width; no rewrite.

**Desktop (baseline)** — board left/center, info + chat in a right sidebar:
```
 grid "board sidebar" / 1fr 340px
 board area: min(80vh, available width)   sidebar: 320–360px
```

**Mobile (phone)** — vertical stack; chat becomes a bottom sheet/tab:
```
 grid: "topbar" "board" "bottombar" "chatsheet"
 board width: min(100vw - 16, 100vh - topbar - bottombar)
```

Breakpoints:
```
mobile   < 768px    single column, chat sheet, large touch targets
tablet   768–1024   board + condensed sidebar
desktop  ≥ 1024px   baseline (board + 340px sidebar)
```

Input: **Pointer Events** unify mouse and touch. Tap-piece → highlight → tap-target works
on both. On phones: `touch-action: manipulation` to block double-tap zoom / long-press
menu; hit areas larger than the intersection for fingers.

---

## 13. Deployment (Cloudflare / Wrangler)

- **Static frontend** (`web` build) → **Cloudflare Pages** (or Workers Assets).
- **API + WebSocket** → the Worker; same domain routing.
- **Durable Objects**: `GameRoom`, `Matchmaker`, `Lobby` — bound in `wrangler.toml`.
- **D1** for relational data; **KV** optional for sessions/cache.
- All bindings/secrets managed via `wrangler.toml` + `wrangler secret`.

Gotchas:
- A DO lives in **one location**; distant players see latency on one side — mitigate with
  `locationHint`.
- No Node `ws` library on Workers — use the native `WebSocketPair`.
- D1 is SQLite — fine for users/history/ranking, not heavy analytics.
- WebSockets **must** use the Hibernation API to avoid idle cost.

---

## 14. Decisions Log

| Topic | Decision |
|-------|----------|
| Online mode | Real-time with a clock |
| MVP scope | Kakao-Janggi-style: play + AI + chat + Google login + grades/ranked |
| Language/stack | TypeScript everywhere; React + Vite front, Cloudflare Workers back |
| Runtime | Cloudflare Workers + Durable Objects (not a Node server) |
| Database | Cloudflare D1 (SQLite) |
| AI | Client-side (Web Worker) by default |
| Pieces | Drawn as SVG (hanja + color), no image assets |
| Board | Single SVG with viewBox |
| Rating | ELO first → grade mapping; Glicko-2 later |
| Layout | Desktop-first, responsive down to mobile |
| Build order | engine → local game → AI → online (auth → play → chat → ranked) |

---

## 15. Resolved Defaults (recommended values, now implemented)

- **Starting rating**: 1500 (`packages/protocol/grade.ts`). Grade bands 18 gup to 4 dan defined there.
- **Time control**: 600s main + 30s increment (`DEFAULT_TIME_CONTROL`).
- **Chat logs**: not persisted (ephemeral, relayed through the DO).
- **Draws**: bikjang (pass while generals face) and threefold repetition; point-count shown in local play.
- **Formation**: each player picks their horse/elephant arrangement before the game
  (4 presets). Local/AI pick client-side; online sends the choice with the queue request.
- **UI language**: English (piece glyphs remain hanja).
- **Matchmaker**: single global `Lobby` DO holding the queues (FIFO with nearest-rating pairing).

### Still open (future work)
- Byo-yomi periods (only main+increment implemented so far).
- Disconnect grace-period forfeit alarm (currently the clock simply keeps running).
- Glicko-2 migration; per-time-control rating pools; Matchmaker sharding at scale.
- id_token signature re-verification (currently decoded from Google's TLS token exchange).
