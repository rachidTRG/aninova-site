/* =========================================================
   ANINOVA — app logic
   Catalog data · hero slider · filters · schedule · modal
   favorites (localStorage) · canvas particles · reveal · tilt
   ========================================================= */
document.documentElement.classList.add('js');

/* ------------------------- DATA ------------------------- */
const ANIME = [
  {
    id: 'slayer', title: 'قاتل الشياطين', en: 'Demon Slayer', year: 2019, status: 'مستمر', type: 'TV', eps: '63+', rating: 8.7,
    genres: ['أكشن', 'خارق للطبيعة', 'شونين'], pal: ['#ff4d6d', '#2b1055'], glyph: '鬼',
    syn: 'بعد مأساة عائلية، ينطلق تانجيرو في رحلة مع أخته الممسوخة بحثًا عن علاج لها، حاملًا سيفًا وقلبًا لا يعرف التراجع.',
    trending: 1, featured: true, day: 'الأحد', time: '21:00'
  },
  {
    id: 'titan', title: 'هجوم العمالقة', en: 'Attack on Titan', year: 2013, status: 'مكتمل', type: 'TV', eps: '87', rating: 9.0,
    genres: ['أكشن', 'دراما', 'فانتازيا مظلمة'], pal: ['#b06a3c', '#13222e'], glyph: '巨',
    syn: 'خلف أسوار عالية تحمي ما تبقى من البشرية، يكتشف إرين أن العمالقة ليسوا الخطر الوحيد القادم من وراء الجدار.',
    trending: 2, featured: true
  },
  {
    id: 'frieren', title: 'فرييرن: ما بعد نهاية الرحلة', en: "Frieren: Beyond Journey's End", year: 2023, status: 'مستمر', type: 'TV', eps: '38+', rating: 9.1,
    genres: ['مغامرة', 'فانتازيا', 'دراما'], pal: ['#6ad1ff', '#1b2a6b'], glyph: '旅',
    syn: 'ساحرة خالدة تبدأ رحلة جديدة لتكتشف معنى الزمن، والصداقة التي مرّت بها بسرعة قبل قرون.',
    trending: 3, featured: true, day: 'الثلاثاء', time: '20:30'
  },
  {
    id: 'onepiece', title: 'ون بيس', en: 'One Piece', year: 1999, status: 'مستمر', type: 'TV', eps: '1100+', rating: 8.9,
    genres: ['أكشن', 'مغامرة', 'كوميديا'], pal: ['#ffb347', '#c0392b'], glyph: '海',
    syn: 'لوفي وقائد القراصنة قبعة القش يبحر نحو الكنز الأسطوري، يصنع أصدقاء وأعداء في بحر لا يرحم.',
    trending: 4, day: 'الأربعاء', time: '19:30'
  },
  {
    id: 'jjk', title: 'جوجوتسو كايسن', en: 'Jujutsu Kaisen', year: 2020, status: 'مستمر', type: 'TV', eps: '47+', rating: 8.6,
    genres: ['أكشن', 'خارق للطبيعة'], pal: ['#3a7bd5', '#2b0a3d'], glyph: '咒',
    syn: 'طالب جامعي يبتلع تعويذة ملعونة ليجد نفسه وسط حرب خفية بين السحرة والأرواح الملعونة.',
    trending: 5, day: 'الثلاثاء', time: '21:30'
  },
  {
    id: 'naruto', title: 'ناروتو شيبودن', en: 'Naruto Shippuden', year: 2007, status: 'مكتمل', type: 'TV', eps: '500', rating: 8.6,
    genres: ['أكشن', 'نينجا', 'مغامرة'], pal: ['#f39c12', '#1f3a5f'], glyph: '忍',
    syn: 'بعد سنوات من التدريب، يعود ناروتو ليواجه أعداء أقوى ويسعى لتحقيق حلمه في أن يصبح هوكاغي.',
    trending: 6
  },
  {
    id: 'spy', title: 'سباي × فاميلي', en: 'Spy x Family', year: 2022, status: 'مستمر', type: 'TV', eps: '37+', rating: 8.5,
    genres: ['كوميديا', 'أكشن', 'شونين'], pal: ['#ff7b9c', '#231942'], glyph: '家',
    syn: 'جاسوس محترف يحتاج عائلة وهمية لإتمام مهمته، لكنه لا يعلم أن زوجته قاتلة وأن ابنته قارئة أفكار.',
    trending: 7, day: 'السبت', time: '20:00'
  },
  {
    id: 'fmab', title: 'فولميتال ألكيميست: الأخوة', en: 'Fullmetal Alchemist: Brotherhood', year: 2009, status: 'مكتمل', type: 'TV', eps: '64', rating: 9.1,
    genres: ['مغامرة', 'دراما', 'فانتازيا'], pal: ['#d4a017', '#1b1b2f'], glyph: '錬',
    syn: 'أخوين يخرجان في رحلة للبحث عن حجر الفيلسوف بعد محاولة محظورة فقدا فيها جسديهما.',
    trending: 8
  },
  {
    id: 'deathnote', title: 'مذكرة الموت', en: 'Death Note', year: 2006, status: 'مكتمل', type: 'TV', eps: '37', rating: 8.9,
    genres: ['غموض', 'نفسي', 'إثارة'], pal: ['#c0392b', '#0b0b12'], glyph: '記',
    syn: 'دفتر غامض يقتل من يُكتب اسمه فيه، وطالب عبقري يقرر أن يصنع عالمًا جديدًا… بينما يطارده محقق لا يقل ذكاءً.',
    trending: 9
  },
  {
    id: 'bleach', title: 'بليتش', en: 'Bleach', year: 2004, status: 'مستمر', type: 'TV', eps: '392+', rating: 8.5,
    genres: ['أكشن', 'خارق للطبيعة', 'شونين'], pal: ['#4a7c59', '#0e141b'], glyph: '死',
    syn: 'طالب ثانوي يكتسب قوى حصاد الأرواح ويكتشف عالم الأرواح وخطرًا يهدد الجميع.',
    trending: 10, day: 'الأحد', time: '19:00'
  },
  {
    id: 'hxh', title: 'هانتر × هانتر', en: 'Hunter x Hunter', year: 2011, status: 'مكتمل', type: 'TV', eps: '148', rating: 9.0,
    genres: ['مغامرة', 'أكشن', 'شونين'], pal: ['#27ae60', '#102a43'], glyph: '狩',
    syn: 'غون يتبع أثر والده البطل ليدخل امتحان الهانتر، فيكتشف عالمًا مليئًا بالتحديات والصداقة.',
    trending: 11
  },
  {
    id: 'rezero', title: 'ري:زيرو', en: 'Re:Zero', year: 2016, status: 'مستمر', type: 'TV', eps: '50+', rating: 8.6,
    genres: ['فانتازيا', 'دراما', 'إثارة'], pal: ['#8e44ad', '#1a0d2e'], glyph: '命',
    syn: 'شاب يُنقل فجأة إلى عالم آخر ويكتشف أنه يعود بالزمن عند الموت، لكن العودة تكلّفه دائمًا.',
    trending: 12, day: 'الاثنين', time: '22:00'
  },
  {
    id: 'codegeass', title: 'كود غياس', en: 'Code Geass', year: 2006, status: 'مكتمل', type: 'TV', eps: '50', rating: 8.8,
    genres: ['دراما', 'ميكا', 'عسكري'], pal: ['#e74c3c', '#111827'], glyph: '王',
    syn: 'أمير منفي يحصل على قوة مطلقة تمكّنه من قيادة ثورة ضد إمبراطورية عظيمة، بذكاء وخداع لا خط رجعة فيهما.',
    trending: 13
  },
  {
    id: 'conan', title: 'المحقق كونان', en: 'Detective Conan', year: 1996, status: 'مستمر', type: 'TV', eps: '1100+', rating: 8.4,
    genres: ['غموض', 'جريمة', 'كوميديا'], pal: ['#3498db', '#14213d'], glyph: '探',
    syn: 'المحقق الشاب الذي تحوّل جسده إلى طفل يحل أعقد الجرائم سرًا تحت هوية كونان إيدوغاوا.',
    trending: 14, day: 'الأربعاء', time: '20:00'
  },
  {
    id: 'kaiju', title: 'كايجو رقم 8', en: 'Kaiju No. 8', year: 2024, status: 'مستمر', type: 'TV', eps: '24+', rating: 8.2,
    genres: ['أكشن', 'خيال علمي'], pal: ['#e84393', '#1e1b4b'], glyph: '怪',
    syn: 'عامل تنظيف يطمح للانضمام لقوات الدفاع، فيتحول فجأة إلى كايجو… عليه إخفاء سرّه وقتال الوحوش.',
    trending: 15, day: 'السبت', time: '18:30'
  },
  {
    id: 'violet', title: 'فيوليت إيفرغاردن', en: 'Violet Evergarden', year: 2018, status: 'مكتمل', type: 'TV', eps: '13', rating: 8.7,
    genres: ['دراما', 'فانتازيا'], pal: ['#5b8def', '#1b2a4a'], glyph: '信',
    syn: 'فتاة جندية سابقة تعمل كاتبة رسائل، تبحث في كلمات الآخرين عن معنى المشاعر التي لم تفهمها يومًا.',
    trending: 16
  },
  {
    id: 'dandadan', title: 'داندادان', en: 'Dandadan', year: 2024, status: 'مستمر', type: 'TV', eps: '24+', rating: 8.5,
    genres: ['أكشن', 'خارق للطبيعة', 'كوميديا'], pal: ['#00c2a8', '#2d1b4e'], glyph: '妖',
    syn: 'طالبة تؤمن بالأشباح وطالب يكذّبها، فيجدان نفسيهما في مواجهة كائنات غريبة وقدرات لم تكن في الحسبان.',
    trending: 17, day: 'الخميس', time: '21:00'
  },
  {
    id: 'sololeveling', title: 'سولو ليفلينغ', en: 'Solo Leveling', year: 2024, status: 'مستمر', type: 'TV', eps: '25+', rating: 8.4,
    genres: ['أكشن', 'فانتازيا', 'مغامرة'], pal: ['#6c5ce7', '#0f0f1e'], glyph: '影',
    syn: 'صيّاد ضعيف ينجو من بوابة قاتلة ليستيقظ على نظام غامض يسمح له بالارتقاء بلا حدود.',
    trending: 18, day: 'الجمعة', time: '20:00'
  },
  {
    id: 'blackclover', title: 'بلاك كلوفر', en: 'Black Clover', year: 2017, status: 'مكتمل', type: 'TV', eps: '170', rating: 7.9,
    genres: ['أكشن', 'مغامرة', 'كوميديا', 'فانتازيا'], pal: ['#d6c96b', '#16162a'], glyph: '魔',
    syn: 'في عالمٍ يساوي فيه السحر كل شيء، يحلم أستا ويونو بأن يصبحا إمبراطور السحر؛ لكن أستا وُلد بلا أي سحر، فيقسم أن يحقق المستحيل بقوة إرادته.',
    trending: 19
  },
  {
    id: 'blackclover2', title: 'بلاك كلوفر 2', en: 'Black Clover Season 2', year: 2026, status: 'مكتمل', type: 'TV', eps: '13', rating: 8.8,
    genres: ['أكشن', 'فانتازيا', 'شونين'], pal: ['#f1a143', '#2a1233'], glyph: '黒',
    syn: 'في الجزء الثاني: بعد أن غرقت مملكة كلوفر في الظلام، يشنّ أستا وفرسان السحر غارة يائسة على مملكة السبايد لإنقاذ قادتهم من قبضة الثلاثي المظلم.',
    trending: 20
  },
  {
    id: 'blackclovermovie', title: 'بلاك كلوفر: سيف ملك السحرة', en: 'Black Clover: Sword of the Wizard King', year: 2023, status: 'مكتمل', type: 'فيلم', eps: '1', rating: 8.0,
    genres: ['أكشن', 'مغامرة', 'فانتازيا'], pal: ['#50aee4', '#0e1630'], glyph: '帝',
    syn: 'أربعة من أباطرة السحر السابقين يعودون لتهديد مملكة كلوفر، ويتصدّى لهم أستا وفرسان الثور الأسود في معركة مصيرية.'
  }
];

const ARTICLES = [
  {
    cat: 'تحليل', title: 'لماذا يُحسم أنمي الموسم في أول ثلاث حلقات؟', read: '5 دقائق', date: 'ديسمبر 2026',
    excerpt: 'الموسم صار مزدحمًا، وقرار المتابعة يُتخذ بسرعة. نقرأ كيف تبني الحلقات الأولى عقدًا غير مكتوب مع المشاهد.',
    pal: ['#7c5cff', '#1a1040'], glyph: '分'
  },
  {
    cat: 'دليل', title: 'دليل المبتدئين: 10 أنميات تدخل بها العالم', read: '7 دقائق', date: 'ديسمبر 2026',
    excerpt: 'قائمة مختارة تناسب كل الأذواق: من الأكشن الصاخب إلى الدراما الهادئة، مع مكان المشاهدة الرسمي لكل عنوان.',
    pal: ['#00a8c6', '#0c2340'], glyph: '始'
  },
  {
    cat: 'مراجعة', title: 'فرييرن والزمن: كيف تصنع الهدوء دراما مشتعلة؟', read: '6 دقائق', date: 'ديسمبر 2026',
    excerpt: 'ساحرة تعيش قرونًا وتمشي ببطء… والنتيجة واحدة من أعمق التجارب العاطفية في الأنمي الحديث.',
    pal: ['#4a7cff', '#141a4a'], glyph: '時'
  }
];

