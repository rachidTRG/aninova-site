#!/usr/bin/env node
// T5/T6 verification — real Chromium via Playwright against a running server.
//   node test/player.mjs            (BASE_URL defaults to http://localhost:8787)
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { openDb, ensureOrderFixture, cleanupOrderFixture, ORDER_SLUG, MEGA_EMBED, SRV1_URL, SRV2_URL } from './fixtures.mjs';

const BASE = (process.env.BASE_URL || 'http://localhost:8787').replace(/\/+$/, '');
const WATCH = `${BASE}/watch/${ORDER_SLUG}/1`;
let failures = 0;

async function check(name, fn) {
  try { await fn(); console.log(`  ok  ${name}`); }
  catch (err) { failures++; console.error(`FAIL  ${name}\n      ${err.message.split('\n')[0]}`); }
}

const db = openDb();
const fx = ensureOrderFixture(db);
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', e => pageErrors.push(String(e)));

try {
  await page.goto(WATCH, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.srv-btn');

  await check('3-source episode renders 3 mirror buttons', async () => {
    assert.equal(await page.locator('.srv-btn').count(), 3);
    assert.deepEqual(await page.locator('.srv-btn').evaluateAll(btns => btns.map(b => b.dataset.provider)), ['mega', 'witanime', 'witanime']);
  });

  await check('first source (mirror) is auto-selected with iframe + embed src, video hidden', async () => {
    const st = await page.evaluate(() => ({
      active: document.querySelectorAll('.srv-btn.is-active').length,
      provider: document.querySelector('#stage').dataset.activeProvider,
      frameHidden: document.querySelector('#frame').hidden,
      frameSrc: document.querySelector('#frame').getAttribute('src'),
      videoHidden: document.querySelector('#video').hidden,
      fallback: document.querySelector('#fallback').getAttribute('href'),
      fallbackText: document.querySelector('#fallback').textContent.trim(),
      frameAllow: document.querySelector('#frame').getAttribute('allow'),
      frameRef: document.querySelector('#frame').getAttribute('referrerpolicy'),
      frameFs: document.querySelector('#frame').hasAttribute('allowfullscreen')
    }));
    assert.equal(st.active, 1);
    assert.equal(st.provider, 'mega');
    assert.equal(st.frameHidden, false);
    assert.equal(st.frameSrc, MEGA_EMBED);
    assert.equal(st.videoHidden, true);
    assert.equal(st.fallback, MEGA_EMBED);
    assert.equal(st.fallbackText, 'فتح في نافذة جديدة');
    assert.match(st.frameAllow, /autoplay; fullscreen; encrypted-media/);
    assert.equal(st.frameRef, 'origin');
    assert.equal(st.frameFs, true);
  });

  const expected = [MEGA_EMBED, SRV1_URL, SRV2_URL];
  for (let i = 0; i < 3; i++) {
    await check(`clicking button ${i + 1} switches the stage to source ${i + 1}`, async () => {
      await page.locator('.srv-btn').nth(i).click();
      await page.waitForFunction(idx => document.querySelector('#stage').dataset.activeIndex === String(idx), i);
      const st = await page.evaluate(() => ({
        frameSrc: document.querySelector('#frame').getAttribute('src'),
        videoHidden: document.querySelector('#video').hidden,
        frameHidden: document.querySelector('#frame').hidden,
        fallback: document.querySelector('#fallback').getAttribute('href'),
        activeText: (document.querySelector('.srv-btn.is-active') || {}).textContent || ''
      }));
      assert.equal(st.frameSrc, expected[i]);
      assert.equal(st.videoHidden, true);
      assert.equal(st.frameHidden, false);
      assert.equal(st.fallback, expected[i]);
      assert.match(st.activeText, new RegExp(`سيرفر ${i}`.replace('سيرفر 0', 'Mega'))); // button 0 is the Mega mirror
    });
  }

  await check('mirror buttons carry Arabic labels and quality + audio badges', async () => {
    const labels = await page.locator('.srv-btn').evaluateAll(btns => btns.map(b => b.textContent.replace(/\s+/g, ' ').trim()));
    assert.equal(labels[0], 'Megaمترجمة');
    assert.equal(labels[1], 'سيرفر 1720pمترجمة');
    assert.equal(labels[2], 'سيرفر 21080pمترجمة');
  });

  await check('killing source 1 in the DB and reloading auto-selects source 2 (srv1)', async () => {
    db.prepare("UPDATE sources SET alive = 0 WHERE episode_id = ? AND provider = 'mega'").run(fx.ep1);
    try {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.srv-btn');
      const st = await page.evaluate(() => ({
        count: document.querySelectorAll('.srv-btn').length,
        provider: document.querySelector('#stage').dataset.activeProvider,
        index: document.querySelector('#stage').dataset.activeIndex,
        frameSrc: document.querySelector('#frame').getAttribute('src')
      }));
      assert.equal(st.count, 2);
      assert.equal(st.provider, 'witanime');
      assert.equal(st.index, '0');
      assert.equal(st.frameSrc, SRV1_URL);
    } finally {
      db.prepare("UPDATE sources SET alive = 1 WHERE episode_id = ? AND provider = 'mega'").run(fx.ep1);
    }
  });

  await check('fatal hls.js error auto-advances to the next source (never retries the same URL)', async () => {
    const p2 = await context.newPage();
    const errs = [];
    p2.on('pageerror', e => errs.push(String(e)));
    await p2.addInitScript(() => {
      window.__WATCH__ = {
        anime: { slug: 'hls-case', title: 'HLS Case', poster: '' },
        episode: { number: 1, title: 'الحلقة 1' },
        prev: null, next: null,
        sources: [
          { id: 1, provider: 'hianime', kind: 'hls', server: 'hls1', label: 'سيرفر سريع', quality: '1080p', audio: 'sub', priority: 5, src: '/api/stream?u=' + encodeURIComponent('https://nonexistent.invalid/master.m3u8') + '&ref=' + encodeURIComponent('https://hianime.to/') },
          { id: 2, provider: 'witanime', kind: 'iframe', server: 'srv1', label: 'سيرفر', quality: '720p', audio: 'sub', priority: 5, src: 'https://example.com/embed/srv1' }
        ]
      };
    });
    await p2.goto(`${BASE}/public/watch.html`, { waitUntil: 'domcontentloaded' });
    await p2.waitForSelector('.srv-btn');
    assert.equal(await p2.evaluate(() => document.querySelector('#stage').dataset.activeProvider), 'hianime');
    assert.equal(await p2.evaluate(() => document.querySelector('#video').hidden), false);
    await p2.waitForFunction(() => document.querySelector('#stage').dataset.activeIndex === '1', null, { timeout: 15000 });
    const st = await p2.evaluate(() => ({ src: document.querySelector('#frame').getAttribute('src'), videoHidden: document.querySelector('#video').hidden, frameHidden: document.querySelector('#frame').hidden }));
    assert.equal(st.src, 'https://example.com/embed/srv1');
    assert.equal(st.videoHidden, true);
    assert.equal(st.frameHidden, false);
    assert.equal(errs.length, 0);
    await p2.close();
  });

  await check('Hls.isSupported() === false -> native video HLS when canPlayType supports it, else message + advance', async () => {
    const hlsPayload = () => {
      window.__WATCH__ = {
        anime: { slug: 'native-case', title: 'Native Case', poster: '' },
        episode: { number: 1, title: 'الحلقة 1' },
        prev: null, next: null,
        sources: [
          { id: 1, provider: 'hianime', kind: 'hls', server: 'hls1', label: 'سيرفر سريع', quality: '720p', audio: 'sub', priority: 5, src: '/api/stream?u=' + encodeURIComponent('https://nonexistent.invalid/m.m3u8') + '&ref=' + encodeURIComponent('https://hianime.to/') },
          { id: 2, provider: 'witanime', kind: 'iframe', server: 'srv1', label: 'سيرفر', quality: '720p', audio: 'sub', priority: 5, src: 'https://example.com/embed/after-hls' }
        ]
      };
      // keep the stub even after /vendor/hls.min.js tries to assign window.Hls
      Object.defineProperty(window, 'Hls', { configurable: true, get: () => ({ isSupported: () => false }), set: () => {} });
    };
    // (a) native HLS supported (Safari-like): <video> gets the stream URL directly
    const p3 = await context.newPage();
    await p3.route('**/api/stream**', () => { /* hold the manifest request open so the native <video> stays on the stream */ });
    await p3.addInitScript(hlsPayload);
    await p3.addInitScript(() => { HTMLMediaElement.prototype.canPlayType = function (t) { return /mpegurl/i.test(t) ? 'maybe' : ''; }; });
    await p3.goto(`${BASE}/public/watch.html`, { waitUntil: 'domcontentloaded' });
    await p3.waitForSelector('.srv-btn');
    const native = await p3.evaluate(() => ({ hidden: document.querySelector('#video').hidden, src: document.querySelector('#video').getAttribute('src'), frameHidden: document.querySelector('#frame').hidden }));
    assert.equal(native.hidden, false);
    assert.match(native.src, /^\/api\/stream\?u=.*nonexistent\.invalid/);
    assert.equal(native.frameHidden, true);
    await p3.close();

    // (b) neither hls.js nor native HLS: clear message, auto-advance to next source
    const p5 = await context.newPage();
    await p5.addInitScript(hlsPayload);
    await p5.goto(`${BASE}/public/watch.html`, { waitUntil: 'domcontentloaded' });
    await p5.waitForSelector('.srv-btn');
    await p5.waitForFunction(() => document.querySelector('#stage').dataset.activeIndex === '1', null, { timeout: 5000 });
    assert.equal(await p5.evaluate(() => document.querySelector('#frame').getAttribute('src')), 'https://example.com/embed/after-hls');
    await p5.close();
  });

  await check('360px viewport: RTL intact, no horizontal scroll, 16:9 stage fits', async () => {
    const p4 = await context.newPage();
    await p4.setViewportSize({ width: 360, height: 740 });
    await p4.goto(WATCH, { waitUntil: 'domcontentloaded' });
    await p4.waitForSelector('.srv-btn');
    const m = await p4.evaluate(() => {
      const stage = document.querySelector('#stage').getBoundingClientRect();
      return {
        dir: document.documentElement.dir, lang: document.documentElement.lang,
        scrollW: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth), innerW: window.innerWidth,
        stageW: Math.round(stage.width), stageH: Math.round(stage.height)
      };
    });
    assert.equal(m.dir, 'rtl');
    assert.equal(m.lang, 'ar');
    assert.ok(m.scrollW <= m.innerW, `scrollWidth ${m.scrollW} > ${m.innerW}`);
    assert.ok(m.stageW <= 360 && Math.abs(m.stageW / m.stageH - 16 / 9) < 0.03, `stage ${m.stageW}x${m.stageH}`);
    await p4.close();
  });

  await check('prev / next navigation is correct', async () => {
    // episode 1: no prev, next = 2
    const w = async sel => page.evaluate(s => { const a = document.querySelector(s); return a ? { tag: a.tagName, href: a.getAttribute('href') } : null; }, sel);
    const next1 = await w('#watch-nav a[rel="next"]');
    assert.deepEqual(next1, { tag: 'A', href: `/watch/${ORDER_SLUG}/2` });
    const prev1 = await page.evaluate(() => { const n = document.querySelector('#watch-nav [rel="prev"]'); return n ? n.getAttribute('href') : null; });
    assert.equal(prev1, null);
    // episode 2: prev = 1, no next
    await page.goto(`${BASE}/watch/${ORDER_SLUG}/2`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.srv-btn');
    const prev2 = await page.evaluate(() => document.querySelector('#watch-nav a[rel="prev"]').getAttribute('href'));
    const next2 = await page.evaluate(() => { const n = document.querySelector('#watch-nav [rel="next"]'); return n ? n.getAttribute('href') : null; });
    assert.equal(prev2, `/watch/${ORDER_SLUG}/1`);
    assert.equal(next2, null);
  });

  await check('no uncaught page errors on the watch page', async () => {
    assert.deepEqual(pageErrors, []);
  });
} finally {
  await browser.close();
  cleanupOrderFixture(db);
  db.close();
}

if (failures) { console.error(`player: ${failures} check(s) FAILED`); process.exit(1); }
console.log('player: all checks passed');
