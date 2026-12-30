---
title: ANINOVA
emoji: 🎬
colorFrom: indigo
colorTo: cyan
sdk: docker
app_port: 3000
pinned: false
---

# ANINOVA — أنمي نوفا

موقع أنمي عربي (RTL) مع:

- **مشغّل حلقات بسيرفرات متعددة** (MEGA، 4shared، Google Drive، MediaFire، StreamWish، Filemoon، DoodStream، MixDrop، VidHide، Dailymotion، VK، OK.ru، YouTube، ملفات mp4/webm مباشرة… إلخ)
- **لوحة تحكم `/admin`**: أضف روابط الحلقات من المتصفح (بدون تعديل الملفات) + استيراد جماعي JSON + حذف + إحصائيات + إشعار IndexNow
- **حسابات**: إنشاء حساب بالبريد + كلمة المرور، تسجيل دخول/خروج، تأكيد البريد برمز تحقق (6 أرقام) يُرسل عبر SMTP
- **تسجيل الدخول عبر Google** (OAuth 2.0)
- **تعليقات على كل حلقة**: النشر يتطلب حسابًا مؤكد البريد
- **5 مساحات إعلانية**: أعلى الصفحة، بطاقة داخل الشبكة، مستطيل جانبي، شريط سفلي، وبانر أسفل المشغّل — جاهزة لـ Google AdSense أو أي شبكة (Adsterra / Monetag / PropellerAds…) عبر `ads-config.js`، مع شريط موافقة (Consent) وملف `/ads.txt` تلقائي
- **SEO للنشر على Google**: صفحات `/anime/<id>` بروابط نظيفة، عناوين وأوصاف لكل أنمي، Open Graph/Twitter، JSON-LD (WebSite + TVSeries/Movie + Breadcrumb)، `sitemap.xml`، `robots.txt`، محتوى `<noscript>` للزحف، وصفحات حقيقية `/privacy` `/terms` `/about`
- **مكتبة ضخمة وتحديث يومي تلقائي**: أكثر من 2000 أنمي (21 رئيسيًا + مكتبة AniList ببوسترات وأوصاف وتصنيفات وروابط منصات رسمية)، وقسم **«أحدث الحلقات»** + **جدول بث أسبوعي ديناميكي** يُحدَّثان كل يوم تلقائيًا من AniList (أنميات جديدة، حلقات جديدة، مواعيد البث) — مع خدمة `data.js` المخزّنة مؤقتًا وضغط gzip
- **نشر جاهز بـ HTTPS تلقائي**: `Dockerfile` + `docker-compose.yml` + `Caddyfile` + دليل `DEPLOY.md` (VPS + دومين + Caddy + Google Search Console خطوة بخطوة)

---

## 1) التشغيل

المطلوب: **Node.js 22.13 أو أحدث** (تم اختباره على Node 26).

```powershell
cd anime-site
npm install
npm start
```

ثم افتح: <http://localhost:3000> — لوحة التحكم: <http://localhost:3000/admin>

> لا تفتح `index.html` مباشرةً كملف — الحسابات والتعليقات ولوحة التحكم وSEO تحتاج الخادم.
> للتطوير مع إعادة تشغيل تلقائية: `npm run dev`

ملف `.env` جاهز محليًا (تم توليد `APP_SECRET` و`ADMIN_TOKEN` عشوائيًا). انسخ `.env.example` لأي بيئة جديدة.

> **للنشر على دومين حقيقي بـ HTTPS:** راجع [`DEPLOY.md`](DEPLOY.md) — `docker compose up -d --build` مع Caddy يصدر الشهادة تلقائيًا.
>
> أوامر مساعدة: `npm run sync` (مزامنة يومية فورًا) · `npm run catalog` (إعادة بناء المكتبة من AniList) · `npm run seo:check` (فحص SEO والجاهزية).

---

## 2) إضافة الحلقات بالسيرفرات (MEGA / 4shared / …)

### الطريقة الأساسية: لوحة التحكم `/admin`

1. افتح <http://localhost:3000/admin>.
2. أدخل رمز الإدارة الموجود في `.env` تحت `ADMIN_TOKEN` (الرمز الحالي مولّد محليًا؛ غيّره عند النشر).
3. اختر الأنمي، اكتب رقم الحلقة (`1`، `12`… أو `s1` لحلقة خاصة)، اختر السيرفر أو اتركه «اكتشاف تلقائي من الرابط»، والصق الرابط ثم **إضافة الرابط**.
4. الرابط يُحفظ في قاعدة البيانات فورًا ويظهر في المشغّل مباشرة بعد تحديث صفحة الموقع.

