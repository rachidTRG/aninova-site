/* ANINOVA — shared server helpers: cookies, sessions, password hashing, OTP hashing, rate limits. */
const crypto = require('node:crypto');
const { db } = require('./db');

const SID_COOKIE = 'aninova_sid';
const SESSION_DAYS = Math.max(1, Number(process.env.SESSION_DAYS || 30));

/* ------------------------- cookies ------------------------- */
function parseCookies(req) {
  const out = {};
  const raw = req.headers && req.headers.cookie;
  if (!raw) return out;
  raw.split(';').forEach(part => {
    const i = part.indexOf('=');
    if (i < 0) return;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (!k) return;
    try { out[k] = decodeURIComponent(v); } catch (e) { out[k] = v; }
  });
  return out;
}

function cookieSecure(req) {
  if (process.env.COOKIE_SECURE === '1') return true;
  if (process.env.COOKIE_SECURE === '0') return false;
  return !!(req.secure || req.headers['x-forwarded-proto'] === 'https');
}

/* ------------------------- hashing ------------------------- */
const sha256 = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('hex');

function hashOtp(email, code) {
  const secret = process.env.APP_SECRET || 'aninova-dev-secret';
  return crypto.createHmac('sha256', secret).update(`${String(email).toLowerCase()}:${code}`).digest('hex');
}

function safeEqualHex(a, b) {
  const x = Buffer.from(String(a), 'hex');
  const y = Buffer.from(String(b), 'hex');
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(String(password), salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString('hex')}$${key.toString('hex')}`;
}

function verifyPassword(password, stored) {
  try {
    const [alg, N, r, p, saltHex, keyHex] = String(stored || '').split('$');
    if (alg !== 'scrypt' || !saltHex || !keyHex) return false;
    const expected = Buffer.from(keyHex, 'hex');
    const actual = crypto.scryptSync(String(password), Buffer.from(saltHex, 'hex'), expected.length, { N: +N, r: +r, p: +p });
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch (e) {
    return false;
  }
}

/* ------------------------- sessions ------------------------- */
function createSession(req, res, userId) {
  const token = randomToken(32);
  const now = Date.now();
  const maxAge = SESSION_DAYS * 24 * 60 * 60 * 1000;
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .run(sha256(token), userId, now + maxAge, now);
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
  res.cookie(SID_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: cookieSecure(req),
    maxAge,
    path: '/'
  });
}

function getSessionUser(req) {
  const token = parseCookies(req)[SID_COOKIE];
  if (!token) return null;
  const hash = sha256(token);
  const row = db.prepare(
    'SELECT u.*, s.expires_at AS session_expires FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?'
  ).get(hash);
  if (!row) return null;
  if (row.session_expires <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash);
    return null;
  }
  delete row.session_expires;
  return row;
}

function destroySession(req, res) {
  const token = parseCookies(req)[SID_COOKIE];
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
  res.clearCookie(SID_COOKIE, { path: '/', httpOnly: true, sameSite: 'lax', secure: cookieSecure(req) });
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    avatarUrl: row.avatar_url || null,
    emailVerified: !!row.email_verified,
    createdAt: new Date(row.created_at).toISOString()
  };
}

/* ------------------------- rate limit (in-memory) ------------------------- */
const buckets = new Map();
function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return { ok: true, retryAfter: 0 };
  }
  b.count += 1;
  if (b.count > max) return { ok: false, retryAfter: Math.max(1, Math.ceil((b.reset - now) / 1000)) };
  return { ok: true, retryAfter: 0 };
}

setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k);
}, 10 * 60 * 1000).unref();

function clientIp(req) {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

module.exports = {
  SID_COOKIE,
  parseCookies,
  cookieSecure,
  sha256,
  randomToken,
  hashOtp,
  safeEqualHex,
  hashPassword,
  verifyPassword,
  createSession,
  getSessionUser,
  destroySession,
  publicUser,
  rateLimit,
  clientIp
};
