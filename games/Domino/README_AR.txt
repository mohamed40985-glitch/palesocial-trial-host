الدومينو
========

منطق اللعبة الحالي مضمّن في public/index.html.

خريطة الأصوات:
- سحب القطعة: games/shared-audio/card-draw.wav
- وضع القطعة: sounds/library400/Card and Board/chips_place_1.wav
- وضع الدبل: sounds/library400/Card and Board/chips_stack.wav
- تمرير الدور: sounds/library400/Musical Effects/8_bit_chime_quick.wav
- إغلاق/تعذر الحركة: sounds/library400/Retro/power_down.wav
- الفوز: sounds/library400/Musical Effects/brass_positive_long.wav

يتم تشغيل الأصوات عبر طبقة REAL_AUDIO وbeep الموجودة في المنصة، وتحترم إعداد الصوت العام. لا توجد مكتبة صوت مكررة.
