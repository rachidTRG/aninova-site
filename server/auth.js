/* ANINOVA — authentication routes: email/password + email verification code + Google OAuth + sessions. */
const express = require('express');
const crypto = require('node:crypto');
const { db } = require('./db');
const { sendOtpEmail, smtpConfigured } = require('./mail');
const {
  randomToken, hashOtp, safeEqualHex, hashPassword, verifyPassword,
  createSession, destroySession, getSessionUser, publicUser,
  rateLimit, clientIp, parseCookies, cookieSecure
} = require('./util');

const router = express.Router();

const OTP_TTL = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN = 45 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DEV_OTP_ECHO = () => process.env.DEV_OTP_IN_RESPONSE === '1';

const normalizeEmail = v => String(v == null ? '' : v).trim().toLowerCase();
const validEmail = e => e.length >= 5 && e.length <= 254 && EMAIL_RE.test(e);
const nowMs = () => Date.now();

function fail(res, status, error, extra) {
  return res.status(status).json({ error, ...(extra || {}) });
}

/* ------------------------- OTP issuing ------------------------- */
async function issueOtp(email) {
  const now = nowMs();
  const last = db.prepare('SELECT created_at FROM otp_codes WHERE email = ? ORDER BY id DESC LIMIT 1').get(email);
  if (last && now - last.created_at < OTP_RESEND_COOLDOWN) {
    return { retryAfter: Math.ceil((OTP_RESEND_COOLDOWN - (now - last.created_at)) / 1000) };
  }

  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  db.prepare('DELETE FROM otp_codes WHERE email = ?').run(email);
  const info = db.prepare('INSERT INTO otp_codes (email, code_hash, expires_at, attempts, created_at) VALUES (?, ?, ?, 0, ?)')
    .run(email, hashOtp(email, code), now + OTP_TTL, now);

  try {
    const result = await sendOtpEmail(email, code);
    if (result.skipped) console.log(`[mail] SMTP not configured — verification code for ${email}: ${code}`);
  } catch (err) {
    db.prepare('DELETE FROM otp_codes WHERE id = ?').run(Number(info.lastInsertRowid));
    console.error('[mail] failed to send verification code:', err.message);
    const e = new Error('MAIL_FAILED');
    e.code = 'MAIL_FAILED';
    throw e;
  }
  return { retryAfter: 0, devCode: DEV_OTP_ECHO() ? code : undefined };
}

function otpResponse(email, issued) {
  const body = { ok: true, needsVerification: true, email };
  if (issued.devCode) body.devCode = issued.devCode;
  return body;
}

