// Test fixtures for the streaming DB (data/aninova.db). Idempotent: every helper
// removes and re-creates its own rows, so tests can run repeatedly in any order.
import Database from 'better-sqlite3';
import { DB_PATH } from '../lib/db.mjs';

export const ORDER_SLUG = 't4-order-test';
export const MEGA_URL = 'https://mega.nz/file/AbCd1234#xYz0123456789AbCdEfGhIj';
export const MEGA_EMBED = 'https://mega.nz/embed/AbCd1234#xYz0123456789AbCdEfGhIj';
export const SRV1_URL = 'https://witanime.site/iframe/srv1';
export const SRV2_URL = 'https://witanime.site/iframe/srv2';

export function openDb() {
  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  return db;
}

/** Removes the fixture anime (episodes and sources cascade). */
export function cleanupOrderFixture(db = openDb()) {
  db.prepare('DELETE FROM anime WHERE slug = ?').run(ORDER_SLUG);
  if (!db.open) db.close();
}

/**
 * t4-order-test:
 *   episode 1: mirror mega (priority 10) + witanime srv2 inserted first + witanime srv1
 *   episode 2: witanime srv1 (for prev/next navigation)
 * Returns the fixture ids.
 */
export function ensureOrderFixture(db = openDb()) {
  db.prepare('DELETE FROM anime WHERE slug = ?').run(ORDER_SLUG);
  const animeId = Number(db.prepare('INSERT INTO anime (slug, title, poster, origin) VALUES (?, ?, ?, ?)')
    .run(ORDER_SLUG, 'T4 Order Test', 'https://example.com/poster.jpg', 'test').lastInsertRowid);
  const insEp = db.prepare('INSERT INTO episodes (anime_id, number, title, witanime_path) VALUES (?, ?, ?, ?)');
  const ep1 = Number(insEp.run(animeId, 1, null, '/watch/t4-order-test/1').lastInsertRowid);
  const ep2 = Number(insEp.run(animeId, 2, null, '/watch/t4-order-test/2').lastInsertRowid);
  const insSrc = db.prepare(`INSERT INTO sources (episode_id, provider, kind, server, url, file_id, file_key, quality, audio, priority, alive, added_by)
                             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`);
  insSrc.run(ep1, 'witanime', 'iframe', 'srv2', SRV2_URL, null, null, '1080p', 'sub', 5, 'harvest');
  insSrc.run(ep1, 'witanime', 'iframe', 'srv1', SRV1_URL, null, null, '720p', 'sub', 5, 'harvest');
  insSrc.run(ep1, 'mega', 'iframe', 'mega', MEGA_URL, 'AbCd1234', 'xYz0123456789AbCdEfGhIj', null, 'sub', 10, 'admin');
  insSrc.run(ep2, 'witanime', 'iframe', 'srv1', 'https://witanime.site/iframe/ep2', null, null, '720p', 'sub', 5, 'harvest');
  return { animeId, ep1, ep2 };
}

if (process.argv[1] && process.argv[1].endsWith('fixtures.mjs') && process.argv.includes('--cleanup')) {
  cleanupOrderFixture();
  console.log('fixtures cleaned');
}
