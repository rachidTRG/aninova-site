/* ANINOVA — standalone episode pages: /watch/<id>/<ep> (SSR meta + JSON-LD) and
   GET /api/watch/<id>/<ep> (anime + episode + prioritized mirrors).
   Mirrors come from the admin panel (SQLite) first, then the optional sources.js file;
   when a chapter has no mirrors yet, official catalogue links are offered as fallback. */
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { db } = require('./db');
const { loadCatalog } = require('./catalog');
const { normalizeSafe, labelFor } = require('./providers');

const ROOT = path.resolve(__dirname, '..');
const SLUG_RE = /^[a-z0-9_-]{1,40}$/i;
const EP_RE = /^(?:\d{1,6}|s\d{1,4})$/;

function appUrl() {
  return String(process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, '');
}
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function epLabel(key) {
  const m = /^s(\d+)$/i.exec(key);
  return m ? `حلقة خاصة ${m[1]}` : `الحلقة ${key}`;
}
function referrerFor(url) {
  const forced = String(process.env.STREAM_DEFAULT_REFERER || '').trim();
  if (forced) return forced;
  try { return new URL(url).origin; } catch (e) { return appUrl(); }
}

/* ------------------------- episode list (server twin of app.js episodesOf) ------------------------- */
function episodesOf(catalog, id) {
  const a = catalog.anime[id] || {};
  const total = Number(a.episodesTotal) || 0;
  const byN = new Map();
  const specials = [];
  for (const e of Array.isArray(a.streamEps) ? a.streamEps : []) {
    if (!e || typeof e !== 'object') continue;
    const n = Number(e.n) || 0;
    if (n > 0) { if (!byN.has(n)) byN.set(n, e); }
    else specials.push(e);
  }
  let maxN = total;
  byN.forEach((_, n) => { if (n > maxN) maxN = n; });
  for (const row of Array.isArray(catalog.schedule) ? catalog.schedule : []) {
    if (Array.isArray(row) && row[0] === id) {
      const n = Number(row[1]) || 0;
      if (n > maxN) maxN = n;
    }
  }
  const list = [];
  specials.forEach((e, i) => list.push({
    n: 0, key: `s${i + 1}`,
    title: String(e.title || `حلقة خاصة ${i + 1}`).replace(/^Special\s+(\d+)$/i, 'حلقة خاصة $1'),
    thumb: String(e.thumb || ''), url: String(e.url || ''), site: String(e.site || '')
  }));
  for (let n = 1; n <= maxN; n++) {
    const s = byN.get(n);
    list.push({
      n, key: String(n),
      title: s ? String(s.title || '') : '',
      thumb: s ? String(s.thumb || '') : '',
      url: s ? String(s.url || '') : '',
      site: s ? String(s.site || '') : ''
    });
  }
  return list;
}

/* ------------------------- optional sources.js fallback (owner content, never from a request) ------------------------- */
let fileCache = { mtimeMs: -1, size: -1, map: null };
function fileSourceMap() {
  const file = path.join(ROOT, 'sources.js');
  let stat = null;
  try { stat = fs.statSync(file); } catch (e) { fileCache = { mtimeMs: -1, size: -1, map: {} }; return fileCache.map; }
  if (fileCache.map && fileCache.mtimeMs === stat.mtimeMs && fileCache.size === stat.size) return fileCache.map;
  let map = {};
  try {
    const sandbox = { window: {} };
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), sandbox, { timeout: 1000 });
    const raw = sandbox.window.ANINOVA_SOURCES;
    map = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch (err) {
    console.error('[watch] could not read sources.js:', err.message);
    map = {};
  }
  fileCache = { mtimeMs: stat.mtimeMs, size: stat.size, map };
  return map;
}

