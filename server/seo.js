/* ANINOVA — SEO + discoverability:
   - per-anime server-rendered meta (title/description/canonical/Open Graph/Twitter)
   - JSON-LD (WebSite + SearchAction, TVSeries/Movie, BreadcrumbList, ItemList)
   - crawlable <noscript> catalog / episode links
   - /robots.txt, /sitemap.xml, /ads.txt, IndexNow key file
   - /anime/:id clean URLs (same index.html shell, hydrated by app.js) */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadCatalog } = require('./catalog');
const { db } = require('./db');

const ROOT = path.resolve(__dirname, '..');

const GENRE_AR = {
  Action: 'أكشن', Adventure: 'مغامرة', Comedy: 'كوميديا', Drama: 'دراما', Fantasy: 'فانتازيا',
  Horror: 'رعب', Mystery: 'غموض', Psychological: 'نفسي', Romance: 'رومانسية', 'Sci-Fi': 'خيال علمي',
  'Slice of Life': 'شريحة من الحياة', Sports: 'رياضي', Supernatural: 'خارق للطبيعة', Thriller: 'إثارة',
  Music: 'موسيقى', Mecha: 'ميكا', Military: 'عسكري', School: 'مدرسي', Ecchi: 'إيتشي', Isekai: 'إيسيكاي',
  'Mahou Shoujo': 'فتيات سحريات'
};
const STATUS_AR = { FINISHED: 'مكتمل', RELEASING: 'مستمر', NOT_YET_RELEASED: 'قريبًا', CANCELLED: 'ملغى', HIATUS: 'متوقف' };

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function escXml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
}
function appUrl() {
  return String(process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, '');
}
function jsonLdScript(obj) {
  return `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;
}
function absUrl(base, u) {
  const s = String(u || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  return `${base}${s.startsWith('/') ? '' : '/'}${s}`;
}

let templateCache = null;
function template() {
  if (templateCache == null) templateCache = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  return templateCache;
}

/* ------------------------- ads-config inspection ------------------------- */
function adsConfigInfo() {
  try {
    const code = fs.readFileSync(path.join(ROOT, 'ads-config.js'), 'utf8');
    const sandbox = { window: {} };
    vm.runInNewContext(code, sandbox, { timeout: 1200 });
    const cfg = sandbox.window.ANINOVA_ADS || {};
    const client = String((cfg.adsense && cfg.adsense.client) || '').trim();
    const m = /^ca-pub-(\d{10,25})$/.exec(client);
    const custom = Object.values(cfg.custom || {}).some(v => typeof v === 'string' && v.trim());
    const globalCode = typeof cfg.global === 'string' && cfg.global.trim();
    const slots = Object.values((cfg.adsense && cfg.adsense.slots) || {}).some(v => typeof v === 'string' && v.trim());
    const adsterra = Object.values((cfg.adsterra && cfg.adsterra.banners) || {}).filter(v => {
      const key = typeof v === 'string' ? v : (v && typeof v === 'object' ? v.key : '');
      return /^[A-Za-z0-9_-]{8,80}$/.test(String(key || '').trim());
    }).length;
    return {
      client: m ? client : '',
      pubId: m ? m[1] : '',
      custom: custom || !!globalCode,
      global: !!globalCode,
      slots,
      adsterra,
      configured: !!(m || custom || globalCode || adsterra)
    };
  } catch (e) {
    return { client: '', pubId: '', custom: false, global: false, slots: false, adsterra: 0, configured: false };
  }
}

function indexNowInfo() {
  const key = String(process.env.INDEXNOW_KEY || '').trim();
  const base = appUrl();
  let local = true;
  let host = '';
  try {
    const u = new URL(base);
    host = u.host;
    local = u.protocol !== 'https:' || /^(?:localhost|127\.|0\.0\.0\.0|\[::1\]|10\.|192\.168\.)/i.test(u.hostname) || /\.local$/i.test(u.hostname);
  } catch (e) {
    local = true;
  }
  return { key, enabled: !!key && !local, local, host };
}

/* ------------------------- plain-text endpoints ------------------------- */
function robotsTxt(req, res) {
  const base = appUrl();
  const lines = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /admin',
    'Disallow: /admin.html',
    'Disallow: /admin.js',
    'Disallow: /admin.css',
    'Disallow: /server/',
    'Disallow: /tools/',
    'Disallow: /data/',
    '',
    `Sitemap: ${base}/sitemap.xml`
  ];
  res.type('text/plain').setHeader('Cache-Control', 'public, max-age=3600');
  res.send(lines.join('\n') + '\n');
}

function sitemapXml(req, res) {
  const base = appUrl();
  const catalog = loadCatalog();
  const today = new Date().toISOString().slice(0, 10);
  const lastmod = /^\d{4}-\d{2}-\d{2}/.test(catalog.updated) ? catalog.updated.slice(0, 10) : today;

  /* Watch pages: admin-added mirrors (SQLite) + this week's aired episodes. */
  const watchKeys = new Set();
  try {
    for (const row of db.prepare('SELECT DISTINCT anime_id, ep_key FROM sources LIMIT 5000').all()) {
      if (row.anime_id && row.ep_key) watchKeys.add(`${row.anime_id}/${row.ep_key}`);
    }
  } catch (e) { /* sources table may not exist yet */ }
  for (const slot of Array.isArray(catalog.schedule) ? catalog.schedule : []) {
    if (Array.isArray(slot) && slot[0] && slot[1]) watchKeys.add(`${slot[0]}/${slot[1]}`);
  }

  const urls = [
    { loc: `${base}/`, lastmod, changefreq: 'daily', priority: '1.0' },
    ...Object.keys(catalog.anime).map(id => {
      const releasing = catalog.anime[id] && catalog.anime[id].status === 'RELEASING';
      return {
        loc: `${base}/anime/${encodeURIComponent(id)}`,
        lastmod,
        changefreq: releasing ? 'daily' : 'weekly',
        priority: releasing ? '0.9' : '0.8'
      };
    }),
    ...[...watchKeys].slice(0, 4000).map(key => ({
      loc: `${base}/watch/${key.split('/').map(encodeURIComponent).join('/')}`,
      lastmod,
      changefreq: 'daily',
      priority: '0.7'
    })),
    { loc: `${base}/about`, lastmod, changefreq: 'monthly', priority: '0.3' },
    { loc: `${base}/privacy`, lastmod, changefreq: 'yearly', priority: '0.2' },
    { loc: `${base}/terms`, lastmod, changefreq: 'yearly', priority: '0.2' },
    { loc: `${base}/dmca`, lastmod, changefreq: 'yearly', priority: '0.2' }
  ];
  const body = urls.map(u => `  <url>\n    <loc>${escXml(u.loc)}</loc>\n    <lastmod>${escXml(u.lastmod)}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`).join('\n');
  res.type('application/xml').setHeader('Cache-Control', 'public, max-age=1800');
  res.send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`);
}