من اللوحة أيضًا:

- **استيراد سريع — رابط في كل سطر**: الصق روابط 4shared / MEGA / أي سيرفر سطرًا لكل حلقة بالصيغة `anime_id | الحلقة | الرابط` (أو حمّل ملف `.txt`). السيرفر يُكتشف تلقائيًا من الرابط، وتقدر تزيد اسم السيرفر في خانة رابعة اختياريًا. خاص بـ 4shared: رابط الملف العادي، رابط التضمين `/web/embed/file/…`، أو كود `<iframe>` كامل — الكل يتحول تلقائيًا لمشغّل 4shared داخل الموقع.
- **استيراد دفعة JSON** بنفس صيغة `sources.js` (مع خيار استبدال روابط الأنمي القديمة).
- **حذف** رابطًا واحدًا، أو حذف حلقة/كل روابط أنمي.
- **إحصائيات**: عدد الروابط، الحلقات التي فيها سيرفرات، المستخدمين، التعليقات.
- **إشعار IndexNow** لمحركات Bing/Yandex/Seznam (يتطلب `INDEXNOW_KEY` و`APP_URL` على دومين حقيقي).

> أمان: اللوحة `/admin` نفسها صفحة ثابتة (noindex) لكن كل طلبات الإدارة تتطلب ترويسة `x-admin-token` المطابقة لـ `ADMIN_TOKEN` (مقارنة زمن ثابت + Rate limiting). لا تشارك الرمز، وإذا تسرب غيّره في `.env` وأعد التشغيل.

### الطريقة الثانية: ملف `sources.js` (تُدمج مع روابط اللوحة)

```js
window.ANINOVA_SOURCES = {
  slayer: {
    "1": [
      { server: "mega",    url: "https://mega.nz/file/AbCdEfGh#KeyHere" },
      { server: "4shared", url: "https://www.4shared.com/video/AbCdEfGh/ep1.html" }
    ],
    "2": [
      "https://mega.nz/file/XyZ12345#KeyHere"   // الموقع يكتشف السيرفر من الرابط
    ]
  }
};
```

- `slayer` = معرّف الأنمي كما في `data.js` / `app.js` (مثل `titan`، `frieren`، `onepiece`…).
- `"1"`, `"2"` = رقم الحلقة. الحلقات الخاصة تُكتب `"s1"`, `"s2"`.
- أول سيرفر في القائمة يعمل تلقائيًا، والباقي يظهر كأزرار تحت المشغّل. روابط اللوحة تأتي أولًا ثم تُضاف روابط الملف مع منع التكرار.
- التنسيقات تُحوّل تلقائيًا إلى روابط Embed:
  - **MEGA**: `mega.nz/file/ID#KEY` ← `mega.nz/embed/ID#KEY`.
  - **4shared**: `4shared.com/video/ID/...` ← `4shared.com/web/embed/file/ID/` (رابط `/web/embed/` أو `/embed/` يبقى كما هو، وكود `<iframe src="…">` يُستخرج منه الرابط تلقائيًا).
  - **Google Drive**: `drive.google.com/file/d/ID/view` ← `/preview`.
  - **YouTube / Dailymotion / VK / OK.ru**: تحويل تلقائي لروابط التشغيل المدمج.
  - **StreamWish / Filemoon / DoodStream / MixDrop / VidHide / VOE / UqLoad**: تحويل تلقائي إلى `/e/CODE`.
  - **روابط أخرى**: تُجرَّب داخل iframe مباشرة؛ **MediaFire** يظهر كزر «فتح على MediaFire».
  - `server: "direct"` مع رابط `.mp4` / `.webm` → مشغّل HTML5 مدمج.
- إذا كانت الحلقة بلا سيرفرات، يظهر مكان المشغّل رسالة + روابط المشاهدة الرسمية (Crunchyroll/Netflix…) كبديل.

> الملفات مستضافة عندك على تلك المنصات أو لدى غيرك؛ الموقع لا يرفع الملفات بنفسه. ملف `sources.js` يبدأ فارغًا مع مثال معلّق — أضف الروابط من `/admin` أو منه.

**API العام:** `GET /api/sources` أو `GET /api/sources?anime=slayer` يعيد الروابط الحالية بصيغة `{ anime: { slayer: { "1": [{ server, url }] } } }`.

