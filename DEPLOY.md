# نشر ANINOVA على دومين حقيقي بـ HTTPS (Docker + Caddy)

هذا الدليل ينقلك من مشروع على جهازك إلى موقع عام يعمل على `https://yourdomain.com` بشهادة HTTPS تلقائية، جاهز للإرسال إلى Google Search Console وشبكات الإعلانات.

> **باختصار:** تحتاج VPS + دومين + Docker. الملفات الجاهزة: `Dockerfile`، `docker-compose.yml`، `Caddyfile`، وكل شيء يُدار بالأمر `docker compose up -d --build`.

---

## 1) ما تحتاجه

| الشيء | ملاحظات |
|---|---|
| **VPS** | Ubuntu 22.04 / 24.04، ذاكرة 1–2 GB تكفي (الموقع خفيف: Express + SQLite) |
| **دومين** | من أي مسجّل (Namecheap، Cloudflare، OVH…) |
| **Docker + Compose** | يُثبَّت بأمر واحد (أدناه) |
| **منافذ مفتوحة** | `80` و`443` (TCP) و`443` (UDP لـ HTTP/3) — Caddy يحتاجها لشهادة Let's Encrypt |

> لا يوجد `localhost` ولا فهرسة ولا إعلانات حقيقية بدون هذه الخطوة. كل ما يلي يقوم به المالك مرة واحدة.

---

## 2) تهيئة الدومين (DNS)

في لوحة مسجّل الدومين (أو Cloudflare DNS) أضف:

| النوع | الاسم | القيمة |
|---|---|---|
| `A` | `@` (أو `yourdomain.com`) | عنوان IP العام للـ VPS |
| `A` أو `CNAME` | `www` | نفس الـ IP أو `yourdomain.com` |

- إن استخدمت **Cloudflare**: اجعل السحابة **DNS only (رمادي)** مؤقتًا حتى يصدر Caddy شهادة Let's Encrypt بنجاح، أو فعّل **Full (strict)** بعد أن تعمل. لا تستخدم وضع Flexible.
- تحقق من الانتشار: في جهازك `nslookup yourdomain.com` يجب أن يعيد IP الـ VPS.

---

## 3) تجهيز الخادم

اتصل بالـ VPS عبر SSH (`ssh root@SERVER_IP`) ثم:

```bash
# تحديث النظام
apt update && apt upgrade -y

# جدار ناري (اختياري لكن مستحسن)
ufw allow 22/tcp && ufw allow 80/tcp && ufw allow 443/tcp && ufw allow 443/udp && ufw enable

# تثبيت Docker + Compose (سكربت رسمي)
curl -fsSL https://get.docker.com | sh
docker --version && docker compose version
```

إن كان على الخادم nginx أو apache يعمل على المنفذ 80/443، أوقفه أولًا (`systemctl disable --now nginx apache2`) لأن Caddy سيستولي على المنفذين.

---

## 4) رفع المشروع إلى الخادم

من جهازك (PowerShell) — استبدل المسار و IP:

```powershell
# استثنِ node_modules و data و .env من الرفع (أو استخدم git)
scp -r "C:\Users\Admin\Documents\Default Project\anime-site" root@SERVER_IP:/opt/aninova
```

أو عبر git إن كان لديك مستودع. على الخادم:

```bash
cd /opt/aninova
mkdir -p data
```

> **مهم:** `node_modules` المحلي لنظام Windows لا يصلح داخل الحاوية؛ الحاوية تبني حزمها بنفسها من `package-lock.json`.

---

## 5) ملف `.env` للإنتاج

على الخادم:

```bash
cd /opt/aninova
cp .env.example .env
nano .env
```

املأ/غيّر هذه القيم على الأقل:

