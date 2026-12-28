/* ANINOVA — verification email via SMTP (nodemailer). */
const nodemailer = require('nodemailer');

function config() {
  return {
    host: (process.env.SMTP_HOST || '').trim(),
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || 'false') === 'true',
    user: (process.env.SMTP_USER || '').trim(),
    pass: process.env.SMTP_PASS || '',
    from: (process.env.MAIL_FROM || 'ANINOVA <no-reply@aninova.local>').trim()
  };
}

function smtpConfigured() {
  return !!config().host;
}

let transporter = null;
function getTransporter() {
  if (transporter) return transporter;
  const c = config();
  transporter = nodemailer.createTransport({
    host: c.host,
    port: c.port,
    secure: c.secure,
    auth: c.user ? { user: c.user, pass: c.pass } : undefined
  });
  return transporter;
}

function otpEmailHtml(code, appName) {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<body style="margin:0;padding:0;background:#f3f4fa;font-family:Tahoma,Arial,sans-serif;color:#1a1f36">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4fa;padding:28px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e6e8f2">
        <tr><td style="padding:26px 28px 8px;text-align:center">
          <div style="font-size:20px;font-weight:bold;letter-spacing:3px;color:#5b3df5">ANINOVA</div>
          <div style="font-size:12px;color:#8a91a8;margin-top:4px">أنمي نوفا</div>
        </td></tr>
        <tr><td style="padding:14px 28px 4px;text-align:center;font-size:15px;font-weight:bold">رمز تأكيد بريدك الإلكتروني</td></tr>
        <tr><td style="padding:6px 28px 0;text-align:center;font-size:13px;line-height:1.9;color:#5b6480">
          أدخل الرمز التالي في الموقع لإكمال إنشاء حسابك. الرمز صالح لمدة 10 دقائق.
        </td></tr>
        <tr><td style="padding:18px 28px 10px;text-align:center">
          <div style="display:inline-block;direction:ltr;font-family:Consolas,Arial,monospace;font-size:32px;font-weight:bold;letter-spacing:10px;color:#0b1020;background:#eef0ff;border:1px solid #d9dcff;border-radius:14px;padding:12px 18px 12px 28px">${code}</div>
        </td></tr>
        <tr><td style="padding:8px 28px 26px;text-align:center;font-size:12px;line-height:1.9;color:#8a91a8">
          إذا لم تطلب هذا الرمز فتجاهل هذه الرسالة.<br>لا تشارك الرمز مع أي شخص.
        </td></tr>
        <tr><td style="padding:14px 28px;background:#f8f9ff;text-align:center;font-size:11px;color:#9aa1b8">
          ${appName} — رسالة آلية، لا تردّ عليها.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function otpEmailText(code, appName) {
  return `${appName} — رمز تأكيد البريد الإلكتروني\n\nرمز التحقق: ${code}\n\nالرمز صالح لمدة 10 دقائق. إذا لم تطلب هذا الرمز فتجاهل الرسالة.`;
}

async function sendOtpEmail(to, code) {
  const c = config();
  if (!c.host) return { skipped: true };
  const appName = 'ANINOVA';
  await getTransporter().sendMail({
    from: c.from,
    to,
    subject: `رمز التحقق في ${appName}: ${code}`,
    text: otpEmailText(code, appName),
    html: otpEmailHtml(code, appName)
  });
  return { skipped: false };
}

module.exports = { smtpConfigured, sendOtpEmail };
