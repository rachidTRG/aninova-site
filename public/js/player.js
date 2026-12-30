/* ANINOVA — watch page player (public/js/player.js).
   One 16:9 stage holds both <video id="video"> and <iframe id="frame">; exactly one is visible.
   - hls sources  -> hls.js when Hls.isSupported(), native <video> HLS when it is not.
   - iframe/embed -> video hidden, iframe shown with the source src, #fallback = raw src.
   - fatal hls.js error -> destroy player, auto-advance to the next source (never retry the same URL).
   - no sources / unknown episode -> clear Arabic message, never a blank player. */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const enc = s => encodeURIComponent(String(s == null ? '' : s));

  const stage = $('#stage');
  const video = $('#video');
  const frame = $('#frame');
  const stateEl = $('#watch-state');
  const sourcesEl = $('#sources');
  const qualityEl = $('#quality-bar');
  const fallbackEl = $('#fallback');
  const titleEl = $('#watch-title');
  const subEl = $('#watch-sub');
  const navEl = $('#watch-nav');
  const crumbsEl = $('#crumbs');
  const posterEl = $('#side-poster');
  const sideTitleEl = $('#side-title');
  const sideMetaEl = $('#side-meta');

  const PROVIDER_NAME = { mega: 'Mega', fshare4: '4shared', witanime: 'سيرفر', hianime: 'سيرفر سريع', animerco: 'سيرفر عربي', anime4up: 'سيرفر عربي', animeheaven: 'سيرفر إنجليزي', vidlink: 'VidLink', vidsrc: 'VidSrc' };
  const AUDIO_NAME = { sub: 'مترجمة', 'ar-sub': 'مترجم عربي', 'ar-dub': 'مدبلج عربي', 'en-sub': 'مترجم إنجليزي', dub: 'مدبلجة', raw: 'بلا ترجمة' };
  const ATTRIBUTION = 'المصادر من مواقع خارجية، الموقع لا يستضيف ملفات.';

  let payload = window.__WATCH__ || null;
  let sources = payload && Array.isArray(payload.sources) ? payload.sources.slice() : [];
  let activeIdx = -1;
  let hls = null;
  let pendingAdvance = null;

  /* ------------------------- small helpers ------------------------- */
  function setState(html) {
    if (!stateEl) return;
    stateEl.innerHTML = html;
    stateEl.hidden = false;
  }
  function hideState() { if (stateEl) stateEl.hidden = true; }

  function providerName(p) { return PROVIDER_NAME[p] || p || 'سيرفر'; }
  function srvNumber(server) {
    const m = /^srv(\d+)$/i.exec(String(server || ''));
    return m ? Number(m[1]) : 0;
  }
  function audioName(a) { return AUDIO_NAME[a] || a || 'مترجمة'; }

  function sourceName(src, ordinal) {
    if (!src) return 'سيرفر';
    if (src.provider === 'witanime') return `سيرفر ${srvNumber(src.server) || ordinal || 1}`;
    if (src.provider === 'hianime') return `${providerName('hianime')} ${ordinal || 1}`;
    return src.label || providerName(src.provider);
  }

  /* ------------------------- stage control ------------------------- */
  function clearQualityBar() {
    if (!qualityEl) return;
    qualityEl.innerHTML = '';
    qualityEl.hidden = true;
  }

  function renderQualityBar(levels, activeLevel, onPick) {
    if (!qualityEl) return;
    if (!Array.isArray(levels) || !levels.length) {
      clearQualityBar();
      return;
    }
    const items = [{ label: 'تلقائي (Auto)', level: -1 }, ...levels.map((lv, idx) => ({
      label: lv.height ? `${lv.height}p` : `جودة ${idx + 1}`,
      level: idx
    }))];
    qualityEl.innerHTML = `<span style="align-self:center;color:var(--muted);font-size:.82rem;font-weight:700;margin-left:4px;">الجودة:</span>` +
      items.map(it => `<button type="button" class="srv-btn${it.level === activeLevel ? ' is-active' : ''}" data-q="${it.level}">${esc(it.label)}</button>`).join('');
    qualityEl.hidden = false;
    qualityEl.querySelectorAll('button[data-q]').forEach(btn => {
      btn.addEventListener('click', () => {
        const lvl = Number(btn.dataset.q);
        onPick(lvl);
        qualityEl.querySelectorAll('button[data-q]').forEach(b => b.classList.toggle('is-active', Number(b.dataset.q) === lvl));
      });
    });
  }

  function destroyHls() {
    if (hls) { try { hls.destroy(); } catch (e) { /* ignore */ } hls = null; }
  }
  function stopVideo() {
    try { video.pause(); } catch (e) { /* ignore */ }
    video.onerror = null;
    video.onloadedmetadata = null;
    video.removeAttribute('src');
    try { video.load(); } catch (e) { /* ignore */ }
  }
  function unloadFrame() {
    frame.hidden = true;
    try { frame.src = 'about:blank'; } catch (e) { /* ignore */ }
  }

  function setFallback(src) {
    if (!fallbackEl) return;
    const raw = src ? String(src.src || src.url || '') : '';
    const usable = /^https?:\/\//i.test(raw) || raw.startsWith('/api/stream?');
    fallbackEl.href = usable ? raw : '#';
    if (usable) fallbackEl.removeAttribute('aria-disabled');
    else fallbackEl.setAttribute('aria-disabled', 'true');
  }

  function updateButtons() {
    Array.from(sourcesEl.querySelectorAll('.srv-btn')).forEach((btn, i) => {
      const on = i === activeIdx;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (stage) {
      stage.dataset.activeIndex = activeIdx >= 0 ? String(activeIdx) : '';
      stage.dataset.activeProvider = activeIdx >= 0 && sources[activeIdx] ? String(sources[activeIdx].provider || '') : '';
    }
  }

  /* ------------------------- source selection ------------------------- */
  function playSource(index) {
    const src = sources[index];
    if (!src) return;
    clearTimeout(pendingAdvance);
    destroyHls();
    activeIdx = index;
    updateButtons();
    setFallback(src);

    const kind = src.kind || (src.provider === 'hianime' ? 'hls' : 'iframe');
    const raw = String(src.src || src.url || '');

    /* iframe / embed -> swap the stage to the iframe, hide the video */
    if (kind === 'iframe' || kind === 'embed') {
      clearQualityBar();
      stopVideo();
      video.hidden = true;
      destroyHls();
      if (!/^https?:\/\//i.test(raw)) {
        unloadFrame();
        setState('<strong>رابط هذا السيرفر غير صالح.</strong><span>جرّب سيرفرًا آخر من القائمة.</span>');
        return;
      }
      frame.hidden = false;
      frame.src = raw;
      hideState();
      emit(index);
      return;
    }

    /* hls / video -> swap the stage to <video>, hide the iframe */
    unloadFrame();
    video.hidden = false;
    video.poster = (payload && payload.anime && payload.anime.poster) || '';
    if (kind === 'video') {
      clearQualityBar();
      video.src = raw;
      video.onerror = () => onFatal(index, 'network');
      video.onloadedmetadata = () => { hideState(); try { video.play().catch(() => {}); } catch (e) { /* ignore */ } };
      setState(`<strong>جارٍ تشغيل ${esc(sourceName(src))}…</strong><span>لحظات…</span>`);
      emit(index);
      return;
    }

    /* hls */
    setState(`<strong>جارٍ تشغيل ${esc(sourceName(src, hianimeOrdinal(index)))}…</strong><span>لحظات ونجهّز البث.</span>`);
    emit(index);

    const Hls = window.Hls;
    if (Hls && typeof Hls.isSupported === 'function' && Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        manifestLoadingMaxRetry: 1,
        manifestLoadingTimeOut: 12000,
        levelLoadingMaxRetry: 1,
        fragLoadingMaxRetry: 1
      });
      const instance = hls;
      instance.on(Hls.Events.MANIFEST_PARSED, () => {
        if (hls !== instance) return;
        hideState();
        renderQualityBar(instance.levels || [], instance.currentLevel, lvl => {
          if (hls === instance) instance.currentLevel = lvl;
        });
        try { video.play().catch(() => {}); } catch (e) { /* autoplay blocked: controls remain */ }
      });
      instance.on(Hls.Events.ERROR, (_evt, data) => {
        if (hls !== instance) return;
        if (!data || !data.fatal) return;
        destroyHls();
        onFatal(index, data.type || 'error');
      });
      instance.loadSource(raw);
      instance.attachMedia(video);
      return;
    }

    /* Native HLS fallback (Safari / iOS): Hls.isSupported() is false there. */
    if (typeof video.canPlayType === 'function' && video.canPlayType('application/vnd.apple.mpegurl')) {
      video.onerror = () => onFatal(index, 'network');
      video.onloadedmetadata = () => { hideState(); try { video.play().catch(() => {}); } catch (e) { /* ignore */ } };
      video.src = raw;
      return;
    }

    onFatal(index, 'unsupported');
  }

  function hianimeOrdinal(index) {
    let n = 0;
    for (let i = 0; i <= index; i++) if (sources[i] && sources[i].provider === 'hianime') n++;
    return n || 1;
  }

  function emit(index) {
    try {
      window.dispatchEvent(new CustomEvent('player:source', { detail: { index, source: sources[index] || null } }));
    } catch (e) { /* ignore */ }
  }

  /* Fatal playback error: never retry the same URL — advance to the next source once. */
  function onFatal(index, reason) {
    if (activeIdx !== index) return;
    destroyHls();
    stopVideo();
    const src = sources[index];
    const next = index + 1;
    if (next < sources.length) {
      const nextSrc = sources[next];
      setState(`<strong>تعذّر تشغيل ${esc(sourceName(src, hianimeOrdinal(index)))}.</strong><span>جارٍ الانتقال تلقائيًا إلى ${esc(sourceName(nextSrc, hianimeOrdinal(next)))}…</span>`);
      pendingAdvance = setTimeout(() => {
        if (activeIdx === index) playSource(next);
      }, 350);
      return;
    }
    setState(`<strong>تعذّر تشغيل ${esc(sourceName(src, hianimeOrdinal(index)))}${reason === 'unsupported' ? ' — متصفحك لا يدعم HLS' : ''}.</strong><span>جرّب سيرفرًا آخر من القائمة أو استخدم زر «فتح في نافذة جديدة».</span>`);
  }

  /* ------------------------- sources UI ------------------------- */
  function renderSources() {
    if (!sourcesEl) return;
    if (!sources.length) {
      sourcesEl.innerHTML = '';
      if (stage) { stage.dataset.activeIndex = ''; stage.dataset.activeProvider = ''; }
      setFallback(null);
      video.hidden = true;
      unloadFrame();
      setState(`<strong>لا توجد سيرفرات متاحة لهذه الحلقة حاليًا.</strong><span>${ATTRIBUTION} جرّب تحديث الصفحة لاحقًا أو تصفّح حلقات أخرى.</span>`);
      return;
    }
    const counts = {};
    const html = sources.map((s, i) => {
      counts[s.provider] = (counts[s.provider] || 0) + 1;
      const ordinal = s.provider === 'witanime' ? (srvNumber(s.server) || counts[s.provider]) : counts[s.provider];
      const name = sourceName(s, ordinal);
      const badges = [
        s.quality ? `<span class="badge quality">${esc(s.quality)}</span>` : '',
        `<span class="badge audio" dir="auto">${esc(audioName(s.audio))}</span>`
      ].join('');
      return `<button type="button" class="srv-btn" role="tab" data-idx="${i}" data-provider="${esc(s.provider || '')}" aria-selected="false" title="${esc(name)}">${esc(name)}${badges}</button>`;
    }).join('');
    sourcesEl.innerHTML = html;
    playSource(0);
  }

  if (sourcesEl) {
    sourcesEl.addEventListener('click', e => {
      const btn = e.target.closest('.srv-btn');
      if (!btn) return;
      const i = Number(btn.dataset.idx);
      if (Number.isInteger(i) && sources[i]) playSource(i);
    });
  }

  /* ------------------------- page chrome ------------------------- */
  function renderChrome() {
    const a = payload.anime || {};
    const ep = payload.episode || {};
    const animeName = a.title || a.slug || 'أنمي';
    const epName = ep.title || `الحلقة ${ep.number || ''}`.trim();
    if (titleEl) titleEl.textContent = `${animeName} — ${epName}`;
    if (subEl) subEl.textContent = [payload.sources && payload.sources.length ? `${payload.sources.length} سيرفر متاح` : 'لا توجد سيرفرات متاحة حاليًا', ATTRIBUTION].join(' · ');
    document.title = `${animeName} — ${epName} | مشاهدة مباشرة | أنمي نوفا`;
    if (crumbsEl) crumbsEl.innerHTML = `<a href="/">الرئيسية</a><span class="sep">›</span><a href="/anime/${enc(a.slug)}">${esc(animeName)}</a><span class="sep">›</span><span>${esc(epName)}</span>`;
    if (posterEl && a.poster) { posterEl.src = a.poster; posterEl.alt = animeName; }
    if (sideTitleEl) sideTitleEl.textContent = animeName;
    if (sideMetaEl) sideMetaEl.textContent = epName;

    const href = n => `/watch/${enc(a.slug)}/${enc(n)}`;
    if (navEl) {
      const parts = [];
      parts.push(payload.prev != null ? `<a href="${href(payload.prev)}" rel="prev">→ الحلقة ${esc(payload.prev)}</a>` : '<span class="is-off">الحلقة الأولى</span>');
      parts.push(`<a href="/anime/${enc(a.slug)}">كل الحلقات</a>`);
      parts.push(payload.next != null ? `<a href="${href(payload.next)}" rel="next">الحلقة ${esc(payload.next)} ←</a>` : '<span class="is-off">آخر حلقة</span>');
      navEl.innerHTML = parts.join('');
    }
  }

  function boot() {
    if (!payload || !payload.anime) {
      video.hidden = true;
      unloadFrame();
      setFallback(null);
      if (sourcesEl) sourcesEl.innerHTML = '';
      setState('<strong>الحلقة غير متوفرة.</strong><span>هذا الرابط لا يطابق حلقة مفهرسة. <a href="/">العودة إلى الرئيسية</a></span>');
      return;
    }
    renderChrome();
    renderSources();
  }

  boot();
})();