/* ------------------------- CATALOG DATA (AniList) ------------------------- */
const DB = (window.ANINOVA_DATA && window.ANINOVA_DATA.anime) || {};
/* Arabic overlay (scripts/translate-catalog.mjs -> data-ar.js): titleAr + synAr for every catalog entry. */
const AR_OVERLAY = window.ANINOVA_AR || {};
Object.keys(AR_OVERLAY).forEach(id => {
  const inf = DB[id];
  const x = AR_OVERLAY[id];
  if (!inf || !x) return;
  if (x.t) inf.titleAr = x.t;
  if (x.s) inf.synAr = x.s;
});
/* Arabic dub catalog (scripts/harvest-dub.mjs -> dub.js): marks dubbed entries + adds dub-only cards. */
const DUB_OVERLAY = (window.ANINOVA_DUB && window.ANINOVA_DUB.entries) || {};
Object.keys(DUB_OVERLAY).forEach(id => {
  const d = DUB_OVERLAY[id];
  if (!d) return;
  if (!DB[id]) {
    DB[id] = {
      titleEn: d.titleEn || d.title || id,
      titleAr: d.titleAr || d.titleEn || d.title || id,
      description: d.synAr || '',
      synAr: d.synAr || '',
      poster: d.poster || '',
      format: d.format || (d.movie ? 'MOVIE' : 'TV'),
      status: 'FINISHED',
      year: d.year || '',
      episodesTotal: d.count || 0,
      genres: d.genres || ['أنمي'],
      dub: true,
      extra: true,
      dubEpisodes: d.episodes || []
    };
  } else {
    DB[id].dub = true;
    DB[id].dubEpisodes = d.episodes || [];
  }
});
const infoOf = id => DB[id] || {};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* Auto catalog: any anime present in data.js but not hand-written above becomes a
   full card automatically (title, genres, palette, synopsis, servers, episodes).
   To add anime: add its AniList id in tools/fetch-anime-data.ps1 and re-run it. */
const GENRE_AR = {
  Action: 'أكشن', Adventure: 'مغامرة', Comedy: 'كوميديا', Drama: 'دراما', Fantasy: 'فانتازيا',
  Horror: 'رعب', Mystery: 'غموض', Psychological: 'نفسي', Romance: 'رومانسية', 'Sci-Fi': 'خيال علمي',
  'Slice of Life': 'شريحة من الحياة', Sports: 'رياضي', Supernatural: 'خارق للطبيعة', Thriller: 'إثارة',
  Music: 'موسيقى', Mecha: 'ميكا', Military: 'عسكري', School: 'مدرسي', Ecchi: 'إيتشي', Isekai: 'إيسيكاي',
  'Mahou Shoujo': 'فتيات سحريات'
};
const FORMAT_AR = { TV: 'TV', TV_SHORT: 'TV', MOVIE: 'فيلم', OVA: 'OVA', ONA: 'ONA', SPECIAL: 'حلقة خاصة', MUSIC: 'موسيقى' };
const STATUS_AR = { FINISHED: 'مكتمل', RELEASING: 'مستمر', NOT_YET_RELEASED: 'قريبًا', CANCELLED: 'ملغى', HIATUS: 'متوقف' };
const AUTO_PALS = [['#6c5ce7', '#12102b'], ['#00b4d8', '#101a3a'], ['#ff6b6b', '#22102e'], ['#f9a826', '#1f1533'], ['#39c5bb', '#0e1b2a'], ['#c084fc', '#170f2e']];
function autoEntry(id, inf, i) {
  const genres = [];
  (inf.genres || []).forEach(g => { const ar = GENRE_AR[g] || g; if (ar && !genres.includes(ar)) genres.push(ar); });
  const native = Array.from(String(inf.titleNative || '')).find(ch => /[\u3040-\u30ff\u3400-\u9fff]/.test(ch)) || '';
  const color = /^#[0-9a-f]{6}$/i.test(String(inf.color || '')) ? inf.color : '';
  const pal = Array.isArray(inf.palette) && inf.palette.length >= 2 ? inf.palette.slice(0, 2) : (color ? [color, '#141126'] : AUTO_PALS[i % AUTO_PALS.length]);
  const title = inf.titleAr || inf.titleEn || inf.en || id;
  return {
    id,
    title: esc(title),
    en: esc(inf.titleEn || inf.en || title),
    year: inf.year || '',
    status: STATUS_AR[inf.status] || esc(inf.status || ''),
    type: FORMAT_AR[inf.format] || 'TV',
    eps: String(inf.episodesTotal || '—'),
    rating: inf.score || '—',
    genres: (genres.length ? genres.slice(0, 4) : ['أنمي']).map(esc),
    pal, glyph: native || '★',
    syn: esc(inf.synAr || inf.description || 'لا يوجد وصف متاح لهذا العنوان حاليًا.'),
    dub: !!inf.dub,
    auto: true
  };
}
Object.keys(DB).forEach((id, i) => { if (!ANIME.some(a => a.id === id)) ANIME.push(autoEntry(id, DB[id], i)); });
ANIME.forEach(a => { const inf = infoOf(a.id); if (inf.score) a.rating = inf.score; });

const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const JS_DAY_TO_AR = { 6: 'السبت', 0: 'الأحد', 1: 'الاثنين', 2: 'الثلاثاء', 3: 'الأربعاء', 4: 'الخميس', 5: 'الجمعة' };
const TODAY_AR = JS_DAY_TO_AR[new Date().getDay()];
const STORAGE_KEY = 'aninova_favs_v1';
const MARQUEE_WORDS = ['أكشن', 'شونين', 'فانتازيا', 'مغامرة', 'دراما', 'غموض', 'خيال علمي', 'كوميديا', 'ميكا', 'إثارة', 'شريحة من الحياة', 'رياضي'];

/* ------------------------- ICONS ------------------------- */
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z"/></svg>';
const HEART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.3 7.7 3.6 4.5 7 4.5c2 0 3.6 1 5 2.6 1.4-1.6 3-2.6 5-2.6 3.4 0 5.7 3.2 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"/></svg>';
const ARROW = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';
const EXT = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>';

/* ------------------------- HELPERS ------------------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const byId = id => ANIME.find(a => a.id === id);

/* Daily airing schedule from data.js (written by server/sync.js from AniList).
   Each row is [animeId, episodeNumber, airingAtUnixSeconds]. */
const DATA_META = window.ANINOVA_DATA || {};
const SCHEDULE = (Array.isArray(DATA_META.schedule) ? DATA_META.schedule : [])
  .map(r => (Array.isArray(r)
    ? { animeId: String(r[0] || ''), ep: String(r[1] || ''), at: Number(r[2]) || 0 }
    : (r && typeof r === 'object' ? { animeId: String(r.animeId || ''), ep: String(r.ep || ''), at: Number(r.at) || 0 } : null)))
  .filter(e => e && e.animeId && byId(e.animeId) && e.ep && e.at > 0)
  .sort((a, b) => a.at - b.at);
const LIST_UPDATED = (() => {
  if (!DATA_META.updated) return '';
  const d = new Date(String(DATA_META.updated).slice(0, 10) + 'T00:00:00');
  if (isNaN(d.getTime())) return String(DATA_META.updated);
  try { return new Intl.DateTimeFormat('ar', { day: 'numeric', month: 'long', year: 'numeric' }).format(d); } catch (e) { return String(DATA_META.updated); }
})();

const art = (a, cls = '') => {
  const poster = infoOf(a.id).poster || '';
  return `
  <div class="art ${cls}" style="--c1:${a.pal[0]};--c2:${a.pal[1]}" aria-hidden="true">
    <span class="dots"></span><span class="stripes"></span>
    <span class="ring r1"></span><span class="ring r2"></span><span class="ring r3"></span>
    <span class="beam"></span><span class="shade"></span>
    <span class="art-glyph">${a.glyph}</span>
    ${poster ? `<img class="poster-img" src="${esc(poster)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display='none'" />` : ''}
  </div>`;
};

/* ------------------------- FAVORITES ------------------------- */
let favs = new Set();
try {
  const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  if (Array.isArray(raw)) favs = new Set(raw.filter(id => byId(id)));
} catch (e) { favs = new Set(); }

const favCountEl = $('#fav-count');
const favHeaderBtn = $('#fav-btn');
let favOnly = false;

function saveFavs() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...favs])); } catch (e) {}
}
function syncFavUI() {
  favCountEl.textContent = favs.size;
  $$('[data-fav]').forEach(el => {
    const on = favs.has(el.dataset.fav);
    if (el.classList.contains('fav-mini')) {
      el.classList.toggle('on', on);
      el.setAttribute('aria-pressed', String(on));
    } else {
      const lbl = el.querySelector('.fav-label');
      if (lbl) lbl.textContent = on ? 'في قائمتي ✓' : 'أضف إلى قائمتي';
      el.classList.toggle('btn-primary', on);
      el.classList.toggle('btn-ghost', !on);
    }
  });
}
function toggleFav(id) {
  if (favs.has(id)) {
    favs.delete(id);
    toast('أُزيل من قائمتك');
  } else {
    favs.add(id);
    toast('أُضيف إلى قائمتك ✓');
  }
  saveFavs();
  syncFavUI();
  if (favOnly) renderGrid();
}

/* ------------------------- TOAST ------------------------- */
let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

/* ------------------------- HERO SLIDER ------------------------- */
const featured = ANIME.filter(a => a.featured);
const heroSlidesEl = $('#hero-slides');
const heroDotsEl = $('#hero-dots');
const heroStageEl = $('#hero-stage');
let heroIndex = 0;
let heroTimer = null;
let heroPaused = false;

function renderHero() {
  heroSlidesEl.innerHTML = featured.map((a, i) => {
    const banner = infoOf(a.id).banner || '';
    return `
    <article class="hero-slide${i === 0 ? ' active' : ''}">
      <div class="show-card">
        ${banner ? `<div class="show-banner" style="background-image:url('${esc(banner)}')" aria-hidden="true"></div>` : ''}
        <div class="show-art">${art(a)}</div>
        <div class="show-info">
          <span class="show-tag">مميز هذا الأسبوع</span>
          <h3>${a.title}<small>${a.en}</small></h3>
          <div class="show-meta">
            <span class="mini-chip star">${STAR}${a.rating}</span>
            <span class="mini-chip">${a.type} · ${infoOf(a.id).episodesTotal || a.eps} حلقة</span>
            <span class="mini-chip ${a.status === 'مستمر' ? 'live' : ''}">${a.status}</span>
            ${a.dub ? '<span class="mini-chip dub">مدبلج بالعربية</span>' : ''}
          </div>
          <p>${a.syn}</p>
          <div class="show-actions">
            <button class="btn ${favs.has(a.id) ? 'btn-primary' : 'btn-ghost'} sm fav-toggle" data-fav="${a.id}"><span class="fav-label">${favs.has(a.id) ? 'في قائمتي ✓' : 'أضف إلى قائمتي'}</span></button>
            <a class="btn btn-ghost sm" href="/anime/${encodeURIComponent(a.id)}" data-open="${a.id}">التفاصيل ${ARROW}</a>
          </div>
        </div>
      </div>
    </article>`;
  }).join('');

  heroDotsEl.innerHTML = featured.map((a, i) => `
    <button class="hero-dot${i === 0 ? ' active' : ''}" data-dot="${i}" role="tab" aria-label="${a.title}"><i></i></button>`).join('');
}

function resetActiveDot() {
  const dot = heroDotsEl.querySelector('.hero-dot.active i');
  if (dot) dot.replaceWith(document.createElement('i'));
}
function startHeroTimer() {
  clearInterval(heroTimer);
  if (heroPaused) return;
  heroTimer = setInterval(() => setHero(heroIndex + 1), 7000);
}
function setHero(i) {
  heroIndex = (i + featured.length) % featured.length;
  $$('.hero-slide', heroSlidesEl).forEach((s, n) => s.classList.toggle('active', n === heroIndex));
  $$('.hero-dot', heroDotsEl).forEach((d, n) => d.classList.toggle('active', n === heroIndex));
  resetActiveDot();
  startHeroTimer();
}
function initHero() {
  renderHero();
  heroDotsEl.addEventListener('click', e => {
    const dot = e.target.closest('[data-dot]');
    if (dot) setHero(+dot.dataset.dot);
  });
  heroStageEl.addEventListener('mouseenter', () => { heroPaused = true; clearInterval(heroTimer); });
  heroStageEl.addEventListener('mouseleave', () => { heroPaused = false; resetActiveDot(); startHeroTimer(); });
  startHeroTimer();
}

/* ------------------------- TRENDING ------------------------- */
function cardHTML(a, opts = {}) {
  const fav = favs.has(a.id);
  const href = `/anime/${encodeURIComponent(a.id)}`;
  return `
  <article class="anime-card" data-open="${a.id}" tabindex="0" role="button" aria-label="${a.title} — عرض التفاصيل">
    <div class="card-media">
      ${art(a)}
      <div class="card-badges">
        <span class="badge type">${a.type}</span>
        <span class="badge ${a.status === 'مستمر' ? 'live' : 'done'}">${a.status}</span>
        ${a.dub ? '<span class="badge dub" title="متوفر بالدبلجة العربية">مدبلج</span>' : ''}
      </div>
      <span class="rating-chip">${STAR}${a.rating}</span>
      ${opts.rank ? `<span class="card-rank">${String(opts.rank).padStart(2, '0')}</span>` : ''}
    </div>
    <div class="card-body">
      <h3><a class="card-title-link" href="${href}" data-open="${a.id}">${a.title}</a></h3>
      <div class="card-meta"><span>${a.year}</span><i></i><span>${infoOf(a.id).episodesTotal || a.eps} حلقة</span><i></i><span>${a.genres[0]}</span></div>
      <div class="card-genres">${a.genres.slice(0, 2).map(g => `<span class="tag">${g}</span>`).join('')}</div>
      <div class="card-foot">
        <a class="details-link" href="${href}" data-open="${a.id}">التفاصيل ${ARROW}</a>
        <button class="fav-mini${fav ? ' on' : ''}" data-fav="${a.id}" type="button" aria-label="أضف ${a.title} إلى قائمتي" aria-pressed="${fav}">${HEART}</button>
      </div>
    </div>
  </article>`;
}

