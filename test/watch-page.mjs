#!/usr/bin/env node
// T6 verification — SSR watch page contract (no browser needed).
//   node test/watch-page.mjs        (BASE_URL defaults to http://localhost:8787)
import assert from 'node:assert/strict';
import { openDb, ensureOrderFixture, cleanupOrderFixture, ORDER_SLUG } from './fixtures.mjs';

const BASE = (process.env.BASE_URL || 'http://localhost:8787').replace(/\/+$/, '');
const db = openDb();
ensureOrderFixture(db);
let failures = 0;
async function check(name, fn) {
  try { await fn(); console.log(`  ok  ${name}`); }
  catch (err) { failures++; console.error(`FAIL  ${name}\n      ${err.message.split('\n')[0]}`); }
}

try {
  const url = `${BASE}/watch/${ORDER_SLUG}/1`;
  const res = await fetch(url);
  const html = await res.text();

  await check('GET /watch/:slug/1 -> 200 text/html', async () => {
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/html/);
  });
  await check('RTL Arabic document', async () => {
    assert.match(html, /<html lang="ar" dir="rtl">/);
  });
  await check('exactly 2 application/ld+json blocks (TVEpisode + BreadcrumbList)', async () => {
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
    assert.equal(blocks.length, 2);
    assert.deepEqual(blocks.map(b => b['@type']), ['TVEpisode', 'BreadcrumbList']);
    assert.equal(blocks[0].episodeNumber, 1);
    assert.equal(blocks[1].itemListElement.length, 3);
  });
  await check('<link rel="canonical"> points at this episode', async () => {
    assert.match(html, new RegExp(`<link rel="canonical" href="[^"]+/watch/${ORDER_SLUG}/1" />`));
  });
  await check('prev/next buttons + fallback link "فتح في نافذة جديدة"', async () => {
    assert.match(html, /<nav class="watch-nav"[^>]*>[\s\S]*rel="next"[^>]*>الحلقة 2/);
    assert.match(html, /id="fallback"[^>]*>فتح في نافذة جديدة<\/a>/);
  });
  await check('attribution + /dmca link present', async () => {
    assert.ok(html.includes('المصادر من مواقع خارجية، الموقع لا يستضيف ملفات.'));
    assert.ok(html.includes('href="/dmca"'));
  });
  await check('unknown episode -> 404 HTML with noindex, never a blank page', async () => {
    const r = await fetch(`${BASE}/watch/${ORDER_SLUG}/999`);
    const t = await r.text();
    assert.equal(r.status, 404);
    assert.ok(t.includes('noindex'));
    assert.ok(t.includes('الحلقة غير متوفرة'));
  });
  await check('watch template is NOT the old root watch.html (uses public/watch.html + public/js/player.js)', async () => {
    assert.ok(html.includes('/public/js/player.js'));
    assert.ok(html.includes('window.__WATCH__ = {'));
  });
} finally {
  cleanupOrderFixture(db);
  db.close();
}

if (failures) { console.error(`watch-page: ${failures} check(s) FAILED`); process.exit(1); }
console.log('watch-page: all checks passed');
