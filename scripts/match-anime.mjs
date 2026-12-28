#!/usr/bin/env node
// T10 — match catalog anime rows (data.js seeds in `anime`, origin='catalog') to witanime slugs.
//   node scripts/match-anime.mjs <limit> [--only=slug1,slug2] [--dry-run]
// For every catalog row lacking witanime_slug: search https://witanime.site/search?q=<title>,
// take the result cards (a[href*="/anime/"] with img[alt]), and score each candidate:
//     score = 0.6 * titleJaccard + 0.4 * yearProximity
//   titleJaccard  = token overlap of the normalized titles (catalog title vs result title, and
//                   vs the result's English alternateName from its JSON-LD when the base title alone
//                   is below threshold — e.g. "Attack on Titan" vs "Shingeki no Kyojin")
//   yearProximity = exp(-|yearDiff| / 2)   (0 when either year is unknown)
// Best candidate with score >= 0.55 is stored (witanime_slug + match_score); rejects are appended
// to debug/unmatched.jsonl. 100% resumable: rows that already have a witanime_slug are skipped.
import { load } from 'cheerio';
import { getDb, closeDb, ROOT } from '../lib/db.mjs';
import { fetchText, sleep, appendJsonl, intArg } from '../lib/http.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = 'https://witanime.site';
export const ACCEPT_THRESHOLD = 0.55;
const SEARCH_DELAY_MS = 700;
const DETAIL_DELAY_MS = 400;

/* ------------------------- pure scoring helpers ------------------------- */
export function tokenize(title) {
  return String(title || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’'`´]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function jaccard(a, b) {
  const A = new Set(a);
  const B = new Set(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}

export function yearProximity(a, b) {
  if (!a || !b) return 0;
  return Math.exp(-Math.abs(Number(a) - Number(b)) / 2);
}

/** Score one candidate ({ title, altTitles, year }) against the catalog row ({ title, year }). */
export function scoreCandidate(row, cand) {
  const q = tokenize(row.title);
  let titleSim = 0;
  let matchedTitle = cand.title || '';
  for (const t of [cand.title, ...(cand.altTitles || [])]) {
    const j = jaccard(q, tokenize(t));
    if (j > titleSim) { titleSim = j; matchedTitle = t; }
  }
  const ys = yearProximity(row.year, cand.year);
  return { score: 0.6 * titleSim + 0.4 * ys, titleSim, yearSim: ys, matchedTitle };
}

/* ------------------------- parsers ------------------------- */
const TYPES = 'TV Special|TV|OVA|ONA|Special|Movie|Music|PV|CM';

/** Parse search result cards from a witanime search page. Sidebar/popular cards have no img alt and are ignored. */
export function parseSearch(html) {
  const $ = load(html);
  const out = [];
  const seen = new Set();
  $('a[href*="/anime/"]').each((_, el) => {
    const $a = $(el);
    const img = $a.find('img').first();
    const alt = String(img.attr('alt') || '').trim();
    if (!img.length || !alt) return;
    const href = $a.attr('href') || '';
    let slug = '';
    try {
      const m = new URL(href, BASE).pathname.match(/^\/anime\/([^/]+)\/?$/);
      if (m) slug = decodeURIComponent(m[1]);
    } catch { /* ignore */ }
    if (!slug || seen.has(slug)) return;
    const card = $a.parent();
    const text = card.text().replace(/\s+/g, ' ').trim();
    const tm = text.match(new RegExp(`^(${TYPES})\\s+`));
    const ym = text.match(/\s((?:19[5-9]\d|20[0-3]\d))(?:\s+(\d+(?:\.\d+)?))?\s*$/);
    const sm = text.match(/\s(\d+(?:\.\d+)?)\s*$/);
    const score = ym && !ym[2] ? null : (sm ? Number(sm[1]) : null);
    seen.add(slug);
    out.push({
      slug,
      title: alt,
      type: tm ? tm[1] : null,
      year: ym ? Number(ym[1]) : null,
      score: score != null && score >= 1 && score <= 10 ? score : null
    });
  });
  return out;
}

/** Read alternateName(s) from an anime page's TVSeries JSON-LD. Returns string[]. */
export function parseAlternateNames(html) {
  const $ = load(html);
  const names = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const j = JSON.parse($(el).contents().text());
      const list = Array.isArray(j) ? j : [j];
      for (const o of list) {
        if (!o || o['@type'] !== 'TVSeries' || !o.alternateName) continue;
        for (const n of [].concat(o.alternateName)) {
          const s = String(n || '').trim();
          if (s && !names.includes(s)) names.push(s);
        }
      }
    } catch { /* ignore malformed ld+json */ }
  });
  return names;
}