/* ------------------------- mirror collection (admin DB first, then sources.js) ------------------------- */
function collectSources(id, epKey) {
  const out = [];
  const seen = new Set();
  const push = (source, extra) => {
    if (!source || !source.url || seen.has(source.url)) return;
    seen.add(source.url);
    out.push({ ...source, ...(extra || {}) });
  };

  let rows = [];
  try {
    rows = db.prepare('SELECT id, server, url FROM sources WHERE anime_id = ? AND ep_key = ? ORDER BY id ASC').all(id, epKey);
  } catch (e) { rows = []; }
  for (const row of rows) {
    const p = normalizeSafe(row.url, row.server || '');
    if (!p) continue;
    push({
      id: row.id,
      server: p.server === 'custom' && row.server ? String(row.server) : p.server,
      label: p.server === 'custom' && row.server ? labelFor(row.server) : p.label,
      url: p.url,
      embedUrl: p.embedUrl || '',
      kind: p.kind,
      referrer: referrerFor(p.url),
      origin: 'admin'
    });
  }

  const entry = fileSourceMap()[id];
  let raw = null;
  if (Array.isArray(entry)) raw = epKey === '1' ? entry : null;
  else if (entry && typeof entry === 'object') raw = entry[epKey] || entry[String(epKey)];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const rawUrl = typeof item === 'string' ? item : item && item.url;
      if (!rawUrl) continue;
      const hint = typeof item === 'object' && item ? String(item.server || '') : '';
      const p = normalizeSafe(rawUrl, hint);
      if (!p) continue;
      push({
        id: null,
        server: p.server === 'custom' && hint ? hint.toLowerCase() : p.server,
        label: p.server === 'custom' && hint ? labelFor(hint) : p.label,
        url: p.url,
        embedUrl: p.embedUrl || '',
        kind: p.kind,
        referrer: referrerFor(p.url),
        origin: 'file'
      });
    }
  }
  return out;
}

/* ------------------------- payload shared by the API and the SSR page ------------------------- */
function buildPayload(id, epKey) {
  const catalog = loadCatalog();
  const a = catalog.anime[id];
  if (!a) return null;
  const list = episodesOf(catalog, id);
  const idx = list.findIndex(e => e.key === epKey);
  const sources = collectSources(id, epKey);
  const epInfo = idx >= 0 ? list[idx] : null;

  /* Official catalogue destinations are always offered as a last-resort tab
     (a link, not an extracted video stream). */
  if (epInfo && /^https:\/\//i.test(epInfo.url)) {
    const p = normalizeSafe(epInfo.url);
    if (p && !sources.some(s => s.url === p.url)) {
      sources.push({
        id: null,
        server: p.server,
        label: epInfo.site || p.label,
        url: p.url,
        embedUrl: p.embedUrl || '',
        kind: p.kind,
        referrer: referrerFor(p.url),
        origin: 'official',
        official: true
      });
    }
  }

  const platforms = (Array.isArray(a.platforms) ? a.platforms : [])
    .filter(p => p && /^https?:\/\//i.test(String(p.url || '')))
    .map(p => ({ site: String(p.site || p.url), url: String(p.url) }));

  const navKey = (e) => e ? { key: e.key, label: epLabel(e.key), title: e.title || '' } : null;
  const exists = idx >= 0 || sources.length > 0;

  return {
    exists,
    anime: {
      slug: id,
      title: String(a.titleEn || a.titleAr || id),
      titleAr: String(a.titleAr || ''),
      titleEn: String(a.titleEn || ''),
      poster: String(a.poster || ''),
      banner: String(a.banner || ''),
      year: Number(a.year) || null,
      episodesTotal: Number(a.episodesTotal) || 0,
      status: String(a.status || ''),
      format: String(a.format || '')
    },
    episode: {
      key: epKey,
      number: epInfo && epInfo.n ? epInfo.n : null,
      label: epLabel(epKey),
      title: epInfo ? epInfo.title : '',
      thumb: epInfo ? epInfo.thumb : '',
      officialUrl: epInfo ? epInfo.url : '',
      officialSite: epInfo ? epInfo.site : ''
    },
    sources,
    platforms,
    nav: {
      prev: idx > 0 ? navKey(list[idx - 1]) : null,
      next: idx >= 0 && idx < list.length - 1 ? navKey(list[idx + 1]) : null
    },
    episodeCount: list.length
  };
}

/* ------------------------- GET /api/watch/:slug/:number ------------------------- */
const apiRouter = express.Router();
apiRouter.get('/:slug/:number', (req, res) => {
  const slug = String(req.params.slug || '');
  const number = String(req.params.number || '');
  if (!SLUG_RE.test(slug) || !EP_RE.test(number)) {
    return res.status(400).json({ error: 'معرّف أنمي أو حلقة غير صالح.' });
  }
  const payload = buildPayload(slug, number);
  if (!payload || !payload.exists) return res.status(404).json({ error: 'الحلقة غير موجودة.' });
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    anime: payload.anime,
    episode: payload.episode,
    sources: payload.sources,
    platforms: payload.platforms,
    nav: payload.nav,
    episodeCount: payload.episodeCount
  });
});