const adCardHTML = () => `
  <article class="ad-card" data-ad-slot="feed" aria-label="إعلان مدفوع">
    <span class="ad-label">إعلان</span>
    <div class="ad-mount ad-card-mount"></div>
  </article>`;

const trendRowEl = $('#trend-row');
function renderTrending() {
  const list = ANIME.filter(a => a.trending).sort((a, b) => a.trending - b.trending).slice(0, 10);
  trendRowEl.innerHTML = list.map((a, i) => `<div class="trend-item">${cardHTML(a, { rank: i + 1 })}</div>`).join('');
  $('#trend-next').addEventListener('click', () => trendRowEl.scrollBy({ left: -370, behavior: 'smooth' }));
  $('#trend-prev').addEventListener('click', () => trendRowEl.scrollBy({ left: 370, behavior: 'smooth' }));
}

/* ------------------------- DISCOVER / GRID ------------------------- */
const gridEl = $('#grid');
const gridMoreEl = $('#grid-more');
const chipsEl = $('#genre-chips');
const searchEl = $('#search-main');
const statusFilterEl = $('#status-filter');
const sortSelectEl = $('#sort-select');
const resultCountEl = $('#result-count');
const GRID_PAGE = 48;
let gridLimit = GRID_PAGE;
let activeGenre = 'الكل';
let activeStatus = 'all';
let activeSort = 'default';
let query = '';

const genreCounts = {};
ANIME.forEach(a => a.genres.forEach(g => { genreCounts[g] = (genreCounts[g] || 0) + 1; }));
const DUB_COUNT = ANIME.filter(a => a.dub).length;
const GENRES = ['الكل', ...(DUB_COUNT ? ['مدبلج عربي'] : []), ...Object.keys(genreCounts).sort((a, b) => genreCounts[b] - genreCounts[a])];

function renderChips() {
  chipsEl.innerHTML = GENRES.map(g => `<button class="chip${g === activeGenre ? ' active' : ''}" data-genre="${g}" type="button">${g}</button>`).join('');
}

function renderGrid() {
  const q = query.trim().toLowerCase();
  let list = favOnly ? ANIME.filter(a => favs.has(a.id)) : ANIME.slice();
  list = list.filter(a => {
    if (activeGenre === 'مدبلج عربي') { if (!a.dub) return false; }
    else if (activeGenre !== 'الكل' && !a.genres.includes(activeGenre)) return false;
    if (activeStatus !== 'all') {
      if (activeStatus === 'فيلم') { if (a.type !== 'فيلم') return false; }
      else if (a.status !== activeStatus) return false;
    }
    if (q && ![a.title, a.en, ...a.genres].join(' ').toLowerCase().includes(q)) return false;
    return true;
  });

  if (activeSort === 'rating') {
    list.sort((a, b) => (parseFloat(b.rating) || 0) - (parseFloat(a.rating) || 0));
  } else if (activeSort === 'newest') {
    list.sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0) || (parseFloat(b.rating) || 0) - (parseFloat(a.rating) || 0));
  } else if (activeSort === 'title') {
    list.sort((a, b) => String(a.title).localeCompare(String(b.title), 'ar'));
  }

  const totalMatches = list.length;
  const shown = Math.min(totalMatches, gridLimit);
  const shownList = list.slice(0, shown);
  const parts = [];
  if (favOnly) parts.push(`قائمتك: ${totalMatches} عنوان`);
  else if (totalMatches === ANIME.length) parts.push(`عرض ${shown} من أصل ${ANIME.length} عنوان`);
  else parts.push(`عرض ${shown} من ${totalMatches} نتيجة · المكتبة ${ANIME.length} عنوان`);
  if (activeGenre !== 'الكل') parts.push(`التصنيف: ${activeGenre}`);
  if (activeStatus !== 'all') parts.push(`الحالة: ${activeStatus}`);
  if (q) parts.push(`البحث: «${query.trim()}»`);
  resultCountEl.textContent = parts.join(' · ');

  if (!totalMatches) {
    gridEl.innerHTML = `<div class="empty"><strong>لا نتائج مطابقة</strong>جرّب كلمة أخرى أو اختر «الكل»${favOnly ? ' أو أطفئ عرض قائمتك' : ''}.</div>`;
    if (gridMoreEl) gridMoreEl.hidden = true;
    return;
  }

  const cards = shownList.map(a => cardHTML(a));
  if (!favOnly && cards.length > 4) cards.splice(4, 0, adCardHTML());
  gridEl.innerHTML = cards.join('');
  initTilt($$('.anime-card', gridEl));
  mountAdsIn(gridEl);
  if (gridMoreEl) {
    const left = totalMatches - shown;
    gridMoreEl.hidden = left <= 0;
    gridMoreEl.textContent = `عرض المزيد (${left} متبقٍ)`;
  }
}

function initDiscover() {
  renderChips();
  chipsEl.addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    activeGenre = chip.dataset.genre;
    gridLimit = GRID_PAGE;
    $$('.chip', chipsEl).forEach(c => c.classList.toggle('active', c === chip));
    renderGrid();
  });
  searchEl.addEventListener('input', () => { query = searchEl.value; gridLimit = GRID_PAGE; renderGrid(); });
  if (statusFilterEl) statusFilterEl.addEventListener('change', () => { activeStatus = statusFilterEl.value; gridLimit = GRID_PAGE; renderGrid(); });
  if (sortSelectEl) sortSelectEl.addEventListener('change', () => { activeSort = sortSelectEl.value; gridLimit = GRID_PAGE; renderGrid(); });
  if (gridMoreEl) gridMoreEl.addEventListener('click', () => {
    gridLimit += GRID_PAGE;
    renderGrid();
  });
  $('#search-jump').addEventListener('click', () => {
    $('#discover').scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => searchEl.focus(), 500);
  });
  favHeaderBtn.addEventListener('click', () => {
    favOnly = !favOnly;
    gridLimit = GRID_PAGE;
    favHeaderBtn.classList.toggle('active', favOnly);
    favHeaderBtn.style.borderColor = favOnly ? 'rgba(255,77,141,.6)' : '';
    favHeaderBtn.style.background = favOnly ? 'rgba(255,77,141,.14)' : '';
    $('#discover').scrollIntoView({ behavior: 'smooth', block: 'start' });
    renderGrid();
    toast(favOnly ? `عرض قائمتك (${favs.size})` : 'عرض كل الأنمي');
  });
  // Footer genre quick links
  $$('[data-genre-link]').forEach(a => {
    a.addEventListener('click', e => {
      const g = a.dataset.genreLink;
      if (!GENRES.includes(g)) return;
      activeGenre = g;
      gridLimit = GRID_PAGE;
      favOnly = false;
      favHeaderBtn.classList.remove('active');
      favHeaderBtn.style.borderColor = '';
      favHeaderBtn.style.background = '';
      if (searchEl.value) { searchEl.value = ''; query = ''; }
      renderChips();
      renderGrid();
      closeMobileMenu();
    });
  });
}

/* ------------------------- SCHEDULE (dynamic weekly airing from data.js) ------------------------- */
const dayTabsEl = $('#day-tabs');
const scheduleListEl = $('#schedule-list');
let activeDay = TODAY_AR;

function formatTime(tsSec) {
  const d = new Date(tsSec * 1000);
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
function formatDayDate(tsSec) {
  try { return new Intl.DateTimeFormat('ar', { weekday: 'long', day: 'numeric', month: 'short' }).format(new Date(tsSec * 1000)); } catch (e) { return ''; }
}
function relTime(tsSec) {
  const diff = tsSec * 1000 - Date.now();
  const abs = Math.abs(diff);
  const m = Math.round(abs / 60000);
  if (m < 1) return diff >= 0 ? 'بعد لحظات' : 'الآن';
  if (m < 60) return diff >= 0 ? `بعد ${m} دقيقة` : `قبل ${m} دقيقة`;
  const h = Math.round(m / 60);
  if (h < 24) return diff >= 0 ? `بعد ${h} ساعة` : `قبل ${h} ساعة`;
  const d = Math.round(h / 24);
  return diff >= 0 ? `بعد ${d} يوم` : `قبل ${d} يوم`;
}
function isAired(e) { return e.at * 1000 <= Date.now(); }

function scheduleForDay(day) {
  if (SCHEDULE.length) {
    return SCHEDULE
      .filter(e => JS_DAY_TO_AR[new Date(e.at * 1000).getDay()] === day)
      .map(e => ({ anime: byId(e.animeId), ep: e.ep, at: e.at }));
  }
  /* Fallback only when data.js has no synced schedule yet: hand-written day/time from the 21 curated entries. */
  return ANIME
    .filter(a => a.day === day && a.time)
    .map(a => ({ anime: a, ep: null, at: null, fallbackTime: a.time }));
}

function renderDayTabs() {
  const counts = {};
  if (SCHEDULE.length) {
    SCHEDULE.forEach(e => {
      const d = JS_DAY_TO_AR[new Date(e.at * 1000).getDay()];
      counts[d] = (counts[d] || 0) + 1;
    });
  }
  dayTabsEl.innerHTML = DAYS.map(d =>
    `<button class="day-tab${d === activeDay ? ' active' : ''}${d === TODAY_AR ? ' today' : ''}" data-day="${d}" role="tab" aria-selected="${d === activeDay}" type="button">${d}${d === TODAY_AR ? ' · اليوم' : ''}${counts[d] ? ` <b>(${counts[d]})</b>` : ''}</button>`
  ).join('');
}
function renderSchedule() {
  const items = scheduleForDay(activeDay).sort((a, b) => (a.at || 0) - (b.at || 0));
  scheduleListEl.innerHTML = items.length ? items.map(({ anime: a, ep, at, fallbackTime }) => {
    const aired = at ? at * 1000 <= Date.now() : false;
    const label = at ? `${aired ? 'صدرت ' : 'تبدأ '}${relTime(at)}` : (a.status === 'مستمر' ? 'حلقة جديدة' : 'إعادة عرض');
    const epText = ep ? `الحلقة ${ep}` : (a.status === 'مستمر' ? 'حلقة جديدة' : 'إعادة عرض');
    const sub = at ? `${epText} · ${label} · ${formatTime(at)}` : `${epText} · ${(a.genres && a.genres[0]) || ''}`;
    return `
    <div class="schedule-row${aired ? ' is-aired' : ''}" data-open="${a.id}"${ep ? ` data-ep="${esc(ep)}"` : ''} role="button" tabindex="0" aria-label="${esc(a.title)}${ep ? ` — الحلقة ${esc(ep)}` : ''}">
      <span class="s-time"${at ? ` title="${esc(formatDayDate(at))}"` : ''}>${esc(at ? formatTime(at) : fallbackTime)}</span>
      <div class="s-art">${art(a)}</div>
      <div class="s-info">
        <h4>${a.title}</h4>
        <span>${esc(sub)}</span>
      </div>
      <span class="s-badge${aired ? ' is-aired' : ''}">${at ? (aired ? 'صدرت' : 'قادمة') : 'منصة رسمية'}</span>
    </div>`;
  }).join('') : `<div class="schedule-empty">لا حلقات مجدولة يوم ${esc(activeDay)}${SCHEDULE.length ? ' حسب جدول البث الحالي.' : '.'}</div>`;
}
function initSchedule() {
  renderDayTabs();
  renderSchedule();
  dayTabsEl.addEventListener('click', e => {
    const tab = e.target.closest('[data-day]');
    if (!tab) return;
    activeDay = tab.dataset.day;
    renderDayTabs();
    renderSchedule();
  });
}

/* ------------------------- LATEST EPISODES (daily-updated airing feed) ------------------------- */
const latestGridEl = $('#latest-grid');
function initLatest() {
  if (!latestGridEl) return;
  const noteEl = $('#latest-note');
  const now = Date.now();
  const aired = SCHEDULE.filter(e => e.at * 1000 <= now).slice().reverse();
  const upcoming = SCHEDULE.filter(e => e.at * 1000 > now);
  const picks = [];
  const seenAnime = new Set();
  /* Newest aired episodes first — one card per anime so batch releases don't flood the row. */
  for (const e of aired) { if (seenAnime.has(e.animeId)) continue; seenAnime.add(e.animeId); picks.push(e); if (picks.length >= 10) break; }
  for (const e of upcoming) { if (picks.length >= 10) break; if (seenAnime.has(e.animeId)) continue; seenAnime.add(e.animeId); picks.push(e); }
  if (!picks.length) {
    latestGridEl.innerHTML = `<div class="latest-empty">لا توجد حلقات في جدول البث حاليًا. أضف روابط الحلقات من <a href="/admin" target="_blank" rel="noopener"><strong>لوحة التحكم</strong></a> وستظهر هنا فورًا.</div>`;
    if (noteEl) noteEl.textContent = '';
    return;
  }
  latestGridEl.innerHTML = picks.map(e => {
    const a = byId(e.animeId);
    if (!a) return '';
    const isPast = e.at * 1000 <= now;
    const when = isPast ? `صدرت ${relTime(e.at)}` : `تبدأ ${relTime(e.at)}`;
    return `
    <article class="latest-card" data-open="${a.id}" data-ep="${esc(e.ep)}" tabindex="0" role="button" aria-label="${esc(a.title)} — الحلقة ${esc(e.ep)}">
      <div class="latest-media">
        ${art(a)}
        <span class="latest-ep">الحلقة ${esc(e.ep)}</span>
        <span class="latest-state${isPast ? ' aired' : ''}">${isPast ? 'جديدة' : 'قريبًا'}</span>
      </div>
      <div class="latest-body">
        <h3>${a.title}</h3>
        <span class="latest-meta">${esc(when)} · ${esc(formatDayDate(e.at))} ${esc(formatTime(e.at))}</span>
      </div>
    </article>`;
  }).join('');
  if (noteEl) {
    const syncTxt = DATA_META.syncedAt ? (() => { try { return new Intl.DateTimeFormat('ar', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(DATA_META.syncedAt)); } catch (err) { return ''; } })() : '';
    noteEl.textContent = `جدول البث يُحدَّث تلقائيًا كل يوم من AniList${syncTxt ? ` · آخر مزامنة: ${syncTxt}` : ''}. الروابط تُضاف من لوحة التحكم.`;
  }
}

/* ------------------------- ARTICLES ------------------------- */
function initArticles() {
  $('#article-grid').innerHTML = ARTICLES.map((a, i) => `
    <article class="article-card" data-article="${i}" tabindex="0" role="button" aria-label="${a.title}">
      <div class="article-thumb">
        ${art(a)}
        <span class="article-cat">${a.cat}</span>
      </div>
      <div class="article-body">
        <h3>${a.title}</h3>
        <p>${a.excerpt}</p>
        <div class="article-meta"><span>${a.date}</span><span>قراءة ${a.read}</span></div>
      </div>
    </article>`).join('');
}

/* ------------------------- API + AUTH ------------------------- */
let authUser = null;
let authChecked = false;
let authAvailable = false;
let googleEnabled = false;

async function api(path, opts = {}) {
  let res;
  try {
    res = await fetch(path, {
      credentials: 'same-origin',
      ...opts,
      headers: { ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) }
    });
  } catch (e) {
    const err = new Error('تعذّر الاتصال بالخادم. شغّل الموقع عبر npm start.');
    err.code = 'network';
    throw err;
  }
  let data = null;
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) {
    const err = new Error((data && data.error) || 'حدث خطأ غير متوقع.');
    err.code = data && data.code;
    err.status = res.status;
    err.data = data || {};
    throw err;
  }
  return data || {};
}