/* ------------------------- network ------------------------- */
const altCache = new Map();
async function alternateNames(slug, stats) {
  if (altCache.has(slug)) return altCache.get(slug);
  let names = [];
  try {
    stats.detailFetches++;
    const res = await fetchText(`${BASE}/anime/${encodeURIComponent(slug)}`);
    if (res.ok) names = parseAlternateNames(res.text);
  } catch { /* treated as no alternate names */ }
  altCache.set(slug, names);
  await sleep(DETAIL_DELAY_MS);
  return names;
}

async function matchRow(row, opts, stats) {
  const url = `${BASE}/search?q=${encodeURIComponent(row.title)}`;
  const res = await fetchText(url);
  if (!res.ok) throw new Error(`search HTTP ${res.status}`);
  const candidates = parseSearch(res.text);
  const scored = [];

  for (const c of candidates) {
    let s = scoreCandidate(row, c);
    // Only pay for the detail page (English alternateName) when the search-card title alone is not enough.
    if (s.score < ACCEPT_THRESHOLD) {
      const diff = row.year && c.year ? Math.abs(row.year - c.year) : 99;
      if (diff <= 4) {
        const altTitles = await alternateNames(c.slug, stats);
        if (altTitles.length) s = scoreCandidate(row, { ...c, altTitles });
      }
    }
    scored.push({ ...c, altTitles: [], ...s });
  }
  scored.sort((x, y) => y.score - x.score || y.titleSim - x.titleSim || Math.abs((row.year || 0) - (x.year || 0)) - Math.abs((row.year || 0) - (y.year || 0)));
  return { candidates, scored };
}