/* ------------------------- POST /register ------------------------- */
router.post('/register', async (req, res) => {
  const limit = rateLimit(`register:${clientIp(req)}`, 15, 10 * 60 * 1000);
  if (!limit.ok) return fail(res, 429, 'محاولات كثيرة. حاول مجددًا بعد قليل.', { retryAfter: limit.retryAfter });

  const body = req.body || {};
  const name = String(body.name == null ? '' : body.name).replace(/\s+/g, ' ').trim();
  const email = normalizeEmail(body.email);
  const password = String(body.password == null ? '' : body.password);

  if (name.length < 2 || name.length > 40) return fail(res, 400, 'الاسم يجب أن يكون بين حرفين و40 حرفًا.');
  if (!validEmail(email)) return fail(res, 400, 'أدخل بريدًا إلكترونيًا صحيحًا.');
  if (password.length < 8) return fail(res, 400, 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.');
  if (password.length > 200) return fail(res, 400, 'كلمة المرور طويلة جدًا.');

  const existing = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (existing && existing.email_verified) {
    return fail(res, 409, 'هذا البريد مسجل بالفعل. سجّل الدخول بدلًا من ذلك.', { code: 'exists' });
  }

  const passwordHash = hashPassword(password);
  if (existing) {
    db.prepare('UPDATE users SET name = ?, password_hash = ? WHERE id = ?').run(name, passwordHash, existing.id);
  } else {
    db.prepare('INSERT INTO users (email, name, password_hash, email_verified, created_at) VALUES (?, ?, ?, 0, ?)')
      .run(email, name, passwordHash, nowMs());
  }

  try {
    const issued = await issueOtp(email);
    if (issued.retryAfter) {
      const msg = `تم إرسال رمز قبل قليل. انتظر ${issued.retryAfter} ثانية ثم أعد المحاولة.`;
      return res.status(429).json({ error: msg, needsVerification: true, email, retryAfter: issued.retryAfter });
    }
    return res.json(otpResponse(email, issued));
  } catch (err) {
    if (err.code === 'MAIL_FAILED') return fail(res, 502, 'تعذّر إرسال رسالة التحقق الآن. حاول مجددًا بعد قليل.');
    throw err;
  }
});

/* ------------------------- POST /verify ------------------------- */
router.post('/verify', (req, res) => {
  const limit = rateLimit(`verify:${clientIp(req)}`, 30, 10 * 60 * 1000);
  if (!limit.ok) return fail(res, 429, 'محاولات كثيرة. حاول مجددًا بعد قليل.', { retryAfter: limit.retryAfter });

  const body = req.body || {};
  const email = normalizeEmail(body.email);
  const code = String(body.code == null ? '' : body.code).trim();
  if (!validEmail(email)) return fail(res, 400, 'أدخل بريدًا إلكترونيًا صحيحًا.');
  if (!/^\d{6}$/.test(code)) return fail(res, 400, 'رمز التحقق يتكوّن من 6 أرقام.', { code: 'bad_code' });

  const otp = db.prepare('SELECT * FROM otp_codes WHERE email = ? ORDER BY id DESC LIMIT 1').get(email);
  if (!otp) {
    return fail(res, 400, 'لم يُرسل رمز تحقق لهذا البريد بعد. اطلب رمزًا جديدًا.', { code: 'no_code' });
  }
  if (otp.attempts >= OTP_MAX_ATTEMPTS) {
    return fail(res, 429, 'محاولات خاطئة كثيرة. اطلب رمزًا جديدًا.', { code: 'too_many' });
  }
  if (otp.expires_at <= nowMs()) {
    return fail(res, 400, 'انتهت صلاحية الرمز. اطلب رمزًا جديدًا.', { code: 'expired' });
  }
  if (!safeEqualHex(otp.code_hash, hashOtp(email, code))) {
    db.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?').run(otp.id);
    const left = Math.max(0, OTP_MAX_ATTEMPTS - (otp.attempts + 1));
    return fail(res, 400, 'رمز التحقق غير صحيح.', { code: 'bad_code', attemptsLeft: left });
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user) return fail(res, 400, 'لا يوجد حساب بهذا البريد. أنشئ حسابًا أولًا.', { code: 'no_account' });

  db.prepare('DELETE FROM otp_codes WHERE email = ?').run(email);
  db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(user.id);
  createSession(req, res, user.id);
  const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  return res.json({ ok: true, user: publicUser(fresh) });
});

/* ------------------------- POST /resend ------------------------- */
router.post('/resend', async (req, res) => {
  const limit = rateLimit(`resend:${clientIp(req)}`, 20, 10 * 60 * 1000);
  if (!limit.ok) return fail(res, 429, 'محاولات كثيرة. حاول مجددًا بعد قليل.', { retryAfter: limit.retryAfter });

  const email = normalizeEmail((req.body || {}).email);
  if (!validEmail(email)) return fail(res, 400, 'أدخل بريدًا إلكترونيًا صحيحًا.');
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user) return fail(res, 404, 'لا يوجد حساب بهذا البريد. أنشئ حسابًا أولًا.', { code: 'no_account' });
  if (user.email_verified) return fail(res, 400, 'هذا البريد مؤكد بالفعل. يمكنك تسجيل الدخول.', { code: 'already_verified' });

  try {
    const issued = await issueOtp(email);
    if (issued.retryAfter) {
      return res.status(429).json({
        error: `انتظر ${issued.retryAfter} ثانية قبل طلب رمز جديد.`,
        needsVerification: true, email, retryAfter: issued.retryAfter
      });
    }
    return res.json(otpResponse(email, issued));
  } catch (err) {
    if (err.code === 'MAIL_FAILED') return fail(res, 502, 'تعذّر إرسال رسالة التحقق الآن. حاول مجددًا بعد قليل.');
    throw err;
  }
});

/* ------------------------- POST /login ------------------------- */
router.post('/login', (req, res) => {
  const body = req.body || {};
  const email = normalizeEmail(body.email);
  const password = String(body.password == null ? '' : body.password);

  const ipLimit = rateLimit(`login:${clientIp(req)}`, 25, 10 * 60 * 1000);
  if (!ipLimit.ok) return fail(res, 429, 'محاولات كثيرة. حاول مجددًا بعد قليل.', { retryAfter: ipLimit.retryAfter });
  const emailLimit = rateLimit(`login:email:${email}`, 10, 15 * 60 * 1000);
  if (!emailLimit.ok) return fail(res, 429, 'محاولات دخول كثيرة لهذا الحساب. حاول بعد قليل.', { retryAfter: emailLimit.retryAfter });

  if (!validEmail(email) || !password) return fail(res, 400, 'أدخل البريد الإلكتروني وكلمة المرور.');

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user) return fail(res, 401, 'البريد الإلكتروني أو كلمة المرور غير صحيحة.', { code: 'bad_credentials' });
  if (!user.password_hash) {
    return fail(res, 400, 'هذا الحساب مسجل عبر Google — استخدم زر «المتابعة عبر Google».', { code: 'google_only' });
  }
  if (!verifyPassword(password, user.password_hash)) {
    return fail(res, 401, 'البريد الإلكتروني أو كلمة المرور غير صحيحة.', { code: 'bad_credentials' });
  }
  if (!user.email_verified) {
    return fail(res, 403, 'لم يتم تأكيد بريدك الإلكتروني بعد. أدخل رمز التحقق المرسل إليك.', { code: 'unverified', email });
  }

  createSession(req, res, user.id);
  return res.json({ ok: true, user: publicUser(user) });
});

