#!/usr/bin/env node
// T16 — Smoke suite. `npm run smoke`
// Starts its own server on a free local port (no dependency on a running instance),
// uses a self-contained fixture anime in the streaming DB and a local fixture m3u8,
// then checks:
//   GET /                         -> 200 HTML shell (RTL Arabic, Arabic overlays wired)
//   GET /anime/<id>               -> 200 anime page (Arabic title/meta)
//   GET /watch/<slug>/1           -> 200 watch page (RTL, attribution, payload)
//   GET /api/watch/<slug>/1       -> 200 JSON { anime, episode, prev, next, sources[] } with mega first
//   GET /api/stream?u=<fixture>   -> 200 rewritten m3u8 (every segment goes through /api/stream)
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { DB_PATH } from '../lib/db.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SMOKE_SLUG = 'smoke-fixture';
const ANIME_ID = 'a105333'; // Dr. Stone — has Arabic overlay title "دكتور ستون"
const PORT = 8800 + Math.floor(Math.random() * 400);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

let failures = 0;
async function check(name, fn) {
  try { await fn(); console.log(`  ok  ${name}`); }
  catch (err) { failures++; console.error(`FAIL  ${name}\n      ${String(err && err.message || err).split('\n')[0]}`); }
}

function openStreamDb() {
  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  return db;
}

function ensureFixture(db) {
  db.prepare('DELETE FROM anime WHERE slug = ?').run(SMOKE_SLUG);
  const animeId = Number(db.prepare("INSERT INTO anime (slug, title, poster, origin) VALUES (?, ?, ?, 'test')")
    .run(SMOKE_SLUG, 'Smoke Fixture', 'https://example.com/smoke.jpg').lastInsertRowid);
  const epId = Number(db.prepare("INSERT INTO episodes (anime_id, number, title, witanime_path) VALUES (?, 1, NULL, '/watch/smoke-fixture/1')")
    .run(animeId).lastInsertRowid);
  const ins = db.prepare(`INSERT INTO sources (episode_id, provider, kind, server, url, file_id, file_key, quality, audio, priority, alive, added_by)
                          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'test')`);
  ins.run(epId, 'mega', 'iframe', 'mega', 'https://mega.nz/file/AbCd1234#xYz0123456789AbCdEfGhIj', 'AbCd1234', 'xYz0123456789AbCdEfGhIj', null, 'ar-sub', 10);
  ins.run(epId, 'witanime', 'iframe', 'srv1', 'https://example.com/embed/srv1', null, null, '720p', 'ar-sub', 5);
}

function startFixtureOrigin() {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      if (req.url.startsWith('/playlist.m3u8')) {
        res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' });
        res.end('#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:6\n#EXTINF:6.0,\nseg01.ts\n#EXT-X-ENDLIST\n');
      } else if (req.url.startsWith('/seg01.ts')) {
        res.writeHead(200, { 'Content-Type': 'video/mp2t' });
        res.end(Buffer.alloc(188));
      } else {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('not found');
      }
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

async function waitHealth(timeoutMs = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(BASE + '/api/health');
      if (r.ok) return true;
    } catch {}
    await sleep(300);
  }
  return false;
}

