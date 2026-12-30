// Free direct-MP4 episode resolver via AnimeHeaven (search -> anime page -> gate.php).
// Returns proxied /api/stream?u=...&ref=https://animeheaven.me/ sources for reliable <video> playback.
import { load } from 'cheerio';

const BASE = 'https://animeheaven.me';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const searchCache = new Map();
const epCache = new Map();

function cleanTitle(t) {
  return String(t || '')
    .replace(/[:\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function norm(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

async function fetchHtml(url, headers = {}) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, ...headers },
    signal: AbortSignal.timeout(12000)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function findAnimePage(titles) {
  for (const rawTitle of titles) {
    const q = cleanTitle(rawTitle);
    if (!q) continue;
    const key = q.toLowerCase();
    if (searchCache.has(key)) {
      const cached = searchCache.get(key);
      if (cached) return cached;
      continue;
    }

    try {
      const html = await fetchHtml(`${BASE}/search.php?s=${encodeURIComponent(q)}`);
      const $ = load(html);
      const candidates = [];
      $('a[href*="anime.php?"]').each((_, el) => {
        const href = $(el).attr('href');
        const txt = $(el).text().trim();
        if (href && txt) candidates.push({ href: new URL(href, `${BASE}/`).href, text: txt });
      });

      const targetNorm = norm(q);
      let best = null;
      for (const c of candidates) {
        const cn = norm(c.text);
        if (cn === targetNorm) { best = c.href; break; }
        if (!best && (cn.includes(targetNorm) || targetNorm.includes(cn))) best = c.href;
      }
      if (!best && candidates.length) best = candidates[0].href;
      searchCache.set(key, best || '');
      if (best) return best;
    } catch {
      // try next title variant
    }
  }
  return '';
}

async function findEpisodeKey(animeUrl, epNumber) {
  const cacheKey = `${animeUrl}|${epNumber}`;
  if (epCache.has(cacheKey)) return epCache.get(cacheKey);

  const html = await fetchHtml(animeUrl);
  const $ = load(html);
  const want = String(epNumber);
  let foundId = '';

  $('a[href*="gate.php"]').each((_, el) => {
    const id = $(el).attr('id') || '';
    if (!id) return;
    const epTxt = $(el).find('.watch2').first().text().trim();
    if (epTxt === want) {
      foundId = id;
      return false;
    }
    const txt = $(el).text().replace(/\s+/g, ' ').trim();
    const m = txt.match(/^Episode\s*(\d+)\b/i);
    if (m && m[1] === want) {
      foundId = id;
      return false;
    }
  });

  if (foundId) epCache.set(cacheKey, foundId);
  return foundId;
}

async function resolveAnimeHeaven(titles, epNumber) {
  const list = (Array.isArray(titles) ? titles : [titles]).filter(Boolean);
  if (!list.length || !Number.isInteger(epNumber) || epNumber <= 0) return [];

  try {
    const animeUrl = await findAnimePage(list);
    if (!animeUrl) return [];

    const epKey = await findEpisodeKey(animeUrl, epNumber);
    if (!epKey) return [];

    const gateHtml = await fetchHtml(`${BASE}/gate.php`, {
      Cookie: `key=${epKey}`,
      Referer: animeUrl
    });
    const $ = load(gateHtml);
    const seen = new Set();
    const out = [];

    $('video source').each((_, el) => {
      const src = $(el).attr('src') || '';
      if (!/^https?:\/\//i.test(src)) return;
      const baseClean = src.replace(/&error\d*$/i, '');
      if (seen.has(src)) return;
      seen.add(src);
      const idx = out.length + 1;
      // Avoid duplicate identical URL without &error if already added
      if (idx > 1 && src === baseClean && seen.has(baseClean) && out.length >= 1) return;
      out.push({
        id: null,
        provider: 'animeheaven',
        kind: 'video',
        server: `srv${idx}`,
        label: `سيرفر إنجليزي ${idx}`,
        quality: 'HD',
        audio: 'en-sub',
        priority: 7 - idx,
        url: src,
        src: `/api/stream?u=${encodeURIComponent(src)}&ref=${encodeURIComponent(`${BASE}/`)}`
      });
    });

    return out.slice(0, 3);
  } catch (err) {
    console.warn('[animeheaven] resolve failed:', err && err.message ? err.message : err);
    return [];
  }
}

export { resolveAnimeHeaven };
