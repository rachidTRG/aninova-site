# نشر ANINOVA مجانًا 100% بدون VPS مدفوع (Render.com Free Tier)

هذا الدليل ينشر الموقع على رابط HTTPS رسمي مجاني مثل `https://aninova-site.onrender.com` بدون بطاقة بنكية.

## الطريقة 1: النشر المجاني الدائم عبر Render.com (مُوصى بها)
1. أنشئ حسابًا مجانيًا على [GitHub](https://github.com) وارفع مجلد `anime-site` إلى مستودع جديد (تأكد من عدم رفع `.env` و `node_modules`).
2. أنشئ حسابًا مجانيًا على [Render](https://render.com) واربطه بحساب GitHub.
3. اختر **New → Blueprint** واختر المستودع — سيقرأ ملف `render.yaml` الجاهز تلقائيًا بخطة **Free**.
4. بعد انتهاء البناء، انسخ الرابط الذي يعطيه لك Render (مثال: `https://aninova-site.onrender.com`) وأضفه في **Environment Variables** داخل Render:
   - `APP_URL` = `https://aninova-site.onrender.com`
5. الموقع الآن منشور رسميًا بـ HTTPS، بدون منصات مدفوعة، مع سيرفرات المشاهدة العربية وتحديث الكتالوج التلقائي.

## الطريقة 2: رابط HTTPS فوري مجاني من جهازك (Cloudflare Quick Tunnel)
إذا أردت فتح موقعك من جهازك للناس فورًا بدون رفع:
1. حمّل `cloudflared` مجانًا من [Cloudflare Releases](https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe).
2. شغّل السيرفر محليًا (`npm start`) ثم شغّل في نافذة ثانية:
   ```powershell
   .\cloudflared-windows-amd64.exe tunnel --url http://localhost:3000
   ```
3. سيعطيك رابط `https://xxxx.trycloudflare.com` مجاني فورًا.
