package com.palesocial.nativeapp;

/** Game catalogue used by the native client. Keys match the server's authoritative engine keys. */
final class Games {
  static final String[] KEYS = {
    "ludo", "farkle", "mille", "domino", "scopa", "survival", "cards",
    "snakes_ladders", "uno", "millionaire", "billiards", "battleship", "monopoly"
  };

  private static final String[] LABELS = {
    "لودو", "فاركل", "ألف ميل", "دومينو", "سكوبا", "ساحة البقاء", "ورق",
    "ثعبان وسلم", "أونو", "المليونير", "بلياردو", "سفن حربية", "مونوبولي"
  };

  private static final String[] HELP = {
    "لودو: في البداية ارمِ ٦ لتحديد اللون. ثم ارمِ النرد، وتُقنى نتائج ٦ أولاً؛ اختر قطعة قانونية لكل رقم. إخراج قطعة من القاعدة يحتاج ٦، والوصول للمنزل يحتاج العدد الدقيق. الأكل يمنح رمية إضافية، وثلاث ستات متتالية تلغي الدور. في وضع الفرق يفوز الفريق بإيصال قطع جميع أعضائه.",
    "فاركل: ارمِ النرد، اختر النرد الذي يعطي نقاطاً (1 أو 5 أو ثلاثة متشابهة)، ثم اجمع النقاط أو تابع الرمي. إذا لم تسجل أي نتيجة خسرت الدور.",
    "ألف ميل: اسحب بطاقة في بداية دورك ثم العب بطاقة مسافة أو عطل أو أمان، أو استبعد بطاقة. ابدأ سيارتك قبل استخدام بطاقات المسافة والهجمات.",
    "دومينو: ضع قطعة تطابق طرف الخط يميناً أو يساراً. إذا لم تجد قطعة، اسحب من الكومة، وإذا كانت فارغة مرّر الدور.",
    "سكوبا: اختر بطاقة من يدك واختر بطاقة أو مجموعة بطاقات من الطاولة مجموع قيمتها يساوي قيمة بطاقتك. من لا يستطيع الأسر يرمي بطاقة على الطاولة.",
    "ساحة البقاء: اختر شخصيتك أولاً، ثم العب بطاقة بطاقتك مقابل خصمك وانهِ دورك. من يصل إلى صفر نقاط يخسر.",
    "ورق: في كونكان وبسرة اسحب ثم استبعد، أو التقط البطاقات من الطاولة حسب نوع اللعبة. في طرنيب وتركس وهاند وبيناكل تحتاج أربعة لاعبين وتُحدد المزاد أو العقد قبل اللعب.",
    "ثعبان وسلم: ارمِ النرد وتحرك؛ إذا هبطت على رأس ثعبان ترجع للخلف، وإذا هبطت على أول سلم تصعد للأمام. أول من يصل للنهاية يفوز.",
    "أونو: العب بطاقة بنفس اللون أو الرقم، أو اسحب بطاقة إذا لم تجد. قل UNO عندما يبقى لديك بطاقة واحدة، واطلب من الخصم الذي نسي ذلك.",
    "المليونير: أجب عن السؤال المعروض من أربع إجابات. بعد أن يجيب الجميع ينتقل المالك للسؤال التالي.",
    "بلياردو: اختر زاوية وقوة للتصويب. إذا أدخلت الكرة الهدف تابع التصويب، وإذا ارتكبت خطأ ينتقل الدور للخصم.",
    "سفن حربية: ضع السفن الخمس على الشبكة ثم أطلق النار على إحداثيات الخصم. من يغرق كل سفن الخصم أولاً يفوز.",
    "مونوبولي: ارمِ النرد وتحرك، ثم اشترِ الخانة أو ارفضها أو اشترك في المزاد. عند الحاجة تخطي المزاد أو ادفع السجن أو استخدم بطاقة الخروج، ثم أنهِ الدور."
  };

  private Games() {}

  static String label(String key) {
    for (int i = 0; i < KEYS.length; i++) if (KEYS[i].equals(key)) return LABELS[i];
    return key == null ? "لعبة" : key;
  }

  static String instructions(String key) {
    for (int i = 0; i < KEYS.length; i++) if (KEYS[i].equals(key)) return HELP[i];
    return "اختر إجراءً من شريط اللعب؛ القواعد الكاملة تُرسل من الخادم الموثوق.";
  }

  static boolean isBotGame(String key) {
    // Must match the server's BOT_GAMES set exactly. Battleship and Millionaire
    // are human-only on the server, so the native UI must not promise a bot there.
    return "mille".equals(key) || "ludo".equals(key) || "farkle".equals(key) || "domino".equals(key)
      || "scopa".equals(key) || "survival".equals(key) || "cards".equals(key)
      || "snakes_ladders".equals(key) || "uno".equals(key) || "monopoly".equals(key)
      || "billiards".equals(key);
  }

  static int minPlayers(String key) {
    return "battleship".equals(key) ? 2 : 2;
  }

  static int maxPlayers(String key) {
    if ("ludo".equals(key) || "domino".equals(key) || "cards".equals(key)) return 4;
    if ("billiards".equals(key)) return 4;
    if ("battleship".equals(key)) return 2;
    if ("farkle".equals(key) || "scopa".equals(key) || "monopoly".equals(key) || "snakes_ladders".equals(key)) return 6;
    if ("mille".equals(key) || "survival".equals(key) || "millionaire".equals(key)) return 10;
    return 10;
  }

  static int defaultMaxPlayers(String key) {
    if ("battleship".equals(key)) return 2;
    if ("cards".equals(key)) return 4;
    return Math.min(4, maxPlayers(key));
  }
}