```env
PORT=3000
APP_URL=https://yourdomain.com
SITE_DOMAIN=yourdomain.com
APP_SECRET=<ضع 64 حرفًا عشوائيًا — أنشئه بـ: openssl rand -hex 32>
ADMIN_TOKEN=<ضع 48 حرفًا عشوائيًا — أنشئه بـ: openssl rand -hex 24>
CONTACT_EMAIL=you@yourdomain.com

DB_PATH=./data/app.db

# التحقق بالبريد — أوقف الإرجاع التجريبي
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=...
SMTP_PASS=...
MAIL_FROM=ANINOVA <no-reply@yourdomain.com>
DEV_OTP_IN_RESPONSE=0

# Google Search Console (سنأخذه من الخطوة 8)
GOOGLE_SITE_VERIFICATION=
# اختياري Bing/Yandex
BING_SITE_VERIFICATION=
# اختياري: مفتاح عشوائي 8–128 حرفًا
INDEXNOW_KEY=

# التحديث اليومي التلقائي
AUTO_SYNC=1
SYNC_INTERVAL_HOURS=24
SYNC_CHECK_MINUTES=30

# أسطر ads.txt لشبكات أخرى (إن وجدت)
ADS_TXT=
```

ملاحظات:
- **`SITE_DOMAIN`** يقرأه `docker-compose.yml` ويمرّره إلى Caddy ليصدر شهادة HTTPS لدومينك. بدون ضبطه سيتوقف `docker compose` برسالة واضحة.
- **`APP_URL`** يجب أن يطابق الدومين نفسه (يُستخدم في canonical وsitemap والبريد وOAuth).
- `docker-compose.yml` يضبط تلقائيًا `TRUST_PROXY=1` و`COOKIE_SECURE=1` (مناسب فقط خلف HTTPS).
- لا تستخدم بادئة `www` وبدونها معًا في `SITE_DOMAIN` — اختر واحدًا (مثل `yourdomain.com`) واجعل الآخر يعمل عبر DNS إن أردت. Caddy يخدم الشكل المكتوب فقط.

---

## 6) التشغيل

```bash
cd /opt/aninova
docker compose up -d --build
```

أول بناء يأخذ دقيقة أو دقيقتين. ثم:

```bash
docker compose ps                 # يجب أن يظهر app و caddy بحالة running/healthy
docker compose logs -f app        # راقب الإقلاع: عدد الأنمي، آخر مزامنة، حالة SMTP/Google/الإعلانات
docker compose logs -f caddy      # راقب إصدار شهادة HTTPS
```

اختبر من جهازك:

```bash
curl -I https://yourdomain.com
curl -s https://yourdomain.com/api/health
```

يجب أن يعيد الأول `HTTP/2 200` والثاني `{"ok":true,...}`.

اختبار الجاهزية الكامل (SEO + المكتبة + المزامنة + الحماية):

```bash
docker compose exec -e SEO_CHECK_URL=http://localhost:3000 app node tools/seo-check.js
```

يجب أن تنتهي النتيجة بـ `0 failed` مع تحذيرات فقط للأشياء التي لم تضبطها بعد (Verification، AdSense…).

---

## 7) التحديث اليومي التلقائي للمكتبة

- يعمل تلقائيًا داخل الحاوية: يفحص كل 30 دقيقة، وينفّذ المزامنة إذا مضى أكثر من 24 ساعة على آخر مزامنة (`AUTO_SYNC=1`).
- يضيف الأنميات الرائجة/المستمرة الجديدة، يحدّث الحلقات القادمة، ويعيد بناء جدول البث الأسبوعي وقسم «أحدث الحلقات».
- **تنبيه مهم:** المزامنة تُحدّث بيانات الأنمي والحلقات (أسماء، صور، مواعيد، عدد الحلقات) من AniList API العام، لكنها **لا تجلب روابط حلقات مقرصنة**؛ روابط المشاهدة (MEGA، 4shared…) تضيفها أنت من `/admin` أو `sources.js`.
- تشغيل يدوي من `/admin` بزر «مزامنة الآن»، أو من الطرفية:

```bash
docker compose exec app npm run sync
```

- المكتبة محفوظة في **volume** اسمه `catalog` (ملف `data.js` داخل الحاوية في `/app/storage/data.js`)، لذلك لا تضيع مع إعادة البناء أو إعادة التشغيل.
- لإعادة بناء المكتبة الأساسية بحجم أكبر (مثلًا 3000 أنمي):

