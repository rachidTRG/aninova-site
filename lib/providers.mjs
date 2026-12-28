// T2 — provider helpers shared by the admin panel (mirrors) and the harvest scripts.
// Pure functions, no I/O: parse a pasted Mega / 4shared URL into the columns of `sources`
// (provider, kind, file_id, file_key, url) and rebuild the iframe embed URL from them.

export const PROVIDER_LABEL = {
  mega: 'Mega',
  fshare4: '4shared',
  witanime: 'سيرفر',
  hianime: 'سيرفر سريع'
};

const MEGA_ID = /^[A-Za-z0-9_-]{6,16}$/;
const MEGA_KEY = /^[A-Za-z0-9_-]{16,64}$/;
const F4_ID = /^[A-Za-z0-9_-]{6,40}$/;

function inputUrl(input) {
  let raw = String(input == null ? '' : input).trim();
  if (!raw) throw new Error('الصق رابط Mega أو 4shared أولًا.');
  // Allow pasting the bare host form (mega.nz/..., 4shared.com/...).
  if (/^(?:www\.)?(?:mega\.(?:nz|co\.nz)|4shared\.com)\//i.test(raw)) raw = `https://${raw}`;
  let url;
  try { url = new URL(raw); } catch { throw new Error('الرابط غير صالح — الصق رابطًا كاملًا يبدأ بـ http(s)://'); }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('الرابط يجب أن يبدأ بـ http:// أو https://');
  return url;
}

/** Parse a Mega file link. Returns { provider, kind, file_id, file_key, url, embed }. */
export function normalizeMega(input) {
  if (input && typeof input === 'object' && input.file_id) {
    const file_id = String(input.file_id);
    const file_key = String(input.file_key || '');
    if (!MEGA_ID.test(file_id) || !MEGA_KEY.test(file_key)) throw new Error('بيانات ملف Mega غير مكتملة (المعرّف أو المفتاح).');
    return { provider: 'mega', kind: 'iframe', file_id, file_key, url: `https://mega.nz/file/${file_id}#${file_key}`, embed: buildEmbed({ provider: 'mega', file_id, file_key }) };
  }
  const url = inputUrl(input);
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'mega.nz' && host !== 'mega.co.nz') throw new Error('رابط غير مدعوم. المسموح: Mega (mega.nz) أو 4shared فقط.');

  let file_id = '';
  let file_key = '';
  let m;
  // https://mega.nz/file/<id>#<key>  (also /embed/<id>#<key>, /file/<id>?...#<key>)
  if ((m = url.pathname.match(/^\/(?:file|embed)\/([A-Za-z0-9_-]+)\/?$/))) {
    file_id = m[1];
    file_key = url.hash.replace(/^#/, '');
  } else if ((m = url.hash.match(/^#!([A-Za-z0-9_-]+)!([A-Za-z0-9_-]+)$/))) {
    // legacy https://mega.nz/#!<id>!<key>
    file_id = m[1];
    file_key = m[2];
  } else if ((m = url.searchParams.get('id') || '').match(/^([A-Za-z0-9_-]+)(?:[!#]([A-Za-z0-9_-]+))?$/)) {
    // https://mega.nz/...#...?id=<id> or ?id=<id>!<key>
    file_id = m[1];
    file_key = m[2] || url.hash.replace(/^#/, '');
  }

  if (!file_id) throw new Error('رابط Mega غير مكتمل — تعذّر العثور على معرّف الملف.');
  if (!file_key) throw new Error('رابط Mega غير مكتمل — المفتاح بعد # مطلوب لتشغيل الملف.');
  if (!MEGA_ID.test(file_id) || !MEGA_KEY.test(file_key)) throw new Error('رابط Mega غير صالح — المعرّف أو المفتاح بالصيغة الخاطئة.');

  return {
    provider: 'mega',
    kind: 'iframe',
    file_id,
    file_key,
    url: `https://mega.nz/file/${file_id}#${file_key}`,
    embed: buildEmbed({ provider: 'mega', file_id, file_key })
  };
}

/** Parse a 4shared file link. Returns { provider, kind, file_id, file_key, url, embed }. */
export function normalize4shared(input) {
  if (input && typeof input === 'object' && input.file_id) {
    const file_id = String(input.file_id);
    if (!F4_ID.test(file_id)) throw new Error('بيانات ملف 4shared غير مكتملة (المعرّف).');
    const embed = buildEmbed({ provider: 'fshare4', file_id });
    return { provider: 'fshare4', kind: 'iframe', file_id, file_key: null, url: embed, embed };
  }
  const url = inputUrl(input);
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== '4shared.com') throw new Error('رابط غير مدعوم. المسموح: Mega (mega.nz) أو 4shared فقط.');

  let file_id = '';
  let m;
  if ((m = url.pathname.match(/^\/web\/(?:embed|link)\/file\/([A-Za-z0-9_-]+)\/?/))) file_id = m[1];
  else if ((m = url.pathname.match(/^\/(?:video|file|audio|photo|zip|office|[a-z]+)\/([A-Za-z0-9_-]+)(?:\/[^/]*)?\.html$/i))) file_id = m[1];
  else if ((m = url.pathname.match(/^\/embed\/([A-Za-z0-9_-]+)\/?/))) file_id = m[1];
  else if ((m = (url.searchParams.get('fileid') || '').match(/^[A-Za-z0-9_-]+$/))) file_id = m[0];

  if (!file_id) throw new Error('رابط 4shared غير مفهوم — تعذّر العثور على معرّف الملف.');
  if (!F4_ID.test(file_id)) throw new Error('رابط 4shared غير صالح — معرّف الملف بالصيغة الخاطئة.');

  const embed = buildEmbed({ provider: 'fshare4', file_id });
  return { provider: 'fshare4', kind: 'iframe', file_id, file_key: null, url: embed, embed };
}

/** Build the iframe embed URL from a stored source row ({ provider, file_id, file_key }). */
export function buildEmbed(source) {
  const s = source || {};
  if (s.provider === 'mega') {
    const id = String(s.file_id || '');
    const key = String(s.file_key || '');
    if (!MEGA_ID.test(id) || !MEGA_KEY.test(key)) throw new Error('بيانات ملف Mega غير مكتملة.');
    return `https://mega.nz/embed/${id}#${key}`;
  }
  if (s.provider === 'fshare4') {
    const id = String(s.file_id || '');
    if (!F4_ID.test(id)) throw new Error('بيانات ملف 4shared غير مكتملة.');
    return `https://www.4shared.com/web/embed/file/${id}`;
  }
  throw new Error(`لا يوجد embed للمزوّد: ${s.provider || 'غير معروف'}`);
}

/** Parse any supported manual mirror URL (Mega or 4shared). Throws an Arabic Error otherwise. */
export function normalizeMirror(input) {
  const raw = String(input == null ? '' : input).trim();
  let host = '';
  try {
    const probe = /^(?:www\.)?(?:mega\.(?:nz|co\.nz)|4shared\.com)\//i.test(raw) ? `https://${raw}` : raw;
    host = new URL(probe).hostname.toLowerCase().replace(/^www\./, '');
  } catch { throw new Error('الرابط غير صالح — الصق رابط Mega أو 4shared كاملًا.'); }
  if (host === 'mega.nz' || host === 'mega.co.nz') return normalizeMega(raw);
  if (host === '4shared.com') return normalize4shared(raw);
  throw new Error('رابط غير مدعوم. المسموح: Mega (mega.nz) أو 4shared فقط.');
}