/* ------------------------- POST /logout ------------------------- */
router.post('/logout', (req, res) => {
  destroySession(req, res);
  res.json({ ok: true });
});

/* ------------------------- GET /me ------------------------- */
function googleConfigured() {
  return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}
function googleRedirectUri() {
  if (process.env.GOOGLE_REDIRECT_URI) return process.env.GOOGLE_REDIRECT_URI;
  const base = (process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, '');
  return `${base}/api/auth/google/callback`;
}

router.get('/me', (req, res) => {
  const user = getSessionUser(req);
  res.json({ user: user ? publicUser(user) : null, google: googleConfigured() });
});

/* ------------------------- Google OAuth ------------------------- */
/* The state cookie must be written on the host Google returns to
   (googleRedirectUri() is built from APP_URL). When the visitor browses
   another host (localhost, LAN, a preview URL) the flow is bounced to the
   canonical APP_URL host first — otherwise the callback would see no state
   cookie and Google sign-in would always fail. */
function canonicalBounce(req, res) {
  const base = String(process.env.APP_URL || '').replace(/\/+$/, '');
  if (!base) return false;
  let target;
  try { target = new URL(base); } catch (e) { return false; }
  const host = String(req.get('host') || '').toLowerCase();
  const targetHost = target.host.toLowerCase();
  if (!host || host === targetHost) return false;
  res.redirect(`${target.origin}${req.originalUrl}`);
  return true;
}

router.get('/google', (req, res) => {
  if (!googleConfigured()) return res.redirect('/?auth=google&status=unconfigured');
  if (canonicalBounce(req, res)) return;
  const state = randomToken(16);
  res.cookie('aninova_oauth_state', state, {
    httpOnly: true, sameSite: 'lax', secure: cookieSecure(req),
    maxAge: 10 * 60 * 1000, path: '/api/auth/google'
  });
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: googleRedirectUri(),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account'
  });
  res.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + params.toString());
});

router.get('/google/callback', async (req, res) => {
  const out = status => res.redirect('/?auth=google&status=' + status);
  const stateCookie = parseCookies(req).aninova_oauth_state;
  res.clearCookie('aninova_oauth_state', { path: '/api/auth/google', httpOnly: true, sameSite: 'lax', secure: cookieSecure(req) });

  try {
    if (!googleConfigured()) return out('unconfigured');
    const { code, state } = req.query;
    if (typeof code !== 'string' || typeof state !== 'string' || !code || !state || !stateCookie || state !== stateCookie) {
      return out('error');
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: googleRedirectUri(),
        grant_type: 'authorization_code'
      }),
      signal: AbortSignal.timeout(15000)
    });
    const token = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !token.access_token) {
      console.error('[google] token exchange failed:', token.error || tokenRes.status);
      return out('error');
    }

    const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${token.access_token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(15000)
    });
    const info = await infoRes.json().catch(() => ({}));
    if (!infoRes.ok || !info.sub || !info.email) {
      console.error('[google] userinfo failed:', infoRes.status);
      return out('error');
    }
    if (info.email_verified === false) return out('unverified');

    const email = normalizeEmail(info.email);
    if (!validEmail(email)) return out('error');
    const name = (String(info.name || '').replace(/\s+/g, ' ').trim().slice(0, 40) || email.split('@')[0].slice(0, 40) || 'مستخدم');
    const googleId = String(info.sub);
    const picture = typeof info.picture === 'string' ? info.picture : null;

    let user = db.prepare('SELECT * FROM users WHERE google_id = ?').get(googleId);
    if (!user) {
      user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
      if (user) {
        db.prepare('UPDATE users SET google_id = COALESCE(google_id, ?), email_verified = 1, avatar_url = COALESCE(avatar_url, ?) WHERE id = ?')
          .run(googleId, picture, user.id);
      } else {
        const info2 = db.prepare('INSERT INTO users (email, name, password_hash, google_id, avatar_url, email_verified, created_at) VALUES (?, ?, NULL, ?, ?, 1, ?)')
          .run(email, name, googleId, picture, nowMs());
        user = { id: Number(info2.lastInsertRowid) };
      }
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    }
    if (!user) return out('error');

    createSession(req, res, user.id);
    return out('ok');
  } catch (err) {
    console.error('[google] callback error:', err.message);
    return out('error');
  }
});

module.exports = router;
