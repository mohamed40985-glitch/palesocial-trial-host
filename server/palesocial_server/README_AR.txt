خادم Palesocial
===============
- app.js : نقطة بدء التطبيق على cPanel/Passenger.
- src/server.js : إعداد Express وSocket.IO وخدمة public.
- src/auth.js : المصادقة والتحقق من الصلاحيات.
- src/tables.js : الطاولات واللاعبون والأدوار وأحداث اللعب.
- src/social.js : الأصدقاء والبحث والرسائل والمجموعات والحظر.
- src/realtime.js : الحضور والمحادثات والمكالمات الفورية.
- src/games.js : بنك أسئلة من سيربح المليون.
- db/schema.sql وdb/migration_*.sql : قاعدة البيانات.
- db/migrate.js : تطبيق المخطط والترحيلات.
- .env.example : نموذج الإعدادات. انسخه إلى .env وأدخل الأسرار على الخادم.

يتطلب PostgreSQL وNode.js 20+ وHTTPS. لا توجد بيانات اتصال فعلية ضمن هذه الحزمة.


إعداد تسجيل الدخول الخارجي (OAuth)
---------------------------------
أُضيفت مسارات خادمية لتسجيل Google وFacebook وApple. لن تعمل الأزرار قبل وضع بيانات التطبيق الرسمية في متغيرات البيئة داخل إعداد Node.js في cPanel.
عناوين العودة (Callback) المطلوبة:
- https://palesocial.com/App2/api/auth/oauth/callback/google
- https://palesocial.com/App2/api/auth/oauth/callback/facebook
- https://palesocial.com/App2/api/auth/oauth/callback/apple
المتغيرات المطلوبة: GOOGLE_CLIENT_ID وGOOGLE_CLIENT_SECRET وFACEBOOK_APP_ID وFACEBOOK_APP_SECRET وAPPLE_CLIENT_ID وAPPLE_TEAM_ID وAPPLE_KEY_ID وAPPLE_PRIVATE_KEY.
لا تضع هذه المفاتيح في ملفات HTML أو JavaScript أو ترسلها في المحادثات.
بعد إضافة القيم شغّل npm run migrate ثم أعد تشغيل تطبيق Node.js. صفحة الجاهزية تعرض حالة المزوّدين.
Instagram ليس خيار تسجيل دخول عام للحسابات الشخصية؛ واجهات Instagram Login مخصصة للحسابات الاحترافية، لذلك لم يتم عرض الزر كأنه يعمل.

تنبيه: إضافة OAuth برمجياً لا تعني أن حسابات المطورين لدى Google وMeta وApple أصبحت جاهزة تلقائياً. يجب إنشاء التطبيقات لديهم وإضافة الدومين وعناوين callback والموافقة على الصلاحيات المطلوبة.
