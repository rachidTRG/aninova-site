#!/usr/bin/env node
// T11 — witanime source harvest (Playwright)
//   node scripts/harvest-sources.mjs <limit>
// For each episode with a witanime_slug/witanime_path that has no kind='iframe' source yet:
//   goto the episode page -> click the player start button (or the refresh-sources retry) ->
//   click every server button -> read [data-player-frame] iframe[src] + pressed quality ->
//   insert provider='witanime', kind='iframe', server='srvN', url=<iframe src> (http/https only).
// 1.2 s between episodes, resumable. Episodes that fail / show no player are skipped (never fatal).
import { chromium } from 'playwright';
import { getDb, closeDb } from '../lib/db.mjs';
import { sleep, dumpDebug, intArg } from '../lib/http.mjs';

const BASE = 'https://witanime.site';
const DELAY_MS = 1200;
const PLAYER_TIMEOUT = 15000;

async function main() {
  const limit = intArg(process.argv[2], 10);
  const db = getDb();
  const candidates = db.prepare(`
    SELECT e.id, e.anime_id, e.number, e.witanime_path, a.slug, a.witanime_slug
    FROM episodes e
    JOIN anime a ON e.anime_id = a.id
    WHERE a.witanime_slug IS NOT NULL AND a.witanime_slug <> ''
      AND e.witanime_path IS NOT NULL AND e.witanime_path <> ''
      AND NOT EXISTS (SELECT 1 FROM sources s WHERE s.episode_id = e.id AND s.kind = 'iframe')
    ORDER BY a.origin DESC, e.number ASC
    LIMIT ?
  `).all(limit);

  console.log(`source harvest: ${candidates.length} episode(s) selected (limit ${limit})`);
  if (!candidates.length) {
    console.log('nothing to do: selected episodes already have iframe sources.');
    closeDb();
    return;
  }

  const browser = await chromium.launch({ headless: true, args: ['--disable-blink-features=AutomationControlled'] });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    locale: 'ar'
  });
  await context.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => undefined }); });

  let episodesOk = 0, skipped = 0, failed = 0, rowsInserted = 0;
  for (let i = 0; i < candidates.length; i++) {
    const ep = candidates[i];
    const url = `${BASE}${ep.witanime_path}`;
    const page = await context.newPage();
    let manifestStatus = null;
    page.on('response', r => { if (/\/sources(?:\?|$)/.test(r.url())) manifestStatus = r.status(); });
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      const startSel = '[data-testid="player-start"], [data-frame-action="play"], [data-frame-action="refresh-sources"], [data-frame-action="retry-sources"]';
      try {
        await page.waitForSelector(startSel, { state: 'attached', timeout: PLAYER_TIMEOUT });
      } catch {
        console.log(`[${i + 1}/${candidates.length}] ${ep.slug} ep${ep.number}: no player start button (skipping)`);
        skipped++;
        continue;
      }
      const startBtn = page.locator(startSel).first();
      if (await startBtn.isVisible().catch(() => false)) await startBtn.click().catch(() => {});
      await sleep(3500);

      const servers = [];
      const serverBtns = page.locator('[aria-labelledby="watch-server-label"] button');
      const n = await serverBtns.count();
      for (let s = 0; s < n; s++) {
        await serverBtns.nth(s).click().catch(() => {});
        await sleep(2500);
        const info = await page.evaluate(() => {
          const fr = document.querySelector('[data-player-frame] iframe[src]');
          const pressed = document.querySelector('[role="group"] button[aria-pressed="true"]');
          const frame = document.querySelector('[data-player-frame]');
          return {
            src: fr ? fr.getAttribute('src') : null,
            quality: pressed ? pressed.textContent.trim() : null,
            hasFrameBox: !!frame
          };
        });
        if (info.src && /^https?:\/\//i.test(info.src)) {
          servers.push({ server: `srv${servers.length + 1}`, quality: info.quality || null, url: info.src });
        }
      }

      if (!servers.length) {
        failed++;
        console.log(`[${i + 1}/${candidates.length}] ${ep.slug} ep${ep.number}: 0 iframe sources (server buttons=${n}, /sources manifest HTTP ${manifestStatus == null ? 'none' : manifestStatus})`);
        try { await page.screenshot({ path: `debug/wit-ep-${ep.id}.png` }); } catch {}
        continue;
      }

      const ins = db.prepare(`
        INSERT OR IGNORE INTO sources (episode_id, provider, kind, server, url, quality, audio, priority, alive, added_by)
        VALUES (?, 'witanime', 'iframe', ?, ?, ?, 'sub', 5, 1, 'harvest')
      `);
      let added = 0;
      db.transaction(() => {
        for (const s of servers) added += Number(ins.run(ep.id, s.server, s.url, s.quality).changes || 0);
      })();
      rowsInserted += added;
      episodesOk++;
      console.log(`[${i + 1}/${candidates.length}] ${ep.slug} ep${ep.number}: ${servers.length} server(s), ${added} new row(s) (${servers.map(x => x.server).join(',')})`);
    } catch (err) {
      failed++;
      console.error(`[${i + 1}/${candidates.length}] ${ep.slug} ep${ep.number}: FAILED — ${String(err.message || err).split('\n')[0]}`);
      try { await dumpDebug(`harvest-err-${ep.id}`, await page.content()); } catch {}
    } finally {
      await page.close().catch(() => {});
      await sleep(DELAY_MS);
    }
  }

  const totals = db.prepare("SELECT COUNT(*) AS n FROM sources WHERE provider='witanime' AND kind='iframe'").get();
  const badUrls = db.prepare("SELECT COUNT(*) AS n FROM sources WHERE provider='witanime' AND kind='iframe' AND (url IS NULL OR url NOT LIKE 'http%')").get();
  console.log(`source harvest done: ${episodesOk} episodes harvested, ${failed} yielded 0 sources, ${skipped} skipped (no player start), ${rowsInserted} rows inserted, ${totals.n} total witanime iframe rows (${badUrls.n} without http url)`);
  await context.close();
  await browser.close();
  closeDb();
  if (failed > 0 || skipped > 0) process.exitCode = 1;
}

main().catch(err => { console.error('harvest-sources failed:', (err && err.stack) || err); try { closeDb(); } catch {} process.exit(1); });
