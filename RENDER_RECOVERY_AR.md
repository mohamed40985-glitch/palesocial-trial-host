# حالة Palesocial على Render — ما تم تنفيذه وما يحتاج دخولاً

## فحص الحالة (تم)
- الخدمة: `https://palesocial-robots-ai-chat.onrender.com`
- `/health` و`/health/ready` و`/` كلها ترجع **HTTP 503 Server Unavailable** بجسم فارغ (منذ يوم 18–19 نوفمبر).
- `https://palesocial.com` يرجع **HTTP 403** من Cloudflare.
- سبب مرجّح: خطة Render المجانية للويب تتوقف بعد 15 دقيقة خمول، وقاعدة PostgreSQL المجانية تنتهي بعد 30 يوماً ولا تشمل نسخاً احتياطية. أياً كان السبب، لوحة Render وحدها تعرض Events للحالة الفعلية.

## نسخ قاعدة البيانات
- فُحص كل ملفات ZIP الموجودة على الجهاز: لا يوجد أي `dump`/نسخة بيانات فعلية، فقط `schema.sql` وملفات الـ migrations و`seed_staging_demo.sql` (بيانات تجريبية).
- لا يوجد `DATABASE_URL` أو أي متغيرات `RENDER_*`/`GOOGLE_*` في بيئة الجهاز، ولا أدوات `psql`/`pg_dump` أو `node` أو CLI الخاص بـ Render.
- صفحة `dashboard.render.com` في المتصفح تفتح شاشة تسجيل الدخول، لذا لا يمكن سحب رابط الاتصال أو تشغيل تصدير من Render بهذه الجلسة.

### عند توفر رابط الاتصال
```powershell
$env:DATABASE_URL = 'postgresql://...'
.\tools\backup-render-db.ps1
```
النسخة تُنشأ في `backups/palesocial-<timestamp>.sql`. للاستعادة على قاعدة جديدة:
```powershell
.\tools\restore-db.ps1 -DumpFile '.\backups\palesocial-....sql' -DatabaseUrl 'postgresql://...'
```

## مفاتيح Google (OAuth)
- الكود يقرأ `GOOGLE_CLIENT_ID` و`GOOGLE_CLIENT_SECRET` من Environment في Render فقط، ولا يقرأهما من الواجهة.
- عناوين الرد المطلوبة في Google Cloud Console:
  - `https://palesocial.com/api/auth/oauth/callback/google`
  - `https://palesocial.com/App2/api/auth/oauth/callback/google`
  - `https://palesocial-robots-ai-chat.onrender.com/api/auth/oauth/callback/google`
- الأصل المسموح (Authorized JavaScript origin): `https://palesocial.com`
- نطاق SSO المطلوب: `openid email profile`، وحساب الاختبار يجب أن يكون Test user إذا كان تطبيق OAuth في وضع Testing.
- بعد إنشاء Client في Google Cloud، تُضاف القيمتان إلى Render → Environment، ثم يُعاد النشر، ويُتحقق من:
  - `https://.../health/ready` → يجب أن يظهر `oauth.google: true`.
- كونسول Google في المتصفح يعيد التوجيه إلى `accounts.google.com` لتسجيل الدخول، لذا لا يمكن إنشاء العميل أو تغيير الأسرار بهذه الجلسة.

## الخلاصة
النسخ الفعلي لبيانات Render وإنشاء مفاتيح Google كلاهما يتطلب جلسة تسجيل دخول صالحة على `dashboard.render.com` و`console.cloud.google.com`. الملفات والسكربتات جاهزة؛ أي خطوة تحتاج الدخول لا يمكن إكمالها آلياً من هذه الجلسة.
