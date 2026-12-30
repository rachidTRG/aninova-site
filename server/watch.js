/* ANINOVA — episode watch pipeline (streaming DB: data/aninova.db).
   GET /api/watch/:slug/:number  -> { anime, episode, prev, next, sources }
   GET /watch/:slug/:number      -> RTL Arabic watch page (public/watch.html + public/js/player.js)
   Source tiers, in player order:
     1. mirrors      provider mega / fshare4, priority 10 (admin panel)
     2. hianime live provider hianime, priority 5, url stored as 'hianime:<episodeId>', m3u8 resolved per request
     3. witanime     provider witanime, priority 5, server srv1 first
   Dedupe key: (provider, server). Everything degrades: a tier that is down is skipped, never a blank page. */
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const { getDb, ROOT } = require('../lib/db.mjs');
const { PROVIDER_LABEL, buildEmbed } = require('../lib/providers.mjs');
const { loadCatalog } = require('./catalog');
const { resolveAnimeHeaven } = require('../lib/animeheaven.mjs');
const { resolveAnimerco } = require('../lib/animerco.mjs');
const { resolveAnime4up } = require('../lib/anime4up.mjs');
const { resolveMovieSources } = require('../lib/movies.mjs');

const SLUG_RE = /^[a-z0-9_-]{1,80}$/i;
const NUM_RE = /^\d{1,5}$/;

let hianime = null;
try { hianime = require('../lib/hianime.mjs'); } catch (e) { hianime = null; }

