CREATE TABLE IF NOT EXISTS users (
  id           TEXT PRIMARY KEY,
  google_sub   TEXT UNIQUE NOT NULL,
  email        TEXT,
  nickname     TEXT UNIQUE NOT NULL,
  avatar_url   TEXT,
  status       TEXT NOT NULL DEFAULT 'active',
  created_at   INTEGER NOT NULL,
  last_seen_at INTEGER
);

CREATE TABLE IF NOT EXISTS ratings (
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

CREATE TABLE IF NOT EXISTS games (
  id            TEXT PRIMARY KEY,
  mode          TEXT NOT NULL,
  han_id        TEXT REFERENCES users(id),
  cho_id        TEXT REFERENCES users(id),
  setup         TEXT NOT NULL,
  moves         TEXT NOT NULL,
  result        TEXT NOT NULL,
  result_reason TEXT,
  time_control  TEXT NOT NULL,
  han_before INTEGER, han_after INTEGER,
  cho_before INTEGER, cho_after INTEGER,
  started_at    INTEGER NOT NULL,
  ended_at      INTEGER
);

CREATE INDEX IF NOT EXISTS idx_games_han ON games(han_id, started_at);
CREATE INDEX IF NOT EXISTS idx_games_cho ON games(cho_id, started_at);
CREATE INDEX IF NOT EXISTS idx_ratings_lb ON ratings(mode, rating DESC);
