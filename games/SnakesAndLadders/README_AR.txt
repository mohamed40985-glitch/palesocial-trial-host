السلم والحية
============

منطق اللعبة مضمّن في public/index.html داخل iframe srcdoc.

الأصوات:
- النرد وصوت هبوط الحية: بيانات صوتية مضمنة في اللعبة.
- صعود السلم: sounds/library400/Musical Effects/music_box_chime_positive.wav
- الحركة العادية: sounds/library400/Materials/wood_small_drop.wav
- الفوز: sounds/library400/Musical Effects/brass_positive_long.wav
- انتقال الدور: sounds/library400/Musical Effects/8_bit_chime_quick.wav

تستقبل اللعبة إعداد الصوت العام من المنصة عبر رسائل platform-sound-setting وplatform-snake-start. جميع الأصوات الجديدة تعود إلى ملفات موجودة في مكتبة المشروع.
