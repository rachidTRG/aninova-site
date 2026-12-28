/* ANINOVA — episode comments. Reading is public; posting requires a signed-in, verified account. */
const express = require('express');
const { db } = require('./db');
const { getSessionUser, rateLimit, clientIp } = require('./util');
const { animeIds } = require('./catalog');

const router = express.Router();

const ANIME_RE = /^[a-z0-9_-]{1,40}$/i;
const EP_RE = /^(?:\d{1,6}|s\d{1,4})$/;

function validTarget(anime, ep) {
  if (typeof anime !== 'string' || typeof ep !== 'string') return false;
  if (!ANIME_RE.test(anime) || !EP_RE.test(ep)) return false;
  /* Catalog ids are re-read on demand: the daily sync can add new anime while the server runs. */
  const ids = animeIds();
  if (ids.size && !ids.has(anime)) return false;
  return true;
}

function publicComment(row) {
  return {
    id: row.id,
    animeId: row.anime_id,
    ep: row.ep_key,
    body: row.body,
    createdAt: new Date(row.created_at).toISOString(),
    user: { name: row.name, avatarUrl: row.avatar_url || null }
  };
}

const COMMENT_SELECT = `
  SELECT c.id, c.anime_id, c.ep_key, c.body, c.created_at, u.name, u.avatar_url
  FROM comments c JOIN users u ON u.id = c.user_id
`;

/* ------------------------- GET /api/comments?anime=slayer&ep=1 ------------------------- */
router.get('/', (req, res) => {
  const anime = String(req.query.anime || '');
  const ep = String(req.query.ep || '');
  if (!validTarget(anime, ep)) return res.status(400).json({ error: 'طلب تعليقات غير صالح.' });

  const rows = db.prepare(`${COMMENT_SELECT} WHERE c.anime_id = ? AND c.ep_key = ? ORDER BY c.id DESC LIMIT 100`)
    .all(anime, ep);
  res.json({ comments: rows.map(publicComment) });
});

/* ------------------------- POST /api/comments ------------------------- */
router.post('/', (req, res) => {
  const user = getSessionUser(req);
  if (!user) return res.status(401).json({ error: 'سجّل الدخول للتعليق على الحلقة.', code: 'auth_required' });
  if (!user.email_verified) {
    return res.status(403).json({ error: 'أكّد بريدك الإلكتروني أولًا لتتمكن من التعليق.', code: 'verify_required' });
  }

  const ipLimit = rateLimit(`comment:ip:${clientIp(req)}`, 30, 10 * 60 * 1000);
  if (!ipLimit.ok) return res.status(429).json({ error: 'محاولات كثيرة. حاول بعد قليل.', retryAfter: ipLimit.retryAfter });
  const userLimit = rateLimit(`comment:user:${user.id}`, 6, 60 * 1000);
  if (!userLimit.ok) return res.status(429).json({ error: 'كتبت تعليقات كثيرة بسرعة. انتظر قليلًا.', retryAfter: userLimit.retryAfter });

  const body = req.body || {};
  const anime = String(body.anime || '');
  const ep = String(body.ep || '');
  const text = String(body.body == null ? '' : body.body).replace(/\r\n?/g, '\n').trim();

  if (!validTarget(anime, ep)) return res.status(400).json({ error: 'الحلقة المطلوبة غير صالحة.' });
  if (text.length < 2) return res.status(400).json({ error: 'اكتب تعليقًا أطول قليلًا.' });
  if (text.length > 2000) return res.status(400).json({ error: 'التعليق أطول من 2000 حرف.' });

  const info = db.prepare('INSERT INTO comments (anime_id, ep_key, user_id, body, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(anime, ep, user.id, text, Date.now());
  const row = db.prepare(`${COMMENT_SELECT} WHERE c.id = ?`).get(Number(info.lastInsertRowid));
  res.status(201).json({ comment: publicComment(row) });
});

module.exports = router;