```bash
docker compose exec -e TOP_COUNT=3000 app npm run catalog
docker compose restart app
```

---

## 8) Google Search Console — الفهرسة الفعلية

1. افتح <https://search.google.com/search-console> → **Add property** → **URL prefix** → `https://yourdomain.com/`.
2. اختر **HTML tag** → انسخ قيمة `content` فقط (وليست الوسم كاملًا) وضعها في `.env`:
   ```env
   GOOGLE_SITE_VERIFICATION=القيمة_هنا
   ```
3. أعد التشغيل: `docker compose up -d` ثم اضغط **Verify** في Search Console.
4. **Sitemaps** → أضف `sitemap.xml` → يجب أن تظهر الحالة *Success* مع عدد الروابط (كل الأنمي + الصفحات القانونية).
5. **URL Inspection** → الصق `https://yourdomain.com/` ثم `https://yourdomain.com/anime/slayer` واضغط **Request Indexing**.
6. أعد إرسال `sitemap.xml` بعد أي تحديث كبير؛ الفهرسة الكاملة لآلاف الصفحات قد تحتاج أيامًا–أسابيع. وجود الروابط في `sitemap` + `robots.txt` + canonical + JSON-LD يمنح Google كل ما يحتاجه، لكن **لا يمكن ضمان موعد أو ترتيب الفهرسة**.
7. اختياري Bing/Yandex: ضع `INDEXNOW_KEY` ثم أعد التشغيل، ومن `/admin` اضغط «إرسال كل الروابط إلى IndexNow». (Google لا يدعم IndexNow.)
8. لأداء أفضل: أضف الموقع إلى [Cloudflare](https://www.cloudflare.com) (SSL Full strict) إن أردت CDN وحماية DDoS.

---

## 9) الإعلانات والأرباح

1. **الأسهل والأكثر انتشارًا: Adsterra** — بعد نشر الدومين بـ HTTPS وسياسة الخصوصية/الشروط/من نحن ببريد حقيقي (`CONTACT_EMAIL`):
   - سجّل Publisher في <https://adsterra.com> وأضف دومينك (Add website).
   - أنشئ وحدة **Social Bar** أو **Popunder** (أعلى عائد عادةً بأقل مجهود) وانسخ سكربت `<script src="//...">` الواحد.
   - الصقه في `ads-config.js` → `global: '<script ...></script>'` (أو في `.env` ثم انسخه) وأعد تشغيل `app`.
   - اختياريًا: أنشئ Banner Ad Units بمقاسات `top 728×90`، `feed 300×250`، `rect 300×600`، `anchor 728×90`، `player 300×250`، وانسخ كل KEY إلى `adsterra.banners.<slot>` (المفتاح وحده يكفي).
   - إذا أعطاك Adsterra أسطر `ads.txt`، حطها في `ADS_TXT` داخل `.env` (سطر لكل جهة).
   - بدائل سهلة: **Monetag** (Multitag في `global`) و**HilltopAds** (كود في `custom` أو `global`).
   - **Google AdSense** — الأصعب على مواقع البث/الأنمي؛ تحتاج محتوى أصليًا كافيًا (المجلة + `/about`).
2. بعد القبول ضع الأكواد في `ads-config.js` حسب النوع:
   - Adsterra: `global` للسكربت العام + `adsterra.banners.<slot>` للبانرات.
   - AdSense: `adsense.client` + `adsense.slots` لكل خانة.
   - شبكة أخرى: كود البانر في `custom.<slot>` ("top / feed / rect / anchor / player") وسكربت الشبكة العام في `global`.
   - أضف أسطر `ads.txt` الخاصة بالشبكة إلى `ADS_TXT` في `.env` (سطر AdSense يُضاف تلقائيًا).
3. ارفع `ads-config.js` المحدّث (أو عدّله على الخادم) ثم:
   ```bash
   docker compose restart app
   ```
4. الإعلانات لا تُحمَّل إلا بعد موافقة الزائر (شريط Consent)، إلا إذا ضبطت `consent: false` (راجع قوانين شبكتك وبلد زوارك).
5. **الربح لا يُضمن**: يعتمد على الشبكة والقبول والزيارات وبلد الزوار. Adsterra عادةً أسهل قبولًا ودفعًا من AdSense لمواقع الأنمي، لكن لا تستخدم نقرات وهمية أو إعلانات مخفية (تؤدي لحظر الحساب).

---

## 10) النسخ الاحتياطي والاستعادة

قاعدة البيانات (حسابات، تعليقات، روابط الحلقات) في `./data/app.db` على الخادم:

```bash
mkdir -p backups
tar czf backups/data-$(date +%F).tgz data
```

ومكتبة الأنمي المزامنة في volume `catalog` (اسمه عادة `<اسم_المجلد>_catalog`):

```bash
docker run --rm -v aninova_catalog:/src:ro -v "$PWD/backups":/backup alpine \
  tar czf /backup/catalog-$(date +%F).tgz -C /src .
```

استعادة:
```bash
tar xzf backups/data-YYYY-MM-DD.tgz
docker run --rm -v aninova_catalog:/dst -v "$PWD/backups":/backup alpine \
  sh -c "tar xzf /backup/catalog-YYYY-MM-DD.tgz -C /dst"
docker compose restart app
```

---

## 11) تحديث الموقع لاحقًا

```bash
# ارفع الملفات الجديدة (scp/git) ثم:
docker compose up -d --build
docker compose logs --tail=50 app
```

المجلدات `data/` وvolume `catalog` لا تُمسّ عند إعادة البناء، و`.env` يبقى على الخادم.

---

## 12) حل المشاكل الشائعة

| المشكلة | الحل |
|---|---|
| `Set SITE_DOMAIN=yourdomain.com in .env` | أضف `SITE_DOMAIN=domin.com` في `.env` |
| Caddy يفشل في إصدار الشهادة | تأكد أن DNS يشير للـ IP، المنفذان 80/443 غير مستخدمين بـ nginx/apache، وCloudflare بوضع DNS only مؤقتًا |
| `Port 3000 is already in use` | خدمة قديمة على المنفذ؛ أوقفها أو غيّر `PORT` |
| الموقع يعمل لكن الدخول لا يثبت | تأكد أنك تفتح `https://` (كوكي `Secure`)، وأن `APP_URL` https، وأنك لست على IP مباشر |
| المزامنة لا تضيف شيئًا | راقب `docker compose logs app` — قد يكون `.sync.lock` قديمًا (يُحذف تلقائيًا بعد 30 دقيقة) أو تجاوز AniList حدود الطلبات (يعيد المحاولة تلقائيًا) |
| 502 من Caddy | الحاوية `app` لم تقلع بعد أو ماتت: `docker compose logs app` |
| صفحة تظهر بلا صور/تنسيقات | افتح الموقع بالدومين وليس IP، وتأكد أن Cloudflare لا يحجب ملفات JS |

---

## 13) قائمة ما يجب أن توفره أنت (لا يولّده الكود)

- [ ] VPS + دومين + DNS يشير للـ VPS
- [ ] `SITE_DOMAIN` و `APP_URL` على HTTPS
- [ ] `APP_SECRET` و `ADMIN_TOKEN` عشوائيان طويلان
- [ ] SMTP حقيقي + `DEV_OTP_IN_RESPONSE=0`
- [ ] بريد حقيقي في `CONTACT_EMAIL` (مطلوب غالبًا لمراجعة شبكات الإعلانات)
- [ ] روابط الحلقات التي تملك حقوق نشرها في `/admin` أو `sources.js`
- [ ] حساب شبكة إعلانات مقبول + الأكواد في `ads-config.js`
- [ ] Google Search Console (التحقق + إرسال sitemap) — وIndexNow إن رغبت
- [ ] Google OAuth (اختياري) ببيانات اعتماد حقيقية
