/* ANINOVA — episode sources: public read API + token-protected admin API.
   Links added from /admin are stored in SQLite (table `sources`) and merged by the
   player with the optional file fallback sources.js. */
const express = require('express');
const crypto = require('node:crypto');
const { db } = require('./db');
const { getDb: getStreamDb } = require('../lib/db.mjs');
const { rateLimit, clientIp, sha256 } = require('./util');
const { loadCatalog } = require('./catalog');
const { adsConfigInfo, indexNowInfo, appUrl } = require('./seo');
const { runDailySync } = require('./sync');

const publicRouter = express.Router();
const adminRouter = express.Router();

const ANIME_RE = /^[a-z0-9_-]{1,40}$/i;
const EP_RE = /^(?:\d{1,6}|s\d{1,4})$/;
const SERVER_RE = /^[a-z0-9_.-]{0,32}$/;

/* T13 — streaming-DB mirrors (Mega / 4shared) shown first in the player (priority 10). */
function streamDbOrNull() {
  try { return getStreamDb(); } catch (err) { return null; }
}
function listMirrors(slug) {
  const sdb = streamDbOrNull();
  if (!sdb) return [];
  const base = `SELECT s.id, s.episode_id AS episodeId, a.slug AS anime, e.number AS ep, s.provider,
                       s.server, s.url, s.file_id AS fileId, s.file_key AS fileKey, s.priority, s.alive, s.added_by AS addedBy
                FROM sources s JOIN episodes e ON e.id = s.episode_id JOIN anime a ON a.id = e.anime_id
                WHERE s.provider IN ('mega', 'fshare4')`;
  return slug
    ? sdb.prepare(base + ' AND a.slug = ? ORDER BY s.priority DESC, s.id DESC').all(slug)
    : sdb.prepare(base + ' ORDER BY s.id DESC').all();
}

