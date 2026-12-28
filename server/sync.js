/* ANINOVA — daily catalog sync.
 *
 * What it updates (from the public AniList GraphQL API):
 *   1. Adds any new trending / currently-airing anime not yet in data.js (as a<AniListId>).
 *   2. Refreshes every RELEASING anime: status, score, next episode number/time, episode count
 *      (so a newly aired episode appears in the episode list automatically).
 *   3. Rebuilds the 7-day airing schedule (last 36h → next 7 days) used by the weekly
 *      schedule and "أحدث الحلقات" sections on the homepage.
 *
 * It does NOT fetch copyrighted streaming links. Video sources stay owner-supplied
 * from /admin or sources.js; new episodes appear automatically with official platform links.
 *
 * Runs: automatically inside the server (AUTO_SYNC=1, every SYNC_INTERVAL_HOURS) and
 * on demand via `npm run sync` or POST /api/admin/sync.
 */
const fs = require('node:fs');
const path = require('node:path');
const { loadCatalog, writeCatalog } = require('./catalog');
const { gql, BULK_MEDIA_FIELDS, mediaEntry, nextInfo } = require('./anilist');

const ROOT = path.resolve(__dirname, '..');
const LOCK_FILE = path.join(ROOT, '.sync.lock');
const LOCK_STALE_MS = 30 * 60 * 1000;

let activeSync = null;

function todayUtc() { return new Date().toISOString().slice(0, 10); }

function acquireLock() {
  try {
    const st = fs.statSync(LOCK_FILE);
    if (Date.now() - st.mtimeMs > LOCK_STALE_MS) { try { fs.unlinkSync(LOCK_FILE); } catch (e) {} }
  } catch (e) {}
  try {
    const fd = fs.openSync(LOCK_FILE, 'wx');
    fs.writeSync(fd, `${process.pid} ${new Date().toISOString()}\n`);
    fs.closeSync(fd);
    return true;
  } catch (e) {
    if (e.code === 'EEXIST') return false;
    throw e;
  }
}
function releaseLock() { try { fs.unlinkSync(LOCK_FILE); } catch (e) {} }

function applyAiring(a, m) {
  let changed = false;
  if (m.status && a.status !== m.status) { a.status = m.status; changed = true; }
  const rawScore = Number(m.averageScore);
  if (rawScore > 0) {
    const sc = Math.round((rawScore / 10) * 10) / 10;
    if (!a.score || Math.abs(Number(a.score) - sc) > 0.05) { a.score = sc; changed = true; }
  }
  const ni = nextInfo(m);
  if (ni.nextEpisode) {
    if (a.nextEpisode !== ni.nextEpisode) { a.nextEpisode = ni.nextEpisode; changed = true; }
    if (a.nextAiringAt !== ni.nextAiringAt) { a.nextAiringAt = ni.nextAiringAt; changed = true; }
    if ((Number(a.episodesTotal) || 0) < ni.episodesTotal) { a.episodesTotal = ni.episodesTotal; changed = true; }
  } else {
    if (a.nextAiringAt != null || a.nextEpisode != null) {
      a.nextAiringAt = null; a.nextEpisode = null; changed = true;
    }
    const eps = Number(m.episodes) || 0;
    if (eps > 0 && (Number(a.episodesTotal) || 0) < eps) { a.episodesTotal = eps; changed = true; }
  }
  return changed;
}

async function fetchDiscover(anime, byAnilist, stats, log) {
  const feeds = [
    { key: 'trending', label: 'trending', sort: 'TRENDING_DESC', perPage: 30, extra: '' },
    { key: 'airing', label: 'popular airing', sort: 'POPULARITY_DESC', perPage: 30, extra: ', status: RELEASING' }
  ];
  const seen = new Set();
  for (const feed of feeds) {
    let data;
    try {
      data = await gql(
        `query ($page: Int, $perPage: Int) {
          Page(page: $page, perPage: $perPage) {
            media(type: ANIME, isAdult: false, sort: ${feed.sort}${feed.extra}) { ${BULK_MEDIA_FIELDS} }
          }
        }`,
        { page: 1, perPage: feed.perPage }
      );
    } catch (err) {
      log(`[sync] warning: could not fetch ${feed.label}: ${err.message}`);
      continue;
    }
    const media = (data.Page && Array.isArray(data.Page.media)) ? data.Page.media : [];
    for (const m of media) {
      if (!m || !m.id || seen.has(Number(m.id))) continue;
      seen.add(Number(m.id));
      let id = byAnilist.get(Number(m.id));
      if (id && anime[id]) {
        if (applyAiring(anime[id], m)) { stats.refreshed++; stats.changed = true; }
        continue;
      }
      id = 'a' + Number(m.id);
      if (anime[id]) id = 'an' + Number(m.id); /* extremely unlikely collision */
      if (anime[id]) continue;
      anime[id] = mediaEntry(m);
      byAnilist.set(Number(m.id), id);
      stats.added++;
      stats.changed = true;
    }
  }
}

