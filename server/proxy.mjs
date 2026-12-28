// T3 — /api/stream: referer-injecting, playlist-rewriting HLS proxy (the only thing that touches m3u8).
//   GET /api/stream?u=<absolute http(s) url>&ref=<https page that embeds the stream>
// - Forwards Referer / Origin from `ref` and a browser User-Agent upstream.
// - Rewrites every URI line and every URI="..." attribute inside #EXT-X-* tags:
//   resolve relative -> absolute against the playlist URL -> wrap in /api/stream?u=&ref=.
// - Passes Content-Type through, sets Access-Control-Allow-Origin: * and Cache-Control: no-store.
// - Streams .ts / .m4s / any non-playlist body byte-for-byte (Range supported).
// - Rejects non-http(s) `u` and (unless STREAM_PROXY_ALLOW_PRIVATE=1) private/loopback targets.
import dns from 'node:dns/promises';
import net from 'node:net';
import { Readable } from 'node:stream';
import express from 'express';

const router = express.Router();
const MAX_PLAYLIST_BYTES = 2 * 1024 * 1024;
const MAX_URL_LENGTH = 4000;
const MAX_REF_LENGTH = 1000;
const UPSTREAM_TIMEOUT_MS = Math.max(1000, Number(process.env.STREAM_TIMEOUT_MS) || 15000);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function allowPrivate() {
  return process.env.STREAM_PROXY_ALLOW_PRIVATE === '1';
}

/** True for loopback / RFC1918 / link-local / CGNAT / multicast / reserved addresses. */
export function isPrivateAddress(address) {
  const family = net.isIP(address);
  if (family === 4) {
    const p = address.split('.').map(Number);
    return p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 ||
      (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127);
  }
  if (family === 6) {
    const a = address.toLowerCase();
    return a === '::1' || a === '::' || a.startsWith('fc') || a.startsWith('fd') || a.startsWith('fe80:') || a.startsWith('::ffff:127.') || a.startsWith('::ffff:10.') || a.startsWith('::ffff:192.168.');
  }
  return true;
}

async function assertReachableTarget(url) {
  if (url.username || url.password) throw Object.assign(new Error('credentials in URL are not allowed'), { status: 400 });
  if (allowPrivate()) return;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    if (isPrivateAddress(host)) throw Object.assign(new Error('private network targets are not allowed'), { status: 403 });
    return;
  }
  let addrs = [];
  try { addrs = await dns.lookup(host, { all: true, verbatim: true }); } catch { throw Object.assign(new Error('upstream host could not be resolved'), { status: 502 }); }
  if (!addrs.length || addrs.some(x => isPrivateAddress(x.address))) {
    throw Object.assign(new Error('private network targets are not allowed'), { status: 403 });
  }
}

/** Build a same-origin relative proxy URL (absolute URLs are never stored in DB or HTML). */
export function proxyUrl(target, ref) {
  return `/api/stream?u=${encodeURIComponent(target)}&ref=${encodeURIComponent(ref)}`;
}

/** Rewrite an HLS playlist so every media URI and every URI="..." attribute goes through /api/stream. */
export function rewritePlaylist(text, playlistUrl, ref) {
  const rewrite = value => {
    if (!value || /^(?:data:|skd:|#)/i.test(value)) return value;
    try { return proxyUrl(new URL(value, playlistUrl).href, ref); } catch { return value; }
  };
  return text.split(/\r?\n/).map(line => {
    const trimmed = line.trim();
    if (!trimmed) return line;
    if (trimmed.startsWith('#')) {
      // #EXT-X-KEY / #EXT-X-MAP / #EXT-X-MEDIA / #EXT-X-I-FRAME-STREAM-INF / #EXT-X-PART / #EXT-X-PRELOAD-HINT ...
      if (/^#EXT-X-/i.test(trimmed) && /URI="/.test(trimmed)) {
        return line.replace(/URI="([^"]*)"/g, (_, uri) => `URI="${rewrite(uri)}"`);
      }
      return line;
    }
    return rewrite(trimmed);
  }).join('\n');
}

function setBaseHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Cache-Control', 'no-store');
}

router.options('/', (req, res) => {
  setBaseHeaders(res);
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.status(204).end();
});

