/* ANINOVA — real legal / info pages (/privacy, /terms, /about).
   They are linked in the footer, included in the sitemap, and needed by most ad networks. */
const { appUrl } = require('./seo');

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function contactEmail() {
  return String(process.env.CONTACT_EMAIL || 'contact@yourdomain.com').trim();
}

function updatedAr() {
  try {
    return new Intl.DateTimeFormat('ar', { month: 'long', year: 'numeric' }).format(new Date());
  } catch (e) {
    return String(new Date().getFullYear());
  }
}

function layout({ title, description, path, body }) {
  const canonical = `${appUrl()}${path}`;
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${esc(canonical)}" />
  <meta name="robots" content="index,follow" />
  <meta name="theme-color" content="#05070f" />
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'%3E%3Crect width='48' height='48' rx='14' fill='%23070b18'/%3E%3Cpath d='M14 33 L24 13 L34 33' fill='none' stroke='%2300d4ff' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'/%3E%3Ccircle cx='24' cy='34' r='3.6' fill='%23ff4d8d'/%3E%3C/svg%3E" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800;900&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/styles.css" />
</head>
<body class="legal-body">
  <div class="bg-orbs" aria-hidden="true"><span></span><span></span><span></span></div>
  <header class="legal-header">
    <div class="wrap legal-header-inner">
      <a class="logo" href="/" aria-label="أنمي نوفا — الرئيسية">
        <span class="logo-text"><span class="logo-latin">ANINOVA</span><span class="logo-ar">أنمي نوفا</span></span>
      </a>
      <a class="btn btn-ghost sm" href="/">العودة للموقع</a>
    </div>
  </header>
  <main class="wrap legal-page">
    <article class="glass legal-card">
      <h1>${esc(title)}</h1>
      <p class="legal-updated">آخر تحديث: ${esc(updatedAr())}</p>
      ${body}
    </article>
  </main>
  <footer class="site-footer legal-footer">
    <div class="wrap footer-bottom">
      <span>© ${new Date().getFullYear()} أنمي نوفا — ANINOVA</span>
      <span>
        <a href="/privacy">سياسة الخصوصية</a> · <a href="/terms">شروط الاستخدام</a> · <a href="/dmca">سياسة حقوق النشر (DMCA)</a> · <a href="/about">من نحن</a>
      </span>
    </div>
  </footer>
</body>
</html>`;
}

function send(res, html) {
  res.status(200).type('html').setHeader('Cache-Control', 'public, max-age=600');
  res.send(html);
}

function privacy(req, res) {
  const email = esc(contactEmail());
  const body = `
    <p>يوضّح هذا النص كيف يتعامل موقع <strong>أنمي نوفا (ANINOVA)</strong> مع بياناتك الشخصية عند استخدامك للموقع: المكتبة، الحلقات، الحساب، التعليقات، والإعلانات. باستخدامك الموقع فأنت توافق على ما ورد هنا.</p>

    <h2>1) البيانات التي نجمعها</h2>
    <ul>
      <li><strong>بيانات الحساب:</strong> الاسم، البريد الإلكتروني، وكلمة المرور مخزّنة كبصمة مشتقة (scrypt) ولا يمكن قراءتها. إن اخترت الدخول عبر Google نحتفظ بمعرّف Google وصورة الحساب إن وُجدت.</li>
      <li><strong>رمز التحقق:</strong> يُخزَّن مؤقتًا كبصمة HMAC لمدة 10 دقائق وينتهي بعد التحقق أو انتهاء المحاولات.</li>
      <li><strong>التعليقات:</strong> نص التعليق، الحلقة المرتبط بها، الوقت، واسم حسابك.</li>
      <li><strong>بيانات تقنية:</strong> عنوان IP وسجلات الخادم لأغراض الحماية ومنع الإساءة (Rate limiting) وتشخيص الأعطال.</li>
      <li><strong>بيانات محلية في متصفحك:</strong> قائمة المفضلة، وتفضيل الموافقة على الإعلانات، وحالة إغلاق الشريط الإعلاني السفلي. تبقى هذه في جهازك.</li>
    </ul>

    <h2>2) كيف نستخدم البيانات</h2>
    <ul>
      <li>إنشاء الحساب وتأكيد البريد وتسجيل الدخول وإدارة الجلسة.</li>
      <li>عرض التعليقات ونشرها باسم حسابك.</li>
      <li>حماية الموقع من السبام والاختراق وإساءة الاستخدام.</li>
      <li>فهم استخدام الموقع وتحسين المحتوى.</li>
      <li>عرض الإعلانات التي تموّل استمرار الموقع (عند موافقتك حيث يلزم).</li>
    </ul>
    <p>لا نبيع بياناتك الشخصية ولا نشاركها لأغراض تسويقية مباشرة من طرفنا.</p>

    <h2>3) ملفات تعريف الارتباط (Cookies)</h2>
    <ul>
      <li><strong>كوكي الجلسة (aninova_sid):</strong> ضروري لتسجيل الدخول، HttpOnly وSameSite=Lax.</li>
      <li><strong>التخزين المحلي:</strong> المفضلة وحالة الموافقة على الإعلانات.</li>
      <li><strong>كوكيز الإعلانات:</strong> عند موافقتك قد تستخدم شبكات الإعلانات (مثل Google AdSense وشركائها) كوكيز أو معرّفات لقياس أداء الإعلانات وتخصيصها. يمكنك التحكم في إعلانات Google من <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">إعدادات الإعلانات</a>، ومعرفة المزيد من <a href="https://policies.google.com/technologies/ads" target="_blank" rel="noopener noreferrer">سياسة Google الإعلانية</a>.</li>
      <li>يمكنك رفض الإعلانات من شريط الموافقة أو من زر «إعدادات الإعلانات» أسفل الموقع، أو حذف الكوكيز من المتصفح.</li>
    </ul>

    <h2>4) الأطراف الخارجية</h2>
    <p>يستعين الموقع بخدمات خارجية قد تتلقى بيانات تقنية تلقائيًا (مثل عنوان IP ونوع المتصفح):</p>
    <ul>
      <li>مزوّدو الاستضافة والخادم الذي يشغّل الموقع وقاعدة البيانات.</li>
      <li>Google Fonts لتحميل الخطوط.</li>
      <li>AniList لعرض الصور وبيانات الأنمي.</li>
      <li>شبكات الإعلانات إن كانت مفعّلة (مثل Google AdSense أو شبكات أخرى).</li>
      <li>منصات/سيرفرات الفيديو التي تُضمَّن داخل المشغّل (MEGA، 4shared، Google Drive، YouTube…)، وتخضع لسياسات تلك المنصات.</li>
      <li>Google عند اختيار «الدخول عبر Google».</li>
    </ul>

    <h2>5) مدة الاحتفاظ</h2>
    <ul>
      <li>بيانات الحساب: حتى تطلب حذف الحساب.</li>
      <li>التعليقات: حتى حذفها أو حذف الحساب.</li>
      <li>رموز التحقق: تنتهي خلال 10 دقائق وتُستبدل.</li>
      <li>الجلسات: 30 يومًا كحد أقصى أو حتى تسجيل الخروج.</li>
    </ul>

    <h2>6) حقوقك</h2>
    <p>يمكنك طلب الوصول إلى بياناتك أو تصحيحها أو حذف حسابك وتعليقاتك عبر مراسلتنا على <a href="mailto:${email}">${email}</a>. قد نحتاج للتحقق من هويتك قبل تنفيذ الطلب.</p>

    <h2>7) الأطفال</h2>
    <p>الموقع غير موجّه للأطفال دون 13 عامًا (أو السن الأدنى المحدد في بلدك). إن كنت تعتقد أن طفلًا أنشأ حسابًا فتواصل معنا لحذفه.</p>

    <h2>8) الأمان</h2>
    <p>نستخدم تجزئة scrypt لكلمات المرور، وجلسات بكوكيز HttpOnly، وحدود معدل للطلبات. مع ذلك لا توجد خدمة على الإنترنت آمنة بنسبة 100%، لذا استخدم كلمة مرور فريدة.</p>

    <h2>9) تغييرات السياسة</h2>
    <p>قد نحدّث هذه السياسة عند إضافة ميزات أو شبكات إعلانية جديدة، وسيظهر تاريخ التحديث أعلى الصفحة.</p>

    <h2>10) التواصل</h2>
    <p>لأي سؤال أو طلب متعلق بالبيانات: <a href="mailto:${email}">${email}</a>.</p>`;
  send(res, layout({
    title: 'سياسة الخصوصية — أنمي نوفا | ANINOVA',
    description: 'سياسة الخصوصية في موقع أنمي نوفا: البيانات التي نجمعها، ملفات تعريف الارتباط، الإعلانات، الأطراف الخارجية، وحقوقك.',
    path: '/privacy',
    body
  }));
}

function terms(req, res) {
  const email = esc(contactEmail());
  const body = `
    <p>مرحبًا بك في <strong>أنمي نوفا (ANINOVA)</strong>. باستخدامك الموقع أو إنشاء حساب فيه فأنت توافق على هذه الشروط. إن لم توافق عليها فيُرجى عدم استخدام الموقع.</p>

    <h2>1) وصف الخدمة</h2>
    <p>أنمي نوفا دليل عربي لاكتشاف الأنمي: مكتبة معلومات، جدول حلقات أسبوعي، مقالات، حسابات، تعليقات، ومشغّل يعرض روابط فيديو مضافة من طرف إدارة الموقع أو من المنصات الخارجية. الموقع <strong>لا يستضيف</strong> ملفات الفيديو على خوادمه.</p>

    <h2>2) الحساب والأمان</h2>
    <ul>
      <li>يجب أن تكون بياناتك عند التسجيل صحيحة وأنت مسؤول عن سرية كلمة مرورك.</li>
      <li>أعلمنا فورًا إذا لاحظت استخدامًا غير مصرّح به لحسابك.</li>
      <li>لا يجوز إنشاء حسابات آلية أو انتحال شخصية الآخرين.</li>
      <li>الحد الأدنى للعمر 13 عامًا (أو السن القانوني في بلدك).</li>
    </ul>

    <h2>3) التعليقات وسلوك المستخدم</h2>
    <p>التعليق متاح للحسابات المؤكدة البريد فقط. يُمنع نشر:</p>
    <ul>
      <li>محتوى غير قانوني أو تحريضي أو كراهية أو تهديد أو تحرّش.</li>
      <li>سبام، إعلانات غير مرغوبة، روابط خبيثة أو احتيالية.</li>
      <li>محتوى ينتهك حقوق الملكية الفكرية أو الخصوصية.</li>
      <li>محاولات اختراق الموقع أو تعطيله أو استخراج بيانات المستخدمين.</li>
    </ul>
    <p>نحتفظ بحق حذف أي تعليق أو تعليق حساب أو منع الوصول دون إشعار عند خرق هذه الشروط.</p>

    <h2>4) الملكية الفكرية</h2>
    <p>أسماء الأنمي وشخصياتها وصورها وأغلفتها ملك لأصحابها ومنصات البيانات الأصلية (مثل AniList). إن كنت مالك حقوق وتعتقد أن رابطًا أو محتوى ينتهك حقوقك فتواصل معنا لإزالته.</p>

    <h2>5) الإعلانات والروابط الخارجية</h2>
    <p>قد يعرض الموقع إعلانات من شبكات خارجية لتمويل استمراره. لا نتحكم في محتوى المواقع الخارجية التي تقود إليها الإعلانات أو روابط السيرفرات، ولا نتحمل مسؤولية سياساتها أو محتواها. استخدامك لها على مسؤوليتك وبما يتوافق مع قوانين بلدك.</p>

    <h2>6) حدود المسؤولية</h2>
    <p>تُقدَّم الخدمة «كما هي» دون ضمان توفر دائم أو خلوّ من الأخطاء. قد نغيّر الميزات أو نوقف جزءًا منها دون إشعار مسبق. لا نتحمل مسؤولية أي أضرار مباشرة أو غير مباشرة ناتجة عن استخدام الموقع أو تعذّر استخدامه.</p>

    <h2>7) التعليق وإنهاء الخدمة</h2>
    <p>يمكنك التوقف عن استخدام الموقع في أي وقت، ويمكنك طلب حذف حسابك عبر البريد أدناه. يحق لنا تعليق أو إنهاء وصول أي حساب يخالف هذه الشروط.</p>

    <h2>8) التعديلات والقانون المطبق</h2>
    <p>قد نعدّل هذه الشروط، ويُعد استمرارك في الاستخدام موافقة على النسخة المحدّثة. تخضع هذه الشروط للقوانين المعمول بها في بلد تشغيل الموقع، مع الحفاظ على الحقوق الإلزامية الممنوحة لك بموجب قوانين بلد إقامتك.</p>

    <h2>9) التواصل</h2>
    <p>لأي استفسار أو إبلاغ عن انتهاك: <a href="mailto:${email}">${email}</a>.</p>`;
  send(res, layout({
    title: 'شروط الاستخدام — أنمي نوفا | ANINOVA',
    description: 'شروط استخدام موقع أنمي نوفا: الحسابات، التعليقات، الملكية الفكرية، الإعلانات والروابط الخارجية، وحدود المسؤولية.',
    path: '/terms',
    body
  }));
}

function about(req, res) {
  const email = esc(contactEmail());
  const body = `
    <p><strong>أنمي نوفا (ANINOVA)</strong> موقع عربي لاكتشاف الأنمي: مكتبة منظّمة، جدول حلقات أسبوعي، مقالات مختارة، ومجتمع تعليقات — مع مشغّل يدعم أكثر من سيرفر للحلقة الواحدة.</p>

    <h2>ماذا نقدّم؟</h2>
    <ul>
      <li><strong>مكتبة الأنمي:</strong> بطاقات لكل عنوان مع التصنيفات والسنة والتقييم والوصف والمنصات الرسمية.</li>
      <li><strong>مشغّل متعدد السيرفرات:</strong> إن أضاف المشرفون روابط حلقة (MEGA، 4shared، Google Drive، StreamWish…)، يمكنك التبديل بين السيرفرات من نفس النافذة.</li>
      <li><strong>جدول أسبوعي:</strong> مواعيد تقريبية للحلقات الجديدة حسب اليوم.</li>
      <li><strong>مجلة:</strong> مقالات ومراجعات وترشيحات أصلية.</li>
      <li><strong>حسابات وتعليقات:</strong> حساب بالبريد مع تأكيد برمز، أو عبر Google، لتتمكن من التعليق على الحلقات.</li>
      <li><strong>مفضلة:</strong> احفظ ما تريد متابعته (محليًا في متصفحك).</li>
    </ul>

    <h2>من أين تأتي البيانات؟</h2>
    <p>بيانات الأنمي (العناوين، الوصف، الصور، التقييم، التصنيفات، المنصات الرسمية) تُجلب من واجهة <a href="https://anilist.co" target="_blank" rel="noopener noreferrer">AniList</a> العامة. الحلقات والروابط يضيفها فريق الموقع، والموقع نفسه لا يستضيف ملفات فيديو.</p>

    <h2>كيف يمول الموقع نفسه؟</h2>
    <p>من خلال مساحات إعلانية واضحة. لا نبيع البيانات الشخصية. يمكنك التحكم في الإعلانات من شريط الموافقة أو من إعدادات الخصوصية أسفل الصفحة.</p>

    <h2>تواصل معنا</h2>
    <p>اقتراحات، تصحيح بيانات، إبلاغ عن رابط لا يعمل، أو طلب حذف حساب: <a href="mailto:${email}">${email}</a>.</p>`;
  send(res, layout({
    title: 'من نحن — أنمي نوفا | ANINOVA',
    description: 'تعرّف على موقع أنمي نوفا: دليل عربي لاكتشاف الأنمي، مشغّل متعدد السيرفرات، جدول أسبوعي، ومجتمع تعليقات.',
    path: '/about',
    body
  }));
}

function dmca(req, res) {
  const email = esc(contactEmail());
  const body = `
    <p>يحترم موقع <strong>أنمي نوفا (ANINOVA)</strong> حقوق الملكية الفكرية. الموقع لا يستضيف ولا يرفع أي ملفات فيديو على خوادمه؛ جميع السيرفرات المدمجة هي روابط خارجية متاحة على الإنترنت.</p>
    <h2>تقديم إشعار إزالة (DMCA)</h2>
    <p>إذا كنت مالك حقوق نشر أو ممثلًا مفوّضًا وتعتقد أن أي رابط ظاهر في الموقع ينتهك حقوقك، يرجى مراسلتنا مع تضمين:</p>
    <ul>
      <li>رابط الصفحة المعنية على الموقع.</li>
      <li>وصف العمل المحمي بحقوق النشر وإثبات الملكية أو التفويض.</li>
      <li>بيانات التواصل الخاصة بك.</li>
    </ul>
    <p>للمراسلة والإزالة الفورية: <a href="mailto:${email}">${email}</a>.</p>`;
  send(res, layout({
    title: 'سياسة حقوق النشر (DMCA) — أنمي نوفا | ANINOVA',
    description: 'سياسة حقوق النشر وإشعارات الإزالة (DMCA) لموقع أنمي نوفا.',
    path: '/dmca',
    body
  }));
}

module.exports = { privacy, terms, about, dmca };