/* ------------------------- main ------------------------- */
async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const onlyArg = args.find(a => a.startsWith('--only='));
  const only = onlyArg ? onlyArg.slice('--only='.length).split(',').map(s => s.trim()).filter(Boolean) : null;
  const limit = intArg(args.find(a => !a.startsWith('--')), only ? only.length : 10);

  const db = getDb();
  let rows;
  if (only) {
    const ph = only.map(() => '?').join(',');
    rows = db.prepare(`SELECT id, slug, title, year, witanime_slug FROM anime WHERE origin = 'catalog' AND slug IN (${ph}) ORDER BY id`).all(...only);
  } else {
    rows = db.prepare(`SELECT id, slug, title, year, witanime_slug FROM anime
                       WHERE origin = 'catalog' AND (witanime_slug IS NULL OR witanime_slug = '')
                       ORDER BY id LIMIT ?`).all(limit);
  }

  console.log(`match: ${rows.length} catalog row(s) selected (limit ${limit}${only ? ', --only' : ''}${dryRun ? ', dry-run' : ''})`);
  if (!rows.length) { closeDb(); return; }

  const stats = { detailFetches: 0, matched: 0, rejected: 0, conflicts: 0, processed: 0 };
  const unmatchedFile = path.join(ROOT, 'debug', 'unmatched.jsonl');

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.witanime_slug) { console.log(`[${i + 1}/${rows.length}] ${row.slug}: already matched -> ${row.witanime_slug}; skipped`); continue; }

    let result;
    try {
      result = await matchRow(row, { dryRun }, stats);
    } catch (err) {
      console.error(`[${i + 1}/${rows.length}] ${row.slug}: search failed — ${err.message}`);
      if (i < rows.length - 1) await sleep(SEARCH_DELAY_MS);
      continue;
    }
    stats.processed++;
    const { candidates, scored } = result;
    const best = scored[0] || null;
    const top = scored.slice(0, 5).map(s => `    ${s.score.toFixed(3)} ${s.slug} (${s.year || '?'}) title=${s.titleSim.toFixed(2)} year=${s.yearSim.toFixed(2)} via "${s.matchedTitle}"`).join('\n');
    console.log(`[${i + 1}/${rows.length}] ${row.slug} "${row.title}" (${row.year || '?'}) -> ${candidates.length} candidates\n${top}`);

    if (!best || best.score < ACCEPT_THRESHOLD) {
      stats.rejected++;
      console.log(`  reject ${row.slug}: best ${best ? `${best.slug}@${best.score.toFixed(3)}` : 'none'} < ${ACCEPT_THRESHOLD}`);
      if (!dryRun) appendJsonl('unmatched', {
        slug: row.slug, title: row.title, year: row.year, threshold: ACCEPT_THRESHOLD,
        best: best ? { slug: best.slug, title: best.title, year: best.year, score: Number(best.score.toFixed(4)) } : null,
        candidates: candidates.length, at: new Date().toISOString()
      });
      if (i < rows.length - 1) await sleep(SEARCH_DELAY_MS);
      continue;
    }

    if (dryRun) {
      stats.matched++;
      console.log(`  would accept ${row.slug} -> ${best.slug} score=${best.score.toFixed(3)}`);
      if (i < rows.length - 1) await sleep(SEARCH_DELAY_MS);
      continue;
    }

    const score = Number(best.score.toFixed(4));
    const holder = db.prepare('SELECT id, origin FROM anime WHERE witanime_slug = ?').get(best.slug);
    if (holder && holder.id !== row.id && holder.origin !== 'witanime') {
      // Another catalog row already owns this witanime slug (UNIQUE) — cannot assign twice.
      stats.conflicts++;
      console.log(`  reject ${row.slug}: ${best.slug} is already matched to another catalog row (anime id ${holder.id})`);
      appendJsonl('unmatched', {
        slug: row.slug, title: row.title, year: row.year, threshold: ACCEPT_THRESHOLD,
        best: { slug: best.slug, title: best.title, year: best.year, score },
        reason: 'slug_already_matched', at: new Date().toISOString()
      });
    } else if (holder && holder.id !== row.id && holder.origin === 'witanime') {
      /* T8 already inserted a witanime-origin row for this slug: adopt it as the catalog row so the
         harvested episodes/sources stay attached, and drop the bare catalog placeholder row. */
      db.transaction(() => {
        db.prepare('DELETE FROM anime WHERE id = ?').run(row.id);
        db.prepare(`UPDATE anime SET slug = ?, title = ?, poster = COALESCE(poster, ?), year = COALESCE(year, ?),
                    witanime_slug = ?, match_score = ?, origin = 'catalog', ep_count = COALESCE(ep_count, 0) WHERE id = ?`)
          .run(row.slug, row.title, null, row.year, best.slug, score, holder.id);
      })();
      stats.matched++;
      console.log(`  accept ${row.slug} -> ${best.slug} score=${score} (adopted witanime row #${holder.id})`);
    } else {
      db.prepare('UPDATE anime SET witanime_slug = ?, match_score = ? WHERE id = ?').run(best.slug, score, row.id);
      stats.matched++;
      console.log(`  accept ${row.slug} -> ${best.slug} score=${score}`);
    }
    if (i < rows.length - 1) await sleep(SEARCH_DELAY_MS);
  }

  console.log(`match: ${stats.processed} processed, ${stats.matched} matched, ${stats.rejected} below threshold, ${stats.conflicts} slug conflict(s), ${stats.detailFetches} detail page(s) fetched`);
  if (stats.rejected || stats.conflicts) console.log(`rejects appended to ${path.relative(ROOT, unmatchedFile)}` + (fs.existsSync(unmatchedFile) ? '' : ' (none written)'));
  const totals = db.prepare(`SELECT COUNT(*) AS matched FROM anime WHERE origin = 'catalog' AND witanime_slug IS NOT NULL AND witanime_slug <> ''`).get();
  console.log(`catalog rows with witanime_slug: ${totals.matched}`);
  closeDb();
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirectRun) {
  main().catch(err => { console.error('match failed:', err && err.stack ? err.stack : err); process.exit(1); });
}