### صفحات الحلقات المستقلة `/watch/<id>/<الرقم>`

لكل حلقة صفحة خاصة جاهزة للمشاركة ولفهرسة Google (Meta + JSON-LD من نوع `TVEpisode` + مسار تنقّل Breadcrumb + روابط `noscript`):

- **الرابط:** `https://yourdomain.com/watch/slayer/1` (الحلقات الخاصة `.../s1`) — تظهر تلقائيًا في `sitemap.xml` (روابط اللوحة + حلقات هذا الأسبوع) وزر «صفحة الحلقة» داخل نافذة المشاهدة.
- **المحتوى:** المشغّل + أزرار السيرفرات (أولًا سيرفرات اللوحة ثم `sources.js` ثم الرابط الرسمي كخيار أخير) + الحلقة السابقة/التالية + روابط المشاهدة الرسمية + تعليقات الحلقة.
- **API:** `GET /api/watch/<id>/<الرقم>` → `{ anime, episode, sources, platforms, nav, episodeCount }` (يُرجع 404 للحلقة غير الموجودة).
- الصفحة تُخدَم بـ `watch.html` + `player.js` (نفس تصميم الموقع)، وتحمّل `vendor/hls.min.js` عند الحاجة.
- حالات عدم التوفر: رابط بدون حلقة → صفحة 404 داخل نفس التصميم مع `noindex`.

### تشغيل ملفات HLS (`.m3u8`) عبر الديل `/api/stream`

إذا كان رابط الحلقة الذي أضفته ملف HLS ويمنع التشغيل الخارجي (CORS)، فعّل الديل بوضع مضيفات الـ CDN المسموح بها في `.env`:

```env
STREAM_ALLOWED_HOSTS=cdn1.your-hls-host.com,*.your-cdn.com
STREAM_DEFAULT_REFERER=https://yourdomain.com
```

- بدون قيمة (الوضع الافتراضي) الديل **معطّل بالكامل** — الروابط العادية (MEGA/4shared/Embed/mp4) لا تحتاجه.
- الخادم يفحص كل طلب: مضيف داخل القائمة فقط + HTTPS + منع الشبكات الداخلية/المحجوزة (127.x، 10.x، 192.168.x، 169.254.x، fc/fd/fe80…) + 3 إعادة توجيه كحد أقصى، ويعيد كتابة كل `URI` داخل الـ playlist ليمرّ عبر الديل.
- الاختبار: `node tools/watch-smoke-test.js` (يحتاج Chrome و `ADMIN_TOKEN` في `.env`).

---

## 3) الإعلانات والربح الحقيقي

عدّل **`ads-config.js`** وأدخل بيانات شبكتك. الخانات الخمس:

| الخانة | المكان |
|---|---|
| `top` | أعلى الصفحة (Leaderboard 728×90) |
| `feed` | بطاقة وسط شبكة الأنمي |
| `rect` | مستطيل ثابت بجانب جدول الحلقات (300×600) |
| `anchor` | شريط سفلي قابل للإغلاق (970×90) |
| `player` | بانر داخل نافذة المشاهدة أسفل المشغّل |

**الطريقة 1 (الأسهل والأكثر استخدامًا لمواقع الأنمي) — Adsterra:**

1. سجّل كمعلن (Publisher) في <https://adsterra.com> وأضف دومينك بعد نشره.
2. **الأسهل: سكربت واحد للموقع كله** — من لوحة Adsterra أنشئ وحدة **Social Bar** أو **Popunder** وانسخ السكربت (سطر واحد `<script src="//...">`)، وحطه في `global` (يُحمَّل مرة واحدة بعد موافقة الزائر):

```js
window.ANINOVA_ADS = {
  consent: true,
  global: '<script src="//pl00000000.profitablecpmgate.com/xx/yy/zz/script.js"></script>',
  adsterra: { banners: { top: null, feed: null, rect: null, anchor: null, player: null } }
};
```

3. **اختياري لزيادة الدخل: بانرات** — أنشئ Banner Ad Unit لكل مقاس، وانسخ الـ KEY (32 حرفًا) وحطه في الخانة المناسبة. تقدر تكتب المفتاح وحده (المقاس الافتراضي يتحدد حسب الخانة) أو تحدد المقاس:

