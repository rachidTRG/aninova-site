/* ANINOVA — builds data.js from the public AniList GraphQL API (no API key needed).
 *
 * Usage:
 *   node tools/fetch-anime-data.js                # 21 curated + top 2000 popular anime (default)
 *   set TOP_COUNT=500 && node tools/fetch-anime-data.js
 *
 * - The 21 curated anime (ids used by app.js: slayer, frieren, ...) keep their full data
 *   including official streaming episode lists, trailers and platform pages.
 * - Every other anime gets an automatic id  a<AniListId>  with real cover/banner art,
 *   synopsis, genres, episode count, official platform links and next airing info.
 * - `node tools/sync-daily.js` (or the server's built-in daily scheduler) adds the
 *   week's airing schedule and new trending/airing anime on top of this file.
 */
const fs = require('node:fs');
const path = require('node:path');

const { gql, BULK_MEDIA_FIELDS, cleanUrl, cleanText, scoreOf, streamPlatforms, nextInfo, mediaEntry } = require('../server/anilist');

const ROOT = path.resolve(__dirname, '..');
const DEST = process.env.CATALOG_FILE ? path.resolve(process.env.CATALOG_FILE) : path.join(ROOT, 'data.js');
const TOP_COUNT = Math.max(0, Math.min(5000, Number(process.env.TOP_COUNT || 2000)));
const BULK_PAGES_MAX = 120;

/* Curated ids in app.js -> AniList id (fixed so titles never drift between runs). */
const FEATURED = {
  slayer: 101922, titan: 16498, frieren: 154587, onepiece: 21, jjk: 113415, naruto: 1735,
  spy: 140960, fmab: 5114, deathnote: 1535, bleach: 269, hxh: 11061, rezero: 21355,
  codegeass: 1575, conan: 235, kaiju: 153288, violet: 21827, dandadan: 171018,
  sololeveling: 151807, blackclover: 97940, blackclover2: 195604, blackclovermovie: 131680
};

const FEATURED_FIELDS = `
  id idMal
  title { romaji english native }
  description(asHtml: false)
  coverImage { extraLarge large color }
  bannerImage
  episodes duration seasonYear averageScore popularity genres format status
  streamingEpisodes { title thumbnail url site }
  externalLinks { site url type language }
  trailer { id site }
  siteUrl
  nextAiringEpisode { episode airingAt }
`;

