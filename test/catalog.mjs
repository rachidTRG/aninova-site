#!/usr/bin/env node
// T7 acceptance — real Chromium via Playwright against /anime/:slug.
//   node test/catalog.mjs            (BASE_URL defaults to http://localhost:8787)
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const BASE = (process.env.BASE_URL || 'http://localhost:8787').replace(/\/+$/, '');
const SLUG = 'slayer';
const URL_ = `${BASE}/anime/${SLUG}`;
let failures = 0;
async function check(name, fn) {
  try { await fn(); console.log(`  ok  ${name}`); }
  catch (err) { failures++; console.error(`FAIL  ${name}\n      ${err.message.split('\n')[0]}`); }
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', e => pageErrors.push(String(e)));

try {
  const resp = await page.goto(URL_, { waitUntil: 'domcontentloaded' });
  await check('GET /anime/slayer -> 200', async () => assert.equal(resp.status(), 200));
  await page.waitForSelector('#ep-list a.ep-row', { timeout: 15000 });

  await check('anime modal shows episode links, not dead href="#" links', async () => {
    const links = await page.evaluate(() => ({
      rows: Array.from(document.querySelectorAll('#ep-list a.ep-row')).map(a => a.getAttribute('href')),
      deadAll: document.querySelectorAll('a[href="#"]').length,
      deadEp: document.querySelectorAll('#ep-list a[href="#"], .ep-row[href="#"]').length,
      buttonsAsEp: document.querySelectorAll('#ep-list button.ep-play').length
    }));
    assert.ok(links.rows.length > 0, 'no episode rows');
    for (const href of links.rows) assert.match(href, new RegExp(`^/watch/${SLUG}/\\d+$`), `bad href: ${href}`);
    assert.equal(links.deadEp, 0, 'episode rows still point at #');
    assert.equal(links.deadAll, 0, 'page still has a href="#" link');
    assert.equal(links.buttonsAsEp, 0);
  });

  await check('"شاهد الآن" CTA points at episode 1 (/watch/slayer/1)', async () => {
    const cta = await page.evaluate(() => {
      const a = document.querySelector('a.watch-now');
      return a ? { href: a.getAttribute('href'), text: a.textContent.replace(/\s+/g, ' ').trim() } : null;
    });
    assert.ok(cta, 'no .watch-now CTA');
    assert.equal(cta.href, `/watch/${SLUG}/1`);
    assert.match(cta.text, /شاهد الآن/);
  });

  await check('"صفحة الحلقة" + episode rows carry the episode URL, none resolves to "#"', async () => {
    const st = await page.evaluate(() => ({
      watchPage: document.getElementById('player-watch-page')?.getAttribute('href') || null,
      firstEp: document.querySelector('#ep-list a.ep-row')?.getAttribute('href') || null,
      allHrefs: Array.from(document.querySelectorAll('a[href]')).map(a => a.getAttribute('href')).filter(h => !h || h === '#')
    }));
    assert.ok(st.watchPage && st.watchPage.startsWith(`/watch/${SLUG}/`), `watch page link: ${st.watchPage}`);
    assert.ok(st.firstEp && st.firstEp.startsWith(`/watch/${SLUG}/`), `first ep: ${st.firstEp}`);
    assert.deepEqual(st.allHrefs, []);
  });

  await check('clicking an episode row navigates to /watch/slayer/:n', async () => {
    await Promise.all([
      page.waitForURL(u => /\/watch\/slayer\/\d+$/.test(u.pathname), { timeout: 15000 }),
      page.locator('#ep-list a.ep-row').first().click()
    ]);
    assert.match(new URL(page.url()).pathname, new RegExp(`^/watch/${SLUG}/\\d+$`));
  });

  await check('no uncaught page errors on the anime page', async () => {
    assert.deepEqual(pageErrors, []);
  });
} finally {
  await browser.close();
}

if (failures) { console.error(`catalog: ${failures} check(s) FAILED`); process.exit(1); }
console.log('catalog: all checks passed');