```js
adsterra: {
  banners: {
    top: '0123456789abcdef0123456789abcdef',                          // 728×90 افتراضيًا
    feed: { key: 'fedcba9876543210fedcba9876543210', width: 300, height: 250 },
    rect: 'abcdef0123456789abcdef0123456789',                         // 300×600
    player: '0123456789abcdef0123456789abcdef'                        // 300×250
  }
}
```

- كل بانر يُعرض داخل إطار معزول خاص به (باش ما يتخالطوش الـ keys) ويتقلّص تلقائيًا على الموبايل بلا overflow.
- المقاسات الافتراضية: `top` 728×90 · `feed` 300×250 · `rect` 300×600 · `anchor` 728×90 · `player` 300×250.
- Adsterra كتعطي غالبًا أسطر `ads.txt` — حطها في `ADS_TXT` داخل `.env` (سطر لكل جهة).
- **الأولوية عندك**: خلّي `consent: true` باش الإعلانات ما يتحمّلوش قبل موافقة الزائر.

**الطريقة 2 — Google AdSense:**

```js
window.ANINOVA_ADS = {
  consent: true,
  adsense: {
    client: 'ca-pub-XXXXXXXXXXXXXXXX',
    slots: { top: '1111111111', feed: '2222222222', rect: '3333333333', anchor: '4444444444', player: '5555555555' }
  },
  custom: { top: '', feed: '', rect: '', anchor: '', player: '' }
};
```

- الموقع يحمّل سكربت AdSense تلقائيًا بعد موافقة الزائر (أو فورًا إذا `consent: false`)، وينشئ `<ins class="adsbygoogle">` لكل خانة مفعّلة.
- **Auto ads**: بعد قبول الدومين في AdSense يمكنك تفعيل Auto ads من لوحة AdSense؛ نفس السكربت يدعمها.

**الطريقة 3 — أي شبكة أخرى (Monetag / PropellerAds / HilltopAds / بانرات مباشرة):**

```js
custom: { top: '<script ...></script>', rect: '<iframe ...></iframe>', feed: '', anchor: '', player: '' },
global: '' // سكربت عام للشبكة (مثل Monetag Multitag أو Popunder) يُحمَّل مرة واحدة بعد الموافقة
```

كود الشبكة (HTML/سكربت) يُلصق كما هو، والأولوية للخانة: `custom` ← `adsterra` ← `adsense`. الخانات الفارغة تعرض Placeholder محايدًا.

**مقارنة صريحة لأفضل الشبكات الموثوقة:**

| الشبكة | متى تناسبك؟ | القبول | ملاحظة الدفع |
|---|---|---|---|
| **Adsterra** ⭐ | مواقع الأنمي والترفيه (Social Bar، Popunder، Banner، Native، Direct Link) — الأسهل والأكثر انتشارًا | سريع وسهل | حد أدنى منخفض (حسب وسيلة الدفع) |
| **Monetag** | مواقع الفيديو والمحتوى العالمي (Multitag، Vignette، In-Page Push) | سريع | حد أدنى منخفض |
| **HilltopAds** | بديل جيد لمواقع الترفيه والبث | سهل | دفع دوري، حد أدنى منخفض |
| **Google AdSense** | أدلة ومقالات ومراجعات أصلية (مثل محتوى `/about` والمجلة) بدون روابط مقرصنة | صارم جدًا | مضمون، حد أدنى 100$ |
| **Ezoic** | بعد نمو الزيارات (محتوى أصلي متوافق مع Google) | متوسط | قوي، عائد أعلى من AdSense غالبًا |

**الموافقة والخصوصية (Consent):**

- عند وجود أي إعلان مفعّل، يظهر للزائر شريط موافقة أسفل الصفحة (`cookie-banner`) قبل تحميل أي إعلان؛ لا يُحمَّل AdSense/الإعلانات المخصصة ولا يظهر الشريط السفلي إلا بعد الضغط على **موافق**.
- الاختيار يُحفظ في `localStorage` (`aninova_ads_consent`). زر **إعدادات الإعلانات** أسفل الموقع يمسح الاختيار ويعيد السؤال.
- `consent: false` في `ads-config.js` يعطّل شريط الموافقة ويحمّل الإعلانات فورًا (راجع قوانين شبكتك وبلد زوارك قبل ذلك).
- صفحة `/privacy` تشرح الكوكيز والإعلانات؛ عدّل `CONTACT_EMAIL` في `.env` لبريدك الحقيقي.

**`/ads.txt`:**

