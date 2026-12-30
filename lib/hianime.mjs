// T12 — hianime fallback client (talks to the self-hosted aniwatch API, see docker-compose.hianime.yml).
// Rate limit: 1 request / second (global queue). Every call returns plain JS data or throws.
//   HIANIME_API_URL default http://127.0.0.1:4000
import { sleep } from './http.mjs';

export const HIANIME_API_URL = String(process.env.HIANIME_API_URL || 'http://127.0.0.1:4000').replace(/\/+$/, '');
const MIN_INTERVAL_MS = 1000;
let lastRequestAt = 0;
let queue = Promise.resolve();

async function waitSlot() {
  const now = Date.now();
  const wait = Math.max(0, lastRequestAt + MIN_INTERVAL_MS - now);
  if (wait > 0) await sleep(wait);
  lastRequestAt = Date.now();
}

async function getJson(path, { timeout = 15000 } = {}) {
  const run = async () => {
    await waitSlot();
    let res;
    try {
      res = await fetch(HIANIME_API_URL + path, {
        headers: { accept: 'application/json', 'user-agent': 'ANINOVA/2.0 (+hianime)' },
        signal: AbortSignal.timeout(timeout)
      });
    } catch (err) {
      throw new Error(`hianime API unreachable at ${HIANIME_API_URL}: ${err && err.message ? err.message : err}`);
    }
    if (res.status === 429) {
      await sleep(1500);
      res = await fetch(HIANIME_API_URL + path, {
        headers: { accept: 'application/json', 'user-agent': 'ANINOVA/2.0 (+hianime)' },
        signal: AbortSignal.timeout(timeout)
      });
    }
    if (!res.ok) throw new Error(`hianime API ${path} -> HTTP ${res.status}`);
    const json = await res.json();
    return json && typeof json === 'object' && 'data' in json ? json.data : json;
  };
  const next = queue.then(run, run);
  queue = next.catch(() => {});
  return next;
}

const text = (v, max = 300) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);

/** GET /api/v2/hianime/home */
export async function home() {
  return await getJson('/api/v2/hianime/home');
}

/** GET /api/v2/hianime/search?q=... -> [{ id, name, poster, year, type }] */
export async function search(query, { page = 1 } = {}) {
  const data = await getJson(`/api/v2/hianime/search?q=${encodeURIComponent(String(query || ''))}&page=${Number(page) || 1}`);
  const list = Array.isArray(data) ? data : (data && (data.animes || data.results)) || [];
  return list.map(a => ({
    id: text(a && (a.id || a.animeId), 80),
    name: text(a && (a.name || a.title || a.jname), 200),
    poster: text(a && (a.poster || a.image), 500),
    year: a && (a.year || a.releaseDate) ? String(a.year || a.releaseDate).slice(0, 10) : '',
    type: text(a && a.type, 40)
  })).filter(a => a.id);
}

/** GET /api/v2/hianime/anime/:id/episodes -> [{ number, episodeId, title }] */
export async function episodes(animeId) {
  const data = await getJson(`/api/v2/hianime/anime/${encodeURIComponent(String(animeId))}/episodes`);
  const list = Array.isArray(data) ? data : (data && data.episodes) || [];
  return list.map(e => ({
    number: Number(e && (e.number ?? e.episodeNumber)),
    episodeId: text(e && (e.episodeId || e.id), 120),
    title: text(e && (e.title || e.name), 200)
  })).filter(e => Number.isFinite(e.number) && e.episodeId);
}

/** GET /api/v2/hianime/episode/sources?animeEpisodeId=... -> [{ url, quality, audio, referer }] */
export async function sources(episodeId, { server = 'hd-1', category = 'sub' } = {}) {
  const data = await getJson(`/api/v2/hianime/episode/sources?animeEpisodeId=${encodeURIComponent(String(episodeId))}&server=${encodeURIComponent(server)}&category=${encodeURIComponent(category)}`);
  const list = Array.isArray(data) ? data : (data && data.sources) || [];
  const referer = text(data && data.referer, 500) || 'https://hianime.to/';
  return list.map(s => ({
    url: text(s && (s.url || s.file), 2000),
    quality: s && s.quality ? text(s.quality, 30) : null,
    audio: s && /dub/i.test(String(s.audio || s.type || '')) ? 'dub' : (category === 'dub' ? 'dub' : 'sub'),
    referer
  })).filter(s => /^https?:\/\//i.test(s.url));
}

export default { HIANIME_API_URL, home, search, episodes, sources };