function adsTxt(req, res) {
  const info = adsConfigInfo();
  const lines = [];
  const extra = String(process.env.ADS_TXT || '').replace(/\\n/g, '\n');
  extra.split(/\r?\n/).map(s => s.trim()).filter(Boolean).forEach(l => lines.push(l));
  if (info.pubId) lines.push(`google.com, pub-${info.pubId}, DIRECT, f08c47fec0942fa0`);
  if (!lines.length) lines.push('# ads.txt — ANINOVA: أضف معرّف AdSense في ads-config.js أو أسطر ADS_TXT في .env');
  res.type('text/plain').setHeader('Cache-Control', 'public, max-age=3600');
  res.send([...new Set(lines)].join('\n') + '\n');
}

function indexNowKeyFile(req, res, next) {
  const key = String(process.env.INDEXNOW_KEY || '').trim();
  if (key && req.path === `/${key}.txt`) {
    res.type('text/plain').setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(key);
  }
  next();
}

/* ------------------------- HTML rendering ------------------------- */
function renderShell({ title, description, canonical, robots, ogType, image, jsonLd, noscript }) {
  const base = appUrl();
  const metas = [
    `<link rel="canonical" href="${esc(canonical)}" />`,
    `<meta name="robots" content="${esc(robots)}" />`,
    `<meta property="og:site_name" content="أنمي نوفا — ANINOVA" />`,
    `<meta property="og:locale" content="ar_AR" />`,
    `<meta property="og:type" content="${esc(ogType)}" />`,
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
  const bv = String(process.env.BING_SITE_VERIFICATION || '').trim();
  if (gv) metas.push(`<meta name="google-site-verification" content="${esc(gv)}" />`);
  if (bv) metas.push(`<meta name="msvalidate.01" content="${esc(bv)}" />`);
  (jsonLd || []).forEach(obj => metas.push(jsonLdScript(obj)));

  let html = template();
  html = html.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${esc(title)}</title>`);
  html = html.replace(/<meta name="description" content="[^"]*"\s*\/?>/i, () => `<meta name="description" content="${esc(description)}" />`);
  html = html.replace(/<\/head>/i, () => `  ${metas.filter(Boolean).join('\n  ')}\n</head>`);
  if (noscript) html = html.replace(/(<canvas id="fx")/i, (m, p1) => `  ${noscript}\n  ${p1}`);
  return html;
}

function fallbackImage(catalog, base) {
  const first = Object.values(catalog.anime).find(a => a && a.banner) || Object.values(catalog.anime).find(a => a && a.poster);
  return first ? absUrl(base, first.banner || first.poster) : '';
}

function homePage(req, res) {
  const base = appUrl();
  const catalog = loadCatalog();
  const ids = Object.keys(catalog.anime);
  const title = 'أنمي نوفا — ANINOVA | دليل الأنمي العربي: حلقات، جدول أسبوعي ومقالات';
  const description = 'أنمي نوفا: دليلك لاكتشاف الأنمي — مكتبة عربية، جدول حلقات أسبوعي، مقالات ومراجعات، مشغّل حلقات متعدد السيرفرات، وحساب للتعليق.';
  const image = fallbackImage(catalog, base);
  const canonical = `${base}/`;

  const jsonLd = [
    {
      '@context': 'https://schema.org', '@type': 'WebSite',
      name: 'أنمي نوفا', alternateName: 'ANINOVA', url: canonical, inLanguage: 'ar', description,
      potentialAction: {
        '@type': 'SearchAction',
        target: { '@type': 'EntryPoint', urlTemplate: `${base}/?q={search_term_string}` },
        'query-input': 'required name=search_term_string'
      }
    },
    {
      '@context': 'https://schema.org', '@type': 'ItemList',
      name: 'مكتبة الأنمي في أنمي نوفا',
      numberOfItems: ids.length,
      itemListElement: ids.slice(0, 50).map((id, i) => ({
        '@type': 'ListItem', position: i + 1, url: `${base}/anime/${encodeURIComponent(id)}`,
        name: (catalog.anime[id] && (catalog.anime[id].titleAr || catalog.anime[id].titleEn)) || id
      }))
    }
  ];

  const sched = Array.isArray(catalog.schedule) ? catalog.schedule : [];
  const nowSec = Math.floor(Date.now() / 1000);
  const recentSched = sched.filter(r => r && r[2] <= nowSec && catalog.anime[r[0]]).slice(-12).reverse();
  const latestHtml = recentSched.length
    ? `<h2>أحدث الحلقات</h2><ul>${recentSched.map(r => {
      const a = catalog.anime[r[0]] || {};
      return `<li><a href="/anime/${esc(r[0])}?ep=${esc(r[1])}">${esc(a.titleAr || a.titleEn || r[0])} — الحلقة ${esc(r[1])}</a></li>`;
    }).join('')}</ul>`
    : '';
  const links = ids.slice(0, 120).map(id => {
    const a = catalog.anime[id] || {};
    const name = a.titleAr || a.titleEn || id;
    return `<li><a href="/anime/${esc(id)}">${esc(name)}</a>${a.year ? ` (${esc(a.year)})` : ''}</li>`;
  }).join('');
  const noscript = `<noscript>
    <div class="wrap" style="padding:24px 0;line-height:1.9">
      <h1>أنمي نوفا — دليل الأنمي العربي</h1>
      <p>${esc(description)}</p>
      ${latestHtml}
      <h2>مكتبة الأنمي (${ids.length} عنوان)</h2>
      <ul>${links}</ul>
      <p><a href="/sitemap.xml">خريطة الموقع الكاملة</a> · <a href="/about">من نحن</a> · <a href="/privacy">سياسة الخصوصية</a> · <a href="/terms">شروط الاستخدام</a> · <a href="/dmca">سياسة حقوق النشر (DMCA)</a></p>
    </div>
  </noscript>`;

  res.status(200).type('html').setHeader('Cache-Control', 'no-cache');
  res.send(renderShell({ title, description, canonical, robots: 'index,follow,max-image-preview:large', ogType: 'website', image, jsonLd, noscript }));
}

function animePage(req, res, next) {
  const id = String(req.params.id || '');
  const base = appUrl();
  const catalog = loadCatalog();
  if (!/^[a-z0-9_-]{1,40}$/i.test(id) || !Object.prototype.hasOwnProperty.call(catalog.anime, id)) return notFoundPage(req, res);

  const a = catalog.anime[id] || {};
  const name = a.titleAr || a.titleEn || id;
  const nameAlt = [a.titleEn, a.titleNative].filter(Boolean).join(' / ');
  const summaryAr = a.descriptionAr || a.synAr || a.description || '';
  const genreRaw = Array.isArray(a.genres) ? a.genres : [];
  const genreAr = genreRaw.map(g => GENRE_AR[g] || g);
  const statusAr = STATUS_AR[a.status] || '';
  const year = a.year ? String(a.year) : '';
  const eps = a.episodesTotal ? String(a.episodesTotal) : '';
  const platforms = Array.isArray(a.platforms) ? a.platforms.filter(p => p && /^https?:\/\//i.test(String(p.url || ''))) : [];

  const title = `${name}${year ? ` (${year})` : ''}${nameAlt ? ` — ${nameAlt}` : ''} | أنمي نوفا`;
  const parts = [`${name}${year ? ` (${year})` : ''}`];
  if (statusAr) parts.push(statusAr);
  if (eps) parts.push(`${eps} حلقة`);
  if (genreAr.length) parts.push(`التصنيفات: ${genreAr.slice(0, 4).join('، ')}`);
  const description = `${parts.join(' · ')}. معلومات، حلقات وسيرفرات مشاهدة، المنصات الرسمية، وتعليقات على أنمي نوفا.`.slice(0, 300);
  const canonical = `${base}/anime/${encodeURIComponent(id)}`;
  const poster = absUrl(base, a.poster || '');
  const banner = absUrl(base, a.banner || '');
  const image = poster || banner || fallbackImage(catalog, base);

  /* episode sources currently available from the admin panel */
  let epRows = [];
  try {
    epRows = db.prepare('SELECT ep_key, server, COUNT(*) AS n FROM sources WHERE anime_id = ? GROUP BY ep_key, server ORDER BY MIN(id) ASC').all(id);
  } catch (e) { epRows = []; }
  const epMap = new Map();
  for (const r of epRows) {
    if (!epMap.has(r.ep_key)) epMap.set(r.ep_key, []);
    if (r.server) epMap.get(r.ep_key).push(r.server);
  }
  const epKeys = [...epMap.keys()].sort((x, y) => {
    const nx = /^s/.test(x) ? 1e9 : +x;
    const ny = /^s/.test(y) ? 1e9 : +y;
    return nx - ny || x.localeCompare(y);
  });
  const epLinks = epKeys.map(k => {
    const label = /^s/.test(k) ? `حلقة خاصة (${esc(k)})` : `الحلقة ${esc(k)}`;
    const servers = epMap.get(k);
    return `<li>${label}${servers.length ? ` — سيرفرات: ${servers.map(esc).join('، ')}` : ''}</li>`;
  }).join('');

  const otherLinks = Object.keys(catalog.anime).filter(x => x !== id).slice(0, 12).map(x => {
    const o = catalog.anime[x] || {};
    return `<li><a href="/anime/${esc(x)}">${esc(o.titleAr || o.titleEn || x)}</a></li>`;
  }).join('');

  const sameAs = [];
  if (/^https?:\/\//i.test(String(a.anilistUrl || ''))) sameAs.push(a.anilistUrl);
  if (a.malId) sameAs.push(`https://myanimelist.net/anime/${encodeURIComponent(a.malId)}`);

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': a.format === 'MOVIE' ? 'Movie' : 'TVSeries',
      name,
      alternateName: [a.titleEn, a.titleNative].filter(Boolean),
      url: canonical,
      image: [poster, banner].filter(Boolean),
      description: String(summaryAr || description).slice(0, 1200),
      genre: genreRaw,
      inLanguage: 'ja',
      datePublished: year || undefined,
      numberOfEpisodes: a.episodesTotal || undefined,
      sameAs: sameAs.length ? sameAs : undefined
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: `${base}/` },
        { '@type': 'ListItem', position: 2, name, item: canonical }
      ]
    }
  ];

  const noscript = `<noscript>
    <div class="wrap" style="padding:24px 0;line-height:1.9">
      <h1>${esc(name)}${nameAlt ? ` — ${esc(nameAlt)}` : ''}</h1>
      <p>${esc(summaryAr || description)}</p>
      <ul>
        ${year ? `<li>سنة العرض: ${esc(year)}</li>` : ''}
        ${statusAr ? `<li>الحالة: ${esc(statusAr)}</li>` : ''}
        ${eps ? `<li>عدد الحلقات: ${esc(eps)}</li>` : ''}
        ${a.nextEpisode ? `<li>الحلقة القادمة: ${esc(a.nextEpisode)}</li>` : ''}
        ${genreAr.length ? `<li>التصنيفات: ${esc(genreAr.join('، '))}</li>` : ''}
        ${a.score ? `<li>التقييم: ${esc(a.score)} / 10</li>` : ''}
      </ul>
      ${platforms.length ? `<h2>مشاهدة رسمية</h2><ul>${platforms.map(p => `<li><a href="${esc(p.url)}" rel="nofollow noopener">${esc(p.site || p.url)}</a></li>`).join('')}</ul>` : ''}
      ${epLinks ? `<h2>حلقات متاحة على السيرفرات</h2><ul>${epLinks}</ul>` : ''}
      <h2>أنميات أخرى</h2>
      <ul>${otherLinks}</ul>
      <p><a href="/">الرئيسية</a> · <a href="/about">من نحن</a> · <a href="/privacy">سياسة الخصوصية</a> · <a href="/terms">شروط الاستخدام</a> · <a href="/dmca">سياسة حقوق النشر (DMCA)</a></p>
    </div>
  </noscript>`;

  res.status(200).type('html').setHeader('Cache-Control', 'no-cache');
  res.send(renderShell({
    title, description, canonical,
    robots: 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1',
    ogType: a.format === 'MOVIE' ? 'video.movie' : 'video.tv_show',
    image, jsonLd, noscript
  }));
}

function notFoundPage(req, res) {
  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>الصفحة غير موجودة — أنمي نوفا | ANINOVA</title>
  <meta name="robots" content="noindex,follow" />
  <meta name="theme-color" content="#05070f" />
  <link rel="stylesheet" href="/styles.css" />
</head>
<body class="legal-body">
  <div class="bg-orbs" aria-hidden="true"><span></span><span></span><span></span></div>
  <main class="wrap legal-page">
    <article class="glass legal-card">
      <h1>404 — الصفحة غير موجودة</h1>
      <p>الرابط الذي طلبته غير متاح أو تم حذفه. جرّب البحث في مكتبة الأنمي أو ارجع إلى الصفحة الرئيسية.</p>
      <p><a class="btn btn-primary sm" href="/">العودة إلى الرئيسية</a></p>
    </article>
  </main>
</body>
</html>`;
  res.status(404).type('html').send(html);
}

module.exports = {
  appUrl, adsConfigInfo, indexNowInfo,
  robotsTxt, sitemapXml, adsTxt, indexNowKeyFile,
  homePage, animePage, notFoundPage
};
