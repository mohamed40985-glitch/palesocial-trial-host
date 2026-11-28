# سجل تراخيص الأصول الصوتية — Palesocial

آخر تدقيق: 28-11-2026 (يصحّح بيانات 12-11-2026)

## الحالة الحالية بالأرقام

- **489** ملفاً صوتياً موجوداً على القرص، وكلها مدرجة في `ASSET_LICENSE_MANIFEST.json` مع الحجم وبصمة SHA-256. يمنع الاختبار الآلي أي تغيير في الملفات أو انحرافاً في البصمات دون تحديث السجل.
- **476** ملفاً بحالة `owner_attested_commercial`: هذه إفادة صاحب المشروع بتاريخ 12-11-2026 بأن أغلب الأصول من مكتبات تجارية ولا تشترط الإسناد غالباً. هي إفادة مالكيّة **وليست** تحققاً مستقلاً من رخصة كل ملف على حدة، ولا تعني خلوّ كل ملف من شروط الإسناد.
- **13** ملفاً بحالة `commercial_cleared` بمستند رخصة محدد:
  - **5** أصوات من مصدر Gangster2D (`games/CityShadows/engine/sound/*.wav`) برخصة **MIT**؛ النص المحلي محفوظ في `games/CityShadows/engine/LICENSE` ويُذكر المصدر في `games/CityShadows/LICENSES.md`. رخصة MIT تسمح بالاستخدام التجاري مع الإبقاء على إشعار الرخصة.
  - **5** أصوات أسلحة من حزمة `petroulacl/fps-asset-kit` بترخيص **CC0 1.0** (`games/CityShadows/engine/sound/cc0/weapon-*.wav`). الملفات المحلية مُقتَطعة من بدايات التسجيلات الأصلية لتناسب اللعبة؛ الحجم وبصمة السجل يصفان النسخة المقتطعة، وليس التنزيل الأصلي.
  - **3** أصوات سيارات من Wikimedia Commons (`car-idle.ogg` و`car-rev.ogg` و`car-start.ogg`) مصنّفة **ملكية عامة (public domain)** في صفحات مصدرها. كانت مُصنّفة خطأً باسم CC0 1.0؛ لم نعد نُصنّفها CC0. لا إسناد إلزامي للملكية العامة، ومع ذلك سُجّلت عناوين المصدر.
- **صفر** ملف بحالة `unverified_source` داخل السجل بعد هذا التدقيق. هذا لا يعني أن كل صوت في المشروع مُرخّص تجارياً؛ راجع القسم التالي.

## ما أُزيل فعلياً وتصحيح ادعاء قديم

كانت الوثائق السابقة تذكر أن «أي ملف صوت من APK لم يُنسخ». هذا الادعاء **غير صحيح**. كان السجل القديم ينص صراحةً على أن الملفات الخمسة التالية نُسخت من ملف APK قدّمه المستخدم (`tableEx-3.4.2-split-apks.zip`، مجلد `Flutter assets / sounds/1000_miles`) دون رخصة ناشر مُثبتة:

1. `games/AlfMile/sounds/100_miles.mp3`
2. `games/AlfMile/sounds/200_miles.mp3`
3. `games/AlfMile/sounds/25_miles.mp3`
4. `games/AlfMile/sounds/50_miles.mp3`
5. `games/AlfMile/sounds/75_miles.mp3`

لم يُعثر على دليل رخصة لهذه الملفات، لذلك **حُذفت من القرص ومن السجل** في 28-11-2026، وسُجّلت أسماؤها في قسم `removed_unverified_audio` داخل السجل كي يفشل الاختبار إذا عاد أي منها. لم توجد نسخ إضافية منها داخل مجلد `sounds/`. بقية الملفات موثقة بإفادة المالك فقط، وليست مُثبتة المستند من صفحة كل عنصر.

## بدائل مؤثرات المسافة في ألف ميل

أصبحت بطاقات المسافة الخمسة تستخدم مؤثرات **بديلة مسمّاة من مكتبة الأصول المرخّصة** `sounds/library400`، وليست مقاطع APK منسوخة:

- 25 ميل: `sounds/library400/Musical Effects/8_bit_chime_positive.wav`
- 50 ميل: `sounds/library400/Musical Effects/brass_chime_quick.wav`
- 75 ميل: `sounds/library400/Musical Effects/xylophone_chime_quick.wav`
- 100 ميل: `sounds/library400/Machines/hydraulic_up.wav`
- 200 ميل: `sounds/library400/Machines/hydraulic_down.wav`

