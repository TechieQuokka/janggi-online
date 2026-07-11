import { STARTING_RATING } from '@janggi/protocol';

export interface UserRow {
  id: string;
  google_sub: string;
  email: string | null;
  nickname: string;
  avatar_url: string | null;
  status: string;
  created_at: number;
}

export interface RatingRow {
  user_id: string;
  mode: string;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  games: number;
}

export async function getUserByGoogleSub(db: D1Database, sub: string): Promise<UserRow | null> {
  return db.prepare('SELECT * FROM users WHERE google_sub = ?').bind(sub).first<UserRow>();
}

export async function getUserById(db: D1Database, id: string): Promise<UserRow | null> {
  return db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<UserRow>();
}

/** Creates a user (and their initial ranked rating row) from a Google profile. */
export async function createUser(
  db: D1Database,
  sub: string,
  email: string | null,
  nickname: string,
  avatarUrl: string | null,
): Promise<UserRow> {
  const id = crypto.randomUUID();
  const now = Date.now();
  await db.batch([
    db
      .prepare(
        'INSERT INTO users (id, google_sub, email, nickname, avatar_url, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(id, sub, email, nickname, avatarUrl, 'active', now),
    db
      .prepare(
        'INSERT INTO ratings (user_id, mode, rating, wins, losses, draws, games, updated_at) VALUES (?, ?, ?, 0, 0, 0, 0, ?)',
      )
      .bind(id, 'ranked', STARTING_RATING, now),
  ]);
  return { id, google_sub: sub, email, nickname, avatar_url: avatarUrl, status: 'active', created_at: now };
}

export async function getRating(db: D1Database, userId: string, mode = 'ranked'): Promise<number> {
  const row = await db
    .prepare('SELECT rating FROM ratings WHERE user_id = ? AND mode = ?')
    .bind(userId, mode)
    .first<{ rating: number }>();
  return row?.rating ?? STARTING_RATING;
}

/** Applies the outcome of a ranked game to both players' ratings atomically. */
export async function recordRankedResult(
  db: D1Database,
  a: { userId: string; before: number; after: number; win: boolean; draw: boolean },
  b: { userId: string; before: number; after: number; win: boolean; draw: boolean },
): Promise<void> {
  const now = Date.now();
  const upd = (p: typeof a) =>
    db
      .prepare(
        `UPDATE ratings SET rating = ?, games = games + 1,
           wins = wins + ?, losses = losses + ?, draws = draws + ?, updated_at = ?
         WHERE user_id = ? AND mode = 'ranked'`,
      )
      .bind(
        p.after,
        p.win ? 1 : 0,
        !p.win && !p.draw ? 1 : 0,
        p.draw ? 1 : 0,
        now,
        p.userId,
      );
  await db.batch([upd(a), upd(b)]);
}

export async function insertGame(
  db: D1Database,
  row: {
    id: string;
    mode: string;
    hanId: string | null;
    choId: string | null;
    setup: string;
    moves: string;
    result: string;
    resultReason: string | null;
    timeControl: string;
    hanBefore: number | null;
    hanAfter: number | null;
    choBefore: number | null;
    choAfter: number | null;
    startedAt: number;
    endedAt: number;
  },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO games
       (id, mode, han_id, cho_id, setup, moves, result, result_reason, time_control,
        han_before, han_after, cho_before, cho_after, started_at, ended_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .bind(
      row.id,
      row.mode,
      row.hanId,
      row.choId,
      row.setup,
      row.moves,
      row.result,
      row.resultReason,
      row.timeControl,
      row.hanBefore,
      row.hanAfter,
      row.choBefore,
      row.choAfter,
      row.startedAt,
      row.endedAt,
    )
    .run();
}

export async function leaderboard(db: D1Database, limit = 50) {
  const res = await db
    .prepare(
      `SELECT u.nickname, r.rating, r.wins, r.losses, r.draws
       FROM ratings r JOIN users u ON u.id = r.user_id
       WHERE r.mode = 'ranked' ORDER BY r.rating DESC LIMIT ?`,
    )
    .bind(limit)
    .all();
  return res.results;
}
