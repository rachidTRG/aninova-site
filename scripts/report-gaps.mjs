#!/usr/bin/env node
// T14 — Report gaps
//   node scripts/report-gaps.mjs [--output debug/gaps.csv]
// Lists episodes with zero live sources as CSV (anime_slug,anime_title,episode,origin).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb, closeDb } from '../lib/db.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const i = process.argv.indexOf('--output');
const output = path.resolve(ROOT, i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : 'debug/gaps.csv');

const csvCell = v => {
  const s = String(v == null ? '' : v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

function main() {
  const db = getDb();
  const gaps = db.prepare(`
    SELECT a.slug, a.title, e.number, a.origin
    FROM episodes e JOIN anime a ON a.id = e.anime_id
    WHERE NOT EXISTS (SELECT 1 FROM sources s WHERE s.episode_id = e.id AND s.alive = 1)
    ORDER BY a.slug ASC, e.number ASC
  `).all();
  const lines = ['anime_slug,anime_title,episode,origin'];
  for (const g of gaps) lines.push([g.slug, g.title, g.number, g.origin].map(csvCell).join(','));
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, lines.join('\r\n') + '\r\n', 'utf8');
  console.log(`report-gaps: ${gaps.length} episode(s) with zero live sources -> ${path.relative(ROOT, output)}`);
  closeDb();
}

try { main(); }
catch (err) { console.error('report-gaps failed:', (err && err.stack) || err); try { closeDb(); } catch {} process.exit(1); }
