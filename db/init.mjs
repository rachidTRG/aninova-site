#!/usr/bin/env node
// T1 — streaming DB bootstrap.
//   node db/init.mjs           create data/aninova.db from db/schema.sql (refuses to overwrite)
//   node db/init.mjs --force   drop the existing file and rebuild it
// The ANINOVA catalog (data.js) is seeded into `anime` on creation so T10 can match it.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const DB_PATH = process.env.ANINOVA_DB ? path.resolve(ROOT, process.env.ANINOVA_DB) : path.join(ROOT, 'data', 'aninova.db');
const SCHEMA_PATH = path.join(HERE, 'schema.sql');
const CATALOG_FILE = process.env.CATALOG_FILE ? path.resolve(ROOT, process.env.CATALOG_FILE) : path.join(ROOT, 'data.js');

function seedCatalog(db) {
  if (!fs.existsSync(CATALOG_FILE)) {
    console.log('[init] data.js not found — skipping catalog seed');
    return 0;
  }
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(CATALOG_FILE, 'utf8'), sandbox, { timeout: 5000 });
  const catalog = (sandbox.window && sandbox.window.ANINOVA_DATA) || {};
  const anime = catalog.anime && typeof catalog.anime === 'object' ? catalog.anime : {};
  const ins = db.prepare(`INSERT OR IGNORE INTO anime (slug, title, year, score, poster, type, origin)
                          VALUES (@slug, @title, @year, @score, @poster, @type, 'catalog')`);
  const run = db.transaction(rows => { for (const r of rows) ins.run(r); });
  const rows = Object.entries(anime).map(([slug, a]) => ({
    slug,
    title: String((a && (a.titleEn || a.titleAr || a.titleNative)) || slug),
    year: a && Number.isFinite(Number(a.year)) && Number(a.year) > 0 ? Number(a.year) : null,
    score: a && Number.isFinite(Number(a.score)) && Number(a.score) > 0 ? Number(a.score) : null,
    poster: a && a.poster ? String(a.poster) : null,
    type: a && a.format ? String(a.format) : null
  }));
  run(rows);
  return rows.length;
}

function main() {
  const force = process.argv.includes('--force');
  const exists = fs.existsSync(DB_PATH);
  if (exists && !force) {
    console.error(`[init] ${path.relative(ROOT, DB_PATH)} already exists — refusing to run twice. Use --force to rebuild.`);
    process.exit(1);
  }
  if (exists && force) {
    for (const suffix of ['', '-wal', '-shm']) {
      try { fs.rmSync(DB_PATH + suffix, { force: true }); } catch { /* best effort */ }
    }
    console.log('[init] --force: removed existing database');
  }
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new Database(DB_PATH);
  try {
    db.exec(fs.readFileSync(SCHEMA_PATH, 'utf8'));
    const seeded = seedCatalog(db);
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r => r.name);
    const counts = Object.fromEntries(tables.map(t => [t, db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n]));
    console.log(`[init] created ${path.relative(ROOT, DB_PATH)} (WAL)`);
    console.log(`[init] tables: ${tables.join(', ')}`);
    console.log(`[init] catalog seeded: ${counts.anime} anime (${seeded} rows from data.js)`);
  } finally {
    db.close();
  }
}

main();
