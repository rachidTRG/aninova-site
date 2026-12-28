/* ANINOVA — shared AniList GraphQL helpers (used by tools/fetch-anime-data.js and server/sync.js).
   Public API, no key needed. Paced to respect AniList's request limit. */

const API = 'https://graphql.anilist.co';
let lastRequestAt = 0;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const PLATFORM_PRIORITY = [
  'Crunchyroll', 'Netflix', 'Amazon Prime Video', 'Hulu', 'Disney Plus', 'HIDIVE', 'Bilibili TV',
  'Tubi TV', 'iQ', 'Crackle', 'Hoopla', 'Star+', 'Bilibili', 'WeTV', 'Niconico Video', 'Adult Swim'
];

/* Compact field set for bulk catalog + daily sync (no streamingEpisodes to keep requests light). */
const BULK_MEDIA_FIELDS = `
  id idMal popularity
  title { romaji english native }
  description(asHtml: false)
  coverImage { extraLarge large color }
  bannerImage
  episodes duration seasonYear averageScore
  genres format status
  nextAiringEpisode { episode airingAt }
  externalLinks { site url type }
`;

async function gql(query, variables = {}, opts = {}) {
  const minInterval = opts.minInterval == null ? 2200 : opts.minInterval;
  const retries = opts.retries == null ? 6 : opts.retries;
  let lastErr = '';
  for (let attempt = 1; attempt <= retries; attempt++) {
    const wait = lastRequestAt + minInterval - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequestAt = Date.now();

    let res, text, json;
    try {
      res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(opts.timeout || 35000)
      });
      text = await res.text();
      try { json = JSON.parse(text); } catch (e) { json = null; }
    } catch (err) {
      lastErr = 'network: ' + err.message;
      if (attempt < retries) await sleep(Math.min(15000, 2500 * attempt));
      continue;
    }

    if (res.status === 429) {
      const ra = Number(res.headers.get('retry-after') || 0);
      lastErr = 'HTTP 429 (rate limited)';
      if (attempt < retries) await sleep(Math.min(60000, ra > 0 ? ra * 1000 : 15000 * attempt));
      continue;
    }
    if (res.status >= 500) {
      lastErr = 'HTTP ' + res.status;
      if (attempt < retries) await sleep(3000 * attempt);
      continue;
    }
    if (res.status !== 200 || !json) {
      lastErr = 'HTTP ' + res.status + ' ' + String(text || '').slice(0, 180);
      if (res.status >= 400 && res.status < 500) break;
      continue;
    }
    if (Array.isArray(json.errors) && json.errors.length) {
      const msg = json.errors.map(e => e.message || String(e)).join('; ');
      lastErr = msg;
      if (/too many requests|rate.?limit/i.test(msg) && attempt < retries) {
        await sleep(15000 * Math.min(attempt, 4));
        continue;
      }
      throw new Error('AniList GraphQL error: ' + msg);
    }
    return json.data;
  }
  throw new Error('AniList request failed: ' + lastErr);
}

function cleanUrl(u) {
  const s = String(u == null ? '' : u).trim();
  if (!s) return '';
  return s.startsWith('http://') ? 'https://' + s.slice(7) : s;
}

function decodeEntities(s) {
  const map = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–',
    hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', middot: '·', bull: '•'
  };
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      if (Number.isFinite(n) && n > 0 && n <= 0x10ffff) {
        try { return String.fromCodePoint(n); } catch (e) { return m; }
      }
      return m;
    }
    const v = map[code.toLowerCase()];
    return v == null ? m : v;
  });
}

function cleanText(html, maxLen = 260) {
  let s = String(html == null ? '' : html);
  if (!s) return '';
  s = s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ');
  s = decodeEntities(s).replace(/\s+/g, ' ').trim();
  if (maxLen > 0 && s.length > maxLen) {
    let cut = s.slice(0, maxLen - 1);
    const sp = cut.lastIndexOf(' ');
    if (sp > maxLen * 0.65) cut = cut.slice(0, sp);
    s = cut.replace(/[,;:.\s]+$/, '') + '…';
  }
  return s;
}

function scoreOf(m) {
  const s = Number(m && m.averageScore);
  return s > 0 ? Math.round((s / 10) * 10) / 10 : null;
}

/* Official streaming platform links (not episode files): only externalLinks of type STREAMING. */
function streamPlatforms(m, max = 4) {
  const raw = [];
  for (const l of (m && Array.isArray(m.externalLinks) ? m.externalLinks : [])) {
    if (!l || l.type !== 'STREAMING' || !l.url) continue;
    const url = cleanUrl(l.url);
    if (!/^https?:\/\//i.test(url)) continue;
    const site = String(l.site || 'Official').trim();
    if (site === 'YouTube' && !/\/playlist/i.test(url)) continue;
    raw.push({ site, url });
  }
  raw.sort((a, b) => {
    const ia = PLATFORM_PRIORITY.indexOf(a.site);
    const ib = PLATFORM_PRIORITY.indexOf(b.site);
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.site.localeCompare(b.site);
  });
  const used = new Set();
  const out = [];
  for (const p of raw) {
    if (used.has(p.site)) continue;
    used.add(p.site);
    out.push(p);
    if (out.length >= max) break;
  }
  return out;
}

/* Episode counters derived from official metadata + next airing episode. */
function nextInfo(m) {
  const next = m && m.nextAiringEpisode && m.nextAiringEpisode.episode ? m.nextAiringEpisode : null;
  const episodes = Number(m && m.episodes) || 0;
  return {
    episodesTotal: Math.max(episodes, next ? Number(next.episode) - 1 : 0),
    nextEpisode: next ? Number(next.episode) : null,
    nextAiringAt: next && next.airingAt ? Number(next.airingAt) : null
  };
}

/* Compact catalog entry for a bulk/synced anime (client autoEntry builds a full card from it). */
function mediaEntry(m) {
  const n = nextInfo(m);
  const title = m.title || {};
  return {
    anilistId: Number(m.id),
    malId: m.idMal ? Number(m.idMal) : null,
    titleEn: String(title.english || title.romaji || title.native || ('Anime ' + m.id)).trim(),
    titleNative: String(title.native || '').trim(),
    description: cleanText(m.description, 260),
    genres: Array.isArray(m.genres) ? m.genres.slice(0, 5) : [],
    color: (m.coverImage && /^#[0-9a-f]{6}$/i.test(String(m.coverImage.color || ''))) ? m.coverImage.color : '',
    poster: cleanUrl((m.coverImage && (m.coverImage.extraLarge || m.coverImage.large)) || ''),
    banner: cleanUrl(m.bannerImage || ''),
    score: scoreOf(m),
    year: m.seasonYear || null,
    format: String(m.format || 'TV'),
    status: String(m.status || ''),
    episodesTotal: n.episodesTotal,
    nextEpisode: n.nextEpisode,
    nextAiringAt: n.nextAiringAt,
    duration: m.duration || null,
    anilistUrl: 'https://anilist.co/anime/' + m.id,
    platforms: streamPlatforms(m, 4)
  };
}

module.exports = {
  API, PLATFORM_PRIORITY, BULK_MEDIA_FIELDS, gql, cleanUrl, decodeEntities, cleanText,
  scoreOf, streamPlatforms, nextInfo, mediaEntry, sleep
};
