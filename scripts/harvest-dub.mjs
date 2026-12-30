#!/usr/bin/env node
// Arabic-dub catalog: harvest Arabic-dubbed anime from Anime4up (search: مدبلج) and map
// them onto the ANINOVA catalog. Writes dub.js (window.ANINOVA_DUB) used by both the
// browser (badges, filter, extra cards) and the watch pipeline (dub source resolution).
//   node scripts/harvest-dub.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from 'cheerio';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://animee4up.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* Source title (after stripping مدبلج) -> ANINOVA catalog id. Extras get a `dub-*` id. */
const MAP = {
  'bleach sennen kessen hen ketsubetsu tan': { id: 'a159322' },
  'bleach sennen kessen hen': { id: 'a116674' },
  'captain tsubasa season 2 junior youth hen': {
    id: 'dub-captain-tsubasa-season-2',
    extra: {
      titleAr: 'كابتن ماجد: الموسم الثاني — الشباب الصغار',
      titleEn: 'Captain Tsubasa Season 2: Junior Youth-hen (Arabic Dub)',
      year: 2023, format: 'TV', genres: ['أكشن', 'رياضي', 'مغامرة']
    }
  },
  'dr stone': { id: 'a105333' },
  'dungeon meshi': { id: 'a153518' },
  'fumetsu no anata e': { id: 'a114535' },
  'journey taiko arabia hantou de no kiseki to tatakai no monogatari': {
    id: 'dub-journey-taiko-arabia',
    extra: {
      titleAr: 'رحلة: جزيرة تايكو العربية — حكاية النضال من أجل البقاء',
      titleEn: 'Journey: Taiko Arabia Hantou de no Kiseki to Tatakai no Monogatari (Arabic Dub)',
      year: 2021, format: 'MOVIE', genres: ['أكشن', 'مغامرة', 'فانتازيا']
    }
  },
  'kimetsu no yaiba movie mugen ressha hen': { id: 'a112151' },
  'level 1 dakedo unique skill de saikyou desu': { id: 'a148465' },
  'mob psycho 100': { id: 'a21507' },
  'ousama ranking': { id: 'a113717' },
  'shiguang dailiren ii': { id: 'a136484' },
  'shiguang dailiren': { id: 'a126403' },
  'sono bisque doll wa koi wo suru': { id: 'a132405' }
};

function stripDub(s) {
  return String(s || '')
    .replace(/\s*(مدبلج(ة)?\s*(للعربية|للعربيه|بالعربية|بالعربيه)?|دبلجة\s*عربية|مدبلج\s*عربي)\s*$/u, '')
    .replace(/\s+/g, ' ').trim();
}

async function fetchHtml(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(25000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.text();
    } catch (err) {
      if (attempt === 2) throw err;
      await sleep(800 * (attempt + 1));
    }
  }
}

async function main() {
  /* 1. Search results for "مدبلج" (dedupe by href). */
  const searchHtml = await fetchHtml(`${BASE}/?search_param=animes&s=${encodeURIComponent('مدبلج')}`);
  const $s = load(searchHtml);
  const found = [];
  const seen = new Set();
  $s('a').each((_, a) => {
    const h = $s(a).attr('href') || '';
    const t = $s(a).text().replace(/\s+/g, ' ').trim();
    let dec = h;
    try { dec = decodeURIComponent(h); } catch {}
    if (!/\/anime\/[^/]+\/?$/.test(h) || !t || seen.has(h)) return;
    if (!/مدبلج/.test(dec + t)) return;
    seen.add(h);
    found.push({ url: h, text: t });
  });
  console.log(`[dub] search: ${found.length} dubbed anime found`);

  const entries = {};
  for (const item of found) {
    let html;
    try { html = await fetchHtml(item.url); } catch (err) { console.warn('[dub] skip', item.url, err.message); continue; }
    const $ = load(html);
    const h1 = $('h1').first().text().replace(/\s+/g, ' ').trim();
    const rawTitle = stripDub(h1 || item.text);
    const key = norm(rawTitle);
    const mapped = MAP[key];
    if (!mapped) { console.warn('[dub] no catalog mapping for:', rawTitle, '(' + key + ')'); continue; }

    const poster = $('img.thumbnail').first().attr('src') || $('img.imgInit').first().attr('src') || '';
    const synAr = $('.anime-story').first().text().replace(/\s+/g, ' ').trim();
    const epSeen = new Map();
    $('a[href*="/episode/"]').each((_, a) => {
      const h = $(a).attr('href') || '';
      let dec = h;
      try { dec = decodeURIComponent(h); } catch {}
      if (!/\/episode\//.test(h)) return;
      const txt = $(a).text().replace(/\s+/g, ' ').trim();
      const m = dec.match(/(?:الحلقة|الفلم|الفيلم)[\s\-_]*(\d+)/) || txt.match(/(?:الحلقة|الفلم|الفيلم)\s*(\d+)/);
      /* Single-file movie pages: /episode/فيلم-... with no number -> episode 1. */
      const n = m ? Number(m[1]) : (/\/episode\/[^/]*فيلم|الفلم|الفيلم|movie/i.test(dec + ' ' + txt) ? 1 : 0);
      if (!Number.isInteger(n) || n <= 0) return;
      if (!epSeen.has(n)) epSeen.set(n, { n, url: h, dub: /مدبلج/.test(dec) });
      else if (/مدبلج/.test(dec) && !epSeen.get(n).dub) epSeen.set(n, { n, url: h, dub: true });
    });
    const epNums = [...epSeen.keys()].sort((a, b) => a - b);
    if (!epNums.length) { console.warn('[dub] no episodes parsed for', rawTitle); continue; }
    const isMovie = mapped.extra ? mapped.extra.format === 'MOVIE' : (epNums.length === 1 && /movie/i.test(rawTitle));

    const e = {
      id: mapped.id,
      title: rawTitle,
      a4uUrl: item.url,
      poster,
      synAr: synAr || '',
      episodes: epNums,
      count: epNums.length,
      movie: isMovie,
      extra: mapped.extra || null,
      source: 'anime4up'
    };
    if (mapped.extra) {
      e.titleAr = mapped.extra.titleAr;
      e.titleEn = mapped.extra.titleEn;
      e.year = mapped.extra.year;
      e.format = mapped.extra.format;
      e.genres = mapped.extra.genres;
    }
    /* Prefer the version with more episodes if the same catalog id appears twice. */
    const prev = entries[mapped.id];
    if (!prev || e.count > prev.count) entries[mapped.id] = e;
    console.log(`[dub] ${mapped.id} <- ${rawTitle} | ${e.count} eps | extra=${!!e.extra}`);
    await sleep(500);
  }

  const out = { updated: new Date().toISOString().slice(0, 10), entries };
  const js = '/* Arabic-dub catalog (auto-generated by scripts/harvest-dub.mjs; source: anime4up). */\nwindow.ANINOVA_DUB = ' + JSON.stringify(out) + ';\n';
  fs.writeFileSync(path.join(ROOT, 'dub.js') + '.tmp', js, 'utf8');
  fs.renameSync(path.join(ROOT, 'dub.js') + '.tmp', path.join(ROOT, 'dub.js'));
  console.log(`[dub] wrote dub.js: ${Object.keys(entries).length} dubbed anime (${Object.values(entries).filter(e => e.extra).length} extras)`);
}

main().catch(err => { console.error('[dub] fatal:', err.stack || err); process.exit(1); });