/* ------------------------- public: GET /api/sources ------------------------- */
publicRouter.get('/', (req, res) => {
  const want = req.query.anime == null ? '' : String(req.query.anime);
  if (want && !ANIME_RE.test(want)) return res.status(400).json({ error: 'معرّف الأنمي غير صالح.' });

  const rows = want
    ? db.prepare('SELECT anime_id, ep_key, server, url FROM sources WHERE anime_id = ? ORDER BY id ASC').all(want)
    : db.prepare('SELECT anime_id, ep_key, server, url FROM sources ORDER BY id ASC').all();

  const anime = {};
  for (const r of rows) {
    if (!anime[r.anime_id]) anime[r.anime_id] = {};
    if (!anime[r.anime_id][r.ep_key]) anime[r.anime_id][r.ep_key] = [];
    anime[r.anime_id][r.ep_key].push({ server: r.server || '', url: r.url });
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json({ anime });
});

/* ------------------------- validation helpers ------------------------- */
/* Accepts a plain URL, a protocol-relative URL (//...) or a pasted <iframe> embed code
   (e.g. 4shared embed) and extracts the http(s) link. */
function normalizeUrl(raw) {
  let s = String(raw == null ? '' : raw).trim();
  if (!s) return '';
  if (/^\/\//.test(s)) return 'https:' + s;
  if (!/^https?:\/\//i.test(s)) {
    const m = s.match(/(?:https?:)?\/\/[^\s"'<>]+/i);
    if (m) {
      s = m[0];
      if (s.startsWith('//')) s = 'https:' + s;
    }
  }
  return s;
}
function validateEntry(body, catalog) {
  const b = body || {};
  const anime = String(b.anime == null ? '' : b.anime).trim();
  const ep = String(b.ep == null ? '' : b.ep).trim();
  const server = String(b.server == null ? '' : b.server).trim().toLowerCase();
  const url = normalizeUrl(b.url);

  if (!ANIME_RE.test(anime) || !catalog.anime[anime]) return { error: 'الأنمي غير موجود في المكتبة.' };
  if (!EP_RE.test(ep)) return { error: 'رقم الحلقة غير صالح (مثال: 1 أو 12 أو s1 للحلقة الخاصة).' };
  if (!SERVER_RE.test(server)) return { error: 'اسم السيرفر غير صالح (حروف لاتينية صغيرة وأرقام فقط).' };
  if (!url || url.length > 2000) return { error: 'رابط الحلقة فارغ أو طويل جدًا.' };
  let parsed;
  try { parsed = new URL(url); } catch (e) { return { error: 'الرابط غير صالح — يجب أن يبدأ بـ http:// أو https://.' }; }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return { error: 'الرابط يجب أن يبدأ بـ http:// أو https://.' };
  return { anime, ep, server, url };
}

/* Line format for quick bulk import (one episode per line):
     anime_id | ep | url [| server]
   Separators: | or tab (or spaces as a fallback). Lines starting with # are ignored. */
function splitBulkLine(line) {
  if (/[|\t]/.test(line)) {
    const p = line.split(/\s*[|\t]\s*/).map(s => s.trim());
    if (p.length >= 4) return { anime: p[0], ep: p[1], urlRaw: p[2], server: p[3] };
    return { anime: p[0] || '', ep: p[1] || '', urlRaw: p.slice(2).join(' | '), server: '' };
  }
  const m = line.match(/^(\S+)[\s,]+(\S+)[\s,]+(.+)$/);
  if (!m) return { anime: '', ep: '', urlRaw: '', server: '' };
  let rest = m[3].trim();
  let server = '';
  if (/^(?:https?:)?\/\//i.test(rest)) {
    const sp = rest.match(/^(\S+)(?:\s+([A-Za-z0-9_.-]{1,32}))?$/);
    if (sp) { rest = sp[1]; server = sp[2] || ''; }
  }
  return { anime: m[1], ep: m[2], urlRaw: rest, server };
}

/* ------------------------- admin auth ------------------------- */
function adminConfigured() {
  return !!String(process.env.ADMIN_TOKEN || '').trim();
}

function requireAdmin(req, res, next) {
  const ipLimit = rateLimit(`admin:${clientIp(req)}`, 300, 10 * 60 * 1000);
  if (!ipLimit.ok) return res.status(429).json({ error: 'طلبات كثيرة على لوحة الإدارة. انتظر قليلًا.', retryAfter: ipLimit.retryAfter });
  if (!adminConfigured()) {
    return res.status(503).json({ error: 'لوحة الإدارة غير مفعّلة — أضف ADMIN_TOKEN في .env ثم أعد تشغيل الخادم.', code: 'admin_disabled' });
  }
  const given = String(req.get('x-admin-token') || (req.body && req.body.token) || '').trim();
  if (given) {
    const a = Buffer.from(sha256(given), 'hex');
    const b = Buffer.from(sha256(String(process.env.ADMIN_TOKEN).trim()), 'hex');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return next();
  }
  const failLimit = rateLimit(`adminfail:${clientIp(req)}`, 30, 10 * 60 * 1000);
  if (!failLimit.ok) return res.status(429).json({ error: 'محاولات كثيرة برمز خاطئ. انتظر قليلًا.', code: 'admin_locked', retryAfter: failLimit.retryAfter });
  return res.status(401).json({ error: 'رمز الإدارة غير صحيح.', code: 'admin_required' });
}

/* ------------------------- admin: overview ------------------------- */
adminRouter.use(requireAdmin);

adminRouter.get('/overview', (req, res) => {
  const catalog = loadCatalog();
  const rows = db.prepare('SELECT id, anime_id, ep_key, server, url, created_at FROM sources ORDER BY anime_id ASC, ep_key ASC, id ASC').all();
  const count = sql => Number(db.prepare(sql).get().n || 0);
  const info = indexNowInfo();
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    catalog: Object.keys(catalog.anime).map(id => {
      const a = catalog.anime[id] || {};
      return {
        id,
        titleEn: a.titleAr || a.titleEn || id,
        titleNative: a.titleNative || '',
        year: a.year || '',
        episodesTotal: a.episodesTotal || 0
      };
    }),
    mirrors: listMirrors(''),
    sources: rows.map(r => ({
      id: r.id,
      animeId: r.anime_id,
      ep: r.ep_key,
      server: r.server || '',
      url: r.url,
      createdAt: new Date(r.created_at).toISOString()
    })),
    stats: {
      anime: Object.keys(catalog.anime).length,
      sources: count('SELECT COUNT(*) AS n FROM sources'),
      episodesWithSources: count("SELECT COUNT(DISTINCT anime_id || '|' || ep_key) AS n FROM sources"),
      users: count('SELECT COUNT(*) AS n FROM users'),
      verifiedUsers: count('SELECT COUNT(*) AS n FROM users WHERE email_verified = 1'),
      comments: count('SELECT COUNT(*) AS n FROM comments')
    },
    indexnow: { enabled: info.enabled, local: info.local, host: info.host },
    sync: {
      updated: catalog.updated || '',
      syncedAt: catalog.syncedAt || '',
      schedule: Array.isArray(catalog.schedule) ? catalog.schedule.length : 0,
      autoSync: String(process.env.AUTO_SYNC == null ? '1' : process.env.AUTO_SYNC).trim() !== '0',
      intervalHours: Math.max(1, Number(process.env.SYNC_INTERVAL_HOURS) || 24)
    },
    seo: {
      appUrl: appUrl(),
      appUrlIsLocal: info.local,
      ads: adsConfigInfo(),
      hasAdminToken: adminConfigured()
    }
  });
});

/* ------------------------- admin: alternative mirrors (T13) ------------------------- */
adminRouter.get('/mirrors', (req, res) => {
  const anime = String(req.query.anime || '').trim();
  res.setHeader('Cache-Control', 'no-store');
  res.json({ mirrors: listMirrors(anime && ANIME_RE.test(anime) ? anime : '') });
});

adminRouter.post('/mirrors', async (req, res) => {
  const b = req.body || {};
  const anime = String(b.anime == null ? '' : b.anime).trim();
  const ep = String(b.ep == null ? '' : b.ep).trim();
  const rawUrl = String(b.url == null ? '' : b.url).trim();
  const catalog = loadCatalog();
  if (!ANIME_RE.test(anime) || !catalog.anime[anime]) return res.status(400).json({ error: 'الأنمي غير موجود في المكتبة.' });
  if (!/^\d{1,5}$/.test(ep) || Number(ep) <= 0) return res.status(400).json({ error: 'رقم الحلقة غير صالح — أدخل رقمًا صحيحًا مثل 1 أو 12.' });
  if (!rawUrl) return res.status(400).json({ error: 'الصق رابط Mega أو 4shared أولًا.' });

  let norm;
  try {
    const { normalizeMirror } = await import('../lib/providers.mjs');
    norm = normalizeMirror(rawUrl);
  } catch (err) {
    return res.status(400).json({ error: (err && err.message) || 'رابط غير مدعوم. المسموح: Mega (mega.nz) أو 4shared فقط.' });
  }

  const sdb = streamDbOrNull();
  if (!sdb) return res.status(503).json({ error: 'قاعدة بيانات البث غير مهيأة بعد — شغّل node db/init.mjs.' });
  const cat = catalog.anime[anime] || {};
  const title = cat.titleAr || cat.titleEn || anime;
  const year = Number.isFinite(Number(cat.year)) && Number(cat.year) > 0 ? Number(cat.year) : null;
  const number = Number(ep);
  const server = norm.provider; // 'mega' | 'fshare4' (matches sources CHECK + unique index)
  try {
    const tx = sdb.transaction(() => {
      let a = sdb.prepare('SELECT id FROM anime WHERE slug = ?').get(anime);
      if (!a) {
        const ins = sdb.prepare("INSERT INTO anime (slug, title, year, poster, type, origin) VALUES (?, ?, ?, ?, ?, 'catalog')")
          .run(anime, title, year, cat.poster || null, cat.format || null);
        a = { id: Number(ins.lastInsertRowid) };
      }
      let e = sdb.prepare('SELECT id FROM episodes WHERE anime_id = ? AND number = ?').get(a.id, number);
      if (!e) {
        const ins = sdb.prepare('INSERT INTO episodes (anime_id, number, title) VALUES (?, ?, ?)').run(a.id, number, `الحلقة ${number}`);
        e = { id: Number(ins.lastInsertRowid) };
      }
      const existing = sdb.prepare("SELECT id FROM sources WHERE episode_id = ? AND provider = ? AND IFNULL(server, '') = ?")
        .get(e.id, norm.provider, server);
      if (existing) {
        sdb.prepare(`UPDATE sources SET kind = 'iframe', url = ?, file_id = ?, file_key = ?, quality = NULL,
                       priority = 10, alive = 1, checked_at = NULL, added_by = 'admin' WHERE id = ?`)
          .run(norm.url, norm.file_id || null, norm.file_key || null, existing.id);
      } else {
        sdb.prepare(`
          INSERT INTO sources (episode_id, provider, kind, server, url, file_id, file_key, quality, audio, priority, alive, checked_at, added_by)
          VALUES (?, ?, 'iframe', ?, ?, ?, ?, NULL, 'sub', 10, 1, NULL, 'admin')
        `).run(e.id, norm.provider, server, norm.url, norm.file_id || null, norm.file_key || null);
      }
      return sdb.prepare(`SELECT s.id, s.episode_id AS episodeId, a.slug AS anime, e.number AS ep, s.provider,
                                 s.server, s.url, s.file_id AS fileId, s.file_key AS fileKey, s.priority, s.alive, s.added_by AS addedBy
                          FROM sources s JOIN episodes e ON e.id = s.episode_id JOIN anime a ON a.id = e.anime_id
                          WHERE e.id = ? AND s.provider = ? AND s.server = ?`).get(e.id, norm.provider, server);
    });
    const mirror = tx();
    res.status(201).json({ ok: true, mirror, embed: norm.embed });
  } catch (err) {
    console.error('[sources] mirror insert failed:', err.message);
    res.status(500).json({ error: 'تعذّر حفظ الرابط البديل.' });
  }
});

adminRouter.delete('/mirrors/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'معرّف غير صالح.' });
  const sdb = streamDbOrNull();
  if (!sdb) return res.status(503).json({ error: 'قاعدة بيانات البث غير مهيأة بعد.' });
  const info = sdb.prepare("DELETE FROM sources WHERE id = ? AND provider IN ('mega', 'fshare4')").run(id);
  if (!info.changes) return res.status(404).json({ error: 'الرابط البديل غير موجود.' });
  res.json({ ok: true });
});

/* ------------------------- admin: add one source ------------------------- */
adminRouter.post('/sources', (req, res) => {
  const catalog = loadCatalog();
  const v = validateEntry(req.body, catalog);
  if (v.error) return res.status(400).json({ error: v.error });

  const info = db.prepare('INSERT OR IGNORE INTO sources (anime_id, ep_key, server, url, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(v.anime, v.ep, v.server, v.url, Date.now());
  if (!info.changes) return res.status(409).json({ error: 'هذا الرابط مضاف مسبقًا لنفس الحلقة.' });

  const row = db.prepare('SELECT id, anime_id, ep_key, server, url, created_at FROM sources WHERE id = ?').get(Number(info.lastInsertRowid));
  res.status(201).json({
    source: {
      id: row.id, animeId: row.anime_id, ep: row.ep_key, server: row.server || '', url: row.url,
      createdAt: new Date(row.created_at).toISOString()
    }
  });
});

/* ------------------------- admin: delete one source ------------------------- */
adminRouter.delete('/sources/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'معرّف غير صالح.' });
  const info = db.prepare('DELETE FROM sources WHERE id = ?').run(id);
  if (!info.changes) return res.status(404).json({ error: 'الرابط غير موجود.' });
  res.json({ ok: true });
});

/* ------------------------- admin: clear an episode or a whole anime ------------------------- */
adminRouter.post('/sources/clear', (req, res) => {
  const catalog = loadCatalog();
  const anime = String((req.body && req.body.anime) || '').trim();
  const ep = String((req.body && req.body.ep) || '').trim();
  if (!ANIME_RE.test(anime) || !catalog.anime[anime]) return res.status(400).json({ error: 'الأنمي غير موجود في المكتبة.' });
  if (ep && !EP_RE.test(ep)) return res.status(400).json({ error: 'رقم الحلقة غير صالح.' });
  const info = ep
    ? db.prepare('DELETE FROM sources WHERE anime_id = ? AND ep_key = ?').run(anime, ep)
    : db.prepare('DELETE FROM sources WHERE anime_id = ?').run(anime);
  res.json({ ok: true, deleted: Number(info.changes || 0) });
});

/* ------------------------- admin: bulk import (same shape as sources.js) ------------------------- */
adminRouter.post('/sources/import', (req, res) => {
  const body = req.body || {};
  const data = body.data;
  const replace = body.replace === true;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return res.status(400).json({ error: 'الصيغة يجب أن تكون كائنًا: { "slayer": { "1": [ { "server": "mega", "url": "https://..." } ] } }' });
  }
  const catalog = loadCatalog();
  const errors = [];
  const plan = [];
  let total = 0;

  for (const [anime, epsRaw] of Object.entries(data)) {
    if (!ANIME_RE.test(anime) || !catalog.anime[anime]) { errors.push(`أنمي غير معروف: ${anime}`); continue; }
    let eps = epsRaw;
    if (Array.isArray(eps)) eps = { '1': eps }; // array shorthand = episodes of key "1"
    if (!eps || typeof eps !== 'object') { errors.push(`${anime}: يجب أن تكون الحلقات كائنًا`); continue; }
    const list = [];
    for (const [ep, rawItems] of Object.entries(eps)) {
      if (!EP_RE.test(ep)) { errors.push(`${anime}: مفتاح حلقة غير صالح «${ep}»`); continue; }
      const items = Array.isArray(rawItems) ? rawItems : [rawItems];
      for (const item of items) {
        const norm = typeof item === 'string' ? { anime, ep, server: '', url: item } : { anime, ep, server: item && item.server, url: item && item.url };
        const v = validateEntry(norm, catalog);
        if (v.error) { errors.push(`${anime} / ${ep}: ${v.error}`); continue; }
        list.push(v);
        total++;
        if (total > 5000) break;
      }
      if (total > 5000) break;
    }
    if (total > 5000) { errors.push('الحد الأقصى 5000 رابط في الاستيراد الواحد.'); break; }
    if (list.length) plan.push({ anime, items: list });
  }

  if (errors.length) return res.status(400).json({ error: 'توجد أخطاء في البيانات.', details: errors.slice(0, 12) });
  if (!plan.length) return res.status(400).json({ error: 'لم أجد أي روابط صالحة للاستيراد.' });

  let inserted = 0;
  let removed = 0;
  db.exec('BEGIN');
  try {
    for (const group of plan) {
      if (replace) {
        const del = db.prepare('DELETE FROM sources WHERE anime_id = ?').run(group.anime);
        removed += Number(del.changes || 0);
      }
      const ins = db.prepare('INSERT OR IGNORE INTO sources (anime_id, ep_key, server, url, created_at) VALUES (?, ?, ?, ?, ?)');
      const now = Date.now();
      for (const it of group.items) {
        const r = ins.run(it.anime, it.ep, it.server, it.url, now);
        inserted += Number(r.changes || 0);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch (e) {}
    console.error('[sources] import failed:', err.message);
    return res.status(500).json({ error: 'فشل الاستيراد أثناء الحفظ.' });
  }
  res.json({ ok: true, inserted, skipped: total - inserted, removed });
});

/* ------------------------- admin: quick bulk import (one link per line) ------------------------- */
adminRouter.post('/sources/bulk-lines', (req, res) => {
  const body = req.body || {};
  const text = String(body.text == null ? '' : body.text);
  if (text.length > 400000) return res.status(400).json({ error: 'النص طويل جدًا (الحد 400000 حرف).' });
  const replace = body.replace === true;

  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (lines.length > 3000) return res.status(400).json({ error: 'الحد الأقصى 3000 سطر في الاستيراد الواحد.' });
  const entries = [];
  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) return;
    entries.push({ lineNo: idx + 1, line });
  });
  if (!entries.length) return res.status(400).json({ error: 'الصق سطرًا واحدًا على الأقل بالصيغة: anime_id | رقم_الحلقة | الرابط' });
  if (entries.length > 2000) return res.status(400).json({ error: 'الحد الأقصى 2000 رابط في الدفعة الواحدة.' });

  const catalog = loadCatalog();
  const valid = [];
  const errors = [];
  const seen = new Set();
  let skipped = 0;
  for (const e of entries) {
    const f = splitBulkLine(e.line);
    const v = validateEntry({ anime: f.anime, ep: f.ep, server: f.server, url: f.urlRaw }, catalog);
    if (v.error) { errors.push(`سطر ${e.lineNo}: ${v.error}`); continue; }
    const dedupe = `${v.anime}|${v.ep}|${v.url}`;
    if (seen.has(dedupe)) { skipped++; continue; }
    seen.add(dedupe);
    valid.push(v);
  }
  if (!valid.length) return res.status(400).json({ error: 'ما كاين حتى رابط صالح فـ الدفعة.', details: errors.slice(0, 20) });

  let inserted = 0;
  let removed = 0;
  const touched = [...new Set(valid.map(v => v.anime))];
  db.exec('BEGIN');
  try {
    if (replace) {
      const del = db.prepare('DELETE FROM sources WHERE anime_id = ?');
      for (const anime of touched) removed += Number(del.run(anime).changes || 0);
    }
    const ins = db.prepare('INSERT OR IGNORE INTO sources (anime_id, ep_key, server, url, created_at) VALUES (?, ?, ?, ?, ?)');
    const now = Date.now();
    for (const v of valid) inserted += Number(ins.run(v.anime, v.ep, v.server || '', v.url, now).changes || 0);
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch (e) {}
    console.error('[sources] bulk-lines import failed:', err.message);
    return res.status(500).json({ error: 'فشل الحفظ أثناء الاستيراد.' });
  }
  const dupes = (valid.length - inserted) + skipped;
  res.json({ ok: true, inserted, skipped: dupes, removed, errors: errors.slice(0, 50), errorCount: errors.length });
});