- يُولَّد تلقائيًا: إذا كان `adsense.client` بالشكل `ca-pub-<أرقام>` يضيف السطر `google.com, pub-<أرقام>, DIRECT, f08c47fec0942fa0`.
- لأي شبكة أخرى أضف أسطرها في `ADS_TXT` داخل `.env` (سطر لكل جهة) وأعد التشغيل.

**كلام صريح عن الربح:**

- الكود لا يجلب مالًا وحده: الربح الفعلي يحتاج **حسابًا مقبولًا في شبكة إعلانات** + **دومين حقيقي على HTTPS** + **زيارات حقيقية** + التزام بشروط الشبكة.
- الفلوس الحقيقية: **Adsterra** هو الاختيار الأسهل والأكثر شيوعًا لمواقع الأنمي (تسجيل سريع، سكربت واحد Social Bar/Popunder + بانرات اختيارية)، وبعده Monetag / HilltopAds. AdSense صعبة الموافقة على مواقع الأنمي/الحلقات. كل الشبكات كتدفع عند حد أدنى حسب وسيلة الدفع، وما كاين حتى ضمان للقبول أو للأرباح.
- قبل التقديم لأي شبكة: انشر الموقع على دومين حقيقي، وتأكد أن `/privacy` و`/terms` و`/about` تعرض بريد تواصل حقيقيًا (`CONTACT_EMAIL`)، وأن الإعلانات لا تظهر كسبام.
- لا تستخدم نقرات وهمية أو إعلانات مخفية — تؤدي لحظر الحساب ومصادرة الأرباح.

---

## 4) النشر على Google (SEO)

الموقع يحتوي البنية التقنية المطلوبة للفهرسة، لكن **Google لا يفهرس `localhost`**؛ الفهرسة الفعلية تحتاج دومينًا عامًا وخطوات منك:

1. **انشر الموقع** على استضافة/VPS بدومين حقيقي مع HTTPS — أسهل طريقة جاهزة في المشروع: `docker compose up -d --build` مع Caddy (شهادة تلقائية). راجع **`DEPLOY.md`** للخطوات كاملة (DNS → .env → تشغيل → فحص).
2. في `.env`:
   ```env
   APP_URL=https://yourdomain.com
   COOKIE_SECURE=1
   TRUST_PROXY=1
   DEV_OTP_IN_RESPONSE=0
   ```
   ثم أعد تشغيل الخادم.
3. **Google Search Console**: <https://search.google.com/search-console> → أضف الدومين → اختر التحقق بوسم HTML → انسخ قيمة `content` إلى:
   ```env
   GOOGLE_SITE_VERIFICATION=...
   ```
   (اختياري BING: `BING_SITE_VERIFICATION=...` من Bing Webmaster Tools). أعد التشغيل.
4. من Search Console: **Sitemaps** → أرسل `https://yourdomain.com/sitemap.xml`. تحقق من `https://yourdomain.com/robots.txt` أنه يشير إلى نفس الدومين.
5. استخدم **URL Inspection** لصفحة `/` وصفحة `/anime/slayer` وتأكد من الفهرسة، ثم اطلب الفهرسة. الفهرسة قد تستغرق أيامًا إلى أسابيع ولا يمكن ضمان الترتيب.
6. شغّل فحص الجاهزية محليًا قبل وبعد النشر:
   ```powershell
   npm run seo:check
   ```
7. (اختياري) **IndexNow** لـ Bing/Yandex/Seznam: ضع مفتاحًا عشوائيًا 8–128 حرفًا في `INDEXNOW_KEY` وأعد التشغيل؛ يُنشر الملف تلقائيًا على `https://yourdomain.com/<key>.txt`، ومن `/admin` اضغط «إرسال كل الروابط إلى IndexNow». Google لا يستخدم IndexNow — Search Console هي الطريقة.

## 4.1) المكتبة الكبيرة والتحديث اليومي التلقائي

- `data.js` يحتوي حاليًا على **2058 أنمي** (21 رئيسيًا + 2037 من AniList مع بوسترات، وصف، تصنيفات، عدد حلقات، وروابط المنصات الرسمية). لا تعدّله يدويًا — يُعاد بناؤه بالأدوات.
- التحديث اليومي يعمل **تلقائيًا داخل الخادم** (`AUTO_SYNC=1`، فحص كل `SYNC_CHECK_MINUTES=30` دقيقة، وينفّذ عند مرور أكثر من `SYNC_INTERVAL_HOURS=24` ساعة) ويُحدّث:
  1. الأنميات الرائجة والمستمرة الجديدة من AniList (تُضاف تلقائيًا بمعرّف `a<AniListId>`).
  2. حالة الأنمي المستمر وعدد الحلقات والموعد القادم (`nextEpisode` / `nextAiringAt`).
  3. جدول البث الأسبوعي وقسم **«أحدث الحلقات»** في الصفحة الرئيسية (الحلقات التي صدرت آخر 36 ساعة + القادمة خلال 7 أيام).