/* Arabic overlays generated at repo root (tracked): data-ar.js (titles/synopses) and dub.js (Arabic dub). */
const vm = require('node:vm');
const overlayCache = {};
function loadWindowVar(file, key) {
  const full = path.join(ROOT, file);
  let st;
  try { st = fs.statSync(full); } catch { return {}; }
  const c = overlayCache[file];
  if (c && c.mtimeMs === st.mtimeMs && c.size === st.size) return c.value;
  try {
    const sandbox = { window: {} };
    vm.runInNewContext(fs.readFileSync(full, 'utf8'), sandbox, { timeout: 5000 });
    const value = (sandbox.window && sandbox.window[key]) || {};
    overlayCache[file] = { mtimeMs: st.mtimeMs, size: st.size, value };
    return value;
  } catch (err) {
    console.warn('[watch] could not load', file + ':', err.message);
    return {};
  }
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function appUrl() {
  return String(process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, '');
}
function epTitle(ep) {
  const t = ep && ep.title ? String(ep.title).trim() : '';
  return t || `الحلقة ${ep.number}`;
}
function srvNum(server) {
  const m = /^srv(\d+)$/i.exec(String(server || ''));
  return m ? Number(m[1]) : 1000;
}

/* ------------------------- source resolution ------------------------- */
function storedSource(r) {
  const base = {
    id: r.id,
    provider: r.provider,
    kind: r.kind,
    server: r.server || r.provider,
    label: PROVIDER_LABEL[r.provider] || r.provider,
    quality: r.quality || null,
    audio: r.audio || 'sub',
    priority: Number(r.priority) || 5,
    url: r.url
  };
  if (r.provider === 'mega' || r.provider === 'fshare4') {
    let src = '';
    try { src = buildEmbed({ provider: r.provider, file_id: r.file_id, file_key: r.file_key }); } catch (e) { return null; }
    return { ...base, kind: 'iframe', server: r.provider, src };
  }
  if (r.provider === 'witanime') {
    if (!/^https?:\/\//i.test(String(r.url || ''))) return null;
    return { ...base, kind: 'iframe', src: r.url };
  }
  return null; /* hianime rows are expanded live below, never served from the stored placeholder */
}

/* Stored hianime row (url='hianime:<episodeId>') -> live m3u8 URLs, proxied through /api/stream.
   The resolved m3u8 is returned to the client for this request only and is never persisted. */
async function resolveHianime(row) {
  if (!hianime || typeof hianime.sources !== 'function') return [];
  const episodeId = String(row.file_id || String(row.url || '').replace(/^hianime:/i, '')).trim();
  if (!episodeId) return [];
  let streams;
  try { streams = await hianime.sources(episodeId); }
  catch (err) { console.warn('[watch] hianime unavailable:', err && err.message ? err.message : err); return []; }
  const out = [];
  (Array.isArray(streams) ? streams : []).forEach((s, i) => {
    const link = s && /^https?:\/\//i.test(String(s.url || '')) ? String(s.url) : '';
    if (!link) return;
    const referer = String(s.referer || 'https://hianime.to/');
    out.push({
      id: null,
      provider: 'hianime',
      kind: 'hls',
      server: `hls${i + 1}`,
      label: PROVIDER_LABEL.hianime,
      quality: s.quality ? String(s.quality) : null,
      audio: s.audio ? String(s.audio) : 'sub',
      priority: Number(row.priority) || 5,
      url: `hianime:${episodeId}`,
      src: `/api/stream?u=${encodeURIComponent(link)}&ref=${encodeURIComponent(referer)}`,
      referrer: referer
    });
  });
  return out;
}

async function buildSources(db, ep) {
  const rows = db.prepare('SELECT * FROM sources WHERE episode_id = ? AND alive = 1').all(ep.id);
  const mirrors = rows.filter(r => r.provider === 'mega' || r.provider === 'fshare4')
    .sort((a, b) => (Number(b.priority) || 0) - (Number(a.priority) || 0) || a.id - b.id);
  const hiRows = rows.filter(r => r.provider === 'hianime')
    .sort((a, b) => (Number(b.priority) || 5) - (Number(a.priority) || 5) || a.id - b.id);
  const witRows = rows.filter(r => r.provider === 'witanime')
    .sort((a, b) => (Number(b.priority) || 0) - (Number(a.priority) || 0) || srvNum(a.server) - srvNum(b.server) || a.id - b.id);

  const out = [];
  const seen = new Set();
  const push = s => {
    if (!s) return;
    const key = `${s.provider}|${s.server == null ? '' : s.server}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(s);
  };

  for (const r of mirrors) push(storedSource(r));           /* tier 3 elevated: admin mirrors first (priority 10) */
  for (const r of hiRows) for (const s of await resolveHianime(r)) push(s); /* tier 2: hianime live */
  for (const r of witRows) push(storedSource(r));           /* tier 1: witanime stored, srv1 first */

  return out;
}

const romajiCache = new Map();
async function getAniListTitles(anilistId) {
  const id = Number(anilistId);
  if (!Number.isInteger(id) || id <= 0) return [];
  if (romajiCache.has(id)) return romajiCache.get(id);
  try {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: 'query($id:Int){Media(id:$id,type:ANIME){title{romaji english}}}',
        variables: { id }
      }),
      signal: AbortSignal.timeout(4000)
    });
    if (!res.ok) return [];
    const json = await res.json();
    const t = json && json.data && json.data.Media && json.data.Media.title;
    const out = [t && t.romaji, t && t.english].filter(Boolean);
    romajiCache.set(id, out);
    return out;
  } catch {
    return [];
  }
}

/* ------------------------- payload ------------------------- */
async function buildPayload(slug, number) {
  const catalog = loadCatalog();
  let catAnime = catalog && catalog.anime ? catalog.anime[slug] : null;
  const AR = loadWindowVar('data-ar.js', 'ANINOVA_AR') || {};
  const DUB_ALL = loadWindowVar('dub.js', 'ANINOVA_DUB') || {};
  const DUB = DUB_ALL.entries || {};
  const dub = DUB[slug] || null;
  const ar = AR[slug] || null;
  if (!catAnime && dub) {
    catAnime = {
      titleEn: dub.titleEn || dub.title || slug,
      titleAr: dub.titleAr || '',
      poster: dub.poster || '',
      episodesTotal: dub.count || 0,
      format: dub.movie ? 'MOVIE' : 'TV'
    };
  }

  let db = null;
  try { db = getDb(); } catch { db = null; }
  const anime = db ? db.prepare('SELECT id, slug, title, poster, year, type, witanime_slug, ep_count FROM anime WHERE slug = ?').get(slug) : null;
  const ep = (db && anime) ? db.prepare('SELECT id, anime_id, number, title, witanime_path FROM episodes WHERE anime_id = ? AND number = ?').get(anime.id, number) : null;

  if (!anime && !catAnime) return null;
  if (!ep && !catAnime) return null;

  const prevRow = (db && anime) ? db.prepare('SELECT number FROM episodes WHERE anime_id = ? AND number < ? ORDER BY number DESC LIMIT 1').get(anime.id, number) : null;
  const nextRow = (db && anime) ? db.prepare('SELECT number FROM episodes WHERE anime_id = ? AND number > ? ORDER BY number ASC LIMIT 1').get(anime.id, number) : null;
  const sources = (db && ep) ? await buildSources(db, ep) : [];

  const hasArabic = sources.some(s => s.audio === 'ar-sub');
  if (!sources.length || !hasArabic) {
    const isMovie = (catAnime && catAnime.format === 'MOVIE') || Number(catAnime && catAnime.episodesTotal) === 1;
    const titles = [];
    const addTitle = t => { if (t && !titles.includes(t)) titles.push(t); };
    if (catAnime && catAnime.titleEn) {
      addTitle(catAnime.titleEn);
      if (!isMovie) {
        const colonPart = catAnime.titleEn.split(':')[0].trim();
        if (colonPart && colonPart !== catAnime.titleEn) addTitle(colonPart);
      }
    }
    if (catAnime && catAnime.anilistId) {
      for (const t of await getAniListTitles(catAnime.anilistId)) addTitle(t);
    }
    if (anime && anime.title) addTitle(anime.title);
    addTitle(slug.replace(/-/g, ' '));

    const [animercoSources, a4uSources, enSources] = await Promise.all([
      resolveAnimerco(titles, number, { isMovie }),
      resolveAnime4up(titles, number, { isMovie }),
      (!sources.length && !isMovie) ? resolveAnimeHeaven(titles, number) : Promise.resolve([])
    ]);
    for (const s of animercoSources) sources.push(s);
    for (const s of a4uSources) sources.push(s);
    for (const s of enSources) sources.push(s);

    if (!sources.length || (isMovie && number === 1 && !animercoSources.length && !a4uSources.length)) {
      if (number === 1 && (isMovie || !sources.length)) {
        const movSources = await resolveMovieSources(titles, catAnime ? catAnime.year : null);
        for (const s of movSources) sources.push(s);
      }
    }
  }

  /* Arabic dub tier: resolved live from Anime4up for catalog entries listed in dub.js. */
  if (dub && Array.isArray(dub.episodes) && dub.episodes.map(Number).includes(Number(number))) {
    const dubTitles = [];
    const addDubTitle = t => { if (t && !dubTitles.includes(t)) dubTitles.push(t); };
    addDubTitle(`${dub.title} مدبلج`);
    if (catAnime && catAnime.titleEn) addDubTitle(`${catAnime.titleEn} مدبلج`);
    try {
      const dubSources = await resolveAnime4up(dubTitles, Number(number), { isMovie: !!dub.movie, dubbed: true });
      for (const s of dubSources) {
        const srcKey = s.src || s.url;
        if (srcKey && !sources.some(x => (x.src || x.url) === srcKey)) sources.push(s);
      }
    } catch (err) {
      console.warn('[watch] arabic dub unavailable:', err && err.message ? err.message : err);
    }
  }
  sources.sort((a, b) => (b.priority || 0) - (a.priority || 0));

  const totalEps = Number((catAnime && catAnime.episodesTotal) || (anime && anime.ep_count) || (dub && dub.count) || 0);
  const prev = prevRow ? prevRow.number : (number > 1 ? number - 1 : null);
  const next = nextRow ? nextRow.number : (totalEps > 0 && number < totalEps ? number + 1 : null);
  const animeTitle = (ar && ar.t) || (dub && dub.titleAr) || (catAnime && (catAnime.titleAr || catAnime.titleEn || catAnime.titleNative)) || (anime && anime.title) || slug;

  return {
    anime: { slug, title: animeTitle, poster: (catAnime && catAnime.poster) || (anime && anime.poster) || (dub && dub.poster) || '', dub: !!dub },
    episode: { number, title: ep ? epTitle(ep) : `الحلقة ${number}` },
    prev,
    next,
    sources
  };
}

function dbUnavailable(res, err) {
  console.error('[watch] database error:', err && err.message ? err.message : err);
  return res.status(503).json({ error: 'قاعدة بيانات البث غير مهيأة بعد — شغّل node db/init.mjs.' });
}

/* ------------------------- GET /api/watch/:slug/:number ------------------------- */
const apiRouter = express.Router();
apiRouter.get('/:slug/:number', async (req, res) => {
  const slug = String(req.params.slug || '');
  const number = String(req.params.number || '');
  if (!SLUG_RE.test(slug) || !NUM_RE.test(number)) return res.status(400).json({ error: 'طلب غير صالح.' });
  let payload;
  try { payload = await buildPayload(slug, Number(number)); }
  catch (err) { return dbUnavailable(res, err); }
  if (!payload) return res.status(404).json({ error: 'الحلقة غير متوفرة.' });
  res.setHeader('Cache-Control', 'no-store');
  res.json(payload);
});

/* ------------------------- SSR template ------------------------- */
let tplCache = { mtimeMs: -1, size: -1, html: '' };
function template() {
  const file = path.join(ROOT, 'public', 'watch.html');
  let stat = null;
  try { stat = fs.statSync(file); } catch (e) { return ''; }
  if (tplCache.html && tplCache.mtimeMs === stat.mtimeMs && tplCache.size === stat.size) return tplCache.html;
  tplCache = { mtimeMs: stat.mtimeMs, size: stat.size, html: fs.readFileSync(file, 'utf8') };
  return tplCache.html;
}
function jsonLdScript(obj) {
  return `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;
}

function renderNotFound(res, slug, number) {
  const html = template();
  if (!html) return res.status(404).type('text/plain').send('Not found');
  const base = appUrl();
  const canonical = `${base}/watch/${encodeURIComponent(slug)}/${encodeURIComponent(number)}`;
  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, () => '<title>الحلقة غير متوفرة | أنمي نوفا — ANINOVA</title>');
  out = out.replace(/<meta name="description" content="[^"]*"\s*\/?>/i, () => '<meta name="description" content="هذه الحلقة غير متوفرة على أنمي نوفا — جرّب البحث في المكتبة أو العودة إلى الرئيسية." />');
  out = out.replace('<!--SEO-->', () => `<meta name="robots" content="noindex,follow" />\n  <link rel="canonical" href="${esc(canonical)}" />`);
  out = out.replace('<!--H1-->', () => 'الحلقة غير متوفرة');
  out = out.replace('<!--SUB-->', () => 'هذا الرابط لا يطابق حلقة مفهرسة.');
  out = out.replace('<!--NAV-->', () => '<a href="/">العودة إلى الرئيسية</a>');
  out = out.replace('<!--PAYLOAD-->', () => '<script>window.__WATCH__ = null;</script>');
  res.status(404).type('html').setHeader('Cache-Control', 'no-cache');
  return res.send(out);
}

/* ------------------------- GET /watch/:slug/:number ------------------------- */
const pageRouter = express.Router();
pageRouter.get('/:slug/:number', async (req, res, next) => {
  const slug = String(req.params.slug || '');
  const number = String(req.params.number || '');
  if (!SLUG_RE.test(slug) || !NUM_RE.test(number)) return next();

  let payload;
  try { payload = await buildPayload(slug, Number(number)); }
  catch (err) {
    if (err && /not found/i.test(err.message || '')) return res.status(503).type('html').send('<!DOCTYPE html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>الموقع قيد التهيئة</title><body style="background:#05070f;color:#eef1ff;font-family:sans-serif;padding:40px;text-align:center"><h1>الموقع قيد التهيئة</h1><p>قاعدة بيانات البث غير مهيأة بعد. شغّل <code>node db/init.mjs</code> ثم أعد المحاولة.</p></body></html>');
    return next(err);
  }
  if (!payload) return renderNotFound(res, slug, number);

  const html = template();
  if (!html) return res.status(404).type('text/plain').send('Watch template missing: public/watch.html');

  const base = appUrl();
  const canonical = `${base}/watch/${encodeURIComponent(slug)}/${encodeURIComponent(number)}`;
  const animeTitle = payload.anime.title;
  const epName = payload.episode.title;
  const title = `${animeTitle} — ${epName} | مشاهدة مباشرة | أنمي نوفا`;
  const mirrorCount = payload.sources.length;
  const description = `مشاهدة ${epName} من أنمي ${animeTitle} مترجمة${payload.anime.dub ? ' ومدبلجة' : ''} عربيًا أونلاين. ${mirrorCount ? `${mirrorCount} سيرفر مشاهدة متاح الآن.` : 'لا توجد سيرفرات متاحة حاليًا.'} المصادر من مواقع خارجية، الموقع لا يستضيف ملفات.`.slice(0, 300);
  const image = payload.anime.poster || '';

  const metas = [
    `<link rel="canonical" href="${esc(canonical)}" />`,
    `<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1" />`,
    `<meta property="og:site_name" content="أنمي نوفا — ANINOVA" />`,
    `<meta property="og:locale" content="ar_AR" />`,
    `<meta property="og:type" content="video.episode" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:url" content="${esc(canonical)}" />`,
    image ? `<meta property="og:image" content="${esc(image)}" />` : '',
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(description)}" />`,
    image ? `<meta name="twitter:image" content="${esc(image)}" />` : ''
  ].filter(Boolean);

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'TVEpisode',
      name: `${animeTitle} — ${epName}`,
      url: canonical,
      ...(image ? { image } : {}),
      description,
      episodeNumber: payload.episode.number,
      inLanguage: 'ar',
      partOfSeries: { '@type': 'TVSeries', name: animeTitle, url: `${base}/anime/${encodeURIComponent(slug)}` },
      potentialAction: { '@type': 'WatchAction', target: canonical }
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: `${base}/` },
        { '@type': 'ListItem', position: 2, name: animeTitle, item: `${base}/anime/${encodeURIComponent(slug)}` },
        { '@type': 'ListItem', position: 3, name: epName, item: canonical }
      ]
    }
  ];

  const watchHref = n => `/watch/${encodeURIComponent(slug)}/${encodeURIComponent(n)}`;
  const nav = [
    payload.prev != null ? `<a href="${watchHref(payload.prev)}" rel="prev">→ الحلقة ${esc(payload.prev)}</a>` : '<span class="is-off">الحلقة الأولى</span>',
    `<a href="/anime/${encodeURIComponent(slug)}">كل الحلقات</a>`,
    payload.next != null ? `<a href="${watchHref(payload.next)}" rel="next">الحلقة ${esc(payload.next)} ←</a>` : '<span class="is-off">آخر حلقة</span>'
  ].join('');

  const crumbs = `<a href="/">الرئيسية</a><span class="sep">›</span><a href="/anime/${encodeURIComponent(slug)}">${esc(animeTitle)}</a><span class="sep">›</span><span>${esc(epName)}</span>`;

  const payloadJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${esc(title)}</title>`);
  out = out.replace(/<meta name="description" content="[^"]*"\s*\/?>/i, () => `<meta name="description" content="${esc(description)}" />`);
  out = out.replace('<!--SEO-->', () => metas.join('\n  ') + '\n  ' + jsonLd.map(jsonLdScript).join('\n  '));
  out = out.replace('<!--H1-->', () => `${esc(animeTitle)} — ${esc(epName)}`);
  out = out.replace('<!--SUB-->', () => `${esc(payload.anime.slug)} · ${payload.sources.length ? `${payload.sources.length} سيرفر متاح` : 'لا توجد سيرفرات متاحة حاليًا'}`);
  out = out.replace('<!--NAV-->', () => nav);
  out = out.replace('<!--CRUMBS-->', () => crumbs);
  out = out.replace('<!--PAYLOAD-->', () => `<script>window.__WATCH__ = ${payloadJson};</script>`);
  out = out.replace(/<img id="side-poster"[^>]*>/i, () => `<img id="side-poster" alt="${esc(animeTitle)}" src="${esc(image)}" referrerpolicy="no-referrer" />`);

  res.status(200).type('html').setHeader('Cache-Control', 'no-cache');
  return res.send(out);
});

module.exports = { apiRouter, pageRouter, buildPayload };
