/* ANINOVA — SEO & production readiness check: `npm run seo:check`.
 * Verifies live endpoints on APP_URL (default http://localhost:3000) and reports
 * any missing production settings before submitting to Google Search Console.
 */
const fs = require('node:fs');
const path = require('node:path');
const { loadCatalog } = require('../server/catalog');
const { adsConfigInfo } = require('../server/seo');

const ROOT = path.resolve(__dirname, '..');
const envPath = path.join(ROOT, '.env');
if (fs.existsSync(envPath)) {
  try { process.loadEnvFile(envPath); } catch (e) {}
}

const BASE = String(process.env.SEO_CHECK_URL || process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, '');
let failed = 0;
let warned = 0;

const ok = msg => console.log('  [PASS]', msg);
const warn = msg => { warned++; console.log('  [WARN]', msg); };
const fail = msg => { failed++; console.log('  [FAIL]', msg); };

async function get(urlPath) {
  const res = await fetch(`${BASE}${urlPath}`, { signal: AbortSignal.timeout(10000), redirect: 'manual' });
  const text = await res.text();
  return { status: res.status, headers: res.headers, text };
}

function checkHtml(label, r, opts = {}) {
  if (r.status !== 200) return fail(`${label}: HTTP ${r.status}`);
  const t = r.text;
  const hasTitle = /<title>[^<]{5,}<\/title>/i.test(t);
  const hasDesc = /<meta\s+name="description"\s+content="[^"]{10,}"/i.test(t);
  const hasCanon = /<link\s+rel="canonical"\s+href="https?:\/\/[^"]+"/i.test(t);
  const hasOg = opts.noOg || /<meta\s+property="og:title"/i.test(t);
  const hasLd = opts.noLd || /<script\s+type="application\/ld\+json">/i.test(t);
  const hasNoscript = opts.noNoscript || /<noscript>/i.test(t);
  if (hasTitle && hasDesc && hasCanon && hasOg && hasLd && hasNoscript) {
    ok(`${label}: HTTP 200 · title/meta/canonical${opts.noOg ? '' : '/og'}${opts.noLd ? '' : '/json-ld'}${opts.noNoscript ? '' : '/noscript'}`);
  } else {
    fail(`${label}: missing ${[!hasTitle && 'title', !hasDesc && 'description', !hasCanon && 'canonical', !hasOg && 'og:title', !hasLd && 'json-ld', !hasNoscript && 'noscript'].filter(Boolean).join(', ')}`);
  }
}

(async () => {
  console.log(`\nANINOVA SEO Check — ${BASE}\n`);

  const cat = loadCatalog();
  const ids = Object.keys(cat.anime);
  console.log(`Catalog: ${ids.length} anime · updated=${cat.updated || 'none'} · syncedAt=${cat.syncedAt || 'never'} · schedule=${cat.schedule.length}`);
  if (ids.length >= 100) ok(`catalog size (${ids.length} anime)`);
  else warn(`catalog has only ${ids.length} anime (run: npm run catalog)`);
  if (cat.schedule.length > 0) ok(`daily schedule populated (${cat.schedule.length} slots)`);
  else warn('schedule is empty (run: npm run sync)');

  console.log('\nEndpoints:');
  const home = await get('/');
  checkHtml('/', home);

  const sampleIds = ['slayer', ids.find(id => /^a\d+$/.test(id)) || ids[0]].filter(Boolean);
  for (const id of [...new Set(sampleIds)]) {
    checkHtml(`/anime/${id}`, await get(`/anime/${id}`));
  }

  for (const p of ['/about', '/privacy', '/terms']) {
    checkHtml(p, await get(p), { noOg: true, noLd: true, noNoscript: true });
  }

  const robots = await get('/robots.txt');
  if (robots.status === 200 && /Sitemap:\s*https?:\/\//i.test(robots.text) && /Disallow:\s*\/admin/i.test(robots.text)) {
    ok('/robots.txt: valid rules + Sitemap line');
  } else {
    fail(`/robots.txt: HTTP ${robots.status} or missing Sitemap/Disallow`);
  }

  const sm = await get('/sitemap.xml');
  const urlCount = (sm.text.match(/<loc>/g) || []).length;
  const dailyCount = (sm.text.match(/<changefreq>daily<\/changefreq>/g) || []).length;
  if (sm.status === 200 && /<urlset/i.test(sm.text) && urlCount >= ids.length + 4) {
    ok(`/sitemap.xml: ${urlCount} URLs (${dailyCount} daily)`);
  } else {
    fail(`/sitemap.xml: HTTP ${sm.status}, found ${urlCount} URLs (expected >= ${ids.length + 4})`);
  }

  const adsTxt = await get('/ads.txt');
  if (adsTxt.status === 200) ok('/ads.txt: reachable');
  else fail(`/ads.txt: HTTP ${adsTxt.status}`);

  const health = await get('/api/health');
  if (health.status === 200) ok('/api/health: OK');
  else fail(`/api/health: HTTP ${health.status}`);

  const blocked = await get('/.env');
  if (blocked.status === 404) ok('/.env blocked (404)');
  else fail(`/.env returned HTTP ${blocked.status} (must be 404!)`);

  const miss = await get('/does-not-exist-check-404');
  if (miss.status === 404) ok('404 page returns HTTP 404');
  else warn(`unknown URL returned HTTP ${miss.status}`);

  console.log('\nProduction readiness checklist:');
  const appUrl = String(process.env.APP_URL || '');
  const isLocal = !/^https:\/\//i.test(appUrl) || /localhost|127\.0\.0\.1/i.test(appUrl);
  if (isLocal) warn(`APP_URL is "${appUrl || '(unset)'}" — set https://yourdomain.com before submitting to Google`);
  else ok(`APP_URL is public HTTPS: ${appUrl}`);

  if (process.env.GOOGLE_SITE_VERIFICATION) ok('GOOGLE_SITE_VERIFICATION is set');
  else warn('GOOGLE_SITE_VERIFICATION is empty (add from Google Search Console)');

  if (process.env.INDEXNOW_KEY) ok('INDEXNOW_KEY is set');
  else warn('INDEXNOW_KEY is empty (optional for Bing/Yandex)');

  const email = String(process.env.CONTACT_EMAIL || '');
  if (!email || /yourdomain\.com/i.test(email)) warn(`CONTACT_EMAIL is placeholder ("${email}") — update before ad-network review`);
  else ok(`CONTACT_EMAIL set: ${email}`);

  if (process.env.DEV_OTP_IN_RESPONSE === '1') warn('DEV_OTP_IN_RESPONSE=1 — turn off (0) and configure SMTP in production');
  else ok('DEV_OTP_IN_RESPONSE is off');

  const ads = adsConfigInfo();
  if (ads.configured) ok(`ads-config.js configured (Adsterra banners=${ads.adsterra || 0}, AdSense=${!!ads.pubId}, custom/global=${ads.custom})`);
  else warn('ads-config.js is empty (placeholders shown — easiest: Adsterra Social Bar/Popunder in global or banner keys in adsterra.banners)');

  console.log(`\nSummary: ${failed} failed, ${warned} warnings.\n`);
  process.exit(failed > 0 ? 1 : 0);
})().catch(err => {
  console.error('\n[FAIL] Could not reach server:', err.message);
  console.error('Make sure the server is running (`npm start`) before running `npm run seo:check`.');
  process.exit(1);
});
