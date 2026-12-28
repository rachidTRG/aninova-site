// Shared handle for the streaming backend database (data/aninova.db).
// better-sqlite3 is synchronous and fast; WAL keeps readers unblocked during harvests.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..');
export const DB_PATH = process.env.ANINOVA_DB
  ? path.resolve(ROOT, process.env.ANINOVA_DB)
  : path.join(ROOT, 'data', 'aninova.db');

let _db = null;

/** Open (once) the streaming database. Throws a clear error when T1 has not been run. */
export function getDb() {
  if (_db) return _db;
  if (!fs.existsSync(DB_PATH)) {
    throw new Error(`Streaming database not found at ${DB_PATH}. Run: node db/init.mjs`);
  }
  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  _db = db;
  return db;
}

export function closeDb() {
  if (_db) {
    try { _db.close(); } catch { /* already closed */ }
    _db = null;
  }
}