const initials = name => {
  const s = String(name || '').trim().replace(/^@/, '');
  return s ? Array.from(s)[0].toUpperCase() : '؟';
};

function syncAuthUI() {
  const openBtn = $('#auth-open-btn');
  const box = $('#account-box');
  if (!openBtn || !box) return;
  if (authUser) {
    openBtn.hidden = true;
    box.hidden = false;
    const nameEl = $('#account-name');
    const avEl = $('#account-avatar');
    if (nameEl) { nameEl.textContent = authUser.name; nameEl.title = authUser.email || authUser.name; }
    if (avEl) avEl.textContent = initials(authUser.name);
  } else {
    openBtn.hidden = false;
    box.hidden = true;
  }
  renderComposer();
}

async function initAuth() {
  const q = new URLSearchParams(location.search);
  if (q.get('auth') === 'google') {
    const status = q.get('status');
    if (status === 'ok') toast('تم تسجيل الدخول عبر Google ✓');
    else if (status === 'unconfigured') toast('تسجيل الدخول عبر Google غير مفعّل بعد — أضف GOOGLE_CLIENT_ID و GOOGLE_CLIENT_SECRET في .env');
    else if (status === 'unverified') toast('تعذّر التحقق من بريد Google.');
    else toast('فشل تسجيل الدخول عبر Google. حاول مجددًا.');
    history.replaceState(null, '', location.pathname + location.hash);
  }
  /* Deep link from the episode page: /?auth=login opens the sign-in modal directly. */
  const wanted = q.get('auth');
  if (wanted === 'login' || wanted === 'register' || wanted === 'signup') {
    const view = wanted === 'login' ? 'login' : 'register';
    setTimeout(() => openAuth(view), 250);
    history.replaceState(null, '', location.pathname + location.hash);
  }
  try {
    const data = await api('/api/auth/me');
    authAvailable = true;
    authUser = data.user || null;
    googleEnabled = !!data.google;
  } catch (e) {
    authAvailable = false;
    authUser = null;
    googleEnabled = false;
  }
  authChecked = true;
  syncAuthUI();
}

const authModalEl = $('#auth-modal');
const authContentEl = $('#auth-content');
let authView = 'login';
let authEmail = '';
let authPrefillName = '';
let authDevCode = '';
let authLastFocus = null;
let resendTimer = null;

function setAuthError(msg) {
  const el = $('.auth-error', authContentEl);
  if (!el) return;
  if (msg) { el.textContent = msg; el.hidden = false; } else { el.hidden = true; el.textContent = ''; }
}

function googleButtonHTML() {
  return `<button type="button" class="btn auth-google" data-google>
    <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.3 4.3-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
    <span>المتابعة عبر Google</span>
  </button>`;
}

function authViewHTML() {
  const email = esc(authEmail);
  if (authView === 'verify') {
    return `
      <h3 class="auth-title" id="auth-title">تأكيد البريد الإلكتروني</h3>
      <p class="auth-lead">أرسلنا رمزًا من 6 أرقام إلى <strong dir="ltr">${email}</strong><br />أدخله لتأكيد حسابك وتبدأ التعليق على الحلقات.</p>
      <div class="auth-dev"${authDevCode ? '' : ' hidden'}>وضع التطوير (SMTP غير مفعّل): رمزك هو <code>${esc(authDevCode)}</code></div>
      <form class="auth-form" id="auth-form" data-view="verify" novalidate>
        <label class="field"><span>رمز التحقق</span>
          <input class="otp-input" name="code" type="text" inputmode="numeric" pattern="\\d{6}" maxlength="6" autocomplete="one-time-code" placeholder="000000" required autofocus />
        </label>
        <p class="auth-error" role="alert" hidden></p>
        <button class="btn btn-primary auth-submit" type="submit">تأكيد الرمز</button>
      </form>
      <p class="auth-foot">لم يصلك الرمز؟ <button type="button" class="auth-link" data-resend>إعادة إرسال الرمز</button></p>
      <p class="auth-foot"><button type="button" class="auth-link" data-auth-switch="register">تغيير البريد / حساب جديد</button></p>`;
  }
  if (authView === 'register') {
    return `
      <h3 class="auth-title" id="auth-title">إنشاء حساب</h3>
      <p class="auth-lead">أنشئ حسابك بالبريد أو Google، وأكّد بريدك برمز التحقق لتبدأ التعليق على الحلقات.</p>
      ${googleButtonHTML()}
      <div class="auth-divider"><span>أو بالبريد الإلكتروني</span></div>
      <form class="auth-form" id="auth-form" data-view="register" novalidate>
        <label class="field"><span>الاسم</span><input name="name" type="text" maxlength="40" autocomplete="name" placeholder="اسمك" value="${esc(authPrefillName)}" required autofocus /></label>
        <label class="field"><span>البريد الإلكتروني</span><input name="email" type="email" dir="ltr" autocomplete="email" placeholder="you@example.com" value="${esc(authEmail)}" required /></label>
        <label class="field"><span>كلمة المرور</span><input name="password" type="password" dir="ltr" autocomplete="new-password" placeholder="كلمة المرور" minlength="8" maxlength="200" required /><small>8 أحرف على الأقل.</small></label>
        <p class="auth-error" role="alert" hidden></p>
        <button class="btn btn-primary auth-submit" type="submit">إنشاء الحساب وإرسال الرمز</button>
      </form>
      <p class="auth-foot">لديك حساب بالفعل؟ <button type="button" class="auth-link" data-auth-switch="login">تسجيل الدخول</button></p>`;
  }
  return `
    <h3 class="auth-title" id="auth-title">تسجيل الدخول</h3>
    <p class="auth-lead">ادخل إلى حسابك للتعليق على الحلقات وحفظ اسمك مع تعليقاتك.</p>
    ${googleButtonHTML()}
    <div class="auth-divider"><span>أو بالبريد الإلكتروني</span></div>
    <form class="auth-form" id="auth-form" data-view="login" novalidate>
      <label class="field"><span>البريد الإلكتروني</span><input name="email" type="email" dir="ltr" autocomplete="email" placeholder="you@example.com" value="${esc(authEmail)}" required autofocus /></label>
      <label class="field"><span>كلمة المرور</span><input name="password" type="password" dir="ltr" autocomplete="current-password" placeholder="••••••••" required /></label>
      <p class="auth-error" role="alert" hidden></p>
      <button class="btn btn-primary auth-submit" type="submit">تسجيل الدخول</button>
    </form>
    <p class="auth-foot">ليس لديك حساب؟ <button type="button" class="auth-link" data-auth-switch="register">أنشئ حسابًا</button></p>`;
}

function renderAuth() {
  if (!authContentEl) return;
  clearInterval(resendTimer);
  authContentEl.innerHTML = authViewHTML();
  const focusEl = $('[autofocus]', authContentEl) || $('input', authContentEl);
  if (focusEl) setTimeout(() => focusEl.focus(), 40);
}

function openAuth(view = 'login', opts = {}) {
  if (!authChecked) { toast('جارٍ التحقق من حالة الحساب…'); return; }
  if (!authAvailable) { toast('الخدمة غير متاحة — شغّل الموقع عبر npm start لتسجيل الدخول والتعليق.'); return; }
  authLastFocus = document.activeElement;
  authView = view === 'register' ? 'register' : view === 'verify' ? 'verify' : 'login';
  authEmail = opts.email || '';
  authPrefillName = opts.name || '';
  authDevCode = opts.devCode || '';
  authModalEl.hidden = false;
  renderAuth();
}

function closeAuthModal() {
  if (!authModalEl || authModalEl.hidden) return;
  authModalEl.hidden = true;
  clearInterval(resendTimer);
  authDevCode = '';
  if (authLastFocus && authLastFocus.focus) authLastFocus.focus();
}

function startResendCooldown(seconds) {
  clearInterval(resendTimer);
  let left = Math.max(0, Math.ceil(Number(seconds) || 0));
  const update = () => {
    const b = $('[data-resend]', authContentEl);
    if (!b) { clearInterval(resendTimer); return; }
    if (left <= 0) {
      clearInterval(resendTimer);
      b.disabled = false;
      b.textContent = 'إعادة إرسال الرمز';
      return;
    }
    b.disabled = true;
    b.textContent = `إعادة الإرسال (${left})`;
    left -= 1;
  };
  update();
  if (left > 0) resendTimer = setInterval(update, 1000);
}

async function resendOtp(btn) {
  if (btn.disabled) return;
  btn.disabled = true;
  setAuthError('');
  try {
    const data = await api('/api/auth/resend', { method: 'POST', body: JSON.stringify({ email: authEmail }) });
    if (data.devCode) {
      authDevCode = data.devCode;
      const dev = $('.auth-dev', authContentEl);
      if (dev) { dev.hidden = false; dev.innerHTML = `وضع التطوير (SMTP غير مفعّل): رمزك هو <code>${esc(authDevCode)}</code>`; }
    }
    toast('تم إرسال رمز تحقق جديد ✓');
    startResendCooldown(data.retryAfter || 45);
  } catch (err) {
    setAuthError(err.message);
    if (err.retryAfter) startResendCooldown(err.retryAfter);
    else btn.disabled = false;
  }
}

authModalEl.addEventListener('click', e => {
  if (e.target.closest('[data-close-auth]')) { closeAuthModal(); return; }
  const sw = e.target.closest('[data-auth-switch]');
  if (sw) {
    setAuthError('');
    authDevCode = '';
    authPrefillName = '';
    if (sw.dataset.authSwitch === 'register') authView = 'register';
    else { authView = 'login'; authEmail = ''; }
    renderAuth();
    return;
  }
  if (e.target.closest('[data-google]')) {
    if (!googleEnabled) { toast('تسجيل الدخول عبر Google غير مفعّل بعد — أضف GOOGLE_CLIENT_ID و GOOGLE_CLIENT_SECRET في .env'); return; }
    window.location.href = '/api/auth/google';
    return;
  }
  const resend = e.target.closest('[data-resend]');
  if (resend) resendOtp(resend);
});