/* ------------------------- admin: daily sync on demand ------------------------- */
adminRouter.post('/sync', async (req, res) => {
  const logs = [];
  try {
    const summary = await runDailySync({ log: msg => { logs.push(msg); console.log(msg); } });
    res.json({ ...summary, logs: logs.slice(-12) });
  } catch (err) {
    const locked = err && err.code === 'SYNC_LOCKED';
    res.status(locked ? 409 : 502).json({ error: err.message || 'تعذّرت المزامنة.', code: locked ? 'sync_locked' : 'sync_failed', logs: logs.slice(-12) });
  }
});

/* ------------------------- admin: IndexNow (Bing / Yandex / Seznam) ------------------------- */
adminRouter.post('/indexnow', async (req, res) => {
  const info = indexNowInfo();
  if (!info.key) return res.status(400).json({ error: 'INDEXNOW_KEY غير مضبوط في .env — أضفه وأعد تشغيل الخادم.' });
  if (info.local) return res.status(400).json({ error: 'IndexNow يحتاج APP_URL بدومين حقيقي على HTTPS (مثلاً https://yourdomain.com).' });

  const base = appUrl();
  const catalog = loadCatalog();
  const urlList = [
    `${base}/`,
    ...Object.keys(catalog.anime).map(id => `${base}/anime/${encodeURIComponent(id)}`),
    `${base}/privacy`, `${base}/terms`, `${base}/dmca`, `${base}/about`
  ];

  try {
    const resp = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: new URL(base).host, key: info.key, keyLocation: `${base}/${info.key}.txt`, urlList }),
      signal: AbortSignal.timeout(12000)
    });
    const ok = resp.status === 200 || resp.status === 202;
    res.status(ok ? 200 : 502).json({
      ok,
      status: resp.status,
      submitted: urlList.length,
      message: ok
        ? `تم إرسال ${urlList.length} رابط إلى IndexNow (Bing/Yandex وغيرها).`
        : `رفض IndexNow الطلب (HTTP ${resp.status}). تأكد أن الدومين منشور وأن ملف المفتاح متاح على ${base}/${info.key}.txt.`
    });
  } catch (err) {
    res.status(502).json({ error: 'تعذّر الاتصال بخدمة IndexNow. تحقق من الشبكة وحاول مجددًا.' });
  }
});

module.exports = { publicRouter, adminRouter };