async function main() {
  const db = openStreamDb();
  ensureFixture(db);
  const origin = await startFixtureOrigin();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aninova-smoke-'));
  const appDb = path.join(tmpDir, 'smoke-app.db');

  const server = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(PORT),
      APP_URL: BASE,
      DB_PATH: appDb,
      AUTO_SYNC: '0',
      DEV_OTP_IN_RESPONSE: '0',
      ADMIN_TOKEN: '',
      STREAM_PROXY_ALLOW_PRIVATE: '1'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let serverLog = '';
  server.stdout.on('data', d => { serverLog += d.toString(); });
  server.stderr.on('data', d => { serverLog += d.toString(); });

  try {
    const up = await waitHealth();
    assert.ok(up, 'server did not start\n' + serverLog.slice(-1200));

    await check('GET /api/health -> 200 JSON ok', async () => {
      const r = await fetch(BASE + '/api/health');
      assert.equal(r.status, 200);
      const j = await r.json();
      assert.equal(j.ok, true);
      assert.equal(j.service, 'aninova');
    });

    await check('GET / -> 200 RTL Arabic HTML with overlay scripts', async () => {
      const r = await fetch(BASE + '/');
      const html = await r.text();
      assert.equal(r.status, 200);
      assert.match(r.headers.get('content-type') || '', /text\/html/);
      assert.match(html, /<html lang="ar" dir="rtl">/);
      assert.ok(html.includes('/data-ar.js'));
      assert.ok(html.includes('/dub.js'));
    });

    await check(`GET /anime/${ANIME_ID} -> 200 with Arabic title/meta`, async () => {
      const r = await fetch(`${BASE}/anime/${ANIME_ID}`);
      const html = await r.text();
      assert.equal(r.status, 200);
      assert.ok(html.includes('دكتور ستون'), 'Arabic title missing from anime page');
      assert.match(html, /<meta name="description" content="[^"]*دكتور ستون/);
      assert.match(html, /rel="canonical"/);
    });

    await check(`GET /watch/${SMOKE_SLUG}/1 -> 200 RTL HTML with payload + attribution`, async () => {
      const r = await fetch(`${BASE}/watch/${SMOKE_SLUG}/1`);
      const html = await r.text();
      assert.equal(r.status, 200);
      assert.match(html, /<html lang="ar" dir="rtl">/);
      assert.ok(html.includes('window.__WATCH__ = {'));
      assert.ok(html.includes('المصادر من مواقع خارجية، الموقع لا يستضيف ملفات.'));
      assert.ok(html.includes('<meta property="og:type" content="video.episode" />'));
    });

    await check(`GET /api/watch/${SMOKE_SLUG}/1 -> 200 JSON shapes, mirror first`, async () => {
      const r = await fetch(`${BASE}/api/watch/${SMOKE_SLUG}/1`);
      assert.equal(r.status, 200);
      const j = await r.json();
      assert.equal(j.anime.slug, SMOKE_SLUG);
      assert.equal(j.episode.number, 1);
      assert.equal(j.episode.title, 'الحلقة 1');
      assert.ok(Array.isArray(j.sources) && j.sources.length >= 2);
      assert.equal(j.sources[0].provider, 'mega');
      assert.equal(j.sources[0].src, 'https://mega.nz/embed/AbCd1234#xYz0123456789AbCdEfGhIj');
      assert.ok(j.sources.every(s => typeof s.src === 'string' && s.src.length > 0));
    });

    await check('GET /api/watch unknown episode -> 404 JSON', async () => {
      const r = await fetch(`${BASE}/api/watch/${SMOKE_SLUG}/999`);
      assert.equal(r.status, 404);
      const j = await r.json();
      assert.ok(j.error);
    });

    await check('GET /api/stream with fixture m3u8 -> 200 rewritten playlist', async () => {
      const m3u8 = `http://127.0.0.1:${origin.port}/playlist.m3u8`;
      const r = await fetch(`${BASE}/api/stream?u=${encodeURIComponent(m3u8)}&ref=${encodeURIComponent('https://example.com/watch')}`);
      const body = await r.text();
      assert.equal(r.status, 200);
      assert.match(r.headers.get('content-type') || '', /mpegurl/i);
      assert.ok(body.includes('#EXTM3U'));
      assert.ok(!body.includes('\nseg01.ts'), 'segment URI was not rewritten');
      assert.match(body, /\/api\/stream\?u=http%3A%2F%2F127\.0\.0\.1%3A\d+%2Fseg01\.ts&ref=/);
    });
  } finally {
    try { server.kill(); } catch {}
    await sleep(300);
    try { origin.srv.close(); } catch {}
    try { db.prepare('DELETE FROM anime WHERE slug = ?').run(SMOKE_SLUG); db.close(); } catch {}
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }

  if (failures) { console.error(`smoke: ${failures} check(s) FAILED`); process.exit(1); }
  console.log('smoke: all checks passed');
}

main().catch(err => { console.error('smoke failed:', (err && err.stack) || err); process.exit(1); });
