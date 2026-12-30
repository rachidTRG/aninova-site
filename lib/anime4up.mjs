// Free Arabic-subbed anime & movie resolver via Anime4up (anime4up.rest / animee4up.com).
import { load } from 'cheerio';

const SEARCH_BASES = ['https://anime4up.rest', 'https://animee4up.com'];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const searchCache = new Map();
const resolveCache = new Map();

function norm(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

async function fetchText(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, ...(opts.headers || {}) },
    method: opts.method || 'GET',
    body: opts.body,
    signal: AbortSignal.timeout(10000)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function searchAnimePages(titles, isMovie, dubbed = false) {
  const found = [];
  const add = u => { if (u && !found.includes(u)) found.push(u); };
  const decode = h => { try { return decodeURIComponent(h); } catch { return h; } };

  const queries = [];
  const addQ = (q, refTitle) => {
    const clean = String(q || '').replace(/[:\-–—]/g, ' ').replace(/\s+/g, ' ').trim();
    if (clean.length >= 3 && !queries.some(x => x.q.toLowerCase() === clean.toLowerCase())) {
      queries.push({ q: clean, ref: refTitle || clean });
    }
  };
  for (const raw of titles) {
    addQ(raw, raw);
    const parts = String(raw || '').split(/[:\-–—]/).map(s => s.trim()).filter(Boolean);
    if (parts.length > 1) addQ(parts[parts.length - 1], raw);
    const words = String(raw || '').replace(/[:\-–—]/g, ' ').trim().split(/\s+/).filter(Boolean);
    if (isMovie && words.length >= 3) {
      addQ(words.slice(-2).join(' '), raw);
    }
  }

  for (const { q, ref } of queries) {
    const key = `${q.toLowerCase()}|${isMovie ? 'm' : 's'}`;
    if (searchCache.has(key)) {
      for (const u of searchCache.get(key)) add(u);
      continue;
    }
    for (const base of SEARCH_BASES) {
      try {
        const html = await fetchText(`${base}/?search_param=animes&s=${encodeURIComponent(q)}`);
        const $ = load(html);
        const items = [];
        $('a[href*="/anime/"]').each((_, el) => {
          const href = $(el).attr('href') || '';
          const txt = $(el).text().replace(/\s+/g, ' ').trim();
          if (/\/anime\/[^/?#]+\/?$/i.test(href) && txt) {
            items.push({ href, text: txt });
          }
        });
        if (!items.length) continue;

        const target = norm(ref);
        const targetWords = target.split(' ').filter(w => w.length > 2);
        const ranked = items
          .map(it => {
            const tn = norm(it.text);
            const hrefLow = it.href.toLowerCase();
            const raw = decode(it.href) + ' ' + it.text;
            const isDub = /مدبلج/.test(raw);
            let score = 0;
            if (tn === target) score += 100;
            else if (tn.includes(target) || target.includes(tn)) score += 60;
            for (const w of targetWords) {
              if (tn.includes(w) || hrefLow.includes(w)) score += 15;
            }
            const looksMovie = /movie|فيلم|modfsvie/i.test(it.text + ' ' + hrefLow);
            if (isMovie && looksMovie) score += 40;
            if (isMovie && !looksMovie) score -= 20;
            if (!isMovie && looksMovie) score -= 30;
            if (dubbed) score += isDub ? 80 : -200;
            return { href: it.href, score };
          })
          .filter(x => x.score > 0)
          .sort((a, b) => b.score - a.score)
          .map(x => x.href);

        const uniq = [...new Set(ranked)].slice(0, 3);
        if (uniq.length) {
          searchCache.set(key, uniq);
          for (const u of uniq) add(u);
          break;
        }
      } catch {
        // try next search base
      }
    }
    if (found.length) break;
  }
  return found;
}

async function findEpisodeUrl(animeUrl, epNumber, isMovie, dubbed = false) {
  const html = await fetchText(animeUrl);
  const $ = load(html);
  const links = [];
  const decode = h => { try { return decodeURIComponent(h); } catch { return h; } };
  $('a[href*="/episode/"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const txt = $(el).text().replace(/\s+/g, ' ').trim();
    if (href && !links.some(x => x.href === href)) links.push({ href, text: txt, dec: decode(href) + ' ' + txt, dub: /مدبلج/.test(decode(href) + ' ' + txt) });
  });
  if (!links.length) return null;

  /* On an Arabic-dub page every episode is dubbed; when a mixed page is returned prefer مدبلج links. */
  const dubLinks = links.filter(l => l.dub);
  const pool = dubbed && dubLinks.length ? dubLinks : links;

  if (isMovie) {
    const mov = pool.find(l => /فيلم|movie/i.test(l.dec));
    return (mov || pool[0]).href;
  }

  const epMatch = pool.find(l => new RegExp(`(?:الحلقة|episode)[\\s\\-_]*0*${epNumber}(?:[^0-9]|$)`, 'i').test(l.dec));
  return epMatch ? epMatch.href : null;
}

async function resolveAnime4up(titles, epNumber = 1, { isMovie = false, dubbed = false } = {}) {
  const list = (Array.isArray(titles) ? titles : [titles]).filter(Boolean);
  if (!list.length) return [];

  const cacheKey = `${list[0]}|${epNumber}|${isMovie ? 'm' : 's'}|${dubbed ? 'dub' : 'sub'}`;
  if (resolveCache.has(cacheKey)) return resolveCache.get(cacheKey);

  try {
    const animePages = await searchAnimePages(list, isMovie, dubbed);
    for (const animeUrl of animePages) {
      let epUrl = null;
      try {
        epUrl = await findEpisodeUrl(animeUrl, epNumber, isMovie, dubbed);
      } catch {
        continue;
      }
      if (!epUrl) continue;

      let epHtml = '';
      try {
        epHtml = await fetchText(epUrl, { headers: { Referer: animeUrl } });
      } catch {
        continue;
      }

      const idMatch = epHtml.match(/const\s+episodeId\s*=\s*(\d+)/);
      if (!idMatch) continue;
      const episodeId = idMatch[1];

      const $ = load(epHtml);
      const servers = [];
      $('#episode-servers li[data-watch]').each((_, el) => {
        const id = $(el).attr('data-watch') || '';
        const name = $(el).find('.watch-server-name').text().trim() || $(el).text().trim();
        if (id && name) servers.push({ id, name });
      });

      // Prefer megamax, ok.ru, uqload, streamwish, doodstream
      const rank = name => {
        const n = name.toLowerCase();
        if (n === 'megamax') return 0;
        if (n.includes('ok.ru')) return 1;
        if (n.includes('uqload')) return 2;
        if (n.includes('wish')) return 3;
        if (n.includes('dood')) return 4;
        if (n.includes('megamax')) return 5;
        return 6;
      };
      servers.sort((a, b) => rank(a.name) - rank(b.name));

      const origin = new URL(epUrl).origin;
      const endpoint = `${epUrl.split('#')[0]}${epUrl.includes('?') ? '&' : '?'}a4sl_media=1`;

      const out = [];
      const seen = new Set();
      for (const srv of servers.slice(0, 6)) {
        try {
          const raw = await fetchText(endpoint, {
            method: 'POST',
            headers: {
              Accept: 'application/json',
              Referer: epUrl,
              Origin: origin
            },
            body: new URLSearchParams({ ep: episodeId, kind: 'watch', id: srv.id })
          });
          const data = JSON.parse(raw);
          const play = data && typeof data.play === 'string' ? data.play : '';
          if (!/^https?:\/\//i.test(play) || seen.has(play)) continue;
          seen.add(play);

          out.push({
            id: null,
            provider: 'anime4up',
            kind: 'iframe',
            server: dubbed ? `ar-dub-${out.length + 1}` : `ar-a4u-${out.length + 1}`,
            label: dubbed ? `دبلجة عربية (${srv.name})` : `سيرفر عربي (${srv.name})`,
            quality: 'HD',
            audio: dubbed ? 'ar-dub' : 'ar-sub',
            priority: (dubbed ? 10 : 8) - out.length,
            url: play,
            src: play
          });
          if (out.length >= 3) break;
        } catch {
          // skip failed server
        }
      }

      if (out.length) {
        resolveCache.set(cacheKey, out);
        return out;
      }
    }
    return [];
  } catch (err) {
    console.warn('[anime4up] resolve failed:', err && err.message ? err.message : err);
    return [];
  }
}

export { resolveAnime4up };
