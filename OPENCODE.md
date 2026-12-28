# OPENCODE.md — ANINOVA free streaming backend

Save this file as OPENCODE.md in the repo root. Then run:
opencode "Read OPENCODE.md and execute tasks T1-T16 in order. Commit after each task. Do not skip verification."

---

## 0. GROUND RULES FOR THE AGENT

- Read this entire file before writing code. Then read the existing repo: routes, the anime detail page, the admin panel, and the catalog data source.
- Do NOT redesign anything. The site is Arabic, RTL, dark theme, client-side routed. Keep it that way. No CSS framework swaps, no build system changes.
- Never invent a selector, endpoint, or field. Every external URL in this file was verified live. If a selector returns 0 rows, dump the first 3000 chars of the fetched HTML to debug/ and stop that task. Do not guess a replacement.
- Verify with real output. Every task has acceptance criteria with a curl or a count. A task is done only when the command prints what the criteria says. Paste the output in your report.
- Commit after each task with a message referencing the task id. The pipeline is resumable and must stay that way.
- Stack: Node 20+, ESM, better-sqlite3, express, cheerio, hls.js, playwright. No ORMs, no TypeScript, no Docker for the app itself (Docker only for the fallback API in T12).
- Everything must degrade. If a provider is down, the episode page still renders with the other providers and a clear message. Never a blank player.
- Attribution on every detail page and every player: "المصادر من مواقع خارجية، الموقع لا يستضيف ملفات." plus a /dmca page.

## 1. CONTEXT

./ is an existing anime catalog SPA: ~2,064 titles, slugs like /anime/slayer, AniList ids already stored, an admin panel that writes episode links, and a homepage that already lists a weekly schedule. It currently has no working player. Episodes have no sources.

Hosting is a Cloudflare quick tunnel (trycloudflare.com), which changes subdomain on restart. Absolute URLs must therefore be relative everywhere; only the DB may hold absolute third-party URLs.

## 2. GOAL

Every episode of every title in the catalog plays, for free, without Netflix/Crunchyroll, with Arabic subtitles, in-browser, no account. Three independent source tiers, in priority order:

1. witanime — iframe streams, Arabic subs. Primary.
2. hianime — self-hosted scraper API, m3u8, JP audio + multi-subs. Coverage fallback.
3. mega / fshare4 — manual mirrors added from the panel. Last resort, permanent.

## 3. NON-GOALS

- No downloads section, no user accounts, no watch history, no comments.
- No self-hosting of video files (no R2, no HLS encoding) in this pass.
- No mobile app, no PWA, no push notifications.
- Do not touch the homepage schedule, the article section, or the newsletter form.

## 4. ARCHITECTURE

client  ->  /watch/:slug/:number
              |
           GET /api/watch/:slug/:number        (server, SQLite)
              |
     +--------+----------------------+
  mirrors   hianime (live fetch)   witanime (stored)
  iframe    -> /api/stream proxy     iframe
     +--------+----------------------+
              |
           player picks tier 1 -> 2 -> 3

/api/stream is a referer-injecting, playlist-rewriting proxy. It is the only thing that touches m3u8.

## 5. DATA MODEL

Create exactly this (SQLite, WAL). Extend, do not replace, existing tables.

```sql
CREATE TABLE IF NOT EXISTS sources (
  id         INTEGER PRIMARY KEY,
  episode_id INTEGER NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  provider   TEXT NOT NULL CHECK (provider IN ('witanime','hianime','mega','fshare4')),
  kind       TEXT NOT NULL CHECK (kind IN ('iframe','hls','embed')),
  server     TEXT,
  url        TEXT,
  file_id    TEXT, file_key TEXT,
  quality    TEXT, audio TEXT DEFAULT 'sub',
  priority   INTEGER DEFAULT 5,
  alive      INTEGER DEFAULT 1,
  checked_at TEXT,
  added_by   TEXT DEFAULT 'harvest'
);
CREATE INDEX IF NOT EXISTS idx_src_ep ON sources(episode_id, priority DESC);

ALTER TABLE anime  ADD COLUMN witanime_slug TEXT UNIQUE;
ALTER TABLE anime  ADD COLUMN poster TEXT;
ALTER TABLE anime  ADD COLUMN type TEXT;
ALTER TABLE episodes ADD COLUMN witanime_path TEXT;
```