- عند فتح «أحدث الحلقات» أو الجدول تفتح نافذة المشاهدة **مباشرة على الحلقة المحددة** (`data-ep`). إذا لم تكن روابط الحلقة مضافة بعد تظهر روابط المنصات الرسمية.
- للتشغيل اليدوي: `npm run sync` أو زر **«مزامنة الآن»** في `/admin` (يعرض آخر مزامنة وعدد مواعيد الجدول). المزامنة تحمي نفسها بقفل `.sync.lock` وكتابة ذرية لـ `data.js` فلا تُفسد الملف أثناء الخدمة.
- لإعادة بناء المكتبة الأساسية بحجم مختلف: `set TOP_COUNT=3000 && npm run catalog` (على Linux: `TOP_COUNT=3000 npm run catalog`). الحد الأقصى 5000.
- في Docker: المكتبة المحفوظة في volume `catalog` والمسار `CATALOG_FILE=/app/storage/data.js` (افتراضيًا محليًا `./data.js`). المسار `/data.js` يُخدم بـ `no-cache` ليرى الزوار التحديثات فورًا، مع ضغط gzip/brotli للصفحات والـ JSON.
- **تنبيه:** المزامنة تجلب بيانات الأنمي والمواعيد من AniList فقط، ولا تجلب روابط بث أو حلقات محمية الحقوق؛ الروابط تبقى من `/admin` أو `sources.js`.

**ما هو مُجهّز تلقائيًا:**

- `/anime/<id>`: لكل أنمي صفحة HTML بعنوان ووصف و`canonical` و`og:image` وJSON-LD (`TVSeries` أو `Movie` + `BreadcrumbList`)، وبطاقات الصفحة الرئيسية روابط `<a href="/anime/...">` حقيقية.
- الصفحة الرئيسية: JSON-LD `WebSite` + `SearchAction` (`/?q=...`) + `ItemList` لكل الأنمي.
- `sitemap.xml`: الرئيسية + كل صفحات الأنمي + `/about` `/privacy` `/terms`.
- `robots.txt`: يسمح بالموقع ويمنع `/api/` و`/admin` وملفات الخادم.
- `<noscript>`: قائمة روابط الأنمي/الحلقات والمنصات الرسمية لمحركات الزحف.
- صفحات `/privacy` `/terms` `/about` حقيقية وقابلة للفهرسة.

**ملاحظة:** إذا كان الدومين جديدًا وبلا روابط/زيارات خارجية، ستتأخر الفهرسة. انشر روابط صفحات الأنمي في مواقع التواصل/المنتديات لتعجيل الزحف. الصور تُحمَّل من AniList؛ تأكد من أن robots يسمح بها (لا نمنعها).

---

## 5) تأكيد البريد برمز التحقق (SMTP)

الوضع المحلي: `SMTP_HOST` فارغ ← الرمز يُطبع في طرفية الخادم ويظهر أيضًا في نافذة التحقق (لأن `DEV_OTP_IN_RESPONSE=1`).

للإنتاج، املأ في `.env`:

```env
SMTP_HOST=smtp-relay.brevo.com   # أو smtp.gmail.com / smtp.resend.com ...
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=...
SMTP_PASS=...
MAIL_FROM=ANINOVA <no-reply@yourdomain.com>
DEV_OTP_IN_RESPONSE=0
```

ثم أعد تشغيل الخادم. الرمز صالح 10 دقائق، 5 محاولات كحد أقصى، وإعادة الإرسال كل 45 ثانية.

## 6) تسجيل الدخول عبر Google

