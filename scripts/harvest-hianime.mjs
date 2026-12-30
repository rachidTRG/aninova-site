#!/usr/bin/env node
// T12 — hianime fallback harvest
//   node scripts/harvest-hianime.mjs <limit>
// For streaming-DB anime episodes that have no hianime row yet:
//   search hianime by the anime title -> pick the best name match -> fetch its episode list ->
//   match the episode number -> insert provider='hianime', kind='hls', url='hianime:<episodeId>'.
// Resumable; rate limit 1 req/s is enforced inside lib/hianime.mjs.
import { getDb, closeDb } from '../lib/db.mjs';
import { intArg } from '../lib/http.mjs';
import { search, episodes } from '../lib/hianime.mjs';

const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
function scoreName(a, b) {
  const x = norm(a), y = norm(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.includes(y) || y.includes(x)) return 0.85;
  const xs = new Set(x.split(' ').filter(Boolean));
  const ys = new Set(y.split(' ').filter(Boolean));
  let shared = 0;
  for (const w of xs) if (ys.has(w)) shared++;
  return shared / Math.max(xs.size, ys.size, 1);
}

async function main() {
  const limit = intArg(process.argv[2], 10);
  const db = getDb();
  const rows = db.prepare(`
    SELECT e.id AS epRowId, e.number, a.id AS animeId, a.slug, a.title, a.year
    FROM episodes e JOIN anime a ON a.id = e.anime_id
    WHERE NOT EXISTS (SELECT 1 FROM sources s WHERE s.episode_id = e.id AND s.provider = 'hianime')
    ORDER BY a.id ASC, e.number ASC
    LIMIT ?
  `).all(limit);
  console.log(`harvest-hianime: ${rows.length} episode(s) selected (limit ${limit})`);

  let inserted = 0, matchedAnime = 0, missed = 0;
  const animeCache = new Map();
  const ins = db.prepare(`
    INSERT OR IGNORE INTO sources (episode_id, provider, kind, server, url, file_id, priority, alive, added_by)
    VALUES (?, 'hianime', 'hls', 'hls1', ?, ?, 5, 1, 'harvest')
  `);

  for (const r of rows) {
    const cacheKey = r.animeId;
    let eps = animeCache.get(cacheKey);
    if (!eps) {
      try {
        const hits = await search(r.title);
        let best = null, bestScore = 0;
        for (const h of hits.slice(0, 5)) {
          const sc = scoreName(r.title, h.name);
          if (sc > bestScore) { best = h; bestScore = sc; }
        }
        if (!best || bestScore < 0.5) {
          console.log(`  skip ${r.slug} ep${r.number}: no hianime match for "${r.title}" (best ${bestScore.toFixed(2)})`);
          animeCache.set(cacheKey, null);
          missed++;
          continue;
        }
        eps = await episodes(best.id);
        animeCache.set(cacheKey, eps);
        matchedAnime++;
        console.log(`  matched ${r.slug} -> ${best.id} "${best.name}" (${bestScore.toFixed(2)}), ${eps.length} episodes`);
      } catch (err) {
        console.log(`  skip ${r.slug} ep${r.number}: ${err.message}`);
        animeCache.set(cacheKey, null);
        missed++;
        continue;
      }
    }
    if (!eps) { missed++; continue; }
    const hit = eps.find(e => e.number === Number(r.number));
    if (!hit) { console.log(`  skip ${r.slug} ep${r.number}: episode number not found on hianime`); missed++; continue; }
    const placeholder = `hianime:${hit.episodeId}`;
    const info = ins.run(r.epRowId, placeholder, hit.episodeId);
    if (Number(info.changes || 0) > 0) inserted++;
    console.log(`  stored ${r.slug} ep${r.number} -> ${placeholder}`);
  }

  const total = db.prepare("SELECT COUNT(*) AS n FROM sources WHERE provider = 'hianime'").get().n;
  console.log(`harvest-hianime done: ${inserted} new row(s), ${matchedAnime} anime matched, ${missed} skipped, ${total} hianime rows total`);
  closeDb();
}

main().catch(err => { console.error('harvest-hianime failed:', (err && err.stack) || err); try { closeDb(); } catch {} process.exit(1); });
