/* ANINOVA — standalone episode player for /watch/:slug/:ep
   Renders the SSR payload (window.__ANINOVA_WATCH__), plays HLS / direct video /
   provider iframes, renders mirrors, prev-next navigation, comments and ad slots. */
(() => {
  'use strict';

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const stage = $('#stage');
  const serversEl = $('#watch-servers');
  const navEl = $('#watch-nav');
  const titleEl = $('#watch-title');
  const subEl = $('#watch-sub');

  let payload = window.__ANINOVA_WATCH__ || null;
  let activeIdx = -1;
  let authUser = null;
  let authChecked = false;
  let commentsSeq = 0;

  const KIND_TAG = { hls: 'HLS', video: 'مباشر', embed: 'سيرفر', link: 'رابط' };

  /* ------------------------- helpers ------------------------- */
  function toast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2400);
  }

  async function api(path, opts = {}) {
    let res;
    try {
      res = await fetch(path, {
        credentials: 'same-origin',
        ...opts,
        headers: { ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) }
      });
    } catch (e) {
      const err = new Error('تعذّر الاتصال بالخادم.');
      err.code = 'network';
      throw err;
    }
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) {
      const err = new Error((data && data.error) || 'حدث خطأ غير متوقع.');
      err.code = data && data.code;
      err.status = res.status;
      throw err;
    }
    return data || {};
  }

  const initials = name => {
    const s = String(name || '').trim().replace(/^@/, '');
    return s ? Array.from(s)[0].toUpperCase() : '؟';
  };

  function state(html) {
    stage.innerHTML = `<div class="watch-state">${html}</div>`;
  }

  function epLabel(key) {
    const m = /^s(\d+)$/i.exec(key);
    return m ? `حلقة خاصة ${m[1]}` : `الحلقة ${key}`;
  }

  /* ------------------------- payload ------------------------- */
  async function ensurePayload() {
    if (payload && payload.anime) return payload;
    const parts = location.pathname.split('/').filter(Boolean); // ['watch', slug, ep]
    if (parts[0] !== 'watch' || !parts[1] || !parts[2]) return null;
    try {
      const data = await api(`/api/watch/${encodeURIComponent(parts[1])}/${encodeURIComponent(parts[2])}`);
      payload = data;
      window.__ANINOVA_WATCH__ = data;
      return payload;
    } catch (e) {
      return null;
    }
  }

  /* ------------------------- player ------------------------- */
  function relayUrl(src) {
    return `/api/stream?u=${encodeURIComponent(src)}&ref=${encodeURIComponent(src && /^https:/i.test(src) ? new URL(src).origin : location.origin)}`;
  }

  function attachHls(video, src, allowRelay = true) {
    if (window.Hls && window.Hls.isSupported()) {
      const hls = new window.Hls({ enableWorker: true, lowLatencyMode: false });
      video._hls = hls;
      hls.on(window.Hls.Events.ERROR, (_e, data) => {
        if (!data || !data.fatal) return;
        hls.destroy();
        video._hls = null;
        if (allowRelay && !video._relayed) {
          video._relayed = true;
          attachHls(video, relayUrl(src), false);
          return;
        }
        state('<strong>تعذّر تشغيل هذا السيرفر</strong><span>جرّب سيرفرًا آخر من القائمة، أو حدّث الصفحة.</span>');
      });
      hls.loadSource(src);
      hls.attachMedia(video);
      return;
    }
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = src;
      video.addEventListener('error', () => {
        if (!video._relayed && allowRelay) { video._relayed = true; attachHls(video, relayUrl(src), false); }
      }, { once: true });
      return;
    }
    state('<strong>متصفحك لا يدعم تشغيل HLS</strong><span>جرّب سيرفرًا آخر أو حدّث المتصفح.</span>');
  }

  function playSource(idx) {
    const src = payload && payload.sources[idx];
    if (!src) return;
    activeIdx = idx;
    $$('.srv-btn', serversEl).forEach((b, i) => {
      b.classList.toggle('is-active', i === idx);
      b.setAttribute('aria-selected', i === idx ? 'true' : 'false');
    });

    if (src.kind === 'video' || src.kind === 'hls') {
      stage.innerHTML = '';
      const video = document.createElement('video');
      video.controls = true;
      video.autoplay = true;
      video.playsInline = true;
      video.preload = 'metadata';
      video.setAttribute('controlsList', 'nodownload');
      video.poster = payload.episode.thumb || payload.anime.banner || '';
      stage.appendChild(video);
      if (src.kind === 'hls') attachHls(video, src.url);
      else {
        video.src = src.url;
        video.addEventListener('error', () => {
          state(`<strong>تعذّر تحميل الفيديو من ${esc(src.label)}</strong><span>جرّب سيرفرًا آخر من القائمة.</span>`);
        }, { once: true });
      }
      video.play().catch(() => { /* autoplay blocked — controls remain */ });
      return;
    }

    if (src.kind === 'embed') {
      stage.innerHTML = '';
      const frame = document.createElement('iframe');
      frame.src = src.embedUrl || src.url;
      frame.title = `${payload.episode.label} — ${src.label}`;
      frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
      frame.setAttribute('allowfullscreen', '');
      frame.referrerPolicy = 'no-referrer';
      stage.appendChild(frame);
      return;
    }

    /* kind === 'link': nothing can be embedded — open it directly. */
    state(`<strong>${esc(src.label)}</strong>
      <span>هذا السيرفر يُفتح خارج المشغّل. استخدم الزر للانتقال إلى الرابط.</span>
      <a class="btn btn-primary" href="${esc(src.url)}" target="_blank" rel="nofollow noopener">فتح ${esc(src.label)} في تبويب جديد</a>`);
  }

  function renderServers() {
    const sources = payload.sources || [];
    if (!sources.length) {
      serversEl.innerHTML = '';
      state(`<strong>لا يوجد سيرفر لهذه الحلقة بعد</strong>
        <span>لم يُضف رابط مشاهدة لهذه الحلقة حتى الآن — يمكنك مشاهدة الحلقة من المنصات الرسمية في القائمة الجانبية، أو انتظار إضافة السيرفرات.</span>`);
      return;
    }
    serversEl.innerHTML = sources.map((s, i) => `
      <button type="button" class="srv-btn${s.official ? ' is-official' : ''}" role="tab" data-idx="${i}" aria-selected="false">
        ${esc(s.label)} <span class="kind">${esc(KIND_TAG[s.kind] || 'سيرفر')}</span>
      </button>`).join('');
    /* first playable mirror wins: prefer non-official entries */
    const first = sources.findIndex(s => s.origin !== 'official');
    playSource(first >= 0 ? first : 0);
  }

  serversEl.addEventListener('click', e => {
    const btn = e.target.closest('.srv-btn');
    if (!btn) return;
    playSource(Number(btn.dataset.idx));
  });

  /* ------------------------- page chrome ------------------------- */
  function renderChrome() {
    const a = payload.anime;
    const ep = payload.episode;
    const name = a.titleAr || a.title;
    const epText = epLabel(ep.key);

    document.title = `مشاهدة ${epText} من ${name}${ep.title ? ` — ${ep.title}` : ''} | أنمي نوفا`;
    $('#crumb-anime').innerHTML = `<a href="/anime/${encodeURIComponent(a.slug)}">${esc(name)}</a><span class="sep">›</span><span>${esc(epText)}</span>`;

    titleEl.textContent = `${name} — ${epText}${ep.title ? `: ${ep.title}` : ''}`;
    subEl.textContent = [
      a.episodesTotal ? `${a.episodesTotal} حلقة` : '',
      a.year ? a.year : '',
      (payload.sources || []).length ? `${payload.sources.length} سيرفر متاح` : 'بلا سيرفر بعد'
    ].filter(Boolean).join(' · ');

    const animeLink = `/anime/${encodeURIComponent(a.slug)}`;
    $('#open-anime').href = animeLink;

    /* prev / next + all-episodes */
    const nav = [];
    if (payload.nav && payload.nav.prev) nav.push(`<a href="/watch/${encodeURIComponent(a.slug)}/${encodeURIComponent(payload.nav.prev.key)}">→ ${esc(payload.nav.prev.label)}</a>`);
    else nav.push('<span>الحلقة الأولى</span>');
    nav.push(`<a href="${animeLink}">كل الحلقات</a>`);
    if (payload.nav && payload.nav.next) nav.push(`<a href="/watch/${encodeURIComponent(a.slug)}/${encodeURIComponent(payload.nav.next.key)}">${esc(payload.nav.next.label)} ←</a>`);
    else nav.push('<span>آخر حلقة</span>');
    navEl.innerHTML = nav.join('');

    /* sidebar */
    const side = $('#side-card');
    if (side) {
      side.hidden = false;
      const img = $('#side-poster');
      img.src = a.poster || a.banner || '';
      img.alt = name;
      $('#side-title').textContent = name;
      $('#side-meta').textContent = [a.format, a.year, a.status, a.episodesTotal ? `${a.episodesTotal} حلقة` : ''].filter(Boolean).join(' · ');
    }
    const links = (payload.platforms || []).slice(0, 8);
    const sideOff = $('#side-official');
    if (sideOff) {
      sideOff.hidden = !links.length;
      $('#side-links').innerHTML = links.map(p => `<a href="${esc(p.url)}" target="_blank" rel="nofollow noopener">${esc(p.site)} <span aria-hidden="true">↗</span></a>`).join('');
    }

    /* copy link */
    const copyBtn = $('#copy-link');
    if (copyBtn) {
      copyBtn.onclick = async () => {
        try {
          await navigator.clipboard.writeText(location.href);
          toast('تم نسخ رابط الحلقة ✓');
        } catch (e) {
          toast('انسخ الرابط من شريط العنوان.');
        }
      };
    }
  }

  /* ------------------------- comments ------------------------- */
  async function loadComments() {
    const seq = ++commentsSeq;
    const listEl = $('#comments-list');
    const countEl = $('#comments-count');
    if (countEl) countEl.textContent = '';
    if (listEl) listEl.innerHTML = '<div class="comments-state">جارٍ تحميل التعليقات…</div>';
    try {
      const data = await api(`/api/comments?anime=${encodeURIComponent(payload.anime.slug)}&ep=${encodeURIComponent(payload.episode.key)}`);
      if (seq !== commentsSeq) return;
      const comments = data.comments || [];
      if (countEl) countEl.textContent = comments.length ? `(${comments.length})` : '';
      if (!comments.length) {
        listEl.innerHTML = '<div class="comments-state">لا توجد تعليقات بعد — كن أول من يعلّق على هذه الحلقة!</div>';
        return;
      }
      listEl.innerHTML = comments.map(c => `
        <article class="comment">
          <span class="avatar" aria-hidden="true">${esc(initials(c.user && c.user.name))}</span>
          <div>
            <div><span class="c-name">${esc(c.user && c.user.name)}</span><span class="c-date">${esc(new Date(c.createdAt).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }))}</span></div>
            <div class="c-body">${esc(c.body)}</div>
          </div>
        </article>`).join('');
    } catch (err) {
      if (seq !== commentsSeq) return;
      if (listEl) listEl.innerHTML = `<div class="comments-state">تعذّر تحميل التعليقات — ${esc(err.message)}</div>`;
    }
  }

  function renderComposer() {
    const box = $('#comment-composer');
    if (!box) return;
    if (!authChecked) { box.innerHTML = '<div class="comments-state">جارٍ التحقق من الحساب…</div>'; return; }
    if (!authUser) {
      box.innerHTML = `<div class="comment-cta">
        <p>سجّل الدخول أو أنشئ حسابًا وأكّد بريدك الإلكتروني برمز التحقق لتتمكن من التعليق على الحلقة.</p>
        <a class="btn btn-primary sm" href="/?auth=login">تسجيل الدخول للتعليق</a>
      </div>`;
      return;
    }
    if (!authUser.email_verified) {
      box.innerHTML = '<div class="comments-state">أكّد بريدك الإلكتروني برمز التحقق من رسالة التأكيد لتتمكن من التعليق على الحلقات.</div>';
      return;
    }
    box.innerHTML = `<form class="comment-form" id="comment-form" novalidate>
      <span class="avatar" aria-hidden="true">${esc(initials(authUser.name))}</span>
      <div class="comment-form-main">
        <textarea id="comment-input" name="body" rows="3" maxlength="2000" placeholder="اكتب تعليقك على ${esc(epLabel(payload.episode.key))}…" aria-label="نص التعليق" required></textarea>
        <div class="comment-form-foot">
          <span class="comment-hint" id="comment-hint">0 / 2000</span>
          <span class="comment-error" id="comment-error" role="alert" hidden></span>
          <button type="submit" class="btn btn-primary sm" id="comment-submit">نشر التعليق</button>
        </div>
      </div>
    </form>`;
  }

  document.addEventListener('input', e => {
    if (e.target && e.target.id === 'comment-input') {
      const hint = $('#comment-hint');
      if (hint) hint.textContent = `${e.target.value.length} / 2000`;
    }
  });

  document.addEventListener('submit', async e => {
    const form = e.target.closest('#comment-form');
    if (!form || !payload) return;
    e.preventDefault();
    const input = $('#comment-input');
    const btn = $('#comment-submit');
    const errEl = $('#comment-error');
    const showErr = msg => { if (errEl) { errEl.textContent = msg; errEl.hidden = false; } };
    if (!input) return;
    const body = input.value.trim();
    if (body.length < 2) { showErr('اكتب تعليقًا أطول قليلًا.'); input.focus(); return; }
    btn.disabled = true;
    btn.textContent = 'جارٍ النشر…';
    if (errEl) errEl.hidden = true;
    try {
      const data = await api('/api/comments', {
        method: 'POST',
        body: JSON.stringify({ anime: payload.anime.slug, ep: payload.episode.key, body })
      });
      toast('تم نشر تعليقك ✓');
      input.value = '';
      const hint = $('#comment-hint');
      if (hint) hint.textContent = '0 / 2000';
      loadComments();
    } catch (err) {
      if (err.code === 'auth_required' || err.code === 'verify_required') {
        renderComposer();
        toast(err.message);
      } else {
        showErr(err.message);
        btn.disabled = false;
        btn.textContent = 'نشر التعليق';
      }
    }
  });

  async function initAuth() {
    try {
      const data = await api('/api/auth/me');
      authUser = data.user || null;
    } catch (e) {
      authUser = null;
    }
    authChecked = true;
    renderComposer();
  }

  /* ------------------------- ads (mirrors app.js rules) ------------------------- */
  const ADS_KEY = 'aninova_ads_consent';
  let adsAllowed = false;
  const ADSTERRA_SIZES = { top: { width: 728, height: 90 }, feed: { width: 300, height: 250 }, rect: { width: 300, height: 600 }, anchor: { width: 728, height: 90 }, player: { width: 300, height: 250 } };

  function adsCfg() { return window.ANINOVA_ADS || {}; }

  function adsterraBanner(cfg, slot) {
    const raw = cfg && cfg.adsterra && cfg.adsterra.banners ? cfg.adsterra.banners[slot] : null;
    if (!raw) return null;
    let key = '', width = 0, height = 0;
    if (typeof raw === 'string') key = raw.trim();
    else if (raw && typeof raw === 'object') { key = String(raw.key || '').trim(); width = Math.round(Number(raw.width) || 0); height = Math.round(Number(raw.height) || 0); }
    if (!/^[A-Za-z0-9_-]{8,80}$/.test(key)) return null;
    const def = ADSTERRA_SIZES[slot] || { width: 300, height: 250 };
    return { key, width: Math.min(1200, Math.max(50, width || def.width)), height: Math.min(1200, Math.max(50, height || def.height)) };
  }

  function injectHTML(container, html) {
    container.innerHTML = html;
    $$('script', container).forEach(old => {
      const s = document.createElement('script');
      Array.from(old.attributes).forEach(a => s.setAttribute(a.name, a.value));
      s.text = old.textContent || '';
      old.replaceWith(s);
    });
  }

  function mountAd(el) {
    const cfg = adsCfg();
    const slot = el.dataset.adSlot;
    const mount = $('.ad-mount', el) || el;
    const custom = cfg.custom && typeof cfg.custom[slot] === 'string' ? cfg.custom[slot].trim() : '';
    const banner = adsterraBanner(cfg, slot);
    const adsenseClient = cfg.adsense && typeof cfg.adsense.client === 'string' ? cfg.adsense.client.trim() : '';
    const adsenseSlot = cfg.adsense && cfg.adsense.slots ? cfg.adsense.slots[slot] : '';
    const hasAd = !!(custom || banner || (adsenseClient && adsenseSlot));

    if (!adsAllowed || !hasAd) {
      el.classList.toggle('ad-idle', !hasAd);
      return;
    }
    el.classList.remove('ad-idle');
    if (custom) { injectHTML(mount, custom); return; }
    if (banner) {
      mount.innerHTML = '';
      const box = document.createElement('div');
      box.className = 'ad-frame-box';
      box.dataset.adsterraW = String(banner.width);
      box.dataset.adsterraH = String(banner.height);
      const frame = document.createElement('iframe');
      frame.style.width = `${banner.width}px`;
      frame.style.height = `${banner.height}px`;
      frame.style.border = '0';
      frame.setAttribute('scrolling', 'no');
      frame.title = 'إعلان';
      frame.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}</style></head><body><script type="text/javascript">atOptions = ${JSON.stringify({ key: banner.key, format: 'iframe', height: banner.height, width: banner.width, params: {} })};<\/script><script type="text/javascript" src="https://www.highperformanceformat.com/${encodeURIComponent(banner.key)}/invoke.js"><\/script></body></html>`;
      box.appendChild(frame);
      mount.appendChild(box);
      return;
    }
    if (adsenseClient && adsenseSlot) {
      mount.innerHTML = '';
      const ins = document.createElement('ins');
      ins.className = 'adsbygoogle';
      ins.style.display = 'block';
      ins.dataset.adClient = adsenseClient;
      ins.dataset.adSlot = adsenseSlot;
      mount.appendChild(ins);
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
    }
  }

  function activateAds() {
    if (adsAllowed) return;
    adsAllowed = true;
    $$('[data-ad-slot]').forEach(mountAd);
    const cfg = adsCfg();
    const globalCode = cfg && typeof cfg.global === 'string' ? cfg.global.trim() : '';
    if (globalCode) {
      let box = document.getElementById('aninova-global-ads');
      if (!box) { box = document.createElement('div'); box.id = 'aninova-global-ads'; document.body.appendChild(box); }
      injectHTML(box, globalCode);
    }
  }

  function adsConfigured(cfg) {
    const custom = cfg.custom && Object.values(cfg.custom).some(v => typeof v === 'string' && v.trim());
    const globalCode = typeof cfg.global === 'string' && cfg.global.trim();
    const client = cfg.adsense && typeof cfg.adsense.client === 'string' && cfg.adsense.client.trim();
    const slots = cfg.adsense && cfg.adsense.slots && Object.values(cfg.adsense.slots).some(v => typeof v === 'string' && v.trim());
    const banners = cfg.adsterra && cfg.adsterra.banners && Object.values(cfg.adsterra.banners).some(v => !!v);
    return !!(custom || globalCode || banners || (client && slots));
  }

  function initAds() {
    const cfg = adsCfg();
    if (!adsConfigured(cfg)) { $$('[data-ad-slot]').forEach(mountAd); return; }
    let stored = '';
    try { stored = localStorage.getItem(ADS_KEY) || ''; } catch (e) {}
    if (cfg.consent === false || stored === 'granted') { activateAds(); return; }
    $$('[data-ad-slot]').forEach(mountAd);
    if (stored === 'denied') return;
    const banner = $('#cookie-banner');
    if (!banner) { activateAds(); return; }
    banner.hidden = false;
    const finish = value => {
      try { localStorage.setItem(ADS_KEY, value); } catch (e) {}
      banner.hidden = true;
      if (value === 'granted') activateAds();
    };
    const accept = $('#cookie-accept');
    const decline = $('#cookie-decline');
    if (accept) accept.onclick = () => finish('granted');
    if (decline) decline.onclick = () => finish('denied');
  }

  document.addEventListener('click', e => {
    if (e.target.closest('[data-cookie-reset]')) {
      try { localStorage.removeItem(ADS_KEY); } catch (err) {}
      location.reload();
    }
  });

  /* ------------------------- boot ------------------------- */
  async function boot() {
    const yearEl = $('#year');
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    const data = await ensurePayload();
    if (!data || !data.anime) {
      $('#watch-root').hidden = true;
      $('#watch-missing').hidden = false;
      document.title = 'الحلقة غير موجودة | أنمي نوفا';
      initAds();
      return;
    }

    renderChrome();
    renderServers();
    initAds();
    initAuth();
    loadComments();
  }

  boot();
})();