async function refreshReleasing(anime, byAnilist, stats, log) {
  const ids = [];
  for (const a of Object.values(anime)) {
    if (a && a.status === 'RELEASING' && a.anilistId) ids.push(Number(a.anilistId));
  }
  const query = `query ($ids: [Int], $perPage: Int) {
    Page(page: 1, perPage: $perPage) {
      media(id_in: $ids, type: ANIME) {
        id episodes status averageScore
        nextAiringEpisode { episode airingAt }
      }
    }
  }`;
  for (let i = 0; i < ids.length; i += 40) {
    const chunk = ids.slice(i, i + 40);
    try {
      const data = await gql(query, { ids: chunk, perPage: chunk.length });
      const media = (data.Page && Array.isArray(data.Page.media)) ? data.Page.media : [];
      for (const m of media) {
        const id = byAnilist.get(Number(m.id));
        if (!id || !anime[id]) continue;
        if (applyAiring(anime[id], m)) { stats.refreshed++; stats.changed = true; }
      }
    } catch (err) {
      log(`[sync] warning: releasing refresh batch ${Math.floor(i / 40) + 1} failed: ${err.message}`);
    }
  }
}

async function fetchSchedule(byAnilist, nowSec, log) {
  const from = nowSec - 36 * 3600;
  const to = nowSec + 7 * 24 * 3600;
  const query = `query ($page: Int, $from: Int, $to: Int) {
    Page(page: $page, perPage: 50) {
      pageInfo { hasNextPage }
      airingSchedules(airingAt_greater: $from, airingAt_lesser: $to, sort: TIME) {
        episode airingAt
        media { id type isAdult }
      }
    }
  }`;
  const rows = [];
  const seen = new Set();
  let page = 1;
  let hasNext = true;
  const MAX_PAGES = 60;
  while (hasNext && page <= MAX_PAGES) {
    let data;
    try {
      data = await gql(query, { page, from, to });
    } catch (err) {
      log(`[sync] warning: schedule page ${page} failed: ${err.message}`);
      break;
    }
    const pg = data.Page || {};
    const list = Array.isArray(pg.airingSchedules) ? pg.airingSchedules : [];
    for (const s of list) {
      const media = s && s.media;
      if (!media || media.isAdult || (media.type && media.type !== 'ANIME')) continue;
      const cid = byAnilist.get(Number(media.id));
      if (!cid) continue;
      const ep = Number(s.episode);
      const at = Number(s.airingAt);
      if (!(ep > 0) || !(at > 0)) continue;
      const key = cid + '|' + ep + '|' + at;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push([cid, ep, at]);
    }
    hasNext = !!(pg.pageInfo && pg.pageInfo.hasNextPage);
    if (hasNext && page === MAX_PAGES) log('[sync] warning: schedule truncated at page cap');
    page++;
  }
  rows.sort((a, b) => a[2] - b[2] || String(a[0]).localeCompare(String(b[0])));
  return rows;
}

