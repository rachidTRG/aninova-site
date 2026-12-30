// Free movie resolver via Cinemeta IMDb lookup + VidLink / VidSrc movie embeds.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const imdbCache = new Map();

function norm(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

async function findImdbId(titles, year) {
  for (const raw of titles) {
    const q = String(raw || '').replace(/[:\-–—]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!q) continue;
    const key = `${q.toLowerCase()}|${year || ''}`;
    if (imdbCache.has(key)) {
      const cached = imdbCache.get(key);
      if (cached) return cached;
      continue;
    }
    try {
      const url = `https://v3-cinemeta.strem.io/catalog/movie/top/search=${encodeURIComponent(q)}.json`;
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const json = await res.json();
      const metas = Array.isArray(json && json.metas) ? json.metas : [];
      if (!metas.length) {
        imdbCache.set(key, '');
        continue;
      }
      const target = norm(q);
      let best = null;
      let bestScore = -1;
      for (const m of metas) {
        if (!m || !m.id || !/^tt\d+$/.test(String(m.id))) continue;
        const mn = norm(m.name);
        let sc = 0;
        if (mn === target) sc += 100;
        else if (mn.includes(target) || target.includes(mn)) sc += 50;
        if (year && String(m.releaseInfo || '').includes(String(year))) sc += 30;
        if (sc > bestScore) { bestScore = sc; best = m.id; }
      }
      const pick = best || (metas[0] && /^tt\d+$/.test(String(metas[0].id)) ? metas[0].id : '');
      imdbCache.set(key, pick || '');
      if (pick) return pick;
    } catch {
      // try next title
    }
  }
  return '';
}

async function resolveMovieSources(titles, year) {
  const list = (Array.isArray(titles) ? titles : [titles]).filter(Boolean);
  if (!list.length) return [];

  const imdbId = await findImdbId(list, year);
  if (!imdbId) return [];

  return [
    {
      id: null,
      provider: 'vidlink',
      kind: 'iframe',
      server: 'movie-1',
      label: 'سيرفر الأفلام 1 — يدعم العربية (VidLink)',
      quality: 'FHD',
      audio: 'ar-sub',
      priority: 6,
      url: `https://vidlink.pro/movie/${imdbId}?multiLang=1`,
      src: `https://vidlink.pro/movie/${imdbId}?multiLang=1`
    },
    {
      id: null,
      provider: 'vidsrc',
      kind: 'iframe',
      server: 'movie-2',
      label: 'سيرفر الأفلام 2 (VidSrc)',
      quality: 'HD',
      audio: 'sub',
      priority: 5,
      url: `https://vidsrc.to/embed/movie/${imdbId}?ds_lang=ar`,
      src: `https://vidsrc.to/embed/movie/${imdbId}?ds_lang=ar`
    }
  ];
}

export { resolveMovieSources };
