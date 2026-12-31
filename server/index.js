/* ANINOVA — application server: static site + SSR meta/SEO + auth/comments/sources/admin APIs. */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

/* Load .env before any other module reads process.env */
const envPath = path.join(ROOT, '.env');
if (fs.existsSync(envPath)) {
  try { process.loadEnvFile(envPath); } catch (err) { console.warn('[env] could not load .env:', err.message); }
}

/* Fresh-host bootstrap: on hosts where data/ is not shipped (Render, Docker, any clean
   checkout) the streaming DB is missing. Create data/aninova.db + seed the catalog from
   data.js before the watch routes load, so /watch works on first boot with zero manual steps. */
try {
  const { DB_PATH: STREAM_DB } = require('../lib/db.mjs');
  if (!fs.existsSync(STREAM_DB)) {
    console.log('[init] streaming DB missing — creating', STREAM_DB);
    require('node:child_process').execFileSync(process.execPath, [path.join(ROOT, 'db', 'init.mjs')], { cwd: ROOT, stdio: 'inherit', env: process.env });
  }
} catch (err) {
  console.warn('[init] streaming DB bootstrap skipped:', err && err.message ? err.message : err);
}

const express = require('express');
const compression = require('compression');
const { db, DB_PATH } = require('./db');
const authRoutes = require('./auth');
const commentRoutes = require('./comments');
const { smtpConfigured } = require('./mail');
const { publicRouter: sourcesPublic, adminRouter: sourcesAdmin } = require('./sources');
const watchRoutes = require('./watch');
const streamRoutes = require('./proxy.mjs').default; /* T3: referer-injecting HLS proxy */
const { loadCatalog, DATA_FILE: CATALOG_FILE } = require('./catalog');
const { startScheduler } = require('./sync');
const seo = require('./seo');
const pages = require('./pages');

const app = express();
const PORT = Number(process.env.PORT || 3000);

if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(compression());

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

/* Keep server code, env files, database and tooling off the public web. */
app.use((req, res, next) => {
  if (/^\/(?:server|tools|data|node_modules|lib|db|scripts|test|debug)(?:\/|$)/i.test(req.path) ||
      /^\/(?:\.env|\.git|\.sync\.lock|package(?:-lock)?\.json|README\.md|OPENCODE\.md|\.gitignore)/i.test(req.path)) {
    return res.status(404).type('text/plain').send('Not found');
  }
  next();
});

/* ------------------------- SEO plain endpoints ------------------------- */
app.get('/robots.txt', seo.robotsTxt);
app.get('/sitemap.xml', seo.sitemapXml);
app.get('/ads.txt', seo.adsTxt);
app.use(seo.indexNowKeyFile);

/* ------------------------- API ------------------------- */
app.use(express.json({ limit: '256kb' }));
app.get('/api/health', (req, res) => res.json({ ok: true, service: 'aninova', time: new Date().toISOString() }));
app.use('/api/auth', authRoutes);
app.use('/api/comments', commentRoutes);
app.use('/api/sources', sourcesPublic);
app.use('/api/watch', watchRoutes.apiRouter);
app.use('/api/stream', streamRoutes);
app.use('/api/admin', sourcesAdmin);
app.use('/api', (req, res) => res.status(404).json({ error: 'المسار غير موجود.' }));

/* ------------------------- HTML pages (SEO-injected) ------------------------- */
app.get('/', seo.homePage);
app.get('/anime/:id', seo.animePage);
app.use('/watch', watchRoutes.pageRouter);
app.get('/privacy', pages.privacy);
app.get('/terms', pages.terms);
app.get('/about', pages.about);
app.get('/dmca', pages.dmca);
app.get(['/admin', '/admin/'], (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(ROOT, 'admin.html'));
});
/* Catalog data (auto-updated by the daily sync) — served with no-cache so browsers get new episodes. */
app.get('/data.js', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.type('application/javascript; charset=utf-8');
  res.sendFile(CATALOG_FILE, err => { if (err && !res.headersSent) res.status(404).type('text/plain').send('Not found'); });
});
app.get('/index.html', (req, res) => res.redirect(301, '/'));

/* ------------------------- static assets ------------------------- */
app.use(express.static(ROOT, {
  index: false,
  dotfiles: 'deny',
  setHeaders(res, filePath) {
    if (/\.(?:html|js|css)$/i.test(filePath)) res.setHeader('Cache-Control', 'no-cache');
  }
}));

app.use((req, res) => {
  if (req.method === 'GET' && req.accepts('html')) return seo.notFoundPage(req, res);
  res.status(404).type('text/plain').send('Not found');
});

/* Error handler: JSON parse errors / oversized bodies / unexpected failures */
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'الطلب كبير جدًا.' });
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'صيغة الطلب غير صحيحة.' });
  console.error('[server] error:', err);
  res.status(500).json({ error: 'خطأ داخلي في الخادم.' });
});

let scheduler = null;

/* Listen whenever this file is the entrypoint (`node server/index.js`, the Docker CMD).
   Only a host that require()s the app (e.g. a serverless wrapper) gets the Express app back. */
if (require.main !== module) {
  module.exports = app;
} else {
  const server = app.listen(PORT, () => {
    const base = seo.appUrl();
    const ads = seo.adsConfigInfo();
    const adminReady = !!String(process.env.ADMIN_TOKEN || '').trim();
    const catalog = loadCatalog();
    const animeCount = Object.keys(catalog.anime).length;
    console.log(`ANINOVA is running at ${base}`);
    console.log(`  database : ${DB_PATH}`);
    console.log(`  catalog  : ${animeCount} anime · ${catalog.updated || 'unknown date'} · last sync ${catalog.syncedAt || 'never'}`);
    console.log(`  admin    : ${adminReady ? `${base}/admin (ADMIN_TOKEN is set)` : 'DISABLED — set ADMIN_TOKEN in .env'}`);
    console.log(`  SEO      : ${base}/sitemap.xml · ${base}/robots.txt · per-anime pages at /anime/<id>`);
    console.log(`  ads      : ${ads.configured ? `configured${ads.pubId ? ` (AdSense pub-${ads.pubId})` : ''}` : 'no network configured yet (placeholders shown)'}`);
    console.log(`  SMTP     : ${smtpConfigured() ? 'configured' : 'NOT configured — verification codes print in this terminal'}`);
    if (process.env.DEV_OTP_IN_RESPONSE === '1') console.log('  DEV_OTP_IN_RESPONSE=1 — codes are also returned by the API (turn off in production)');
    console.log(`  Google   : ${process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET ? 'configured' : 'NOT configured — set GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in .env'}`);
    scheduler = startScheduler({
      log: msg => console.log(msg)
    });
  });

  server.on('error', err => {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${PORT} is already in use. Stop the other process or set PORT in .env.`);
      process.exit(1);
    }
    throw err;
  });

  function shutdown() {
    if (scheduler) { try { scheduler.stop(); } catch (e) {} }
    server.close(() => {
      try { db.close(); } catch (e) {}
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 1500).unref();
  }
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
