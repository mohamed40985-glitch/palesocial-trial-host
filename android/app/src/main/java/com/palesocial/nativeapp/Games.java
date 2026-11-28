package com.palesocial.nativeapp;

/** Game catalogue used by the native client. Keys match the server's authoritative engine keys. */
final class Games {
  static final String[] KEYS = {
    "ludo", "farkle", "mille", "domino", "scopa", "survival", "cards",
    "snakes_ladders", "uno", "millionaire", "billiards", "battleship", "monopoly"
  };

  private static final String[] LABELS = {
    "لودو", "فاركل", "ألف ميل", "دومينو", "سكوبا", "ساحة البقاء", "ورق",
    "ثعبان وسلم", " uno", "المليونير", "بلياردو", "سفن حربية", "مونوبولي"
  };

  private Games() {}

  static String label(String key) {
    for (int i = 0; i < KEYS.length; i++) if (KEYS[i].equals(key)) return LABELS[i];
    return key == null ? "لعبة" : key;
  }

  static boolean isBotGame(String key) {
    return "ludo".equals(key) || "farkle".equals(key) || "mille".equals(key) || "domino".equals(key)
      || "scopa".equals(key) || "survival".equals(key) || "cards".equals(key)
      || "snakes_ladders".equals(key) || "uno".equals(key) || "billiards".equals(key)
      || "battleship".equals(key) || "millionaire".equals(key) || "monopoly".equals(key);
  }

  static int defaultMaxPlayers(String key) {
    if ("billiards".equals(key) || "battleship".equals(key) || "monopoly".equals(key)) return 4;
    return 4;
  }
}
