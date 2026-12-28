/* ANINOVA — normalize owner-provided episode URLs into player-ready sources.
   This only builds embed links (MEGA/4shared/YouTube/HLS/direct files...). It never
   extracts streams, never bypasses provider access controls and never fetches content —
   mirrors stay owner-managed through /admin or sources.js. */
const HOSTS = [
  ['mega.nz', 'mega'], ['mega.co.nz', 'mega'], ['4shared.com', '4shared'],
  ['drive.google.com', 'gdrive'], ['docs.google.com', 'gdrive'],
  ['mediafire.com', 'mediafire'], ['youtube.com', 'youtube'], ['youtu.be', 'youtube'],
  ['dailymotion.com', 'dailymotion'], ['dai.ly', 'dailymotion'],
  ['vk.com', 'vk'], ['vkvideo.ru', 'vk'], ['ok.ru', 'okru']
];
const EMBED_HOST_PARTS = [
  ['streamwish', 'streamwish'], ['filemoon', 'filemoon'], ['doodstream', 'doodstream'],
  ['dood.', 'doodstream'], ['mixdrop', 'mixdrop'], ['vidhide', 'vidhide'],
  ['uqload', 'uqload'], ['voe.sx', 'voe']
];

const LABELS = {
  mega: 'MEGA', '4shared': '4shared', gdrive: 'Google Drive', mediafire: 'MediaFire',
  youtube: 'YouTube', dailymotion: 'Dailymotion', vk: 'VK', okru: 'OK.ru',
  streamwish: 'StreamWish', filemoon: 'Filemoon', doodstream: 'DoodStream', mixdrop: 'MixDrop',
  voe: 'VOE', vidhide: 'VidHide', uqload: 'UqLoad', hls: 'HLS', direct: 'فيديو مباشر',
  custom: 'سيرفر'
};

function labelFor(server) {
  const key = String(server || '').toLowerCase();
  if (LABELS[key]) return LABELS[key];
  return server ? String(server).charAt(0).toUpperCase() + String(server).slice(1) : 'سيرفر';
}

/* Accepts a plain URL, a protocol-relative URL (//...) or a pasted <iframe> snippet. */
function extractUrl(input) {
  let value = String(input == null ? '' : input).trim();
  if (!value) throw new Error('الرابط فارغ.');
  if (value.startsWith('//')) value = `https:${value}`;
  if (!/^https?:\/\//i.test(value)) {
    const src = value.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    if (src) value = src[1];
    else {
      const found = value.match(/(?:https?:)?\/\/[^\s"'<>]+/i);
      if (found) {
        value = found[0];
        if (value.startsWith('//')) value = `https:${value}`;
      }
    }
  }
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('الروابط يجب أن تكون http(s).');
  if (url.username || url.password) throw new Error('روابط بيانات الدخول غير مقبولة.');
  if (url.href.length > 5000) throw new Error('الرابط طويل جدًا.');
  return url;
}

function youtubeId(url) {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') return url.pathname.split('/').filter(Boolean)[0] || '';
  if (url.searchParams.get('v')) return url.searchParams.get('v');
  const m = url.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]+)/i);
  return m ? m[1] : '';
}

/* → { server, url, embedUrl, kind, label }
     kind: 'hls' (m3u8) | 'video' (direct file) | 'embed' (iframe-able) | 'link' (open on site) */
function normalizeProvider(input, serverHint = '') {
  const url = extractUrl(input);
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  let server = 'custom';
  for (const [needle, name] of HOSTS) {
    if (host === needle || host.endsWith(`.${needle}`)) { server = name; break; }
  }
  if (server === 'custom') {
    for (const [needle, name] of EMBED_HOST_PARTS) {
      if (host.includes(needle)) { server = name; break; }
    }
  }

  /* File type is a stronger signal than an optional admin label. */
  if (/\.m3u8$/i.test(url.pathname)) server = 'hls';
  else if (/\.(?:mp4|webm|m4v|ogv)$/i.test(url.pathname)) server = 'direct';
  else if (server === 'custom' && /^[a-z0-9_.-]{1,32}$/i.test(String(serverHint || ''))) server = String(serverHint).toLowerCase();

  let embedUrl = '';
  if (server === 'mega') {
    const m = url.href.match(/mega\.(?:co\.)?nz\/(?:file|embed)\/([A-Za-z0-9_-]+)(?:#([A-Za-z0-9_-]+))?/i)
      || url.href.match(/mega\.(?:co\.)?nz\/#!([A-Za-z0-9_-]+)(?:!([A-Za-z0-9_-]+))?/i);
    if (m) embedUrl = `https://mega.nz/embed/${m[1]}${m[2] ? `#${m[2]}` : ''}`;
  } else if (server === '4shared') {
    if (/4shared\.com\/(?:web\/embed|embed)\//i.test(url.href)) embedUrl = url.href.replace(/^http:/i, 'https:');
    else {
      const m = url.pathname.match(/\/(?:video|file|audio|photo|zip|office|web\/link\/file)\/([A-Za-z0-9_-]+)/i);
      if (m) embedUrl = `https://www.4shared.com/web/embed/file/${m[1]}/`;
    }
  } else if (server === 'gdrive') {
    const m = url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/) || (url.searchParams.get('id') ? [null, url.searchParams.get('id')] : null);
    if (m) embedUrl = `https://drive.google.com/file/d/${m[1]}/preview`;
  } else if (server === 'youtube') {
    const id = youtubeId(url);
    if (id) embedUrl = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`;
  } else if (server === 'dailymotion') {
    const m = url.href.match(/(?:dailymotion\.com\/video\/|dai\.ly\/)([A-Za-z0-9]+)/i);
    if (m) embedUrl = `https://www.dailymotion.com/embed/video/${m[1]}`;
    else if (/dailymotion\.com\/embed\/video\//i.test(url.href)) embedUrl = url.href;
  } else if (server === 'vk') {
    if (/\/video_ext\.php/i.test(url.pathname)) embedUrl = url.href;
    else {
      const m = url.pathname.match(/\/video(-?\d+)_(\d+)/i);
      if (m) embedUrl = `https://vk.com/video_ext.php?oid=${m[1]}&id=${m[2]}&hd=1`;
    }
  } else if (server === 'okru') {
    const m = url.pathname.match(/\/(?:video|videoembed)\/(\d+)/i);
    if (m) embedUrl = `https://ok.ru/videoembed/${m[1]}`;
  } else if (['streamwish', 'filemoon', 'doodstream', 'mixdrop', 'vidhide', 'uqload', 'voe'].includes(server)) {
    if (/\/(?:e|embed|iframe)\/[^/]+\/?$/i.test(url.pathname)) embedUrl = url.href;
    else {
      const last = url.pathname.replace(/\/+$/, '').split('/').filter(Boolean).pop();
      if (last) embedUrl = `${url.origin}/e/${last}`;
    }
  }

  const kind = server === 'hls' ? 'hls'
    : server === 'direct' ? 'video'
      : (embedUrl ? 'embed' : 'link');
  return { server, url: url.href, embedUrl, kind, label: labelFor(server) };
}

/* Non-throwing variant for loops over stored rows. */
function normalizeSafe(input, serverHint = '') {
  try { return normalizeProvider(input, serverHint); } catch (e) { return null; }
}

module.exports = { normalizeProvider, normalizeSafe, extractUrl, labelFor };