function parseStreamEps(list) {
  const out = [];
  const seen = new Set();
  let specialIdx = 0;
  for (const se of (Array.isArray(list) ? list : [])) {
    if (!se || !se.url) continue;
    const title = String(se.title || '');
    let n = 0;
    let sub = title;
    const m = /^(?:Episode|Ep\.?)\s*(\d+)\s*(?:-\s*(.*))?$/i.exec(title);
    if (m) {
      n = Number(m[1]);
      sub = m[2] ? m[2].trim() : '';
      if (/^Episode\s+\d/i.test(sub)) sub = '';
    } else {
      specialIdx++;
      if (!sub) sub = `Special ${specialIdx}`;
    }
    const key = n > 0 ? String(n) : `s${specialIdx}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      n,
      title: sub,
      thumb: cleanUrl(se.thumbnail),
      url: cleanUrl(se.url),
      site: String(se.site || '')
    });
  }
  out.sort((a, b) => a.n - b.n || a.title.localeCompare(b.title));
  return out;
}

function featuredEntry(m) {
  const streamEps = parseStreamEps(m.streamingEpisodes);
  const maxN = streamEps.reduce((mx, e) => Math.max(mx, e.n || 0), 0);
  const countN = streamEps.filter(e => e.n > 0).length;
  const ni = nextInfo(m);
  const episodesTotal = Math.max(Number(m.episodes) || 0, ni.episodesTotal, maxN, countN);
  const trailer = m.trailer && m.trailer.site === 'youtube' && m.trailer.id
    ? { site: 'youtube', id: String(m.trailer.id).trim() }
    : null;
  return {
    anilistId: Number(m.id),
    malId: m.idMal ? Number(m.idMal) : null,
    titleEn: String(m.title.english || m.title.romaji || m.title.native || '').trim(),
    titleNative: String(m.title.native || '').trim(),
    description: cleanText(m.description, 420),
    genres: Array.isArray(m.genres) ? m.genres.map(String) : [],
    color: (m.coverImage && m.coverImage.color) || '',
    poster: cleanUrl((m.coverImage && (m.coverImage.extraLarge || m.coverImage.large)) || ''),
    banner: cleanUrl(m.bannerImage || ''),
    score: scoreOf(m),
    year: m.seasonYear || null,
    format: String(m.format || 'TV'),
    status: String(m.status || ''),
    episodesTotal,
    nextEpisode: ni.nextEpisode,
    nextAiringAt: ni.nextAiringAt,
    duration: m.duration || null,
    trailer,
    anilistUrl: 'https://anilist.co/anime/' + m.id,
    platforms: streamPlatforms(m, 8),
    streamEps
  };
}

async function fetchFeatured() {
  const entries = Object.entries(FEATURED);
  const data = {};
  for (let b = 0; b < entries.length; b += 6) {
    const batch = entries.slice(b, b + 6);
    const parts = batch.map(([, aid], i) => `m${i}: Media(id: ${Number(aid)}, type: ANIME) { ${FEATURED_FIELDS} }`);
    const res = await gql('{ ' + parts.join(' ') + ' }', {}, { minInterval: 2200 });
    batch.forEach(([cid], i) => { data[cid] = res['m' + i]; });
    console.log(`[featured] fetched ${Math.min(b + 6, entries.length)} / ${entries.length}`);
  }
  const anime = {};
  for (const [cid] of entries) {
    const m = data[cid];
    if (!m) { console.warn('[featured] missing', cid); continue; }
    anime[cid] = featuredEntry(m);
    console.log(`[featured] ${cid.padEnd(16)} episodes=${anime[cid].episodesTotal} official=${anime[cid].streamEps.length} platforms=${anime[cid].platforms.length}`);
  }
  return anime;
}

async function fetchBulk(featuredAnimeIds) {
  const bulk = {};
  const skip = new Set(Object.values(featuredAnimeIds).map(Number));
  let added = 0;
  let page = 1;
  let totalPages = 1;
  const query = `query ($page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage currentPage lastPage }
      media(type: ANIME, isAdult: false, sort: POPULARITY_DESC) { ${BULK_MEDIA_FIELDS} }
    }
  }`;
  while (added < TOP_COUNT && page <= BULK_PAGES_MAX) {
    const data = await gql(query, { page, perPage: 50 }, { minInterval: 2200 });
    const p = data.Page || {};
    const media = Array.isArray(p.media) ? p.media : [];
    if (!media.length) break;
    totalPages = p.pageInfo && p.pageInfo.lastPage ? p.pageInfo.lastPage : page;
    for (const m of media) {
      if (!m || !m.id || skip.has(Number(m.id))) continue;
      const id = 'a' + Number(m.id);
      if (bulk[id]) continue;
      bulk[id] = mediaEntry(m);
      added++;
      if (added >= TOP_COUNT) break;
    }
    if (page % 5 === 0 || added >= TOP_COUNT) console.log(`[bulk] page ${page}/${totalPages} · added ${added}/${TOP_COUNT}`);
    if (!p.pageInfo || !p.pageInfo.hasNextPage) break;
    page++;
  }
  return bulk;
}

(async () => {
  const started = Date.now();
  console.log(`[catalog] fetching 21 curated anime + up to ${TOP_COUNT} popular anime from AniList…`);
  const anime = await fetchFeatured();
  const bulk = await fetchBulk(FEATURED);
  Object.assign(anime, bulk);

  const out = {
    schema: 2,
    updated: new Date().toISOString().slice(0, 10),
    syncedAt: null,
    source: 'https://graphql.anilist.co',
    anime,
    schedule: []
  };
  const json = JSON.stringify(out);
  const header = `/* ANINOVA catalog data — generated ${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC from the AniList GraphQL API.
   ${Object.keys(anime).length} anime (21 curated + ${Object.keys(bulk).length} automatic a<AniListId> entries):
   real poster/banner art, synopsis, genres, episode counts, official platform links and airing info.
   Rebuild base catalog : node tools/fetch-anime-data.js   (TOP_COUNT env changes the bulk size)
   Daily update         : node tools/sync-daily.js  (also runs automatically inside the server)
   Do not edit by hand unless you know what you are doing. */
`;
  const tmp = DEST + '.tmp';
  fs.writeFileSync(tmp, header + 'window.ANINOVA_DATA = ' + json + ';\n', 'utf8');
  fs.renameSync(tmp, DEST);
  const kb = (fs.statSync(DEST).size / 1024).toFixed(0);
  console.log(`[catalog] wrote ${DEST} · ${Object.keys(anime).length} anime (${Object.keys(bulk).length} bulk) · ${kb} KB · ${((Date.now() - started) / 1000).toFixed(0)}s`);
})().catch(err => {
  console.error('[catalog] failed:', err.message);
  process.exit(1);
});
