#!/usr/bin/env node
// T14 — Dead-source sweep
//   node scripts/check-sources.mjs [--limit N] [--delay ms]
// For each live source row: HEAD/GET the iframe/embed URL; mark alive=0 (and set
// checked_at) when the response is non-2xx or the body says 404/removed/deleted/not found.
// Cron-ready, ~1 request/second. Episodes left with zero live sources are exported by
// scripts/report-gaps.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb, closeDb } from '../lib/db.mjs';
import { UA, sleep } from '../lib/http.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argNum = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  const n = i >= 0 ? Number(process.argv[i + 1]) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};
const DELAY = argNum('--delay', 1000);
const LIMIT = argNum('--limit', 0);
const DEAD_BODY = /(?:\b404\b|not\s*found|file\s+(?:was\s+)?(?:removed|deleted)|video\s+(?:was\s+)?(?:removed|deleted)|removed\s+by|no\s+longer\s+available|غير موجود|تم حذف|محذوف)/i;

async function probe(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    let res = await fetch(url, {
      method: 'HEAD', redirect: 'follow', signal: ctrl.signal,
      headers: { 'user-agent': UA, accept: '*/*', 'accept-language': 'ar,en;q=0.8' }
    });
    let status = res.status;
    let body = '';
    /* HEAD is often rejected (403/405) by embed hosts — confirm with a GET before declaring dead. */
    if (status === 405 || status === 403 || status === 501 || status === 0) {
      await sleep(400);
      res = await fetch(url, {
        method: 'GET', redirect: 'follow', signal: ctrl.signal,
        headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'accept-language': 'ar,en;q=0.8' }
      });
      status = res.status;
    }
    if (status >= 200 && status < 300) {
      const ct = String(res.headers.get('content-type') || '');
      if (/text\/html|text\/plain|application\/json/i.test(ct) || !ct) {
        const text = await res.text();
        body = text.slice(0, 60000);
      }
    } else {
      try { await res.arrayBuffer(); } catch { /* ignore */ }
    }
    return { status, deadBody: !!body && DEAD_BODY.test(body) };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const db = getDb();
  const rows = db.prepare(`SELECT id, provider, kind, server, url FROM sources WHERE alive = 1 ORDER BY id ASC${LIMIT ? ' LIMIT ' + LIMIT : ''}`).all();
  console.log(`check-sources: checking ${rows.length} live source(s), delay ${DELAY} ms`);
  let alive = 0, dead = 0;
  const updDead = db.prepare('UPDATE sources SET alive = 0, checked_at = ? WHERE id = ?');
  const updOk = db.prepare('UPDATE sources SET checked_at = ? WHERE id = ?');
  for (const s of rows) {
    const now = new Date().toISOString();
    let verdict = { status: 0, deadBody: false };
    let errMsg = '';
    const url = String(s.url || '').trim();
    if (!/^https?:\/\//i.test(url)) {
      errMsg = 'non-http url';
    } else {
      try { verdict = await probe(url); }
      catch (err) { errMsg = (err && err.name === 'AbortError') ? 'timeout' : (err && err.message) || 'network error'; }
    }
    /* Unreachable / timed out / non-2xx / dead body => dead (alive=0). */
    let isDead = false;
    if (errMsg) isDead = true;
    else isDead = verdict.status < 200 || verdict.status >= 300 || verdict.deadBody;

    if (isDead) {
      updDead.run(now, s.id);
      dead++;
      console.log(`  DEAD  #${s.id} ${s.provider}/${s.kind} ${s.server || ''} -> ${errMsg ? 'ERR ' + errMsg : 'HTTP ' + verdict.status + (verdict.deadBody ? ' (dead body)' : '')} :: ${url.slice(0, 100)}`);
    } else {
      updOk.run(now, s.id);
      alive++;
      console.log(`  alive #${s.id} ${s.provider}/${s.kind} ${s.server || ''} -> HTTP ${verdict.status} :: ${url.slice(0, 100)}`);
    }
    if (DELAY > 0) await sleep(DELAY);
  }
  const gaps = db.prepare(`SELECT COUNT(*) AS n FROM episodes e WHERE NOT EXISTS (SELECT 1 FROM sources s WHERE s.episode_id = e.id AND s.alive = 1)`).get().n;
  console.log(`check-sources: ${alive} alive, ${dead} marked dead, ${gaps} episode(s) with zero live sources`);
  closeDb();
}

main().catch(err => { console.error('check-sources failed:', (err && err.stack) || err); try { closeDb(); } catch {} process.exit(1); });