authModalEl.addEventListener('submit', async e => {
  const form = e.target.closest('#auth-form');
  if (!form) return;
  e.preventDefault();
  const view = form.dataset.view;
  const fd = new FormData(form);
  const btn = $('.auth-submit', form);
  const setBusy = busy => { if (btn) { btn.disabled = busy; btn.textContent = busy ? 'جارٍ…' : btn.dataset.label || btn.textContent; } };
  if (btn && !btn.dataset.label) btn.dataset.label = btn.textContent;
  setAuthError('');
  const email = String(fd.get('email') || '').trim().toLowerCase();
  const password = String(fd.get('password') || '');
  const name = String(fd.get('name') || '').trim();
  const code = String(fd.get('code') || '').trim();
  setBusy(true);
  try {
    if (view === 'register') {
      const data = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password }) });
      authEmail = data.email || email;
      authView = 'verify';
      authDevCode = data.devCode || '';
      renderAuth();
      toast('أرسلنا رمز التحقق إلى بريدك ✓');
      return;
    }
    if (view === 'verify') {
      if (!/^\d{6}$/.test(code)) {
        setAuthError('أدخل الرمز المكوّن من 6 أرقام.');
        setBusy(false);
        const inp = $('input[name="code"]', form);
        if (inp) inp.focus();
        return;
      }
      const data = await api('/api/auth/verify', { method: 'POST', body: JSON.stringify({ email: authEmail, code }) });
      authUser = data.user;
      authAvailable = true;
      authEmail = '';
      closeAuthModal();
      syncAuthUI();
      toast('تم تأكيد بريدك وتسجيل الدخول ✓');
      return;
    }
    const data = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    authUser = data.user;
    authAvailable = true;
    authEmail = '';
    closeAuthModal();
    syncAuthUI();
    toast(`أهلًا ${authUser.name} ✓`);
  } catch (err) {
    if (err.code === 'unverified') {
      authEmail = err.data.email || email;
      authView = 'verify';
      authDevCode = '';
      renderAuth();
      toast('أكّد بريدك برمز التحقق أولًا');
      return;
    }
    if (err.status === 429 && err.data && err.data.needsVerification) {
      authEmail = err.data.email || email;
      authView = 'verify';
      authDevCode = '';
      renderAuth();
      setAuthError(err.message);
      startResendCooldown(err.data.retryAfter || 30);
      return;
    }
    setAuthError(err.message);
    if (btn) { btn.disabled = false; btn.textContent = btn.dataset.label || btn.textContent; }
  }
});

function initAuthUI() {
  const openBtn = $('#auth-open-btn');
  const logoutBtn = $('#logout-btn');
  if (openBtn) openBtn.addEventListener('click', () => openAuth('login'));
  if (logoutBtn) logoutBtn.addEventListener('click', async () => {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch (e) {}
    authUser = null;
    syncAuthUI();
    toast('تم تسجيل الخروج');
  });
}

/* ------------------------- MODAL + WATCH / EPISODES ------------------------- */
const modalEl = $('#modal');
const modalContentEl = $('#modal-content');
let lastFocusEl = null;

const PLAY = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M8 5.2v13.6c0 .8.9 1.3 1.6.9l10.5-6.8c.6-.4.6-1.3 0-1.7L9.6 4.3C8.9 3.9 8 4.4 8 5.2z"/></svg>';

let modalAnime = null;
let selectedEp = -1;
let playerServerIdx = 0;
let currentSources = [];
let epShown = 0;
const EP_PAGE = 24;
const epCache = {};

const PAID_PLATFORMS = new Set([
  'crunchyroll', 'netflix', 'amazon prime video', 'prime video', 'hulu',
  'disney plus', 'disney+', 'hidive', 'funimation', 'star+', 'apple tv+', 'crunchyroll store'
]);
function isPaidPlatform(name) {
  return PAID_PLATFORMS.has(String(name || '').trim().toLowerCase());
}
function platformsOf(a) {
  return (infoOf(a.id).platforms || []).filter(p => p && !isPaidPlatform(p.site));
}

/* Build the full episode list for an anime: official stream episodes by number,
   numbered placeholders for the rest, specials (n = 0) first. */
function episodesOf(a) {
  if (epCache[a.id]) return epCache[a.id];
  const inf = infoOf(a.id);
  const total = inf.episodesTotal || 0;
  const byN = new Map();
  const specials = [];
  (inf.streamEps || []).forEach(e => {
    if (e.n > 0) { if (!byN.has(e.n)) byN.set(e.n, e); }
    else specials.push(e);
  });
  let maxN = total;
  byN.forEach((_, n) => { if (n > maxN) maxN = n; });
  /* Episodes referenced by the synced airing schedule always exist in the list,
     even when AniList's episode count lags behind a just-aired episode. */
  SCHEDULE.forEach(e => { if (e.animeId === a.id) { const n = Number(e.ep); if (n > maxN) maxN = n; } });
  const list = [];
  specials.forEach((e, i) => {
    const paid = isPaidPlatform(e.site) || /crunchyroll|netflix|hulu|disneyplus|hidive/i.test(String(e.url || ''));
    list.push({
      n: 0, key: `s${i + 1}`,
      title: (e.title || `حلقة خاصة ${i + 1}`).replace(/^Special\s+(\d+)$/, 'حلقة خاصة $1'),
      thumb: e.thumb || '', url: paid ? '' : (e.url || ''), site: paid ? '' : (e.site || '')
    });
  });
  for (let n = 1; n <= maxN; n++) {
    const s = byN.get(n);
    const paid = s && (isPaidPlatform(s.site) || /crunchyroll|netflix|hulu|disneyplus|hidive/i.test(String(s.url || '')));
    list.push({
      n, key: String(n),
      title: (s && s.title) || '',
      thumb: (s && s.thumb) || '',
      url: paid ? '' : ((s && s.url) || ''),
      site: paid ? '' : ((s && s.site) || '')
    });
  }
  epCache[a.id] = list;
  return list;
}

