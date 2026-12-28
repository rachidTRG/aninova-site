-- ANINOVA streaming backend schema (data/aninova.db, SQLite + WAL).
-- The OPENCODE.md data model is written for an existing `anime`/`episodes` pair;
-- this repo keeps its catalog in data.js, so the base tables are defined here and
-- the three ALTER TABLE columns from the spec (witanime_slug, poster, type) plus
-- episodes.witanime_path are folded into the CREATE TABLE statements below.

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS anime (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  slug          TEXT NOT NULL UNIQUE,
  title         TEXT NOT NULL,
  year          INTEGER,
  score         REAL,
  witanime_slug TEXT UNIQUE,
  poster        TEXT,
  type          TEXT,
  ep_count      INTEGER NOT NULL DEFAULT 0,
  match_score   REAL,
  origin        TEXT NOT NULL DEFAULT 'catalog',
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS episodes (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  anime_id      INTEGER NOT NULL REFERENCES anime(id) ON DELETE CASCADE,
  number        INTEGER NOT NULL,
  title         TEXT,
  witanime_path TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (anime_id, number)
);

CREATE TABLE IF NOT EXISTS sources (
  id         INTEGER PRIMARY KEY,
  episode_id INTEGER NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  provider   TEXT NOT NULL CHECK (provider IN ('witanime','hianime','mega','fshare4')),
  kind       TEXT NOT NULL CHECK (kind IN ('iframe','hls','embed')),
  server     TEXT,
  url        TEXT,
  file_id    TEXT, file_key TEXT,
  quality    TEXT, audio TEXT DEFAULT 'sub',
  priority   INTEGER DEFAULT 5,
  alive      INTEGER DEFAULT 1,
  checked_at TEXT,
  added_by   TEXT DEFAULT 'harvest'
);
CREATE INDEX IF NOT EXISTS idx_src_ep ON sources(episode_id, priority DESC);

-- Extension (not in the spec text): one row per (episode, provider, server) so
-- every harvest can use INSERT OR IGNORE / upsert and stay resumable.
-- server defaults to '' for providers without named servers (e.g. hianime).
CREATE UNIQUE INDEX IF NOT EXISTS uq_src_ep_provider_server
  ON sources(episode_id, provider, IFNULL(server, ''));
