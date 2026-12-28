#!/usr/bin/env node
// T9 — episode harvest from witanime anime pages.
//   node scripts/harvest-episodes.mjs [limit=10]
// For each anime with a witanime_slug and no episodes yet: GET /anime/{slug}, parse
// a[href*="/watch/{slug}/"], dedupe numbers, insert episodes, set ep_count to the real count.
// 600 ms between requests. Resumable: already-harvested anime are skipped on the next run.
// Matched catalog rows (origin='catalog') are picked first, then witanime-origin rows.
import { load } from 'cheerio';
import { getDb, closeDb } from '../lib/db.mjs';
import { fetchText, sleep, dumpDebug, intArg } from '../lib/http.mjs';

const BASE = 'https://witanime.site';
const DELAY_MS = 600;

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Extract sorted unique episode numbers from an anime page's /watch/{slug}/{n} links. */
export function parseEpisodes(html, slug) {
  const $ = load(html);
  const re = new RegExp(`^/watch/${escapeRe(slug)}/(\\d+)/?$`);
  const nums = new Set();
  $(`a[href*="/watch/${slug}/"]`).each((_, el) => {
    const href = $(el).attr('href') || '';
    let pathname = href;
    try { pathname = new URL(href, BASE).pathname; } catch { /* keep raw */ }
    const m = pathname.match(re);
    if (!m) return;
    const n = Number(m[1]);
    if (Number.isSafeInteger(n) && n > 0) nums.add(n);
  });
  return [...nums].sort((a, b) => a - b);
}

async function main() {
  const limit = intArg(process.argv[2], 10);
  const db = getDb();
  const candidates = db.prepare(`
    SELECT id, slug, title, witanime_slug, origin FROM anime
    WHERE witanime_slug IS NOT NULL AND witanime_slug <> ''
      AND NOT EXISTS (SELECT 1 FROM episodes e WHERE e.anime_id = anime.id)
    ORDER BY (origin = 'catalog') DESC, id ASC
    LIMIT ?
  `).all(limit);

  console.log(`episode harvest: ${candidates.length} anime selected (limit ${limit})`);
  if (!candidates.length) {
    console.log('nothing to do: every anime with a witanime_slug already has episodes.');
    closeDb();
    return;
  }

  const insEp = db.prepare(`INSERT OR IGNORE INTO episodes (anime_id, number, title, witanime_path) VALUES (?, ?, NULL, ?)`);
  const setCount = db.prepare(`UPDATE anime SET ep_count = (SELECT COUNT(*) FROM episodes WHERE anime_id = ?) WHERE id = ?`);
  const getCount = db.prepare(`SELECT COUNT(*) AS n FROM episodes WHERE anime_id = ?`);

  let done = 0, failed = 0, totalEps = 0, aborted = false;

  for (let i = 0; i < candidates.length; i++) {
    const a = candidates[i];
    const url = `${BASE}/anime/${encodeURIComponent(a.witanime_slug)}`;
    let res;
    try {
      res = await fetchText(url, { timeout: 60000 });
    } catch (err) {
      console.error(`[${i + 1}/${candidates.length}] ${a.witanime_slug}: fetch failed — ${err.message}`);
      failed++;
      continue;
    }
    if (!res.ok) {
      console.error(`[${i + 1}/${candidates.length}] ${a.witanime_slug}: HTTP ${res.status} — skipped`);
      failed++;
      if (i < candidates.length - 1) await sleep(DELAY_MS);
      continue;
    }
    const nums = parseEpisodes(res.text, a.witanime_slug);
    if (!nums.length) {
      const file = dumpDebug(`episodes-${a.witanime_slug}`, res.text);
      console.error(`[${i + 1}/${candidates.length}] ${a.witanime_slug}: 0 episode links parsed — dumped first 3000 chars to ${file}; stopping.`);
      process.exitCode = 1;
      aborted = true;
      break;
    }
    const tx = db.transaction(() => {
      for (const n of nums) insEp.run(a.id, n, `/watch/${a.witanime_slug}/${n}`);
      setCount.run(a.id, a.id);
    });
    tx();
    const stored = getCount.get(a.id).n;
    done++;
    totalEps += stored;
    console.log(`[${i + 1}/${candidates.length}] ${a.witanime_slug}: ${nums.length} links -> inserted ${stored} episodes, ep_count=${stored} (${a.origin})`);
    if (i < candidates.length - 1) await sleep(DELAY_MS);
  }

  const totals = db.prepare(`SELECT COUNT(*) AS anime, COALESCE(SUM(ep_count), 0) AS eps FROM anime WHERE ep_count > 0`).get();
  console.log(`episode harvest: ${done} anime done, ${failed} failed, ${totalEps} episodes inserted this run | totals: ${totals.anime} anime with episodes, ${totals.eps} episodes`);
  closeDb();
  if (aborted) process.exitCode = 1;
}

main();