/* ------------------------- SSR shell ------------------------- */
let watchTemplate = { mtimeMs: -1, size: -1, html: '' };
function template() {
  const file = path.join(ROOT, 'watch.html');
  let stat = null;
  try { stat = fs.statSync(file); } catch (e) { return ''; }
  if (watchTemplate.html && watchTemplate.mtimeMs === stat.mtimeMs && watchTemplate.size === stat.size) return watchTemplate.html;
  watchTemplate = { mtimeMs: stat.mtimeMs, size: stat.size, html: fs.readFileSync(file, 'utf8') };
  return watchTemplate.html;
}

function jsonLdScript(obj) {
  return `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;
}

/* ------------------------- GET /watch/:slug/:number (SEO-injected page) ------------------------- */
const pageRouter = express.Router();
pageRouter.get('/:slug/:number', (req, res, next) => {
  const slug = String(req.params.slug || '');
  const number = String(req.params.number || '');
  if (!SLUG_RE.test(slug) || !EP_RE.test(number)) return next();

  const payload = buildPayload(slug, number);
  const base = appUrl();
  const canonical = `${base}/watch/${encodeURIComponent(slug)}/${encodeURIComponent(number)}`;
  const html = template();
  if (!html) return next();

  /* Unknown anime/episode: keep the watch shell (friendly in-page message) but answer 404 + noindex. */
  if (!payload || !payload.exists) {
    let out = html;
    out = out.replace(/<title>[\s\S]*?<\/title>/i, () => '<title>الحلقة غير موجودة | أنمي نوفا</title>');
    out = out.replace(/<meta name="description" content="[^"]*"\s*\/?>/i, () => '<meta name="description" content="الحلقة المطلوبة غير موجودة على أنمي نوفا — تصفّح الأنيميشن من الصفحة الرئيسية." />');
    out = out.replace('<!--SEO-->', () => `  <meta name="robots" content="noindex,follow" />\n  <link rel="canonical" href="${esc(canonical)}" />`);
    out = out.replace('<!--NOSCRIPT-->', () => '<noscript><div class="wrap" style="padding:24px 0;line-height:1.9"><h1>الحلقة غير موجودة</h1><p><a href="/">العودة إلى الرئيسية</a> · <a href="/sitemap.xml">خريطة الموقع</a></p></div></noscript>');
    out = out.replace('<!--PAYLOAD-->', () => '<script>window.__ANINOVA_WATCH__ = null;</script>');
    res.status(404).type('html').setHeader('Cache-Control', 'no-cache');
    return res.send(out);
  }

  const name = payload.anime.titleAr || payload.anime.title;
  const epLabelText = payload.episode.label;
  const epTitle = payload.episode.title ? ` — ${payload.episode.title}` : '';
  const title = `مشاهدة ${epLabelText} من ${name}${epTitle} | أنمي نوفا`;
  const serverNames = payload.sources.filter(s => s.origin !== 'official').map(s => s.label);
  const description = [
    `مشاهدة ${epLabelText} من ${name} على أنمي نوفا`,
    serverNames.length ? `عبر ${[...new Set(serverNames)].slice(0, 4).join('، ')}` : 'مع روابط المنصات الرسمية',
    payload.anime.episodesTotal ? `— ${payload.anime.episodesTotal} حلقة` : ''
  ].filter(Boolean).join(' ').slice(0, 300);
  const image = payload.episode.thumb || payload.anime.poster || payload.anime.banner || '';

  const metas = [
    `<link rel="canonical" href="${esc(canonical)}" />`,
    `<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1" />`,
    `<meta property="og:site_name" content="أنمي نوفا — ANINOVA" />`,
    `<meta property="og:locale" content="ar_AR" />`,
    `<meta property="og:type" content="video.other" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:url" content="${esc(canonical)}" />`,
    image ? `<meta property="og:image" content="${esc(image)}" />` : '',
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(description)}" />`,
    image ? `<meta name="twitter:image" content="${esc(image)}" />` : ''
  ];
  const gv = String(process.env.GOOGLE_SITE_VERIFICATION || '').trim();
  if (gv) metas.push(`<meta name="google-site-verification" content="${esc(gv)}" />`);

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': payload.anime.format === 'MOVIE' ? 'Movie' : 'TVEpisode',
      name: `${name} — ${epLabelText}${payload.episode.title ? `: ${payload.episode.title}` : ''}`,
      url: canonical,
      image: image || undefined,
      description,
      episodeNumber: payload.episode.number || undefined,
      partOfSeries: payload.anime.format === 'MOVIE' ? undefined : {
        '@type': 'TVSeries',
        name,
        url: `${base}/anime/${encodeURIComponent(slug)}`,
        numberOfEpisodes: payload.anime.episodesTotal || undefined
      },
      partOf: payload.anime.format === 'MOVIE' ? {
        '@type': 'Movie', name, url: `${base}/anime/${encodeURIComponent(slug)}`
      } : undefined
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: `${base}/` },
        { '@type': 'ListItem', position: 2, name, item: `${base}/anime/${encodeURIComponent(slug)}` },
        { '@type': 'ListItem', position: 3, name: epLabelText, item: canonical }
      ]
    }
  ];

  const mirrorLinks = payload.sources.map(s =>
    `<li><a href="${esc(s.official ? s.url : (s.embedUrl || s.url))}" rel="nofollow noopener">${esc(s.label)}</a></li>`
  ).join('');
  const navLinks = [payload.nav.prev, payload.nav.next].filter(Boolean)
    .map(n => `<li><a href="/watch/${encodeURIComponent(slug)}/${encodeURIComponent(n.key)}">${esc(n.label)}</a></li>`).join('');
  const noscript = `<noscript>
    <div class="wrap" style="padding:24px 0;line-height:1.9">
      <h1>${esc(name)} — ${esc(epLabelText)}</h1>
      <p>${esc(description)}</p>
      ${mirrorLinks ? `<h2>سيرفرات المشاهدة</h2><ul>${mirrorLinks}</ul>` : ''}
      ${payload.platforms.length ? `<h2>مشاهدة رسمية</h2><ul>${payload.platforms.map(p => `<li><a href="${esc(p.url)}" rel="nofollow noopener">${esc(p.site)}</a></li>`).join('')}</ul>` : ''}
      ${navLinks ? `<h2>حلقات أخرى</h2><ul>${navLinks}</ul>` : ''}
      <p><a href="/anime/${encodeURIComponent(slug)}">صفحة ${esc(name)}</a> · <a href="/">الرئيسية</a> · <a href="/sitemap.xml">خريطة الموقع</a></p>
    </div>
  </noscript>`;

  const payloadJson = JSON.stringify({
    anime: payload.anime,
    episode: payload.episode,
    sources: payload.sources,
    platforms: payload.platforms,
    nav: payload.nav,
    episodeCount: payload.episodeCount
  }).replace(/</g, '\\u003c');

  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${esc(title)}</title>`);
  out = out.replace(/<meta name="description" content="[^"]*"\s*\/?>/i, () => `<meta name="description" content="${esc(description)}" />`);
  out = out.replace('<!--SEO-->', () => `  ${metas.filter(Boolean).join('\n  ')}\n  ${jsonLd.map(jsonLdScript).join('\n  ')}`);
  out = out.replace('<!--NOSCRIPT-->', () => noscript);
  out = out.replace('<!--PAYLOAD-->', () => `<script>window.__ANINOVA_WATCH__ = ${payloadJson};</script>`);

  res.status(200).type('html').setHeader('Cache-Control', 'no-cache');
  res.send(out);
});

module.exports = { apiRouter, pageRouter };