1. [Google Cloud Console](https://console.cloud.google.com/apis/credentials) → **Create Credentials → OAuth client ID → Web application**.
2. **Authorized redirect URIs**: `http://localhost:3000/api/auth/google/callback` (أو `https://yourdomain.com/api/auth/google/callback` في الإنتاج).
3. انسخ الـ Client ID و Client Secret إلى `.env`:

```env
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
# GOOGLE_REDIRECT_URI=https://yourdomain.com/api/auth/google/callback
```

زر Google يظهر دائمًا؛ إن لم تُضبط المفاتيح تظهر رسالة توضيحية عند الضغط. بعد النجاح يعود المستخدم إلى `/?auth=google&status=ok` ويُسجّل دخوله تلقائيًا (بريده مؤكد لأن Google أكّده).

---

## 7) ملفات المشروع

| ملف | الوظيفة |
|---|---|
| `server/index.js` | خادم Express: الصفحات + SEO + `/api/*` + `/data.js` + الملفات الثابتة + ضغط gzip + جدولة المزامنة + حماية الملفات الحساسة |
| `server/db.js` | قاعدة SQLite عبر `node:sqlite` ← `data/app.db` (جداول: users, sessions, otp_codes, comments, sources) |
| `server/auth.js` | تسجيل، تحقق بالرمز، إعادة إرسال، دخول، خروج، Google OAuth |
| `server/comments.js` | قراءة التعليقات لكل حلقة + نشر (يتطلب بريدًا مؤكدًا) |
| `server/sources.js` | API العام لروابط الحلقات + API الإدارة المحمي بالرمز (يشمل المزامنة) |
| `server/watch.js` | صفحات الحلقات `/watch/<id>/<رقم>` (SSR + JSON-LD) + `GET /api/watch/<id>/<رقم>` |
| `server/providers.js` | تطبيع روابط المالك إلى مصدر جاهز للتشغيل (HLS / فيديو مباشر / Embed / رابط) |
| `server/stream.js` | ديل HLS `/api/stream` بقائمة مضيفات مسموحة (`STREAM_ALLOWED_HOSTS`) وحماية SSRF |
| `server/catalog.js` | تحميل `data.js` وكتابته ذريًا (يدعم `CATALOG_FILE` في Docker) |
| `server/anilist.js` | مساعد AniList GraphQL (توقيت الطلبات، إعادة المحاولة عند 429/5xx، تنظيف البيانات) |
| `server/sync.js` | المزامنة اليومية: أنميات جديدة + تحديث المستمر + جدول البث + المجدول الداخلي |
| `server/seo.js` | صفحات SEO لكل أنمي + robots/sitemap/ads.txt + IndexNow key file + إشعار IndexNow |
| `server/pages.js` | صفحات `/privacy` `/terms` `/about` |
| `server/mail.js` | إرسال بريد الرمز عبر SMTP (nodemailer) |
| `server/util.js` | جلسات (كوكي HttpOnly)، scrypt، HMAC للرموز، Rate limiting |
| `tools/fetch-anime-data.js` | بناء المكتبة الأساسية من AniList (`npm run catalog`، `TOP_COUNT`) |
| `tools/sync-daily.js` | تشغيل المزامنة من الطرفية (`npm run sync`) |
| `tools/seo-check.js` | فحص جاهزية الموقع للإنتاج وGoogle (`npm run seo:check`) |
| `data.js` | مكتبة الأنمي + جدول البث (مُولَّد تلقائيًا — لا تحرّره يدويًا) |
| `admin.html` · `admin.js` · `admin.css` | لوحة التحكم `/admin` (روابط الحلقات، SEO، الإعلانات، مزامنة الآن) |
| `watch.html` · `player.js` | صفحة الحلقة المستقلة ومشغّلها (HLS + Embed + فيديو مباشر + تعليقات) |
| `vendor/hls.min.js` | مكتبة HLS.js المحلية المستخدمة عند تشغيل `.m3u8` |
| `tools/watch-smoke-test.js` | اختبار المتصفح لصفحات الحلقات + الرئيسية (`node tools/watch-smoke-test.js`) |
| `sources.js` | روابط السيرفرات (اختياري، يُدمج مع روابط اللوحة) |
| `ads-config.js` | إعدادات الإعلانات (Adsterra / AdSense / custom / `global`) + الموافقة |
| `Dockerfile` · `.dockerignore` · `docker-compose.yml` · `Caddyfile` | نشر الإنتاج: app + Caddy بـ HTTPS تلقائي |
| `DEPLOY.md` | دليل النشر الكامل بالعربية (DNS، VPS، Search Console، الإعلانات، النسخ الاحتياطي) |
| `.env.example` | نموذج كل الإعدادات (البريد، Google، SEO، المزامنة، النشر) |

**واجهات API المختصرة:**

- `POST /api/auth/register` `{name,email,password}` → إنشاء حساب (غير مؤكد) + إرسال رمز
- `POST /api/auth/verify` `{email,code}` → تأكيد + جلسة
- `POST /api/auth/resend` `{email}` → رمز جديد
- `POST /api/auth/login` `{email,password}` → جلسة
- `POST /api/auth/logout` · `GET /api/auth/me`
- `GET /api/auth/google` → تحويل Google
- `GET /api/comments?anime=<id>&ep=<key>` · `POST /api/comments` `{anime,ep,body}`
- `GET /api/sources[?anime=<id>]` → روابط الحلقات المضافة من اللوحة
- `GET /api/watch/<id>/<رقم>` → بيانات الحلقة والسيرفرات والتنقّل (404 للحلقة غير الموجودة)
- `GET /watch/<id>/<رقم>` → صفحة الحلقة (SSR + Meta + JSON-LD)
- `GET /api/stream?u=<رابط m3u8>&ref=<Referer>` → ديل HLS (مفعّل فقط مع `STREAM_ALLOWED_HOSTS`)
- الإدارة (ترويسة `x-admin-token: <ADMIN_TOKEN>`):
  - `GET /api/admin/overview` → إحصائيات + قائمة الروابط + معلومات SEO/الإعلانات + حالة المزامنة والجدول
  - `POST /api/admin/sync` → تشغيل المزامنة اليومية فورًا (يرجع `{added, refreshed, changed, schedule, aired24h, next24h, animeTotal}`؛ 409 إذا كانت مزامنة جارية)
  - `POST /api/admin/sources` `{anime,ep,server,url}`
  - `DELETE /api/admin/sources/:id`
  - `POST /api/admin/sources/clear` `{anime,ep?}` (بدون `ep` = كل روابط الأنمي)
  - `POST /api/admin/sources/import` `{data,replace}` (نفس صيغة `sources.js`، حد 5000 رابط)
  - `POST /api/admin/sources/bulk-lines` `{text,replace}` (سطر لكل حلقة: `anime_id | ep | url [| server]`، حد 2000 سطر؛ يرجع `{inserted, skipped, removed, errors, errorCount}`)
  - `POST /api/admin/indexnow` → إشعار محركات IndexNow

**الأمان:** كلمات المرور scrypt + salt، الجلسات كوكي HttpOnly/SameSite=Lax، رموز OTP مخزنة كـ HMAC ومحدودة المحاولات/الوقت، Rate limiting على الدخول/التسجيل/التعليقات/الإدارة، ومقارنة رمز الإدارة بزمن ثابت، ورفض الوصول لـ `.env` و`server/` و`data/` و`tools/` و`package.json` و`README.md` من الويب.

## 8) للإنتاج — قائمة تحقق

- شغّل خلف HTTPS (Caddy/Nginx) مع `COOKIE_SECURE=1` و`TRUST_PROXY=1` إن استخدمت Reverse Proxy. أسرع طريق: `docker compose up -d --build` حسب `DEPLOY.md`.
- بعد النشر شغّل فحص الجاهزية: `npm run seo:check` (أو داخل الحاوية: `docker compose exec -e SEO_CHECK_URL=http://localhost:3000 app node tools/seo-check.js`).
- `DEV_OTP_IN_RESPONSE=0` واضبط SMTP حقيقيًا (Brevo / Resend / Gmail / …).
- `APP_URL=https://yourdomain.com` (بدونه ستبقى الروابط في sitemap والـ canonical محلية).
- غيّر `ADMIN_TOKEN` و`APP_SECRET` لقيم عشوائية طويلة خاصة بالإنتاج، ولا تشاركهما.
- املأ `CONTACT_EMAIL` ببريد حقيقي (يظهر في الصفحات القانونية ومطلوب غالبًا لشبكات الإعلانات).
- فعّل `GOOGLE_SITE_VERIFICATION` وأرسل `sitemap.xml` في Search Console، و`INDEXNOW_KEY` إن أردت Bing/Yandex.
- اضبط `ads-config.js` ببيانات شبكة إعلانات مقبولة، وتأكد من `/ads.txt`.
- انسخ احتياطيًا لمجلد `data/` (قاعدة البيانات).
- الموقع لا يستضيف ملفات الحلقات؛ الروابط يضيفها المالك من `/admin` أو `sources.js` ويجب أن تكون مرفوعة على المنصات المذكورة.
