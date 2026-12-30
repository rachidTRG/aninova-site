// Free Arabic-subbed episode resolver via Animerco (jet.animerco.org).
// Extracts clean embed URLs (Mega, 4shared, Google Drive, etc.) for the watch page.
import { load } from 'cheerio';

const BASE = 'https://jet.animerco.org';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const searchCache = new Map();
const epEmbedCache = new Map();

function norm(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function fetchHtml(url, headers = {}) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, ...headers },
    signal: AbortSignal.timeout(10000)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function findAnimeSlugs(titles, isMovie = false) {
  const found = [];
  const add = s => { if (s && !found.includes(s)) found.push(s); };
  const section = isMovie ? 'movies' : 'animes';
  const linkRe = isMovie ? /\/movies\/([^/?#]+)\/?$/i : /\/animes\/([^/?#]+)\/?$/i;
  for (const raw of titles) {
    const q = String(raw || '').replace(/[:\-–—]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!q) continue;
    const key = `${section}|${q.toLowerCase()}`;
    if (searchCache.has(key)) {
      for (const s of searchCache.get(key)) add(s);
      continue;
    }
    try {
      const html = await fetchHtml(`${BASE}/?s=${encodeURIComponent(q)}`);
      const $ = load(html);
      const items = [];
      $(`a[href*="/${section}/"]`).each((_, el) => {
        const href = $(el).attr('href') || '';
        const m = href.match(linkRe);
        const txt = $(el).text().trim();
        if (m && m[1] && txt) items.push({ slug: m[1], text: txt });
      });
      const target = norm(q);
      const ranked = items
        .map(it => {
          const tn = norm(it.text);
          const exact = tn === target ? 0 : (tn.includes(target) || target.includes(tn) ? 1 : 2);
          return { slug: it.slug, score: exact * 1000 + it.slug.length };
        })
        .sort((a, b) => a.score - b.score)
        .map(x => x.slug);
      const uniq = [...new Set(ranked)].slice(0, 4);
      searchCache.set(key, uniq);
      for (const s of uniq) add(s);
    } catch {
      // try next title
    }
  }
  return found;
}

async function fetchEpisodePage(titles, epNumber, isMovie = false) {
  const cands = [];
  const add = s => { if (s && !cands.includes(s)) cands.push(s); };
  for (const t of titles) add(slugify(t));
  for (const s of await findAnimeSlugs(titles, isMovie)) add(s);

  for (const slug of cands) {
    const url = isMovie
      ? `${BASE}/movies/${encodeURIComponent(slug)}/`
      : `${BASE}/episodes/${encodeURIComponent(`${slug}-الحلقة-${epNumber}`)}/`;
    try {
      const html = await fetchHtml(url);
      if (html.includes('data-embed-url')) return { url, html };
    } catch {
      // try next slug candidate
    }
  }
  return null;
}

async function resolveAnimerco(titles, epNumber, { isMovie = false } = {}) {
  const list = (Array.isArray(titles) ? titles : [titles]).filter(Boolean);
  if (!list.length || !Number.isInteger(epNumber) || epNumber <= 0) return [];

  const cacheKey = `${list[0]}|${epNumber}|${isMovie ? 'm' : 's'}`;
  if (epEmbedCache.has(cacheKey)) return epEmbedCache.get(cacheKey);

  try {
    const epPage = await fetchEpisodePage(list, epNumber, isMovie);
    if (!epPage) return [];

    const $ = load(epPage.html);
    const options = [];
    $('.option[data-embed-url]').each((_, el) => {
      const embedUrl = $(el).attr('data-embed-url') || '';
      const label = $(el).text().replace(/\s+/g, ' ').trim();
      if (embedUrl) options.push({ embedUrl, label });
    });

    // Prefer Mega / 4shared / Dood / StreamWish first
    options.sort((a, b) => {
      const score = x => /mega/i.test(x.label) ? 0 : /4shared/i.test(x.label) ? 1 : /google/i.test(x.label) ? 3 : 2;
      return score(a) - score(b);
    });

    const out = [];
    const seen = new Set();
    for (const opt of options.slice(0, 4)) {
      try {
        const pHtml = await fetchHtml(opt.embedUrl, { Referer: epPage.url });
        const $p = load(pHtml);
        const iframeSrc = $p('iframe').first().attr('src') || '';
        if (!/^https?:\/\//i.test(iframeSrc) || seen.has(iframeSrc)) continue;
        seen.add(iframeSrc);

        const srvName = opt.label.replace(/\s*(FHD|HD|SD)\s*/gi, '').trim() || 'عربي';
        out.push({
          id: null,
          provider: 'animerco',
          kind: 'iframe',
          server: `ar-${out.length + 1}`,
          label: `سيرفر عربي (${srvName})`,
          quality: /FHD/i.test(opt.label) ? 'FHD' : /HD/i.test(opt.label) ? 'HD' : 'HD',
          audio: 'ar-sub',
          priority: 9 - out.length,
          url: iframeSrc,
          src: iframeSrc
        });
        if (out.length >= 2) break;
      } catch {
        // skip broken option
      }
    }

    if (out.length) epEmbedCache.set(cacheKey, out);
    return out;
  } catch (err) {
    console.warn('[animerco] resolve failed:', err && err.message ? err.message : err);
    return [];
  }
}

export { resolveAnimerco };
