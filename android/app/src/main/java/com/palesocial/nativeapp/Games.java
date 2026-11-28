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

  private Games() {}

  static String label(String key) {
    for (int i = 0; i < KEYS.length; i++) if (KEYS[i].equals(key)) return LABELS[i];
    return key == null ? "لعبة" : key;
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