/* ---- episode server links (sources.js + links added from /admin) ---- */
const SOURCE_MAP = (window.ANINOVA_SOURCES && typeof window.ANINOVA_SOURCES === 'object') ? window.ANINOVA_SOURCES : {};
let DB_SOURCE_MAP = {};
let sourcesLoaded = false;
const SERVER_LABELS = {
  vidlink: 'VidLink (مترجم)', vidfast: 'VidFast (مترجم)', 'vidlink-dub': 'VidLink (مدبلج)',
  mega: 'MEGA', '4shared': '4shared', gdrive: 'Google Drive', mediafire: 'MediaFire',
  youtube: 'YouTube', dailymotion: 'Dailymotion', vk: 'VK', okru: 'OK.ru',
  streamwish: 'StreamWish', filemoon: 'Filemoon', doodstream: 'DoodStream', mixdrop: 'MixDrop',
  voe: 'VOE', vidhide: 'VidHide', uqload: 'UqLoad', direct: 'تشغيل مباشر', custom: 'سيرفر'
};
const HOST_SERVERS = [
  ['mega.nz', 'mega'], ['mega.co.nz', 'mega'], ['4shared.com', '4shared'],
  ['drive.google.com', 'gdrive'], ['docs.google.com', 'gdrive'], ['mediafire.com', 'mediafire'],
  ['youtube.com', 'youtube'], ['youtu.be', 'youtube'], ['dailymotion.com', 'dailymotion'], ['dai.ly', 'dailymotion'],
  ['vk.com', 'vk'], ['vkvideo.ru', 'vk'], ['ok.ru', 'okru'], ['streamwish', 'streamwish'], ['filemoon', 'filemoon'],
  ['doodstream', 'doodstream'], ['dood.', 'doodstream'], ['mixdrop', 'mixdrop'], ['voe.sx', 'voe'],
  ['vidhide', 'vidhide'], ['uqload', 'uqload']
];
function detectServer(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    for (const [needle, key] of HOST_SERVERS) if (host.includes(needle)) return key;
    if (/\.(?:mp4|webm|ogv|m4v)$/i.test(u.pathname)) return 'direct';
    return host;
  } catch (e) { return 'custom'; }
}
function labelForServer(server) {
  if (SERVER_LABELS[server]) return SERVER_LABELS[server];
  return server ? server.charAt(0).toUpperCase() + server.slice(1) : 'سيرفر';
}
function normalizeSourceItem(item) {
  if (!item) return null;
  if (typeof item === 'string') return { server: detectServer(item), url: item.trim() };
  if (typeof item === 'object' && typeof item.url === 'string' && item.url.trim()) {
    const raw = String(item.server || '').trim().toLowerCase();
    return { server: raw || detectServer(item.url), url: item.url.trim(), label: item.label ? String(item.label) : '' };
  }
  return null;
}
function sourcesFor(a, epKey) {
  const out = [];
  const seen = new Set();
  const collect = map => {
    const entry = map && map[a.id];
    if (!entry) return;
    let raw;
    if (Array.isArray(entry)) raw = epKey === '1' ? entry : null;
    else raw = entry[epKey] || entry[String(epKey)];
    if (!Array.isArray(raw)) return;
    raw.forEach(item => {
      const s = normalizeSourceItem(item);
      if (!s || !/^https?:\/\//i.test(s.url)) return;
      const key = `${s.server}|${s.url}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push(s);
    });
  };
  collect(DB_SOURCE_MAP);
  collect(SOURCE_MAP);
  return out;
}
async function loadDbSources() {
  try {
    const data = await api('/api/sources');
    DB_SOURCE_MAP = (data && data.anime && typeof data.anime === 'object') ? data.anime : {};
  } catch (e) {
    DB_SOURCE_MAP = {};
  }
  sourcesLoaded = true;
  refreshSourcesIfOpen();
}
function refreshSourcesIfOpen() {
  const a = modalAnime;
  if (!a || modalEl.hidden) return;
  const list = episodesOf(a);
  if (!list.length) return;
  let initial = 0;
  let any = false;
  for (let i = 0; i < list.length; i++) {
    if (sourcesFor(a, list[i].key).length) { initial = i; any = true; break; }
  }
  if (!any) return;
  if (initial !== selectedEp) {
    epShown = Math.min(Math.max(EP_PAGE, initial + 1), Math.max(1, list.length));
    renderEpList();
    selectEpisode(initial, { scroll: false });
    return;
  }
  const next = sourcesFor(a, list[selectedEp].key);
  if (next.length !== currentSources.length) {
    currentSources = next;
    playerServerIdx = 0;
    renderEpList();
    renderPlayer();
  }
}
function toEmbed(server, url) {
  let u;
  try { u = new URL(url); } catch (e) { return null; }
  let m;
  if (server === 'mega') {
    m = url.match(/mega\.(?:co\.)?nz\/(?:file|embed)\/([A-Za-z0-9_-]+)(?:#([A-Za-z0-9_-]+))?/i)
      || url.match(/mega\.(?:co\.)?nz\/#!([A-Za-z0-9_-]+)(?:!([A-Za-z0-9_-]+))?/i);
    return m ? `https://mega.nz/embed/${m[1]}${m[2] ? '#' + m[2] : ''}` : null;
  }
  if (server === '4shared') {
    if (/4shared\.com\/(?:web\/embed|embed)\//i.test(url)) return url.replace(/^http:/i, 'https:');
    m = u.pathname.match(/\/(?:video|file|audio|photo|zip|office|web\/link\/file)\/([A-Za-z0-9_-]+)/i);
    return m ? `https://www.4shared.com/web/embed/file/${m[1]}/` : null;
  }
  if (server === 'gdrive') {
    m = u.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/) || (u.searchParams.get('id') ? [null, u.searchParams.get('id')] : null);
    return m ? `https://drive.google.com/file/d/${m[1]}/preview` : null;
  }
  if (server === 'youtube') {
    m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i);
    return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : null;
  }
  if (server === 'dailymotion') {
    m = url.match(/dailymotion\.com\/video\/([A-Za-z0-9]+)/i) || url.match(/dai\.ly\/([A-Za-z0-9]+)/i);
    return m ? `https://www.dailymotion.com/embed/video/${m[1]}` : null;
  }
  if (server === 'vk') {
    m = url.match(/vk(?:video)?\.(?:com|ru)\/video(-?\d+)_(\d+)/i);
    return m ? `https://vk.com/video_ext.php?oid=${m[1]}&id=${m[2]}&hd=1` : null;
  }
  if (server === 'okru') {
    m = url.match(/ok\.ru\/video(?:embed)?\/(\d+)/i);
    return m ? `https://ok.ru/videoembed/${m[1]}` : null;
  }
  if (server === 'mediafire' || server === 'direct') return null;
  if (server === 'streamwish' || server === 'filemoon' || server === 'doodstream' || server === 'mixdrop' || server === 'vidhide') {
    const path = u.pathname.replace(/\/+$/, '');
    if (/\/(?:e|embed|iframe)\/[^/]+$/i.test(path)) return url;
    const seg = path.split('/').filter(Boolean).pop();
    return seg ? `${u.origin}/e/${seg}` : url;
  }
  return url;
}
function resolveSource(src) {
  if (!src) return null;
  const embed = toEmbed(src.server, src.url);
  const isDirect = src.server === 'direct' || /\.(?:mp4|webm|ogv|m4v)(?:$|[?#])/i.test(src.url);
  const kind = isDirect ? 'video' : embed ? 'embed' : 'link';
  return { server: src.server, label: src.label || labelForServer(src.server), url: src.url, embed, kind };
}

function renderServerChips() {
  const el = $('#server-list');
  if (!el) return;
  if (!currentSources.length) {
    el.innerHTML = '<span class="server-hint">لا توجد سيرفرات مضافة لهذه الحلقة بعد.</span>';
    return;
  }
  el.innerHTML = currentSources.map((src, i) => {
    const label = src.label || labelForServer(src.server);
    const audio = src.audio === 'ar-dub' ? '<span class="badge audio" dir="auto">مدبلج</span>' : '';
    return `<button type="button" class="server-btn${i === playerServerIdx ? ' active' : ''}" data-play-server="${i}" role="tab" aria-selected="${i === playerServerIdx}" title="${esc(label)}">${esc(label)}${audio}</button>`;
  }).join('');
}

function renderPlayer() {
  const a = modalAnime;
  if (!a) return;
  const stage = $('#player-stage');
  const nowEl = $('#player-now');
  const extEl = $('#player-ext');
  if (!stage) return;
  const list = episodesOf(a);
  const ep = list[selectedEp];
  const watchLink = $('#player-watch-page');
  if (watchLink) {
    if (ep) {
      watchLink.href = watchHref(a.id, ep.key);
      watchLink.hidden = false;
    } else {
      watchLink.hidden = true;
      watchLink.removeAttribute('href');
    }
  }
  renderServerChips();
  stage.classList.toggle('is-empty', !ep || !currentSources.length);
  if (!ep) {
    if (nowEl) nowEl.textContent = 'اختر حلقة لبدء المشاهدة';
    if (extEl) { extEl.hidden = true; extEl.removeAttribute('href'); }
    stage.classList.add('is-empty');
    stage.innerHTML = `<div class="player-empty"><span class="player-empty-icon">${PLAY}</span><strong>اختر حلقة من القائمة</strong><p>ستُشغّل الحلقة هنا عبر السيرفرات المضافة (MEGA، 4shared، Google Drive…).</p></div>`;
    return;
  }
  const epLabel = ep.n ? `الحلقة ${ep.n}` : 'حلقة خاصة';
  const epTitle = ep.title ? ` · ${ep.title}` : '';
  if (!currentSources.length) {
    stage.classList.add('is-empty');
    if (nowEl) nowEl.innerHTML = `<strong>${esc(epLabel)}</strong>${ep.title ? ' · ' + esc(ep.title) : ''} — <span>جاري البحث عن سيرفرات مجانية...</span>`;
    if (extEl) { extEl.hidden = true; extEl.removeAttribute('href'); }
    stage.innerHTML = `<div class="player-empty">
      <span class="player-empty-icon">${PLAY}</span>
      <strong>سيرفرات ${esc(epLabel)} المجانية</strong>
      <p>يمكنك مشاهدة ${esc(epLabel)} من صفحة المشاهدة مباشرة أو إضافة سيرفرات جديدة من <a href="/admin" target="_blank" rel="noopener"><strong>لوحة التحكم</strong></a>.</p>
      <div class="player-empty-actions">
        <a class="btn btn-primary sm" href="${watchHref(a.id, ep.key)}">${PLAY}<span>مشاهدة ${esc(epLabel)} مجانًا</span></a>
      </div>
    </div>`;
    fetch(`/api/watch/${encodeURIComponent(a.id)}/${encodeURIComponent(ep.key)}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (!data || !Array.isArray(data.sources) || !data.sources.length) return;
        if (!modalAnime || modalAnime.id !== a.id) return;
        currentSources = data.sources.map(s => ({ server: s.server || s.provider || '', label: s.label || '', audio: s.audio || '', url: s.src || s.url || '' })).filter(s => s.url);
        if (currentSources.length) {
          playerServerIdx = 0;
          renderServerChips();
          renderPlayer();
        }
      })
      .catch(() => {});
    return;
  }
  playerServerIdx = Math.min(playerServerIdx, currentSources.length - 1);
  const resolved = resolveSource(currentSources[playerServerIdx]);
  if (nowEl) nowEl.innerHTML = `<strong>${esc(epLabel)}</strong>${ep.title ? ' · ' + esc(ep.title) : ''} · <span>${esc(resolved.label)}</span>`;
  if (extEl) {
    extEl.hidden = false;
    extEl.href = resolved.url;
    extEl.innerHTML = resolved.kind === 'video' ? `فتح الملف الأصلي ${EXT}` : `فتح على ${esc(resolved.label)} ${EXT}`;
  }
  if (resolved.kind === 'video') {
    stage.classList.remove('is-empty');
    stage.innerHTML = `<video class="player-video" controls autoplay playsinline preload="metadata" src="${esc(resolved.url)}"></video>`;
  } else if (resolved.kind === 'embed') {
    stage.classList.remove('is-empty');
    stage.innerHTML = `<iframe class="player-frame" src="${esc(resolved.embed)}" title="${esc(epLabel)} — ${esc(resolved.label)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="no-referrer"></iframe>`;
  } else {
    stage.classList.add('is-empty');
    stage.innerHTML = `<div class="player-empty">
      <span class="player-empty-icon">${PLAY}</span>
      <strong>${esc(resolved.label)} لا يدعم التشغيل داخل الموقع</strong>
      <p>افتح الرابط في نافذة جديدة لمشاهدة ${esc(epLabel)} على ${esc(resolved.label)}.</p>
      <div class="player-empty-actions"><a class="btn btn-primary sm" href="${esc(resolved.url)}" target="_blank" rel="noopener noreferrer">فتح على ${esc(resolved.label)} ${EXT}</a></div>
    </div>`;
  }
}

function playTrailer() {
  const a = modalAnime;
  if (!a) return;
  const tr = infoOf(a.id).trailer;
  const stage = $('#player-stage');
  if (!tr || !stage) return;
  stage.classList.remove('is-empty');
  stage.innerHTML = `<iframe class="player-frame" src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(tr.id)}?autoplay=1&rel=0" title="الإعلان الرسمي" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen" allowfullscreen loading="lazy"></iframe>`;
  const nowEl = $('#player-now');
  if (nowEl) nowEl.innerHTML = '<strong>الإعلان الرسمي</strong>';
  const extEl = $('#player-ext');
  if (extEl) {
    extEl.hidden = false;
    extEl.href = `https://www.youtube.com/watch?v=${encodeURIComponent(tr.id)}`;
    extEl.innerHTML = `فتح على YouTube ${EXT}`;
  }
  $$('.server-btn', modalContentEl).forEach(b => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); });
  const wrap = $('#player-wrap');
  if (wrap) wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* T7 — real episode URL on the dedicated watch page (no dead placeholder links). */
function watchHref(slug, key) {
  return `/watch/${encodeURIComponent(slug)}/${encodeURIComponent(key)}`;
}

function epRowHTML(ep, i) {
  const a = modalAnime;
  const label = ep.n ? `الحلقة ${ep.n}` : 'حلقة خاصة';
  const title = ep.title || label;
  const srcs = a ? sourcesFor(a, ep.key) : [];
  const meta = srcs.length
    ? `${srcs.length} سيرفر · ${srcs.slice(0, 2).map(s => esc(labelForServer(s.server))).join(' / ')}${srcs.length > 2 ? ' …' : ''}`
    : (ep.n
        ? (ep.site ? `${esc(ep.site)} · الحلقة ${ep.n}` : `الحلقة ${ep.n} · مشاهدة`)
        : (ep.site ? `${esc(ep.site)} · حلقة خاصة` : 'حلقة خاصة'));
  const num = ep.n ? String(ep.n).padStart(2, '0') : '★';
  const thumb = ep.thumb
    ? `<span class="ep-thumb"><img src="${esc(ep.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" /><i>${num}</i></span>`
    : `<span class="ep-thumb no-img"><i>${num}</i></span>`;
  const active = i === selectedEp;
  const href = a ? watchHref(a.id, ep.key) : '/';
  return `
    <a class="ep-row${active ? ' active' : ''}" href="${href}" data-watch-ep="${esc(ep.key)}" aria-label="مشاهدة ${esc(label)} من ${esc(a ? a.title : '')}" title="مشاهدة ${esc(label)}">
      ${thumb}
      <span class="ep-meta">
        <strong>${esc(title)}</strong>
        <span>${meta}</span>
      </span>
      <span class="ep-play" aria-hidden="true">${PLAY}</span>
    </a>`;
}

function renderEpList() {
  const a = modalAnime;
  if (!a) return;
  const list = episodesOf(a);
  const wrap = $('#ep-list');
  if (!wrap) return;
  wrap.innerHTML = list.slice(0, epShown).map(epRowHTML).join('');
  const more = $('#ep-more');
  if (more) {
    const left = list.length - epShown;
    more.hidden = left <= 0;
    more.textContent = `عرض المزيد (${left} حلقة متبقية)`;
  }
  const cnt = $('#ep-shown-count');
  if (cnt) cnt.textContent = `${Math.min(epShown, list.length)} / ${list.length}`;
}

function selectEpisode(i, opts = {}) {
  const a = modalAnime;
  if (!a) return;
  const list = episodesOf(a);
  if (i < 0 || i >= list.length) return;
  selectedEp = i;
  const ep = list[i];
  currentSources = sourcesFor(a, ep.key);
  playerServerIdx = 0;
  currentComments = [];
  $$('.ep-row', modalContentEl).forEach((row, idx) => {
    row.classList.toggle('active', idx === i);
  });
  renderPlayer();
  loadComments(a.id, ep.key);
  if (opts.scroll !== false) {
    const wrap = $('#player-wrap');
    if (wrap) wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

/* ---- comments ---- */
let currentComments = [];
let commentsSeq = 0;

function timeAgo(iso) {
  const t = new Date(iso).getTime();
  if (!isFinite(t)) return '';
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (s < 45) return 'الآن';
  const m = Math.floor(s / 60);
  if (m < 60) return m === 1 ? 'قبل دقيقة' : m === 2 ? 'قبل دقيقتين' : m <= 10 ? `قبل ${m} دقائق` : `قبل ${m} دقيقة`;
  const h = Math.floor(m / 60);
  if (h < 24) return h === 1 ? 'قبل ساعة' : h === 2 ? 'قبل ساعتين' : h <= 10 ? `قبل ${h} ساعات` : `قبل ${h} ساعة`;
  const d = Math.floor(h / 24);
  if (d < 30) return d === 1 ? 'قبل يوم' : d === 2 ? 'قبل يومين' : d <= 10 ? `قبل ${d} أيام` : `قبل ${d} يومًا`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return mo === 1 ? 'قبل شهر' : mo === 2 ? 'قبل شهرين' : mo <= 10 ? `قبل ${mo} أشهر` : `قبل ${mo} شهرًا`;
  const y = Math.floor(mo / 12);
  return y === 1 ? 'قبل سنة' : y === 2 ? 'قبل سنتين' : `قبل ${y} سنوات`;
}

function commentHTML(c) {
  const name = (c.user && c.user.name) || 'مستخدم';
  return `<article class="comment">
    <span class="avatar" aria-hidden="true">${esc(initials(name))}</span>
    <div class="comment-main">
      <div class="comment-head"><strong>${esc(name)}</strong><time datetime="${esc(c.createdAt)}">${esc(timeAgo(c.createdAt))}</time></div>
      <p>${esc(c.body)}</p>
    </div>
  </article>`;
}

function renderComments() {
  const listEl = $('#comments-list');
  if (!listEl) return;
  const countEl = $('#comments-count');
  if (countEl) countEl.textContent = currentComments.length ? `(${currentComments.length})` : '';
  if (!currentComments.length) {
    listEl.innerHTML = '<div class="comments-state">لا توجد تعليقات على هذه الحلقة بعد — كن أول من يعلّق.</div>';
    return;
  }
  listEl.innerHTML = currentComments.map(commentHTML).join('');
}

async function loadComments(animeId, epKey) {
  const seq = ++commentsSeq;
  const listEl = $('#comments-list');
  if (listEl) listEl.innerHTML = '<div class="comments-state">جارٍ تحميل التعليقات…</div>';
  const countEl = $('#comments-count');
  if (countEl) countEl.textContent = '';
  try {
    const data = await api(`/api/comments?anime=${encodeURIComponent(animeId)}&ep=${encodeURIComponent(epKey)}`);
    if (seq !== commentsSeq) return;
    currentComments = data.comments || [];
    renderComments();
  } catch (err) {
    if (seq !== commentsSeq) return;
    currentComments = [];
    if (listEl) listEl.innerHTML = `<div class="comments-state">تعذّر تحميل التعليقات — ${esc(err.message)}</div>`;
  }
}

function renderComposer() {
  const box = $('#comment-composer');
  if (!box) return;
  if (!authChecked) { box.innerHTML = '<div class="comments-state">جارٍ التحقق من الحساب…</div>'; return; }
  if (!authAvailable) {
    box.innerHTML = '<div class="comments-state">التعليقات تحتاج تشغيل الخادم: <code dir="ltr">npm start</code> ثم افتح الموقع عبر الرابط الذي يظهر في الطرفية.</div>';
    return;
  }
  if (!authUser) {
    box.innerHTML = `<div class="comment-cta"><p>سجّل الدخول أو أنشئ حسابًا وأكّد بريدك الإلكتروني برمز التحقق لتتمكن من التعليق على الحلقة.</p><button type="button" class="btn btn-primary sm" data-auth-open="login">تسجيل الدخول للتعليق</button></div>`;
    return;
  }
  const ep = modalAnime ? episodesOf(modalAnime)[selectedEp] : null;
  const where = ep ? (ep.n ? `الحلقة ${ep.n}` : 'الحلقة الخاصة') : 'الحلقة';
  box.innerHTML = `<form class="comment-form" id="comment-form" novalidate>
    <span class="avatar" aria-hidden="true">${esc(initials(authUser.name))}</span>
    <div class="comment-form-main">
      <textarea id="comment-input" name="body" rows="3" maxlength="2000" placeholder="اكتب تعليقك على ${esc(where)}…" aria-label="نص التعليق" required></textarea>
      <div class="comment-form-foot">
        <span class="comment-hint" id="comment-hint">0 / 2000</span>
        <span class="comment-error" id="comment-error" role="alert" hidden></span>
        <button type="submit" class="btn btn-primary sm" id="comment-submit">نشر التعليق</button>
      </div>
    </div>
  </form>`;
}

modalContentEl.addEventListener('click', e => {
  /* T7 — episode rows are real <a href="/watch/:slug/:n"> links; let the browser navigate. */
  const srvBtn = e.target.closest('[data-play-server]');
  if (srvBtn) { playerServerIdx = +srvBtn.dataset.playServer; renderPlayer(); return; }
  if (e.target.closest('[data-trailer-play]')) { playTrailer(); return; }
  if (e.target.closest('[data-ep-more]')) { epShown += EP_PAGE; renderEpList(); return; }
  const authBtn = e.target.closest('[data-auth-open]');
  if (authBtn) { openAuth(authBtn.dataset.authOpen || 'login'); return; }
});

modalContentEl.addEventListener('input', e => {
  if (e.target && e.target.id === 'comment-input') {
    const hint = $('#comment-hint');
    if (hint) hint.textContent = `${e.target.value.length} / 2000`;
  }
});

modalContentEl.addEventListener('submit', async e => {
  const form = e.target.closest('#comment-form');
  if (!form) return;
  e.preventDefault();
  if (!modalAnime || selectedEp < 0) return;
  const ep = episodesOf(modalAnime)[selectedEp];
  if (!ep) return;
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
    const data = await api('/api/comments', { method: 'POST', body: JSON.stringify({ anime: modalAnime.id, ep: ep.key, body }) });
    if (modalAnime && selectedEp >= 0 && episodesOf(modalAnime)[selectedEp] === ep) {
      currentComments.unshift(data.comment);
      renderComments();
      renderComposer();
      const next = $('#comment-input');
      if (next) next.focus();
      toast('تم نشر تعليقك ✓');
    }
  } catch (err) {
    if (err.status === 401) { authUser = null; syncAuthUI(); return; }
    showErr(err.message || 'تعذّر نشر التعليق.');
    btn.disabled = false;
    btn.textContent = 'نشر التعليق';
  }
});

function openModal(id, opts = {}) {
  const a = byId(id);
  if (!a) return false;
  lastFocusEl = document.activeElement;
  modalAnime = a;
  selectedEp = -1;
  playerServerIdx = 0;
  currentSources = [];
  currentComments = [];
  const inf = infoOf(a.id);
  const fav = favs.has(a.id);
  const total = inf.episodesTotal || 0;
  const epsChip = total ? `${total} حلقة` : `${a.eps} حلقة`;
  const list = episodesOf(a);
  let initial = -1;
  if (opts.epKey) initial = list.findIndex(e => e.key === String(opts.epKey));
  if (initial < 0) {
    initial = 0;
    for (let i = 0; i < list.length; i++) { if (sourcesFor(a, list[i].key).length) { initial = i; break; } }
  }
  epShown = Math.min(Math.max(EP_PAGE, initial + 1), Math.max(1, list.length));
  /* T7 — "شاهد الآن" -> episode 1 on the dedicated watch page, and the initial episode URL. */
  const ep1 = list.find(e => e.key === '1') || list[0] || null;
  const watchNowHref = ep1 ? watchHref(a.id, ep1.key) : '';
  const initialEp = initial >= 0 ? list[initial] : null;
  const plats = platformsOf(a);
  modalContentEl.innerHTML = `
    <div class="modal-grid">
      <div class="modal-art">${art(a)}</div>
      <div class="modal-info">
        <h3 id="modal-title">${a.title}</h3>
        <div class="modal-en">${a.en}</div>
        <div class="modal-chips">
          <span class="mini-chip star">${STAR}${a.rating}</span>
          <span class="mini-chip">${a.type}</span>
          <span class="mini-chip">${inf.year || a.year}</span>
          <span class="mini-chip">${epsChip}</span>
          <span class="mini-chip ${a.status === 'مستمر' ? 'live' : ''}">${a.status}</span>
          ${a.dub ? '<span class="mini-chip dub">مدبلج بالعربية</span>' : ''}
          ${inf.nextEpisode && inf.nextAiringAt ? `<span class="mini-chip next-air" title="${esc(formatDayDate(inf.nextAiringAt))} ${esc(formatTime(inf.nextAiringAt))}">الحلقة ${esc(inf.nextEpisode)} · ${esc(relTime(inf.nextAiringAt))}</span>` : ''}
        </div>
        <p class="syn">${a.syn}</p>
        <div class="modal-sub">التصنيفات</div>
        <div class="modal-chips">${a.genres.map(g => `<span class="tag">${g}</span>`).join('')}</div>
        <div class="modal-actions">
          ${watchNowHref ? `<a class="btn btn-primary sm watch-now" href="${watchNowHref}">${PLAY}<span>شاهد الآن</span></a>` : ''}
          <button class="btn ${fav ? 'btn-ghost' : 'btn-primary'} sm fav-toggle" data-fav="${a.id}" type="button"><span class="fav-label">${fav ? 'في قائمتي ✓' : 'أضف إلى قائمتي'}</span></button>
        </div>
        <p class="modal-note">شاهد الحلقات مجانًا عبر السيرفرات المتاحة أو أضف روابط إضافية من <a href="/admin" target="_blank" rel="noopener"><strong>لوحة التحكم</strong></a> وملف <code dir="ltr">sources.js</code>.</p>
      </div>
    </div>
    <div class="modal-watch">
      <div class="modal-sub">المشاهدة <span class="watch-sub">سيرفرات متعددة</span></div>
      <div class="player-wrap" id="player-wrap">
        <div class="player-stage" id="player-stage"></div>
        <div class="player-bar">
          <div class="player-now" id="player-now">اختر حلقة لبدء المشاهدة</div>
          <div class="player-tools">
            <button type="button" class="btn btn-ghost sm" data-trailer-play ${inf.trailer ? '' : 'hidden'}>الإعلان الرسمي</button>
            <a class="btn btn-ghost sm" id="player-ext" target="_blank" rel="noopener noreferrer" hidden></a>
            <a class="btn btn-ghost sm" id="player-watch-page" ${initialEp ? `href="${watchHref(a.id, initialEp.key)}"` : 'hidden'}>صفحة الحلقة</a>
          </div>
        </div>
      </div>
      <aside class="ad ad-player" data-ad-slot="player" aria-label="مساحة إعلانية">
        <span class="ad-label">إعلان</span>
        <div class="ad-mount"></div>
      </aside>
      <div class="server-row">
        <span class="server-row-label">السيرفرات</span>
        <div class="server-list" id="server-list" role="tablist" aria-label="سيرفرات الحلقة"></div>
      </div>
      <div class="ep-head">
        <div class="modal-sub">الحلقات <span class="ep-count" id="ep-shown-count"></span></div>
      </div>
      <div class="ep-list" id="ep-list"></div>
      <button type="button" class="btn btn-ghost sm ep-more" id="ep-more" data-ep-more hidden></button>
      <section class="comments-section" id="comments-section" aria-label="التعليقات">
        <div class="comments-head"><div class="modal-sub">التعليقات <span class="comments-count" id="comments-count"></span></div></div>
        <div id="comment-composer"></div>
        <div class="comments-list" id="comments-list"></div>
      </section>
    </div>`;
  modalEl.hidden = false;
  document.body.style.overflow = 'hidden';
  if (opts.history !== false) {
    const path = `/anime/${encodeURIComponent(a.id)}`;
    if (location.pathname !== path) {
      try { history.pushState({ animeId: a.id }, '', path); } catch (e) {}
    }
  }
  renderEpList();
  mountAdsIn(modalContentEl);
  renderComposer();
  if (list.length) selectEpisode(initial, { scroll: false });
  $('.modal-close', modalEl).focus();
  return true;
}
function closeModal(opts = {}) {
  if (modalEl.hidden) return;
  modalEl.hidden = true;
  document.body.style.overflow = '';
  modalAnime = null;
  selectedEp = -1;
  currentSources = [];
  currentComments = [];
  commentsSeq++;
  if (opts.history !== false && /^\/anime\/[^/]+\/?$/i.test(location.pathname)) {
    try { history.pushState(null, '', '/'); } catch (e) {}
  }
  if (lastFocusEl && lastFocusEl.focus) lastFocusEl.focus();
}
function openDeepLink() {
  const m = /^\/anime\/([a-z0-9_-]+)\/?$/i.exec(location.pathname);
  if (m && byId(m[1])) {
    let epKey = '';
    try { epKey = new URLSearchParams(location.search).get('ep') || ''; } catch (e) {}
    openModal(m[1], { history: false, epKey: epKey || undefined });
  }
}
window.addEventListener('popstate', () => {
  const m = /^\/anime\/([a-z0-9_-]+)\/?$/i.exec(location.pathname);
  if (m && byId(m[1])) {
    if (modalEl.hidden || !modalAnime || modalAnime.id !== m[1]) openModal(m[1], { history: false });
  } else if (!modalEl.hidden) {
    closeModal({ history: false });
  }
});

/* ------------------------- GLOBAL CLICK / KEY HANDLERS ------------------------- */
document.addEventListener('click', e => {
  const favBtn = e.target.closest('[data-fav]');
  if (favBtn) { e.preventDefault(); e.stopPropagation(); toggleFav(favBtn.dataset.fav); return; }
  if (e.target.closest('[data-close-modal]')) { closeModal(); return; }
  const openEl = e.target.closest('[data-open]');
  if (openEl) {
    if (openEl.tagName === 'A') {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // open in new tab works
      e.preventDefault();
    }
    openModal(openEl.dataset.open, openEl.dataset.ep ? { epKey: openEl.dataset.ep } : {});
    return;
  }
  const article = e.target.closest('[data-article]');
  if (article) { toast('صفحة المقال — نموذج تصميم (اربطها بصفحة/مقال حقيقي)'); return; }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (authModalEl && !authModalEl.hidden) { closeAuthModal(); return; }
    closeModal();
    closeMobileMenu();
    return;
  }
  if (e.key === 'Enter' || e.key === ' ') {
    const t = e.target;
    if (t && t.matches && t.matches('[data-open], [data-article]')) {
      if (t.matches('.anime-card') && e.target.closest('[data-fav]')) return;
      e.preventDefault();
      t.click();
    }
  }
});

/* ------------------------- HEADER / NAV ------------------------- */
const headerEl = $('#site-header');
const navEl = $('#main-nav');
const menuBtn = $('#menu-btn');
const navLinks = $$('a', navEl);

function closeMobileMenu() {
  navEl.classList.remove('open');
  menuBtn.setAttribute('aria-expanded', 'false');
}
menuBtn.addEventListener('click', () => {
  const open = navEl.classList.toggle('open');
  menuBtn.setAttribute('aria-expanded', String(open));
});
navLinks.forEach(a => a.addEventListener('click', closeMobileMenu));

function initNavScroll() {
  const sectionIds = ['home', 'latest', 'trending', 'discover', 'schedule', 'articles'];
  const onScroll = () => {
    headerEl.classList.toggle('scrolled', window.scrollY > 18);
    let current = 'home';
    for (const id of sectionIds) {
      const el = document.getElementById(id);
      if (el && el.getBoundingClientRect().top <= 140) current = id;
    }
    navLinks.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + current));
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

/* ------------------------- MARQUEE ------------------------- */
function initMarquee() {
  const unit = MARQUEE_WORDS.map(w => `<span class="ar">${w}</span><b>✦</b>`).join('');
  $('#marquee-track').innerHTML = unit + unit;
}

/* ------------------------- VISUAL FX ------------------------- */
function initCursorGlow() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const glow = $('#cursor-glow');
  let shown = false;
  window.addEventListener('pointermove', e => {
    glow.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;
    if (!shown) { glow.classList.add('on'); shown = true; }
  }, { passive: true });
}

function initCanvas() {
  const canvas = $('#fx');
  const ctx = canvas.getContext('2d');
  if (!ctx || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let w = 0, h = 0, parts = [];
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

  function resize() {
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round(Math.min(85, Math.max(34, (w * h) / 26000)));
    parts = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      r: Math.random() * 1.5 + .4,
      vx: (Math.random() - .5) * .2, vy: (Math.random() - .5) * .2,
      a: Math.random() * .55 + .2, tw: Math.random() * Math.PI * 2, z: Math.random() * .8 + .2
    }));
  }
  resize();
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointermove', e => {
    pointer.tx = e.clientX - w / 2; pointer.ty = e.clientY - h / 2;
  }, { passive: true });

  let t = 0;
  function draw() {
    t += .012;
    pointer.x += (pointer.tx - pointer.x) * .025;
    pointer.y += (pointer.ty - pointer.y) * .025;
    ctx.clearRect(0, 0, w, h);

    for (const p of parts) {
      p.x += p.vx; p.y += p.vy;
      if (p.x < -12) p.x = w + 12; else if (p.x > w + 12) p.x = -12;
      if (p.y < -12) p.y = h + 12; else if (p.y > h + 12) p.y = -12;
      const px = p.x - pointer.x * p.z * .018, py = p.y - pointer.y * p.z * .018;
      const alpha = p.a * (.55 + .45 * Math.sin(t * 2 + p.tw));
      ctx.beginPath();
      ctx.arc(px, py, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.r > 1.15 ? `rgba(150,225,255,${alpha})` : `rgba(185,170,255,${alpha})`;
      ctx.fill();
    }

    for (let i = 0; i < parts.length; i++) {
      for (let j = i + 1; j < parts.length; j++) {
        const a = parts[i], b = parts[j];
        const dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
        if (d2 < 110 * 110) {
          const al = (1 - Math.sqrt(d2) / 110) * .10;
          ctx.strokeStyle = `rgba(145,170,255,${al})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(a.x - pointer.x * a.z * .018, a.y - pointer.y * a.z * .018);
          ctx.lineTo(b.x - pointer.x * b.z * .018, b.y - pointer.y * b.z * .018);
          ctx.stroke();
        }
      }
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}

function initReveal() {
  const els = $$('[data-reveal]');
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    els.forEach(el => el.classList.add('in'));
    return;
  }
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, { threshold: .1, rootMargin: '0px 0px -36px 0px' });
  els.forEach(el => io.observe(el));
}

function initCounters() {
  const els = $$('[data-count]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const run = el => {
    const target = +el.dataset.count;
    if (reduce) { el.textContent = target; return; }
    const t0 = performance.now(), dur = 1400;
    const step = now => {
      const p = Math.min(1, (now - t0) / dur);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  setTimeout(() => els.forEach(run), 350);
}

function initTilt(cards) {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  cards.forEach(card => {
    if (card.dataset.tilt) return;
    card.dataset.tilt = '1';
    card.addEventListener('pointermove', e => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - .5;
      const py = (e.clientY - r.top) / r.height - .5;
      card.style.transform = `translateY(-6px) perspective(900px) rotateX(${(-py * 6).toFixed(2)}deg) rotateY(${(px * 8).toFixed(2)}deg)`;
    });
    card.addEventListener('pointerleave', () => { card.style.transform = ''; });
  });
}

/* ------------------------- ANCHOR AD ------------------------- */
let anchorClosed = false;
let anchorTimer = null;
function scheduleAnchor() {
  if (anchorClosed) return;
  clearTimeout(anchorTimer);
  anchorTimer = setTimeout(() => {
    if (anchorClosed) return;
    const a = $('#anchor-ad');
    const slot = a ? a.querySelector('[data-ad-slot="anchor"]') : null;
    if (a && slot && !slot.classList.contains('ad-idle')) a.hidden = false;
  }, 1500);
}
function initAnchorAd() {
  const anchor = $('#anchor-ad');
  try { anchorClosed = sessionStorage.getItem('aninova_anchor_closed') === '1'; } catch (e) {}
  $('#anchor-close').addEventListener('click', () => {
    anchorClosed = true;
    clearTimeout(anchorTimer);
    anchor.hidden = true;
    try { sessionStorage.setItem('aninova_anchor_closed', '1'); } catch (e) {}
  });
  if (anchorClosed) { clearTimeout(anchorTimer); return; }
  /* If ads need consent, the anchor waits until activateAds() schedules it. */
  if (!adsConfiguredNow || adsAllowed) scheduleAnchor();
}

/* ------------------------- NEWSLETTER ------------------------- */
function initNewsletter() {
  $('#newsletter').addEventListener('submit', e => {
    e.preventDefault();
    const input = $('#news-email');
    const v = input.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { toast('أدخل بريدًا إلكترونيًا صحيحًا'); input.focus(); return; }
    toast('تم الاشتراك ✓ (تجريبي — اربطه بخدمة بريد)');
    input.value = '';
  });
}

/* ------------------------- ADS ------------------------- */
/* Slots without a real ad (no banner key / AdSense / custom code) are hidden completely —
   no empty "ad space" placeholders. Only live ads (e.g. Adsterra banners or global Social Bar/Popunder) show. */
function mountAd(slotEl, slotName) {
  if (!slotEl) return;
  const mount = slotEl.querySelector('.ad-mount') || slotEl;
  const cfg = window.ANINOVA_ADS || {};
  const isRect = slotName === 'rect';
  const setLive = () => {
    slotEl.classList.remove('ad-idle', 'ad-placeholder');
    slotEl.classList.add('ad-live');
    if (isRect) document.documentElement.classList.remove('no-rect-ad');
    if (slotName === 'top') { const w = slotEl.closest('.ad-top'); if (w) w.hidden = false; }
  };
  const hideSlot = () => {
    mount.innerHTML = '';
    slotEl.classList.add('ad-idle');
    slotEl.classList.remove('ad-placeholder', 'ad-live');
    if (isRect) document.documentElement.classList.add('no-rect-ad');
    if (slotName === 'anchor') { const a = document.getElementById('anchor-ad'); if (a) a.hidden = true; }
    if (slotName === 'top') { const w = slotEl.closest('.ad-top'); if (w) w.hidden = true; }
  };
  if (!adsAllowed) { hideSlot(); return; }
  const custom = cfg.custom && typeof cfg.custom[slotName] === 'string' ? cfg.custom[slotName].trim() : '';
  const client = cfg.adsense && typeof cfg.adsense.client === 'string' ? cfg.adsense.client.trim() : '';
  const slotId = cfg.adsense && cfg.adsense.slots && typeof cfg.adsense.slots[slotName] === 'string' ? cfg.adsense.slots[slotName].trim() : '';
  if (custom) {
    injectAdHTML(mount, custom);
    setLive();
    return;
  }
  const adsterra = adsterraBanner(cfg, slotName);
  if (adsterra) {
    setLive();
    mountAdsterra(mount, slotEl, adsterra);
    return;
  }
  if (client && slotId) {
    mount.innerHTML = `<ins class="adsbygoogle" style="display:block;width:100%" data-ad-client="${esc(client)}" data-ad-slot="${esc(slotId)}" data-ad-format="auto" data-full-width-responsive="true"></ins>`;
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
    setLive();
    return;
  }
  hideSlot();
}

function injectAdHTML(container, html) {
  container.innerHTML = html;
  container.querySelectorAll('script').forEach(old => {
    const s = document.createElement('script');
    Array.from(old.attributes).forEach(a => s.setAttribute(a.name, a.value));
    s.text = old.textContent || '';
    old.replaceWith(s);
  });
}

let adsAllowed = false;
let adsConfiguredNow = false;
const ADS_CONSENT_KEY = 'aninova_ads_consent';

function readAdsConsent() {
  try { return localStorage.getItem(ADS_CONSENT_KEY) || ''; } catch (e) { return ''; }
}
const ADSTERRA_DEFAULT_SIZES = {
  top: { width: 728, height: 90 },
  feed: { width: 300, height: 250 },
  rect: { width: 300, height: 600 },
  anchor: { width: 728, height: 90 },
  player: { width: 300, height: 250 }
};
/* Adsterra banner config: 'KEY' or { key, width, height } per slot. */
function adsterraBanner(cfg, slotName) {
  const raw = cfg && cfg.adsterra && cfg.adsterra.banners ? cfg.adsterra.banners[slotName] : null;
  if (!raw) return null;
  let key = '';
  let width = 0;
  let height = 0;
  if (typeof raw === 'string') key = raw.trim();
  else if (typeof raw === 'object') {
    key = String(raw.key || '').trim();
    width = Math.round(Number(raw.width) || 0);
    height = Math.round(Number(raw.height) || 0);
  }
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(key)) return null;
  const def = ADSTERRA_DEFAULT_SIZES[slotName] || { width: 300, height: 250 };
  return {
    key,
    width: Math.min(1200, Math.max(50, width || def.width)),
    height: Math.min(1200, Math.max(50, height || def.height))
  };
}
function adsterraSlotNames(cfg) {
  return Object.keys(ADSTERRA_DEFAULT_SIZES).filter(slot => adsterraBanner(cfg, slot));
}
function adsterraFrameDoc(b) {
  const opts = JSON.stringify({ key: b.key, format: 'iframe', height: b.height, width: b.width, params: {} });
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}</style></head><body><script type="text\/javascript">atOptions = ${opts};<\/script><script type="text\/javascript" src="https://www.highperformanceformat.com/${encodeURIComponent(b.key)}/invoke.js"><\/script></body></html>`;
}
/* Fixed-size ad units shrink to fit narrow containers (mobile) without overflow. */
function fitAdsterraFrames() {
  $$('[data-adsterra-w]').forEach(box => {
    const w = Number(box.dataset.adsterraW) || 0;
    const h = Number(box.dataset.adsterraH) || 0;
    const frame = box.querySelector('iframe');
    const wrap = box.parentElement;
    if (!w || !h || !frame || !wrap) return;
    const avail = wrap.clientWidth || w;
    const s = Math.max(0.15, Math.min(1, avail / w));
    frame.style.transform = `scale(${s})`;
    box.style.width = Math.round(w * s) + 'px';
    box.style.height = Math.round(h * s) + 'px';
  });
}
function mountAdsterra(mount, slotEl, banner) {
  mount.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'ad-frame-wrap';
  const box = document.createElement('div');
  box.className = 'ad-frame-box';
  box.dataset.adsterraW = String(banner.width);
  box.dataset.adsterraH = String(banner.height);
  const frame = document.createElement('iframe');
  frame.className = 'ad-frame';
  frame.title = 'إعلان';
  frame.setAttribute('scrolling', 'no');
  frame.setAttribute('frameborder', '0');
  frame.style.width = banner.width + 'px';
  frame.style.height = banner.height + 'px';
  frame.srcdoc = adsterraFrameDoc(banner);
  box.appendChild(frame);
  wrap.appendChild(box);
  mount.appendChild(wrap);
  fitAdsterraFrames();
}
function adsConfigured(cfg) {
  const client = cfg.adsense && typeof cfg.adsense.client === 'string' ? cfg.adsense.client.trim() : '';
  const custom = cfg.custom && Object.values(cfg.custom).some(v => typeof v === 'string' && v.trim());
  const globalCode = typeof cfg.global === 'string' && cfg.global.trim();
  const slots = cfg.adsense && cfg.adsense.slots && Object.values(cfg.adsense.slots).some(v => typeof v === 'string' && v.trim());
  return !!(custom || globalCode || adsterraSlotNames(cfg).length || (client && slots));
}

function mountAdsIn(root = document) {
  $$('[data-ad-slot]', root).forEach(el => mountAd(el, el.dataset.adSlot));
}

function injectAdsense(client) {
  if (!client || $('script[data-aninova-adsense]')) return;
  const s = document.createElement('script');
  s.async = true;
  s.dataset.aninovaAdsense = '1';
  s.crossOrigin = 'anonymous';
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
  document.head.appendChild(s);
}

function activateAds(cfg) {
  if (adsAllowed) return;
  adsAllowed = true;
  const client = cfg && cfg.adsense && typeof cfg.adsense.client === 'string' ? cfg.adsense.client.trim() : '';
  injectAdsense(client);
  mountAdsIn(document);
  /* Network-level scripts (Adsterra Popunder / Social Bar, Monetag, ...): loaded once, only after consent. */
  const globalCode = cfg && typeof cfg.global === 'string' ? cfg.global.trim() : '';
  if (globalCode) {
    /* Append at the end of <body> (no hidden wrapper) exactly like the network snippets expect:
       Adsterra Social Bar / Popunder inject their own fixed UI, which must stay visible. */
    let box = document.getElementById('aninova-global-ads');
    if (!box) {
      box = document.createElement('div');
      box.id = 'aninova-global-ads';
      document.body.appendChild(box);
    }
    injectAdHTML(box, globalCode);
  }
  scheduleAnchor();
}

function showCookieBanner(cfg) {
  const banner = $('#cookie-banner');
  if (!banner) { activateAds(cfg); return; }
  banner.hidden = false;
  const finish = value => {
    try { localStorage.setItem(ADS_CONSENT_KEY, value); } catch (e) {}
    banner.hidden = true;
    if (value === 'granted') activateAds(cfg);
  };
  const accept = $('#cookie-accept');
  const decline = $('#cookie-decline');
  if (accept) accept.onclick = () => finish('granted');
  if (decline) decline.onclick = () => finish('denied');
}

function initAds() {
  const cfg = window.ANINOVA_ADS || {};
  adsConfiguredNow = adsConfigured(cfg);
  document.addEventListener('click', e => {
    if (e.target.closest('[data-cookie-reset]')) {
      try { localStorage.removeItem(ADS_CONSENT_KEY); } catch (err) {}
      location.reload();
    }
  });
  if (!adsConfiguredNow) { mountAdsIn(document); return; }
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    if (!adsAllowed) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(fitAdsterraFrames, 120);
  });
  const stored = readAdsConsent();
  if (cfg.consent === false || stored === 'granted') { activateAds(cfg); return; }
  mountAdsIn(document); /* neutral placeholders until the visitor accepts ads cookies */
  if (stored !== 'denied') showCookieBanner(cfg);
}

/* ------------------------- BOOT ------------------------- */
function initSearchFromUrl() {
  let q = '';
  try { q = new URLSearchParams(location.search).get('q') || ''; } catch (e) {}
  if (!q.trim()) return;
  query = q.trim().slice(0, 80);
  searchEl.value = query;
  setTimeout(() => {
    const el = $('#discover');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 400);
}

function boot() {
  $('#year').textContent = new Date().getFullYear();
  $('#stat-anime').dataset.count = ANIME.length;
  $('#stat-genres').dataset.count = Math.max(0, GENRES.length - 1);
  initHero();
  renderTrending();
  initSearchFromUrl();
  initDiscover();
  initGridFirst();
  initSchedule();
  initLatest();
  initArticles();
  initMarquee();
  initNavScroll();
  initAds();
  initAnchorAd();
  initNewsletter();
  initCursorGlow();
  initCanvas();
  initReveal();
  initCounters();
  initAuthUI();
  initAuth();
  syncFavUI();
  loadDbSources().then(openDeepLink);
}

function initGridFirst() {
  renderGrid();
  initTilt($$('.anime-card', trendRowEl));
}

boot();
