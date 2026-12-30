/* ANINOVA — admin panel logic: login with ADMIN_TOKEN, manage episode sources, import JSON, SEO/IndexNow tools. */
(() => {
  'use strict';

  const TOKEN_KEY = 'aninova_admin_token';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const state = { token: '', overview: null };
  const loginEl = $('#adm-login');
  const dashEl = $('#adm-dash');
  const logoutBtn = $('#adm-logout');
  const loginForm = $('#adm-login-form');
  const tokenInput = $('#adm-token');
  const loginError = $('#adm-login-error');
  const addForm = $('#adm-add-form');
  const addError = $('#adm-add-error');
  const importForm = $('#adm-import-form');
  const importError = $('#adm-import-error');
  const toastEl = $('#adm-toast');
  let toastTimer = null;

  function toast(msg, isErr = false) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.toggle('err', !!isErr);
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3200);
  }
  function showError(el, msg) { if (!el) return; el.textContent = msg; el.hidden = false; }
  function hideError(el) { if (!el) return; el.hidden = true; el.textContent = ''; }

  async function api(path, opts = {}) {
    let res;
    try {
      res = await fetch(path, {
        ...opts,
        headers: {
          'x-admin-token': state.token,
          ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
          ...(opts.headers || {})
        }
      });
    } catch (e) {
      const err = new Error('تعذّر الاتصال بالخادم. تأكد أن الموقع يعمل ثم أعد المحاولة.');
      err.status = 0;
      throw err;
    }
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) {
      const err = new Error((data && data.error) || `فشل الطلب (HTTP ${res.status}).`);
      err.status = res.status;
      err.code = data && data.code;
      err.data = data || {};
      throw err;
    }
    return data || {};
  }

  function showLogin(message) {
    dashEl.hidden = true;
    loginEl.hidden = false;
    logoutBtn.hidden = true;
    if (message) showError(loginError, message); else hideError(loginError);
    setTimeout(() => { try { tokenInput.focus(); } catch (e) {} }, 60);
  }
  function showDash() {
    loginEl.hidden = true;
    dashEl.hidden = false;
    logoutBtn.hidden = false;
    hideError(loginError);
  }
  function logout(message) {
    state.token = '';
    state.overview = null;
    try { sessionStorage.removeItem(TOKEN_KEY); } catch (e) {}
    tokenInput.value = '';
    showLogin(message || '');
  }
  function reloadIfAuth(err) {
    if (err && (err.status === 401 || err.code === 'admin_required')) {
      logout('انتهت صلاحية رمز الإدارة أو أنه غير صحيح. أدخل الرمز مجددًا.');
      return true;
    }
    return false;
  }

  /* ------------------------- rendering ------------------------- */
  function renderStats() {
    const s = state.overview.stats;
    const items = [
      ['الأنمي', s.anime], ['روابط الحلقات', s.sources], ['حلقات فيها سيرفرات', s.episodesWithSources],
      ['المستخدمون', s.users], ['حسابات مؤكدة', s.verifiedUsers], ['التعليقات', s.comments]
    ];
    $('#adm-stats').innerHTML = items.map(([label, val]) =>
      `<div class="adm-stat"><strong>${esc(String(val))}</strong><span>${esc(label)}</span></div>`).join('');
  }

  function fillAnimeSelect(sel, items) {
    if (!sel) return;
    const cur = sel.value;
    sel.innerHTML = items.map(a =>
      `<option value="${esc(a.id)}">${esc(a.id)} — ${esc(a.titleEn)}${a.year ? ` (${esc(a.year)})` : ''}</option>`).join('');
    if (cur && items.some(a => a.id === cur)) sel.value = cur;
  }

  function renderSources() {
    const ov = state.overview;
    if (!ov) return;
    const q = String(($('#adm-filter') && $('#adm-filter').value) || '').trim().toLowerCase();
    const list = q
      ? ov.sources.filter(s => [s.animeId, s.ep, s.server, s.url].join(' ').toLowerCase().includes(q))
      : ov.sources;
    $('#adm-src-count').textContent = `${list.length} / ${ov.sources.length}`;
    const box = $('#adm-src-list');
    if (!list.length) {
      box.innerHTML = `<div class="adm-src-empty">${ov.sources.length ? 'لا نتائج للفلتر.' : 'لا توجد روابط بعد — أضف أول رابط من النموذج.'}</div>`;
      return;
    }
    box.innerHTML = list.map(s => `
      <div class="adm-src-row">
        <div class="adm-src-main">
          <span class="adm-pill">${esc(s.animeId)}</span>
          <span class="adm-ep">${/^s/i.test(s.ep) ? 'حلقة خاصة ' : 'الحلقة '}${esc(s.ep)}</span>
          <span class="adm-srv">${esc(s.server || 'auto')}</span>
        </div>
        <a class="adm-src-url" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" title="${esc(s.url)}">${esc(s.url)}</a>
        <button type="button" class="adm-btn danger sm" data-del="${s.id}">حذف</button>
      </div>`).join('');
  }

  /* T13 — alternative mirrors (streaming DB, provider mega / fshare4, priority 10). */
  function renderMirrors() {
    const ov = state.overview;
    const box = $('#adm-mirror-list');
    if (!ov || !box) return;
    const list = Array.isArray(ov.mirrors) ? ov.mirrors : [];
    if (!list.length) {
      box.innerHTML = '<div class="adm-src-empty">لا توجد روابط بديلة بعد — الصق رابط Mega أو 4shared أعلاه.</div>';
      return;
    }
    box.innerHTML = list.map(m => `
      <div class="adm-src-row">
        <div class="adm-src-main">
          <span class="adm-pill">${esc(m.anime)}</span>
          <span class="adm-ep">الحلقة ${esc(m.ep)}</span>
          <span class="adm-srv">${esc(m.provider === 'mega' ? 'MEGA (أولوية 10)' : '4shared (أولوية 10)')}</span>
        </div>
        <a class="adm-src-url" href="${esc(m.url)}" target="_blank" rel="noopener noreferrer" title="${esc(m.url)}">${esc(m.url)}</a>
        <button type="button" class="adm-btn danger sm" data-del-mirror="${m.id}">حذف</button>
      </div>`).join('');
  }

  function renderSeo() {
    const ov = state.overview;
    const base = ov.seo.appUrl;
    const sample = ov.catalog[0] ? ov.catalog[0].id : 'slayer';
    const links = [
      ['الموقع الرئيسي', `${base}/`],
      ['خريطة الموقع (sitemap.xml)', `${base}/sitemap.xml`],
      ['robots.txt', `${base}/robots.txt`],
      ['ads.txt', `${base}/ads.txt`],
      ['صفحة أنمي (نموذج)', `${base}/anime/${sample}`],
      ['سياسة الخصوصية', `${base}/privacy`],
      ['شروط الاستخدام', `${base}/terms`],
      ['سياسة حقوق النشر (DMCA)', `${base}/dmca`],
      ['من نحن', `${base}/about`]
    ];
    $('#adm-seo-links').innerHTML = links.map(([label, url]) =>
      `<li><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a><span class="adm-link-url">${esc(url)}</span></li>`).join('');

    const ind = ov.indexnow;
    const hint = $('#adm-indexnow-hint');
    const btn = $('#adm-indexnow');
    if (ov.seo.appUrlIsLocal) {
      hint.textContent = `APP_URL الحالي محلي (${base}). انشر الموقع على دومين HTTPS حقيقي وضبط APP_URL في .env، ثم أضف INDEXNOW_KEY.`;
      btn.disabled = true;
    } else if (!ind.enabled) {
      hint.textContent = 'INDEXNOW_KEY غير مضبوط في .env. أضف مفتاحًا عشوائيًا (8-128 حرفًا) وأعد تشغيل الخادم؛ سيُنشر المفتاح تلقائيًا على الدومين.';
      btn.disabled = true;
    } else {
      hint.textContent = `جاهز للإرسال إلى ${base}/sitemap.xml وما يقارب ${ov.catalog.length + 4} رابطًا إلى IndexNow (Bing / Yandex / Seznam). Google لا يستخدم IndexNow — استخدم Search Console له.`;
      btn.disabled = false;
    }

    const ads = ov.seo.ads;
    const adParts = [];
    if (ads.pubId) adParts.push(`Google AdSense مفعّل (ca-pub-${ads.pubId}). تأكد من نشر /ads.txt ومن أن الدومين نفسه مضاف في AdSense.`);
    if (Number(ads.adsterra || 0) > 0) adParts.push(`Adsterra مفعّل (${ads.adsterra} وحدة banner${ads.global ? ' + سكربت عام' : ''}).`);
    if (!adParts.length && ads.global) adParts.push('سكربت إعلانات عام (global) مفعّل من ads-config.js — يتطلب موافقة الزائر على الكوكيز.');
    if (!adParts.length && ads.custom) adParts.push('إعلانات مخصّصة (custom) مفعّلة من ads-config.js — تتطلب موافقة الزائر على الكوكيز.');
    $('#adm-ads-hint').textContent = adParts.length
      ? adParts.join(' ')
      : 'لا توجد شبكة إعلانات مفعّلة بعد (تظهر مساحات محايدة). الأسهل: Adsterra — الصق سكربت Social Bar/Popunder في global أو مفاتيح البانرات في adsterra.banners داخل ads-config.js.';

    const sync = ov.sync || {};
    const syncHint = $('#adm-sync-hint');
    if (syncHint) {
      const lastTxt = sync.syncedAt
        ? (() => { try { return new Intl.DateTimeFormat('ar', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(sync.syncedAt)); } catch (e) { return sync.syncedAt; } })()
        : 'لم تجرِ بعد';
      syncHint.textContent = `آخر مزامنة: ${lastTxt} · جدول البث: ${sync.schedule || 0} موعد · التحديث التلقائي: ${sync.autoSync ? `مفعّل (كل ${sync.intervalHours || 24} ساعة)` : 'متوقف'}.`;
    }
  }

  function renderAll() {
    renderStats();
    fillAnimeSelect($('#adm-anime'), state.overview.catalog);
    fillAnimeSelect($('#adm-clear-anime'), state.overview.catalog);
    fillAnimeSelect($('#adm-mirror-anime'), state.overview.catalog);
    renderSources();
    renderMirrors();
    renderSeo();
  }

  async function refresh() {
    state.overview = await api('/api/admin/overview');
    renderAll();
  }

  /* ------------------------- login / boot ------------------------- */
  loginForm.addEventListener('submit', async e => {
    e.preventDefault();
    hideError(loginError);
    const token = tokenInput.value.trim();
    if (!token) return showError(loginError, 'أدخل رمز الإدارة.');
    const btn = loginForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    state.token = token;
    try {
      await refresh();
      try { sessionStorage.setItem(TOKEN_KEY, token); } catch (e) {}
      tokenInput.value = '';
      showDash();
    } catch (err) {
      state.token = '';
      showError(loginError, err.message);
    } finally {
      btn.disabled = false;
    }
  });

  logoutBtn.addEventListener('click', () => logout(''));

  /* ------------------------- add source ------------------------- */
  addForm.addEventListener('submit', async e => {
    e.preventDefault();
    hideError(addError);
    const anime = $('#adm-anime').value;
    const ep = $('#adm-ep').value.trim();
    const server = $('#adm-server').value;
    const url = $('#adm-url').value.trim();
    const btn = addForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await api('/api/admin/sources', { method: 'POST', body: JSON.stringify({ anime, ep, server, url }) });
      toast(`تمت إضافة الرابط: ${anime} · ${/^s/i.test(ep) ? 'حلقة خاصة ' : 'حلقة '}${ep}`);
      $('#adm-url').value = '';
      if (/^\d+$/.test(ep)) $('#adm-ep').value = String(Number(ep) + 1);
      await refresh();
      $('#adm-url').focus();
    } catch (err) {
      if (!reloadIfAuth(err)) showError(addError, err.message);
    } finally {
      btn.disabled = false;
    }
  });

  /* ------------------------- alternative mirror (T13) ------------------------- */
  const mirrorForm = $('#adm-mirror-form');
  const mirrorError = $('#adm-mirror-error');
  if (mirrorForm) mirrorForm.addEventListener('submit', async e => {
    e.preventDefault();
    hideError(mirrorError);
    const anime = $('#adm-mirror-anime').value;
    const ep = $('#adm-mirror-ep').value.trim();
    const url = $('#adm-mirror-url').value.trim();
    const btn = mirrorForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const out = await api('/api/admin/mirrors', { method: 'POST', body: JSON.stringify({ anime, ep, url }) });
      toast(`تم حفظ الرابط البديل (${out.mirror && out.mirror.provider === 'mega' ? 'MEGA' : '4shared'}) — سيظهر أولًا في المشغّل.`);
      $('#adm-mirror-url').value = '';
      await refresh();
      $('#adm-mirror-url').focus();
    } catch (err) {
      if (!reloadIfAuth(err)) showError(mirrorError, err.message);
    } finally {
      btn.disabled = false;
    }
  });
  const mirrorListEl = $('#adm-mirror-list');
  if (mirrorListEl) mirrorListEl.addEventListener('click', async e => {
    const btn = e.target.closest('[data-del-mirror]');
    if (!btn) return;
    const id = Number(btn.dataset.delMirror);
    if (!id || !confirm('حذف هذا الرابط البديل؟')) return;
    btn.disabled = true;
    try {
      await api(`/api/admin/mirrors/${id}`, { method: 'DELETE' });
      toast('تم حذف الرابط البديل.');
      await refresh();
    } catch (err) {
      if (!reloadIfAuth(err)) toast(err.message, true);
      btn.disabled = false;
    }
  });

  /* ------------------------- import JSON ------------------------- */
  importForm.addEventListener('submit', async e => {
    e.preventDefault();
    hideError(importError);
    let data;
    try {
      data = JSON.parse($('#adm-import').value);
    } catch (err) {
      return showError(importError, `JSON غير صالح: ${err.message}`);
    }
    const replace = !!$('#adm-replace').checked;
    const btn = importForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const out = await api('/api/admin/sources/import', { method: 'POST', body: JSON.stringify({ data, replace }) });
      toast(`تم الاستيراد: ${out.inserted} رابط جديد${out.skipped ? ` · ${out.skipped} مكرر تم تخطيه` : ''}${out.removed ? ` · حُذف ${out.removed} قديم` : ''}`);
      $('#adm-import').value = '';
      $('#adm-replace').checked = false;
      await refresh();
    } catch (err) {
      if (!reloadIfAuth(err)) {
        const details = err.data && Array.isArray(err.data.details) ? `\n${err.data.details.join('\n')}` : '';
        showError(importError, `${err.message}${details}`);
      }
    } finally {
      btn.disabled = false;
    }
  });

  /* ------------------------- quick bulk import (one link per line) ------------------------- */
  const bulkForm = $('#adm-bulk-form');
  const bulkError = $('#adm-bulk-error');
  const bulkFile = $('#adm-bulk-file');
  if (bulkFile) bulkFile.addEventListener('change', () => {
    const f = bulkFile.files && bulkFile.files[0];
    if (!f) return;
    if (f.size > 400000) { showError(bulkError, 'الملف كبير جدًا (الحد 400 كيلوبايت تقريبًا).'); bulkFile.value = ''; return; }
    const fr = new FileReader();
    fr.onload = () => { $('#adm-bulk').value = String(fr.result || ''); hideError(bulkError); };
    fr.onerror = () => showError(bulkError, 'تعذّر قراءة الملف.');
    fr.readAsText(f, 'utf-8');
  });
  if (bulkForm) bulkForm.addEventListener('submit', async e => {
    e.preventDefault();
    hideError(bulkError);
    const text = $('#adm-bulk').value.trim();
    if (!text) return showError(bulkError, 'الصق سطرًا واحدًا على الأقل بالصيغة: anime_id | الحلقة | الرابط');
    const replace = !!$('#adm-bulk-replace').checked;
    const btn = bulkForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const out = await api('/api/admin/sources/bulk-lines', { method: 'POST', body: JSON.stringify({ text, replace }) });
      const parts = [`${out.inserted} رابط جديد`];
      if (out.skipped) parts.push(`${out.skipped} مكرر/متخطى`);
      if (out.removed) parts.push(`حُذف ${out.removed} قديم`);
      toast(`تم الاستيراد: ${parts.join(' · ')}`);
      if (out.errorCount) {
        showError(bulkError, `تم استيراد ${out.inserted} رابط، لكن هذه الأسطر فيها أخطاء:\n${(out.errors || []).join('\n')}`);
      }
      $('#adm-bulk').value = '';
      if (bulkFile) bulkFile.value = '';
      $('#adm-bulk-replace').checked = false;
      await refresh();
    } catch (err) {
      if (!reloadIfAuth(err)) {
        const details = err.data && Array.isArray(err.data.details) ? `\n${err.data.details.join('\n')}` : '';
        showError(bulkError, `${err.message}${details}`);
      }
    } finally {
      btn.disabled = false;
    }
  });

  /* ------------------------- list actions ------------------------- */
  $('#adm-src-list').addEventListener('click', async e => {
    const btn = e.target.closest('[data-del]');
    if (!btn) return;
    const id = Number(btn.dataset.del);
    if (!id || !confirm('حذف هذا الرابط نهائيًا؟')) return;
    btn.disabled = true;
    try {
      await api(`/api/admin/sources/${id}`, { method: 'DELETE' });
      toast('تم حذف الرابط.');
      await refresh();
    } catch (err) {
      if (!reloadIfAuth(err)) toast(err.message, true);
      btn.disabled = false;
    }
  });

  $('#adm-filter').addEventListener('input', renderSources);
  $('#adm-refresh').addEventListener('click', async () => {
    const btn = $('#adm-refresh');
    btn.disabled = true;
    try { await refresh(); toast('تم التحديث.'); }
    catch (err) { if (!reloadIfAuth(err)) toast(err.message, true); }
    finally { btn.disabled = false; }
  });

  $('#adm-clear-btn').addEventListener('click', async () => {
    const anime = $('#adm-clear-anime').value;
    const ep = $('#adm-clear-ep').value.trim();
    if (!anime) return;
    const what = ep ? `حلقة ${ep} من «${anime}»` : `كل روابط «${anime}»`;
    if (!confirm(`حذف ${what}؟ لا يمكن التراجع.`)) return;
    const btn = $('#adm-clear-btn');
    btn.disabled = true;
    try {
      const out = await api('/api/admin/sources/clear', { method: 'POST', body: JSON.stringify({ anime, ep }) });
      toast(`تم حذف ${out.deleted} رابط.`);
      $('#adm-clear-ep').value = '';
      await refresh();
    } catch (err) {
      if (!reloadIfAuth(err)) toast(err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  /* ------------------------- Daily Sync ------------------------- */
  const syncBtn = $('#adm-sync');
  if (syncBtn) syncBtn.addEventListener('click', async () => {
    const out = $('#adm-sync-result');
    syncBtn.disabled = true;
    out.textContent = 'جارٍ مزامنة الأنمي وجدول البث اليومي من AniList…';
    try {
      const r = await api('/api/admin/sync', { method: 'POST', body: '{}' });
      out.textContent = `تمت المزامنة: +${r.added} أنمي جديد · ${r.refreshed} محدّث · ${r.schedule} موعد بث (${r.aired24h} خلال 24 ساعة ماضية، ${r.next24h} قادمة) · الإجمالي ${r.animeTotal}.`;
      toast('تمت المزامنة اليومية ✓');
      await refresh();
    } catch (err) {
      if (!reloadIfAuth(err)) { out.textContent = err.message; toast(err.message, true); }
    } finally {
      syncBtn.disabled = false;
    }
  });

  /* ------------------------- IndexNow ------------------------- */
  $('#adm-indexnow').addEventListener('click', async () => {
    const btn = $('#adm-indexnow');
    const out = $('#adm-indexnow-result');
    btn.disabled = true;
    out.textContent = 'جارٍ الإرسال إلى IndexNow…';
    try {
      const r = await api('/api/admin/indexnow', { method: 'POST', body: '{}' });
      out.textContent = r.message || 'تم الإرسال.';
      toast('تم إرسال الروابط إلى IndexNow ✓');
    } catch (err) {
      if (!reloadIfAuth(err)) { out.textContent = err.message; toast(err.message, true); }
    } finally {
      const enabled = state.overview && state.overview.indexnow && state.overview.indexnow.enabled;
      btn.disabled = !enabled;
    }
  });

  /* ------------------------- boot ------------------------- */
  (async function boot() {
    let saved = '';
    try { saved = sessionStorage.getItem(TOKEN_KEY) || ''; } catch (e) {}
    if (!saved) { showLogin(''); return; }
    state.token = saved;
    try {
      await refresh();
      showDash();
    } catch (err) {
      state.token = '';
      try { sessionStorage.removeItem(TOKEN_KEY); } catch (e) {}
      showLogin(err.status === 503 ? err.message : 'انتهت الجلسة — أدخل الرمز مجددًا.');
    }
  })();
})();
