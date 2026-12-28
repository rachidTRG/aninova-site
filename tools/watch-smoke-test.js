/* ANINOVA — headless Chrome (CDP) smoke test for the new /watch episode pages
   and a home-page regression check. No dependencies: Node >= 22 (global WebSocket). */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
];
const CHROME = CHROME_CANDIDATES.find(p => fs.existsSync(p)) || 'chrome';
const PORT = 9333;
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const PROFILE = path.join(os.tmpdir(), 'aninova-watch-cdp-profile');

/* ADMIN_TOKEN comes from the environment or .env (never hard-code it). */
function readAdminToken() {
  if (process.env.ADMIN_TOKEN) return process.env.ADMIN_TOKEN.trim();
  try {
    const env = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8');
    const m = /^ADMIN_TOKEN=(.+)$/m.exec(env);
    return m ? m[1].trim() : '';
  } catch (e) { return ''; }
}

let passed = 0;
let failed = 0;
const problems = [];
function ok(name, cond, extra = '') {
  /* evaluate() results are {ok, value} objects — unwrap them here. */
  const value = (cond && typeof cond === 'object' && 'value' in cond) ? !!cond.value : !!cond;
  if (value) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; problems.push(`${name}${extra ? ` — ${extra}` : ''}`); console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ''}`); }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitForHttp(url, timeoutMs = 15000, opts = {}) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const res = await fetch(url, opts);
      if (res.ok) return res;
    } catch (e) {}
    await sleep(300);
  }
  throw new Error(`timeout waiting for ${url}`);
}

async function main() {
  /* Self-provisioning demo mirror so the suite runs against a clean database. */
  const ADMIN_TOKEN = readAdminToken();
  if (!ADMIN_TOKEN) { console.log('ADMIN_TOKEN missing in .env — cannot create the demo mirror.'); process.exitCode = 1; return; }
  let createdId = null;
  try {
    const res = await fetch(`${BASE}/api/admin/sources`, {
      method: 'POST',
      headers: { 'x-admin-token': ADMIN_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ anime: 'slayer', ep: '1', server: 'hlsdemo', url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8' })
    });
    const data = await res.json();
    createdId = data.source && data.source.id;
    console.log(`demo mirror id=${createdId} (${res.status})`);
  } catch (e) { console.log('could not create demo mirror:', e.message); }

  fs.rmSync(PROFILE, { recursive: true, force: true });
  const chrome = spawn(CHROME, [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu',
    '--disable-popup-blocking', '--window-size=1300,950',
    'about:blank'
  ], { stdio: 'ignore', windowsHide: true });

  try {
    await waitForHttp(`http://127.0.0.1:${PORT}/json/version`);
    const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    const page = targets.find(t => t.type === 'page');
    if (!page) throw new Error('no page target');

    const ws = new WebSocket(page.webSocketDebuggerUrl);
    let seq = 0;
    const waiters = new Map();
    const consoleErrors = [];
    ws.onmessage = ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && waiters.has(msg.id)) { waiters.get(msg.id)(msg); waiters.delete(msg.id); }
      else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        const text = (msg.params.args || []).map(a => a.value != null ? String(a.value) : (a.description || '')).join(' ');
        if (text) consoleErrors.push(text.slice(0, 200));
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails || {};
        consoleErrors.push(`exception: ${(d.exception && (d.exception.description || d.exception.value)) || d.text}`);
      }
    };
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    function send(method, params = {}) {
      const id = ++seq;
      ws.send(JSON.stringify({ id, method, params }));
      return new Promise(resolve => waiters.set(id, resolve));
    }
    async function evaluate(expression) {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.result && r.result.exceptionDetails) return { ok: false, value: null, error: r.result.exceptionDetails.text };
      const v = r.result && r.result.result ? r.result.result.value : undefined;
      return { ok: true, value: v };
    }
    async function poll(expression, timeoutMs = 15000, interval = 350) {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        const r = await evaluate(expression);
        if (r.ok && r.value) return r.value;
        await sleep(interval);
      }
      return null;
    }
    async function goto(url) {
      consoleErrors.length = 0;
      await send('Page.navigate', { url });
      await poll('document.readyState === "complete"', 20000, 200);
      await sleep(700);
    }

    await send('Page.enable');
    await send('Runtime.enable');

    /* ================= 1) episode page ================= */
    console.log('\n[1] /watch/slayer/1');
    await goto(`${BASE}/watch/slayer/1`);

    ok('payload injected', await poll('!!(window.__ANINOVA_WATCH__ && window.__ANINOVA_WATCH__.anime)', 12000) === true);
    ok('server tabs rendered', await poll('document.querySelectorAll(".srv-btn").length >= 1') >= 1);
    ok('title updated', /مشاهدة الحلقة 1 من Demon Slayer/.test(await evaluate('document.title').then(r => r.value || '')));
    ok('breadcrumb has anime + episode', await evaluate('!!document.querySelector(\'#crumb-anime a[href^="/anime/"]\') && /الحلقة 1/.test(document.querySelector("#crumb-anime").textContent)'));
    ok('next-episode link present', await evaluate('!!document.querySelector(\'#watch-nav a[href$="/2"]\')'));
    ok('official platform links in sidebar', await evaluate('document.querySelectorAll("#side-links a").length >= 1'));
    ok('anime page link set', await evaluate('(document.querySelector("#open-anime").getAttribute("href")||"").startsWith("/anime/")'));

    /* player: active mirror is the HLS admin source -> <video> + hls.js */
    ok('video element mounted', await poll('!!document.querySelector("#stage video")', 8000) === true);
    ok('hls.js attached (levels loaded or video playing)', await poll(`(() => { const v = document.querySelector("#stage video"); if (!v) return false; if (v.readyState >= 2) return true; return false; })()`, 25000, 500) === true, 'video never buffered');
    const videoInfo = await evaluate(`(() => { const v = document.querySelector("#stage video"); return v ? { rs: v.readyState, err: v.error ? v.error.code : 0, w: v.videoWidth } : null; })()`);
    console.log(`        video: ${JSON.stringify(videoInfo.value)}`);
    ok('video has dimensions / no fatal error', !videoInfo.value || (videoInfo.value.err === 0 && videoInfo.value.w > 0));

    /* switching to the official mirror renders the link state */
    await evaluate(`document.querySelectorAll(".srv-btn")[1].click()`);
    await sleep(500);
    ok('official tab shows external-link state', await evaluate('!!document.querySelector("#stage a[target=_blank]")'));
    await evaluate(`document.querySelectorAll(".srv-btn")[0].click()`);
    await sleep(500);
    ok('switching back re-mounts the video', await evaluate('!!document.querySelector("#stage video")'));

    /* comments */
    ok('comments loaded', await poll('!!document.querySelector("#comments-list .comments-state, #comments-list .comment")', 10000) === true);
    const composerText = await evaluate('(document.querySelector("#comment-composer")||{}).textContent || ""');
    ok('guest composer asks to sign in', /سجّل الدخول/.test(composerText.value || ''), composerText.value);

    /* ads: player slot is idle (no banner configured), consent banner appears */
    ok('unconfigured player slot hidden (.ad-idle)', await evaluate('document.querySelector("[data-ad-slot=player]").classList.contains("ad-idle")'));
    ok('consent banner visible', await evaluate('!document.querySelector("#cookie-banner").hidden'));
    await evaluate('document.querySelector("#cookie-accept").click()');
    ok('global ad scripts injected after consent', await poll('document.querySelectorAll("#aninova-global-ads script").length === 2', 6000) === true);
    ok('consent stored', await evaluate('localStorage.getItem("aninova_ads_consent") === "granted"'));
    ok('player slot still hidden (no real banner)', await evaluate('document.querySelector("[data-ad-slot=player]").classList.contains("ad-idle")'));

    ok('no console errors on watch page', consoleErrors.length === 0, consoleErrors.join(' | ').slice(0, 300));

    /* ================= 2) SSR meta + api ================= */
    console.log('\n[2] SSR meta / API');
    const html = await (await fetch(`${BASE}/watch/slayer/1`)).text();
    ok('SSR canonical present', /<link rel="canonical" href="https?:\/\/[^"]*\/watch\/slayer\/1"/.test(html));
    ok('SSR JSON-LD TVEpisode', /"@type":"TVEpisode"/.test(html));
    ok('SSR JSON-LD BreadcrumbList', /"BreadcrumbList"/.test(html));
    ok('SSR noscript episode links', /<noscript>[\s\S]*الحلقة 1|<noscript>[\s\S]*سيرفرات/.test(html));
    const apiRes = await fetch(`${BASE}/api/watch/slayer/1`);
    const apiJson = await apiRes.json();
    ok('api/watch returns sources', apiRes.ok && Array.isArray(apiJson.sources) && apiJson.sources.length >= 1);
    ok('admin mirror is playable HLS', !!(apiJson.sources || []).some(s => s.kind === 'hls' && s.origin === 'admin'));
    ok('api/watch nav.next = episode 2', !!(apiJson.nav && apiJson.nav.next && apiJson.nav.next.key === '2'));
    const sitemap = await (await fetch(`${BASE}/sitemap.xml`)).text();
    ok('sitemap lists watch URLs', /\/watch\/slayer\/1/.test(sitemap));
    const badRes = await fetch(`${BASE}/api/watch/nope/1`);
    ok('api/watch 404 for unknown anime', badRes.status === 404);
    const streamRes = await fetch(`${BASE}/api/stream`);
    ok('stream relay rejects missing url', streamRes.status === 400);

    /* ================= 3) home page regression ================= */
    console.log('\n[3] home page regression');
    await goto(`${BASE}/`);
    ok('home boots (grid rendered)', await poll('document.querySelectorAll(".anime-card").length > 10', 20000) === true);
    ok('no ad placeholder boxes', await evaluate('document.querySelectorAll(".ad-placeholder").length === 0'));
    ok('top strip hidden (no real top banner)', await evaluate('getComputedStyle(document.querySelector(".ad-top")).display === "none"'));
    ok('idle slots hidden', await evaluate('Array.from(document.querySelectorAll("[data-ad-slot]")).every(el => el.classList.contains("ad-idle"))'));
    ok('consent already granted -> global ads reload', await poll('document.querySelectorAll("#aninova-global-ads script").length === 2', 6000) === true);
    ok('no console errors on home', consoleErrors.length === 0, consoleErrors.join(' | ').slice(0, 300));

    /* deep link: /?auth=login opens the auth modal */
    await goto(`${BASE}/?auth=login`);
    ok('?auth=login opens sign-in modal', await poll('!document.querySelector("#auth-modal").hidden', 8000) === true);
    await evaluate('document.querySelector("[data-close-auth]").click()');

    /* episode modal still plays and now links to the dedicated watch page */
    console.log('\n[3b] episode modal');
    await poll('document.querySelectorAll(".latest-card").length > 3', 20000);
    await evaluate('document.querySelector(".latest-card").click()');
    ok('modal opens', await poll('!document.querySelector("#modal").hidden', 8000) === true);
    ok('modal offers a watch-page link', await poll('!!document.querySelector("#player-watch-page") && (document.querySelector("#player-watch-page").getAttribute("href")||"").startsWith("/watch/")', 8000) === true);
    ok('modal server row rendered', await evaluate('!!document.querySelector("#server-list") && document.querySelector("#server-list").children.length >= 1'));
    await evaluate('document.querySelector("[data-close-modal]") && document.querySelector("[data-close-modal]").click()');

    /* ================= 4) 404 page ================= */
    console.log('\n[4] unknown watch url');
    await goto(`${BASE}/watch/does-not-exist/1`);
    ok('missing episode shows friendly 404 block', await poll('!document.querySelector("#watch-missing").hidden', 10000) === true);

    ws.close();
  } finally {
    try { chrome.kill(); } catch (e) {}
    /* remove the demo mirror so the database stays owner-managed */
    try {
      if (createdId) {
        await fetch(`${BASE}/api/admin/sources/${createdId}`, { method: 'DELETE', headers: { 'x-admin-token': ADMIN_TOKEN } });
        console.log(`\nremoved demo mirror #${createdId}`);
      }
    } catch (e) { console.log('cleanup failed:', e.message); }
  }

  console.log(`\n==== ${passed} passed, ${failed} failed ====`);
  if (failed) { console.log(problems.map(p => ` - ${p}`).join('\n')); process.exitCode = 1; }
}

main().catch(err => { console.error('FATAL', err); process.exitCode = 1; });
