/* ANINOVA — HLS playlist/segment relay with an explicit hostname allow-list.
   Only owner-supplied CDN hosts listed in STREAM_ALLOWED_HOSTS are proxied (playlists are
   rewritten so every segment also goes through the relay). Private/reserved addresses are
   blocked, so the endpoint cannot be used to reach internal networks. */
const dns = require('node:dns').promises;
const net = require('node:net');
const { Readable } = require('node:stream');
const express = require('express');

const router = express.Router();
const MAX_PLAYLIST_BYTES = 2 * 1024 * 1024;

function allowedRules() {
  return String(process.env.STREAM_ALLOWED_HOSTS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
}
function allowedHost(host) {
  const h = host.toLowerCase().replace(/^www\./, '');
  return allowedRules().some(rule => {
    const clean = rule.replace(/^\*\./, '');
    return h === clean || h.endsWith(`.${clean}`);
  });
}
function isPrivateAddress(address) {
  const family = net.isIP(address);
  if (family === 4) {
    const p = address.split('.').map(Number);
    return p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 ||
      (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127);
  }
  if (family === 6) {
    const a = address.toLowerCase();
    return a === '::1' || a === '::' || a.startsWith('fc') || a.startsWith('fd') || a.startsWith('fe80:') || a.startsWith('::ffff:127.');
  }
  return true;
}
async function validateTarget(raw) {
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password || !allowedHost(url.hostname)) {
    throw new Error('مضيف الفيديو غير مضاف إلى STREAM_ALLOWED_HOSTS.');
  }
  const addresses = await dns.lookup(url.hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(x => isPrivateAddress(x.address))) {
    throw new Error('أهداف الشبكات الداخلية أو المحجوزة محظورة.');
  }
  return url;
}
function proxyUrl(target, ref) {
  return `/api/stream?u=${encodeURIComponent(target)}&ref=${encodeURIComponent(ref)}`;
}
function rewritePlaylist(text, sourceUrl, ref) {
  const rewriteUri = value => {
    if (!value || /^(?:data:|skd:)/i.test(value)) return value;
    try { return proxyUrl(new URL(value, sourceUrl).href, ref); } catch (e) { return value; }
  };
  return text.split(/\r?\n/).map(line => {
    const trimmed = line.trim();
    if (!trimmed) return line;
    if (trimmed.startsWith('#')) return line.replace(/URI="([^"]+)"/g, (_, uri) => `URI="${rewriteUri(uri)}"`);
    return rewriteUri(trimmed);
  }).join('\n');
}

router.get('/', async (req, res) => {
  const raw = String(req.query.u || '');
  const rawRef = String(req.query.ref || '');
  if (!raw || raw.length > 5000 || rawRef.length > 1000) return res.status(400).send('Missing stream URL.');

  let ref;
  try {
    ref = new URL(rawRef);
    if (ref.protocol !== 'https:' || ref.username || ref.password) throw new Error('bad ref');
  } catch (e) {
    /* A referer is optional: fall back to the site itself (or STREAM_DEFAULT_REFERER). */
    const fallback = String(process.env.STREAM_DEFAULT_REFERER || '').trim() || req.protocol + '://' + req.get('host');
    try { ref = new URL(fallback); } catch (e2) { return res.status(400).send('Invalid HTTPS referer.'); }
  }

  let target;
  try { target = await validateTarget(raw); }
  catch (err) { return res.status(403).send(err.message); }

  try {
    let url = target;
    let upstream;
    const forwardHeaders = {
      referer: ref.href,
      origin: ref.origin,
      'user-agent': 'Mozilla/5.0 ANINOVAPlayer/1.0',
      accept: '*/*'
    };
    const range = String(req.headers.range || '');
    if (range && range.length < 200) forwardHeaders.range = range;

    for (let redirects = 0; redirects <= 3; redirects++) {
      upstream = await fetch(url, { redirect: 'manual', headers: forwardHeaders });
      if (![301, 302, 303, 307, 308].includes(upstream.status)) break;
      const location = upstream.headers.get('location');
      if (!location || redirects === 3) throw new Error('Too many or invalid upstream redirects.');
      url = await validateTarget(new URL(location, url).href);
    }
    if (!upstream || !upstream.ok) return res.status(upstream?.status || 502).send('Upstream stream request failed.');

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    const isPlaylist = /mpegurl/i.test(contentType) || /\.m3u8(?:$|\?)/i.test(url.pathname);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (isPlaylist) {
      const body = await upstream.text();
      if (Buffer.byteLength(body) > MAX_PLAYLIST_BYTES) return res.status(413).send('Playlist is too large.');
      if (!body.trimStart().startsWith('#EXTM3U')) return res.status(502).send('Upstream did not return an HLS playlist.');
      res.type('application/vnd.apple.mpegurl').send(rewritePlaylist(body, url.href, ref.href));
      return;
    }
    res.setHeader('Content-Type', contentType);
    if (upstream.headers.has('content-length')) res.setHeader('Content-Length', upstream.headers.get('content-length'));
    if (upstream.headers.has('content-range')) res.setHeader('Content-Range', upstream.headers.get('content-range'));
    if (upstream.headers.has('accept-ranges')) res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges'));
    if (!upstream.body) return res.status(502).end();
    if (upstream.status === 206) res.status(206);
    Readable.fromWeb(upstream.body).pipe(res);
  } catch (err) {
    console.error('[stream] relay error:', err.message);
    if (!res.headersSent) res.status(502).send('Unable to relay stream.');
  }
});

module.exports = router;
