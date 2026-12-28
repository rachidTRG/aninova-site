#!/usr/bin/env node
// T8 — catalog harvest from witanime.site/browse.
//   node scripts/harvest-catalog.mjs [pages=1]
// Paginates https://witanime.site/browse (page 1) and /browse/page/N (N >= 2), parses
// a[href*="witanime.site/anime/"] that contain an img:
//   slug   <- href path /anime/<slug>
//   title  <- img[alt]        poster <- img[src]
//   type + score <- card text  ("TV 91 Days 7.8")
// 700 ms between page fetches. Idempotent: existing witanime rows are updated in place.
import { load } from 'cheerio';
import { getDb, closeDb } from '../lib/db.mjs';
import { fetchText, sleep, dumpDebug, intArg } from '../lib/http.mjs';

const BASE = 'https://witanime.site';
const DELAY_MS = 700;

export function pageUrl(page) {
  return page <= 1 ? `${BASE}/browse` : `${BASE}/browse/page/${page}`;
}

/** Parse one browse page into [{ slug, title, poster, type, score }]. */
export function parseBrowse(html) {
  const $ = load(html);
  const items = [];
  const seen = new Set();
  $('a[href*="witanime.site/anime/"]').each((_, el) => {
    const $a = $(el);
    const img = $a.find('img').first();
    if (!img.length) return;
    const href = $a.attr('href') || '';
    let slug = '';
    try {
      const m = new URL(href, BASE).pathname.match(/^\/anime\/([^/]+)\/?$/);
      if (m) slug = decodeURIComponent(m[1]);
    } catch { /* ignore malformed href */ }
    if (!slug || seen.has(slug)) return;
    const card = $a.parent();
    const title = String(img.attr('alt') || card.find('h3').first().text() || '').trim();
    const poster = String(img.attr('src') || '').trim();
    if (!title) return;
    const text = card.text().replace(/\s+/g, ' ').trim();
    const tm = text.match(/^(TV Special|TV|OVA|ONA|Special|Movie|Music|PV|CM)\b/);
    const sm = text.match(/(\d+(?:\.\d+)?)\s*$/);
    seen.add(slug);
    items.push({
      slug,
      title,
      poster: /^https?:\/\//i.test(poster) ? poster : '',
      type: tm ? tm[1] : null,
      score: sm ? Number(sm[1]) : null
    });
  });
  return items;
}

async function main() {
  const pages = intArg(process.argv[2], 1);
  const db = getDb();
  const byWitanime = db.prepare('SELECT id FROM anime WHERE witanime_slug = ?');
  const bySlug = db.prepare('SELECT id, witanime_slug FROM anime WHERE slug = ?');
  const upd = db.prepare(`UPDATE anime SET title = @title, poster = @poster, type = @type, score = @score WHERE id = @id`);
  const ins = db.prepare(`INSERT INTO anime (slug, title, witanime_slug, poster, type, score, origin)
                          VALUES (@slug, @title, @witanime_slug, @poster, @type, @score, 'witanime')`);

  let inserted = 0, updated = 0, skipped = 0, totalCards = 0;
  let aborted = false;

  for (let page = 1; page <= pages; page++) {
    const url = pageUrl(page);
    let res;
    try {
      res = await fetchText(url);
    } catch (err) {
      console.error(`page ${page} fetch failed: ${err.message}`);
      break;
    }
    if (!res.ok) {
      console.error(`page ${page} -> HTTP ${res.status} (${url})`);
      if (page === 1) { console.error('first page failed; nothing inserted.'); aborted = true; break; }
      continue;
    }
    const items = parseBrowse(res.text);
    console.log(`page ${page} (${url}): ${items.length} cards` + (res.url !== url ? ` [final: ${res.url}]` : ''));
    if (!items.length) {
      const file = dumpDebug(`catalog-page-${page}`, res.text);
      console.error(`page ${page} parsed 0 cards from a[href*="witanime.site/anime/"] img cards — dumped first 3000 chars to ${file}; stopping.`);
      process.exitCode = 1;
      aborted = true;
      break;
    }
    totalCards += items.length;

    const tx = db.transaction(list => {
      for (const it of list) {
        const cur = byWitanime.get(it.slug);
        if (cur) {
          upd.run({ id: cur.id, title: it.title, poster: it.poster, type: it.type, score: it.score });
          updated++;
          continue;
        }
        /* `slug` is UNIQUE too: if a catalog row already owns this slug, keep both rows and prefix ours. */
        let slug = it.slug;
        const clash = bySlug.get(slug);
        if (clash) {
          if (clash.witanime_slug === it.slug) { updated++; continue; }
          slug = `witanime-${it.slug}`;
          if (bySlug.get(slug)) { skipped++; continue; }
        }
        ins.run({ slug, title: it.title, witanime_slug: it.slug, poster: it.poster, type: it.type, score: it.score });
        inserted++;
      }
    });
    tx(items);

    if (page < pages) await sleep(DELAY_MS);
  }

  const totals = db.prepare(`SELECT COUNT(*) AS total, SUM(origin = 'witanime') AS witanime, SUM(origin = 'catalog') AS catalog FROM anime`).get();
  console.log(`catalog harvest: ${totalCards} cards parsed over ${pages} page(s): inserted ${inserted}, updated ${updated}, skipped ${skipped}`);
  console.log(`total anime rows: ${totals.total} (witanime ${totals.witanime || 0}, catalog ${totals.catalog || 0})`);
  closeDb();
  if (aborted) process.exitCode = 1;
}

main();