router.get('/', async (req, res) => {
  setBaseHeaders(res);
  const raw = String(req.query.u || '').trim();
  const rawRef = String(req.query.ref || '').trim();

  if (!raw || raw.length > MAX_URL_LENGTH) return res.status(400).type('text/plain').send('Missing or oversized stream URL (u).');
  let target;
  try { target = new URL(raw); } catch { return res.status(400).type('text/plain').send('Invalid stream URL (u).'); }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    return res.status(400).type('text/plain').send('Only http(s) stream URLs are allowed.');
  }
  if (rawRef.length > MAX_REF_LENGTH) return res.status(400).type('text/plain').send('Referer URL too long.');

  // Referer / Origin are derived from `ref`; without a valid ref we fall back to the stream origin.
  let ref = target.origin + '/';
  if (rawRef) {
    try {
      const r = new URL(rawRef);
      if ((r.protocol === 'http:' || r.protocol === 'https:') && !r.username && !r.password) ref = r.href;
    } catch { /* keep fallback */ }
  }
  const refOrigin = new URL(ref).origin;

  try {
    await assertReachableTarget(target);
  } catch (err) {
    return res.status(err.status || 400).type('text/plain').send(err.message);
  }

  const signal = AbortSignal.timeout(UPSTREAM_TIMEOUT_MS);
  const headers = {
    referer: ref,
    origin: refOrigin,
    'user-agent': UA,
    accept: '*/*',
    'accept-language': 'ar,en;q=0.8'
  };
  const range = String(req.headers.range || '');
  if (range && range.length < 200) headers.range = range;

  try {
    let url = target;
    let upstream = null;
    for (let redirects = 0; redirects <= 3; redirects++) {
      upstream = await fetch(url, { redirect: 'manual', headers, signal });
      if (![301, 302, 303, 307, 308].includes(upstream.status)) break;
      const location = upstream.headers.get('location');
      if (!location || redirects === 3) return res.status(502).type('text/plain').send('Too many or invalid upstream redirects.');
      const next = new URL(location, url);
      if (next.protocol !== 'http:' && next.protocol !== 'https:') return res.status(400).type('text/plain').send('Redirect to non-http(s) URL refused.');
      try { await assertReachableTarget(next); } catch (err) { return res.status(err.status || 400).type('text/plain').send(err.message); }
      url = next;
    }

    if (!upstream) return res.status(502).type('text/plain').send('Upstream stream request failed.');
    if (!upstream.ok) {
      // cancel body so the socket is released, then pass the upstream status through
      try { await upstream.body?.cancel(); } catch { /* ignore */ }
      return res.status(upstream.status).type('text/plain').send(`Upstream responded ${upstream.status}.`);
    }

    const contentType = upstream.headers.get('content-type') || '';
    const isPlaylist = /mpegurl/i.test(contentType) || /\.m3u8$/i.test(url.pathname);

    if (isPlaylist) {
      const body = await upstream.text();
      if (Buffer.byteLength(body, 'utf8') > MAX_PLAYLIST_BYTES) return res.status(413).type('text/plain').send('Playlist too large.');
      if (!body.trimStart().startsWith('#EXTM3U')) return res.status(502).type('text/plain').send('Upstream did not return an HLS playlist.');
      const rewritten = rewritePlaylist(body, url.href, ref);
      res.status(200);
      res.setHeader('Content-Type', /mpegurl/i.test(contentType) ? contentType : 'application/vnd.apple.mpegurl');
      res.setHeader('Cache-Control', 'no-store');
      res.send(rewritten);
      return;
    }

    // Binary passthrough (.ts, .m4s, .mp4, keys, init segments ...).
    res.status(upstream.status === 206 ? 206 : 200);
    res.setHeader('Content-Type', contentType || 'application/octet-stream');
    for (const h of ['content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
      const v = upstream.headers.get(h);
      if (v) res.setHeader(h, v);
    }
    res.setHeader('Cache-Control', 'no-store');
    if (!upstream.body) return res.end();
    if (req.method === 'HEAD') { try { await upstream.body.cancel(); } catch { /* ignore */ } return res.end(); }
    Readable.fromWeb(upstream.body).on('error', () => { try { res.destroy(); } catch { /* ignore */ } }).pipe(res);
  } catch (err) {
    const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
    console.error('[proxy] relay error:', err && err.message ? err.message : err);
    if (!res.headersSent) res.status(timedOut ? 504 : 502).type('text/plain').send(timedOut ? 'Upstream stream timed out.' : 'Unable to relay stream.');
    else { try { res.destroy(); } catch { /* ignore */ } }
  }
});

export default router;