Store hianime rows as kind='hls' with url='hianime:<episodeId>'. The real m3u8 is fetched at watch time because tokens expire in minutes. Never persist a resolved m3u8.

## 6. TASKS

### T1 — DB bootstrap
db/init.mjs: create data/aninova.db from db/schema.sql, idempotent, refuses to run twice without --force.
Accept: node db/init.mjs && sqlite3 data/aninova.db ".tables" lists anime episodes sources.

### T2 — Provider module
lib/providers.mjs: buildEmbed(source) for mega (https://mega.nz/embed/{id}#{key}) and fshare4 (https://www.4shared.com/web/embed/file/{id}); normalizeMega() and normalize4shared() URL parsers; PROVIDER_LABEL map (mega->Mega, fshare4->4shared, witanime->سيرفر, hianime->سيرفر سريع).
Accept: unit assertions in test/providers.mjs pass for 4 known-good and 3 malformed inputs.

### T3 — Stream proxy
server/proxy.mjs, mounted at /api/stream?u=&ref=. Must: forward Referer/Origin/User-Agent from ref, rewrite every URI line and every URI="..." attribute in #EXT-X-* tags to absolute-then-proxied, pass Content-Type through, Access-Control-Allow-Origin: *, Cache-Control: no-store, binary passthrough for .ts/.m4s. Reject non-http(s) u.
Accept: curl "localhost:8787/api/stream?u=<real m3u8>&ref=https://megacloud.blog/" output starts with #EXTM3U and every non-comment line contains /api/stream?u=.

### T4 — Watch API
GET /api/watch/:slug/:number -> { anime:{slug,title,poster}, episode:{number,title}, prev, next, sources:[...] }. Order: mirrors (priority 10) -> hianime live (5) -> witanime stored (5, srv1 first). Dedupe by (provider, server). 404 JSON on unknown episode.
Accept: on a seeded episode with one mirror and two stored sources, the array order is exactly mirror, srv1, srv2.

### T5 — Player component
public/js/player.js: renders video + iframe in one 16:9 stage, allowfullscreen, allow="autoplay; fullscreen; encrypted-media", referrerpolicy="origin". hls sources -> hls.js; native fallback when Hls.isSupported() is false. iframe/embed sources -> swap stage, hide video, set #fallback to the raw src. Mirror buttons labelled سيرفر 1..n, quality + audio badges. On fatal hls error, auto-advance to the next source.
Accept: with a 3-source episode, clicking each button switches the stage; killing source 1 by hand in the DB and reloading auto-selects source 2.

### T6 — Watch page + route
public/watch.html (RTL, Arabic) served for /watch/:slug/:number; prev/next buttons; "فتح في نافذة جديدة" fallback link; <link rel="canonical">; JSON-LD TVEpisode + BreadcrumbList.
Accept: page renders for a seeded episode; curl -s localhost:8787/watch/<slug>/1 | grep -c application/ld+json returns 2.

### T7 — Wire the catalog
Replace every dead episode link on /anime/:slug with /watch/:slug/:n. Add "شاهد الآن" -> episode 1.
Accept: the anime page for a seeded show has 0 href="#" episode links.

### T8 — Catalog harvest
scripts/harvest-catalog.mjs <pages>: paginate https://witanime.site/browse and /browse/page/N, parse a[href*="witanime.site/anime/"] that contain an img, take slug from href, title from img[alt], poster from img[src], type + score from card text. 700 ms delay.
Accept: node scripts/harvest-catalog.mjs 2 inserts >= 30 rows and prints a total count.

### T9 — Episode harvest
scripts/harvest-episodes.mjs <limit>: for each anime with witanime_slug and no episodes, fetch /anime/{slug}, parse a[href*="/watch/{slug}/"], dedupe numbers, insert, set ep_count to the real count. 600 ms delay, resumable.
Accept: run on 5 shows; ep_count equals the number of inserted episodes for each.

### T10 — Title matching
scripts/match-anime.mjs <limit>: for catalog rows lacking witanime_slug, score candidates from https://witanime.site/search?q=<title> by normalized token overlap + year proximity; accept >= 0.55, store slug + score, log rejects to debug/unmatched.jsonl.
Accept: slayer, titan, frieren all match; a nonsense title does not.

### T11 — witanime source harvest (Playwright)
scripts/harvest-sources.mjs <limit>: chromium, userAgent set, intercept responses whose URL contains /sources, goto the episode path, waitForSelector('[data-testid="player-start"]'), click it, wait 3.5 s, then for each button in [aria-labelledby="watch-server-label"] click, wait 2.5 s, read [data-player-frame] iframe[src], read the pressed quality button, insert as provider='witanime', kind='iframe', server='srvN'. 1.2 s between episodes, resumable, skip episodes that already have kind='iframe'.
Accept: run on 3 episodes; >= 2 rows per episode; every stored url starts with http.

### T12 — hianime fallback
docker-compose.yml running ghcr.io/ghoshritesh12/aniwatch bound to 127.0.0.1:4000, plus lib/hianime.mjs (search, episodes, sources) and scripts/harvest-hianime.mjs inserting kind='hls' rows with url='hianime:<id>'. Rate limit 1 req/s.
Accept: curl localhost:4000/api/v2/hianime/home returns JSON; a seeded episode returns an hls source from /api/watch.

### T13 — Panel mirror field
Add "روابط بديلة" per episode in the admin panel: paste a Mega or 4shared URL, normalize via lib/providers.mjs, reject unrecognized hosts with an inline Arabic error, insert with priority=10.
Accept: pasting a valid Mega link produces a mirror that renders first in the player; a random URL is rejected.

### T14 — Dead-source sweep
scripts/check-sources.mjs: HEAD/GET each iframe/embed source, mark alive=0 on non-2xx or a body containing 404/removed, set checked_at. Cron-ready, 1 req/s. Also scripts/report-gaps.mjs listing episodes with zero live sources as CSV.
Accept: gaps CSV is produced; a source pointed at a 404 URL flips to alive=0 and disappears from /api/watch.

### T15 — Legal + meta
/dmca, /terms, /privacy pages with the Arabic disclaimer, footer link, per-episode <meta name="description"> and og:type=video.episode.
Accept: all three pages return 200 and are linked from the footer.

### T16 — Smoke suite
test/smoke.mjs: hits /, an anime page, a watch page, /api/watch for a known episode, and /api/stream with a fixture m3u8; asserts 200 + expected shapes. Wire as npm run smoke.
Accept: npm run smoke exits 0.

## 7. DEFINITION OF DONE

- npm run smoke green.
- 20 randomly sampled catalog titles each play episode 1 from at least one tier.
- Zero uncaught errors in the server log during a 50-episode harvest batch.
- Player works at 360 px width, RTL intact, prev/next correct, no horizontal scroll.
- README section documenting the three harvest commands and the weekly refresh order.

## 8. KNOWN FAILURE MODES — HANDLE, DO NOT PANIC

- /sources returns 404 -> you are fetching with plain HTTP. Use the Playwright interception.
- Play button never appears -> host blocked the datacenter IP. Retry once, then mark the episode alive=0 and move on.
- m3u8 returns 403 -> Referer missing. Confirm the proxy forwards ref.
- hls.js fatal NETWORK_ERROR -> auto-advance to the next source, do not retry the same URL.
- Mega iframe blank on iOS -> expected. The fallback link must stay visible.
- Catalog page returns 0 cards -> site changed markup. Dump HTML to debug/, stop T8, report.

## 9. REPORT FORMAT

Per task: "T# — done" or "T# — blocked", the acceptance command, its real output, and files touched. End with a summary table of tasks and a list of anything you had to deviate on, with the reason.