async function doSync(opts = {}) {
  const log = typeof opts.log === 'function' ? opts.log : () => {};
  const started = Date.now();
  if (!acquireLock()) {
    const err = new Error('عملية مزامنة أخرى قيد التشغيل حاليًا. أعد المحاولة بعد قليل.');
    err.code = 'SYNC_LOCKED';
    throw err;
  }
  try {
    const cat = loadCatalog(true);
    if (!Object.keys(cat.anime).length) throw new Error('data.js فارغ — شغّل  node tools/fetch-anime-data.js  أولًا.');
    const anime = cat.anime;
    const byAnilist = new Map();
    for (const [id, a] of Object.entries(anime)) {
      if (a && a.anilistId) byAnilist.set(Number(a.anilistId), id);
    }
    const stats = { added: 0, refreshed: 0, changed: false };

    await fetchDiscover(anime, byAnilist, stats, log);
    log(`[sync] discover: +${stats.added} new anime`);
    await refreshReleasing(anime, byAnilist, stats, log);
    log(`[sync] refreshed: ${stats.refreshed} anime`);

    const nowSec = Math.floor(Date.now() / 1000);
    const schedule = await fetchSchedule(byAnilist, nowSec, log);
    /* A scheduled/aired episode may be newer than AniList's episode count — keep it in the list. */
    const maxEp = new Map();
    for (const [cid, ep] of schedule) { if (!maxEp.has(cid) || ep > maxEp.get(cid)) maxEp.set(cid, ep); }
    for (const [cid, ep] of maxEp) {
      if (anime[cid] && ep > (Number(anime[cid].episodesTotal) || 0)) {
        anime[cid].episodesTotal = ep;
        stats.changed = true;
      }
    }
    const prevSchedule = JSON.stringify(cat.schedule || []);
    if (prevSchedule !== JSON.stringify(schedule)) stats.changed = true;

    const updated = (stats.changed || !cat.updated) ? todayUtc() : cat.updated;
    const syncedAt = new Date().toISOString();
    const header = `/* ANINOVA catalog data — last synced ${syncedAt} (auto-generated by server/sync.js, source: AniList). Do not edit by hand. */\n`;
    writeCatalog({ schema: 2, updated, syncedAt, source: cat.source || 'https://graphql.anilist.co', anime, schedule }, header);

    const aired24h = schedule.filter(r => r[2] <= nowSec && r[2] >= nowSec - 24 * 3600).length;
    const next24h = schedule.filter(r => r[2] > nowSec && r[2] <= nowSec + 24 * 3600).length;
    return {
      ok: true,
      at: syncedAt,
      added: stats.added,
      refreshed: stats.refreshed,
      changed: stats.changed,
      schedule: schedule.length,
      aired24h,
      next24h,
      animeTotal: Object.keys(anime).length,
      updated,
      durationMs: Date.now() - started
    };
  } finally {
    releaseLock();
  }
}

function runDailySync(opts = {}) {
  if (activeSync) return activeSync;
  activeSync = doSync(opts).finally(() => { activeSync = null; });
  return activeSync;
}

function startScheduler(opts = {}) {
  const log = typeof opts.log === 'function' ? opts.log : (msg => console.log(msg));
  if (String(process.env.AUTO_SYNC == null ? '1' : process.env.AUTO_SYNC).trim() === '0') {
    log('[sync] AUTO_SYNC=0 — daily scheduler disabled');
    return null;
  }
  const hours = Math.max(1, Number(process.env.SYNC_INTERVAL_HOURS) || 24);
  const checkMinutes = Math.max(5, Number(process.env.SYNC_CHECK_MINUTES) || 30);
  const delayMs = Math.max(0, Number(process.env.AUTO_SYNC_DELAY_MS == null ? 5000 : process.env.AUTO_SYNC_DELAY_MS));
  let busy = false;
  let stopped = false;

  const due = cat => {
    if (!cat.syncedAt) return true;
    const t = Date.parse(cat.syncedAt);
    return !Number.isFinite(t) || Date.now() - t >= hours * 3600 * 1000;
  };
  const tick = async () => {
    if (busy || stopped) return;
    let cat;
    try { cat = loadCatalog(); } catch (e) { return; }
    if (!due(cat)) return;
    busy = true;
    try {
      log(`[sync] daily update started (last sync: ${cat.syncedAt || 'never'})`);
      const r = await runDailySync({ log });
      log(`[sync] done in ${(r.durationMs / 1000).toFixed(0)}s: +${r.added} new anime, ${r.refreshed} updated, ${r.schedule} schedule slots (${r.aired24h} aired in 24h, ${r.next24h} in next 24h), total ${r.animeTotal} anime`);
    } catch (err) {
      log('[sync] failed (will retry later): ' + err.message);
    } finally {
      busy = false;
    }
  };

  const first = setTimeout(tick, delayMs);
  if (first.unref) first.unref();
  const timer = setInterval(tick, checkMinutes * 60 * 1000);
  if (timer.unref) timer.unref();
  return { tick, stop() { stopped = true; clearTimeout(first); clearInterval(timer); } };
}

module.exports = { runDailySync, startScheduler, LOCK_FILE };