هذه الملفات الخمسة موجودة ومُجردة في السجل بحالة `owner_attested_commercial` فقط؛ إفادة المالك ليست تحققاً مستقلاً من رخصة كل ملف. لا تُحسب ضمن أصوات النواة الـ32 في `games/AlfMile/SOUND_MAP_AR.txt`، بل تُوثَّق في قسم منفصل هناك. تحدّث اختبارا `table-audio.test.js` و`mille-audio-controls.test.js` للتحقق من روابط البدائل ورفض أي رابط `*_miles.mp3` في HTML أو خريطة الصوت. تطبيق روابط HTML يتم في تحديث واجهة منفصل.

## أصوات مدمجة خارج السجل — غير محقّقة

هذه أصوات `base64` مدمجة داخل HTML، وليست ملفات صوت على القرص، وبالتالي لا يشملها جرد السجل ولا أي ادعاء ترخيص:

- `index.html` و`public/index.html`: `SNAKE_SOUND_DATA` داخل إطار لعبة السلم والحية.
- `games/Battleship_UNMODIFIED/Battleship_Fullscreen_Voice_Update-2.html`: `recordedSfxData.normal` و`recordedSfxData.underwater`.
- `games/Billiards/Billiardo-Test-v73.html`: `audioData.hit` و`audioData.pocket`.
- `archive/legacy_games/Billiards.html`: نسخة قديمة من `audioData.hit` و`audioData.pocket`.

لا يوجد لهذه الأصوات سجل مصدر أو رخصة مُثبتة محلياً؛ حالتها `embedded_unverified` ويجب استبدالها بأصول موثقة أو حذفها قبل أي ادعاء بالاستخدام التجاري. لا يُعدّ أي منها ضمن الـ 489 ملفاً المُجردة.

## مصادر مُوثّقة سياساتها لكنها غير مُنزّلة في المشروع

### Kenney — CC0 1.0

صفحات الحزم الرسمية تعرض CC0 وتسمح بالاستخدام التجاري دون إلزام بالإسناد؛ لم تُنزّل حزم جديدة في هذا المشروع:

- https://kenney.nl/assets/ui-audio
- https://kenney.nl/assets/interface-sounds
- https://kenney.nl/assets/digital-audio
- https://kenney.nl/assets/impact-sounds
- https://kenney.nl/assets/casino-audio
- https://kenney.nl/support

### Mixkit — Sound Effects Free License فقط

تسمح بالاستخدام في الألعاب والمشاريع التجارية، وتمنع إعادة توزيع المؤثر منفرداً أو كحزمة أصول/قالب؛ لا يُصنّف أي ملف موجود على أنه من Mixkit بدون رخصة عنصر محدد:

- https://mixkit.co/license/modal/sfxFree/
- https://mixkit.co/terms/

## قاعدة اعتماد أي صوت جديد

لا ينتقل الصوت إلى `commercial_cleared` إلا بعد حفظ: رابط صفحة العنصر، اسم المُؤلف/الناشر، نسخة نص الرخصة أو ملف LICENSE، اسم الملف الأصلي وبصمته، قيود الاستخدام والإسناد، وحدث اللعبة المرتبط به. إن كان ملفاً مُقتَطعاً أو مُعدّلاً محلياً فيُذكر ذلك صراحةً في السجل.

## حدود الحكم

هذا سجل جرد وتوثيق، **وليس موافقة قانونية بنسبة 100%** ولا إقراراً بأن كل صوت مُرخّص. الإفادة المالكية تبقى إفادة، والأصوات المدمجة غير المحقّقة تحتاج قراراً منفصلاً.

ملاحظة للمتابعة: مراجع الملفات الخمسة المحذوفة في `index.html` و`public/index.html` تُستبدل بتعديل واجهة منفصل؛ خريطة الصوت والاختبارات والوثائق المذكورة هنا حُدّثت بالفعل، ولا تزال البدائل مشمولة بإفادة المالك لا بتحقق مستقل. كذلك تذكر وثيقة `MILLE_DISTANCE_AUDIO_UPDATE_AR_2026-11-12.txt` المسارات القديمة كسجل تاريخي مع تصحيح واضح بأنها حُذفت واستُبدلت.
