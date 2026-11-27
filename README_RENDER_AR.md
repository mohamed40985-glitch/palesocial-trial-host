# نشر Palesocial على Render (الخطة المجانية)

رابط بدء إعداد النشر لحساب GitHub الذي يملك المستودع الخاص:
[افتح إعداد Blueprint لـ Palesocial على Render](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2Fsamiahamed98765432-spec%2Fpalesocial_work)

هذا يفتح إعداد النشر، وليس رابط الموقع النهائي. يظهر رابط `onrender.com` العام بعد نجاح إنشاء الخدمة ونشرها.

هذا المشروع تطبيق Node.js واحد يقدم الواجهة والـ API وSocket.IO؛ لا تنشر مجلد `public` كـ Static Site منفصل، لأن المحادثات والطاولات تحتاج اتصال الخادم الفوري.

## رفعه إلى GitHub وRender

1. افتح GitHub Desktop واختر **File → Add Local Repository**، ثم اختر مجلد `palesocial_work` الذي يحتوي `render.yaml`.
2. اختر **Publish repository**. اجعل **Keep this code private** مفعلاً قبل النشر؛ لا تنشره كمستودع عام. اسم مقترح: `palesocial-render`.
3. اترك `render.yaml` في جذر المستودع. لا ترفع أي ملف `.env` أو مفاتيح سرية.
4. في Render اختر **New → Blueprint**، ثم اربط مستودع GitHub واختر `palesocial-render`.
5. راجع الخدمتين اللتين يعرّفهما Blueprint (`palesocial-robots-ai-chat` و`palesocial-db`) ثم أنشئهما على الخطة المجانية.
6. انتظر أول نشر ناجح، وافتح رابط الخدمة `https://palesocial-robots-ai-chat.onrender.com`.
7. افحص `/health` و`/health/ready`. نجاح `/health` يؤكد اتصال قاعدة البيانات. ستعرض `/health/ready` الخدمات الاختيارية التي لم تُضبط بعد.

يعين Render تلقائياً `PORT` و`DATABASE_URL`، ويولد `JWT_SECRET` عشوائياً. ينفّذ أمر بدء الخدمة ترحيلات قاعدة البيانات قبل تشغيل الخادم. تبقى الواجهة وSocket.IO على النطاق نفسه، ويعمل Socket.IO على `/socket.io`.

## حدود الخطة المجانية

- خدمة الويب تتوقف بعد 15 دقيقة بلا طلبات واردة، ثم تحتاج قرابة دقيقة لتستيقظ عند الطلب التالي. رسائل WebSocket الواردة تبقي الخدمة نشطة.
- قاعدة Render PostgreSQL المجانية تنتهي بعد 30 يوماً، وسعتها 1 GB ولا تتضمن نسخاً احتياطية. انقل قاعدة البيانات إلى خطة مدفوعة أو مزود دائم قبل انتهاء المدة، وخذ نسخة احتياطية قبل الانتقال.
- نظام الملفات مؤقت. الصور والوسائط التي يرفعها المستخدمون في `public_uploads` قد تختفي عند إعادة التشغيل أو النشر. استخدم تخزيناً دائماً متوافقاً مع S3 إذا كانت هذه الميزة مطلوبة.
- الخطة المجانية لا تدعم إرسال SMTP على المنافذ المعتادة 25 و465 و587. لذلك إعداد استعادة كلمة المرور وتأكيد البريد يحتاج مزوداً/خطة تسمح بالإرسال أو مزود بريد بواجهة HTTPS.

## تفعيل المكالمات والدردشة

الدردشة النصية والطاولات الجماعية وإشارات المكالمات تمر عبر Socket.IO، ويعمل التطبيق عليها. أما صوت WebRTC فيحتاج TURN موثوقاً لتغطية الشبكات التي لا يكفيها STUN؛ من دون إعداد TURN قد تعمل المكالمة على بعض الشبكات فقط. أضف `TURN_URLS` و`TURN_SHARED_SECRET` أو `TURN_USERNAME` و`TURN_CREDENTIAL` من صفحة Environment في Render. لا تضع الأسرار في GitHub.

يمكن إضافة مفاتيح Google/Facebook/Apple وSMTP وTURN من صفحة Environment عند توفرها. حدّث عناوين callback في حسابات OAuth لتطابق نطاق Render:

- `https://palesocial-robots-ai-chat.onrender.com/api/auth/oauth/callback/google`
- `https://palesocial-robots-ai-chat.onrender.com/api/auth/oauth/callback/facebook`
- `https://palesocial-robots-ai-chat.onrender.com/api/auth/oauth/callback/apple`

راجع [دليل إعداد الألعاب والمكالمات وGoogle بالعربية](SETUP_RENDER_GAMES_CALLS_AR.md) للحالة الحالية، وخطوات إعداد TURN واختبار اللعب من حسابين.

لا تحوّل النطاق ولا تلغِ الاستضافة القديمة قبل التحقق من تسجيل حسابين، الرسائل، إنشاء/الانضمام إلى طاولة، واختبار المكالمات من شبكتين مختلفتين. إذا كانت هناك بيانات مستخدمين على الاستضافة القديمة، يلزم تصديرها وترحيلها إلى قاعدة Render قبل التحويل.


## البريد الإلكتروني للدعم واستعادة كلمة المرور

يُستخدم صندوق المطوّر `mohamed40985@gmail.com` كعنوان استقبال بلاغات الدعم ومرسل رسائل المنصة. يضبط ملف Render تلقائياً `SMTP_HOST=smtp.gmail.com` و`SMTP_PORT=587` و`SMTP_USER` و`SMTP_FROM` و`ADMIN_EMAIL`. يبقى المتغير السري `SMTP_PASS` مطلوباً: أنشئ كلمة مرور تطبيق (App Password) لحساب Gmail بعد تفعيل التحقق بخطوتين، ثم أدخلها في Render → Environment → `SMTP_PASS`، ولا تستخدم كلمة مرور Gmail العادية ولا تضعها في ملفات المشروع. بعد الحفظ أعد النشر. تعمل استعادة كلمة المرور وإرسال بلاغ المطوّر بالبريد بعد نجاح اختبار الإرسال الفعلي.

## السماح بنطاق الموقع

يُسمح لنطاق Render تلقائياً، كما أضيف `https://palesocial.com` و`https://www.palesocial.com` إلى `ALLOWED_ORIGINS` حتى لا يمنع CORS تسجيل الدخول إذا فُتحت الواجهة من النطاق المخصص. إذا كان الموقع منشوراً على نطاق آخر، أضفه إلى `ALLOWED_ORIGINS` في إعدادات Render.
