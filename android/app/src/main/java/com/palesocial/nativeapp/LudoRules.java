package com.palesocial.nativeapp;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Read-only mirror of the authoritative public Ludo state. It never owns game state. */
final class LudoRules {
  static final int[] STARTS = {0, 13, 26, 39};
  static final int[] DEFAULT_SAFE = {0, 8, 13, 21, 26, 34, 39, 47};
  static final String[] COLOR_NAMES = {"الأحمر", "الأزرق", "الأخضر", "الأصفر"};
  private static final String[] COLOR_KEYS = {"red", "blue", "green", "yellow"};

  private LudoRules() {}

  static boolean isLudo(JSONObject state) {
    return state != null && "ludo".equals(state.optString("gameKey", ""));
  }

  // TableEx entry squares: normal red/green leave from 1 and blue/yellow from 27.
  // Free mode spreads the homes over 1, 14, 27 and 40 instead.
  static int startOf(JSONObject state, int seat) {
    String color = colorOf(state, seat);
    if (isFreeMode(state)) {
      if ("blue".equals(color)) return 13;
      if ("green".equals(color)) return 26;
      if ("yellow".equals(color)) return 39;
      return 0;
    }
    if ("blue".equals(color) || "yellow".equals(color)) return 26;
    if ("red".equals(color) || "green".equals(color)) return 0;
    return seat >= 0 && seat < STARTS.length ? STARTS[seat] : 0;
  }

  static int global(JSONObject state, int seat, int pos) {
    return (startOf(state, seat) + pos) % 52;
  }

  /** True when a 0-based ring cell is this seat's colour-based entry square. */
  static boolean isStartCell(JSONObject state, int seat, int cell) {
    return cell >= 0 && cell < 52 && global(state, seat, 0) == cell;
  }

  static String squareLabel(JSONObject state, int seat, int pos) {
    if (pos < 0) return "في البيت";
    if (pos >= 58) return "النهاية";
    if (pos >= 52) return "مسار النهاية " + (pos - 51);
    return "المربع " + (global(state, seat, pos) + 1);
  }

  static int winPieces(JSONObject state) {
    JSONObject settings = state == null ? null : state.optJSONObject("settings");
    int value = settings == null ? 4 : settings.optInt("ludoWinPieces", 4);
    return value == 2 ? 2 : 4;
  }

  static boolean isSafe(JSONObject state, int cell) {
    boolean free = isFreeMode(state);
    // Free mode always has the eight TableEx safe squares, even if the engine
    // omitted them or published an incomplete array.
    if (free) for (int value : DEFAULT_SAFE) if (value == cell) return true;
    JSONArray safe = state == null ? null : state.optJSONArray("safeCells");
    if (safe == null) {
      if (free) return false;
      for (int value : DEFAULT_SAFE) if (value == cell) return true;
      return false;
    }
    for (int i = 0; i < safe.length(); i++) if (safe.optInt(i, -1) == cell) return true;
    return false;
  }

  static boolean isFreeMode(JSONObject state) {
    JSONObject settings = state == null ? null : state.optJSONObject("settings");
    String mode = settings == null ? "normal" : settings.optString("ludoMode", "normal");
    if ("free".equals(mode)) return true;
    if (settings != null && settings.optBoolean("ludoModeFree", false)) return true;
    return state != null && state.optBoolean("ludoModeFree", false);
  }

  static int teamOf(JSONObject state, int seat) {
    JSONObject teams = state == null ? null : state.optJSONObject("teamOf");
    JSONObject settings = state == null ? null : state.optJSONObject("settings");
    // TableEx pairs the facing colours: red with yellow, blue with green.
    // Never fall back to seat parity, which would pair the wrong colours.
    boolean teamGame = !isFreeMode(state)
      && ((settings != null && settings.optBoolean("ludoTeams", false)) || teams != null);
    if (teamGame) {
      String color = colorOf(state, seat);
      if ("red".equals(color) || "yellow".equals(color)) return 0;
      if ("blue".equals(color) || "green".equals(color)) return 1;
    }
    if (teams == null || !teams.has(String.valueOf(seat))) return seat;
    return teams.optInt(String.valueOf(seat), seat);
  }

  static boolean teammate(JSONObject state, int seat, int other) {
    if (isFreeMode(state)) return false;
    return teamOf(state, seat) == teamOf(state, other);
  }

  private static boolean opposing(String mine, String rival) {
    return ("red".equals(mine) && "blue".equals(rival))
      || ("blue".equals(mine) && "red".equals(rival))
      || ("green".equals(mine) && "yellow".equals(rival))
      || ("yellow".equals(mine) && "green".equals(rival));
  }

  static String colorOf(JSONObject state, int seat) {
    JSONObject colors = state == null ? null : state.optJSONObject("colors");
    String color = colors == null ? "" : colors.optString(String.valueOf(seat), "");
    if (color.isEmpty() && seat >= 0 && seat < COLOR_KEYS.length) return COLOR_KEYS[seat];
    return color;
  }

  static String colorName(JSONObject state, int seat) {
    String color = colorOf(state, seat);
    if ("red".equals(color)) return "الأحمر";
    if ("blue".equals(color)) return "الأزرق";
    if ("green".equals(color)) return "الأخضر";
    if ("yellow".equals(color)) return "الأصفر";
    return seat >= 0 && seat < COLOR_NAMES.length ? COLOR_NAMES[seat] : "لاعب";
  }

  static String colorNameShort(JSONObject state, int seat) {
    String color = colorOf(state, seat);
    if ("red".equals(color)) return "أحمر";
    if ("blue".equals(color)) return "أزرق";
    if ("green".equals(color)) return "أخضر";
    if ("yellow".equals(color)) return "أصفر";
    return "لاعب";
  }

  /** Accessible label naming the piece's colour and current square, never just "قطعة N". */
  static String pieceLabel(JSONObject state, int seat, int piece) {
    JSONArray pieces = state == null ? null : state.optJSONArray("pieces");
    JSONArray own = pieces == null ? null : pieces.optJSONArray(seat);
    int pos = own == null || piece < 0 || piece >= own.length() ? -1 : own.optInt(piece, -1);
    return colorNameShort(state, seat) + " " + (piece + 1) + " " + squareLabel(state, seat, pos);
  }

  static String playerName(JSONObject state, int seat) {
    JSONArray players = state == null ? null : state.optJSONArray("players");
    if (players != null) {
      for (int i = 0; i < players.length(); i++) {
        JSONObject player = players.optJSONObject(i);
        if (player != null && player.optInt("seat", -1) == seat) {
          String name = player.optString("username", player.optString("display_name", player.optString("displayName", "")));
          if (!name.isEmpty()) return name;
        }
      }
    }
    return "المقعد " + seat;
  }

  static List<Integer> legalPieces(JSONObject state, int seat, int die) {
    List<Integer> result = new ArrayList<>();
    JSONArray pieces = state == null ? null : state.optJSONArray("pieces");
    JSONArray own = pieces == null ? null : pieces.optJSONArray(seat);
    if (own == null || die < 1 || die > 6) return result;
    for (int i = 0; i < own.length(); i++) {
      int from = own.optInt(i, -1);
      int to = from < 0 ? (die == 6 ? 0 : -1) : from + die;
      if (to >= 0 && to <= 58 && (from >= 0 || die == 6)) result.add(i);
    }
    return result;
  }

  /**
   * TableEx forcedCapture closes a player's safe zone until they have killed;
   * it does not force a capturing move whenever one happens to be available.
   * The authoritative server filters illegal moves, so mirror its legal list.
   */
  static List<Integer> playablePieces(JSONObject state, int seat, int die) {
    return legalPieces(state, seat, die);
  }

  static boolean wouldCapture(JSONObject state, int seat, int piece, int die) {
    JSONArray pieces = state == null ? null : state.optJSONArray("pieces");
    JSONArray own = pieces == null ? null : pieces.optJSONArray(seat);
    if (own == null || piece < 0 || piece >= own.length()) return false;
    int pos = own.optInt(piece, -1);
    int next = pos + die;
    if (pos < 0 || next < 0 || next >= 52) return false;
    int cell = global(state, seat, next);
    if (isSafe(state, cell)) return false;
    boolean free = isFreeMode(state);
    String mine = colorOf(state, seat);
    for (int other = 0; other < pieces.length(); other++) {
      if (other == seat || teammate(state, seat, other)) continue;
      if (!free && !opposing(mine, colorOf(state, other))) continue;
      JSONArray rivals = pieces.optJSONArray(other);
      if (rivals == null) continue;
      for (int i = 0; i < rivals.length(); i++) {
        int rival = rivals.optInt(i, -1);
        if (rival >= 0 && rival < 52 && global(state, other, rival) == cell) return true;
      }
    }
    return false;
  }

  /** Read-only TableEx turn order by colour: red, blue, green, yellow. */
  static List<Integer> turnOrderSeats(JSONObject state) {
    List<Integer> order = new ArrayList<>();
    JSONArray players = state == null ? null : state.optJSONArray("players");
    if (players == null) return order;
    for (String color : COLOR_KEYS) {
      for (int i = 0; i < players.length(); i++) {
        JSONObject player = players.optJSONObject(i);
        if (player == null) continue;
        int seat = player.optInt("seat", -1);
        if (seat >= 0 && color.equals(colorOf(state, seat)) && !order.contains(seat)) order.add(seat);
      }
    }
    return order;
  }

  static List<Integer> queueOrder(JSONArray rolls) {
    List<Integer> result = new ArrayList<>();
    if (rolls == null) return result;
    for (int i = 0; i < rolls.length(); i++) if (rolls.optInt(i, 0) == 6) result.add(6);
    for (int i = 0; i < rolls.length(); i++) if (rolls.optInt(i, 0) != 6) result.add(rolls.optInt(i, 0));
    return result;
  }

  static int currentDie(JSONObject state) {
    JSONArray queue = state == null ? null : state.optJSONArray("rollQueue");
    return queue == null || queue.length() == 0 ? -1 : queue.optInt(0, -1);
  }

  static int[] counts(JSONObject state, int seat) {
    int[] result = {0, 0, 0, 0}; // base, track, home, finished
    JSONArray pieces = state == null ? null : state.optJSONArray("pieces");
    JSONArray own = pieces == null ? null : pieces.optJSONArray(seat);
    if (own == null) return result;
    for (int i = 0; i < own.length(); i++) {
      int pos = own.optInt(i, -1);
      if (pos < 0) result[0]++;
      else if (pos < 52) result[1]++;
      else if (pos < 58) result[2]++;
      else result[3]++;
    }
    return result;
  }

  static String describePieces(JSONObject state) {
    StringBuilder out = new StringBuilder();
    JSONArray pieces = state == null ? null : state.optJSONArray("pieces");
    if (pieces == null) return out.toString();
    for (int seat = 0; seat < pieces.length(); seat++) {
      int[] counts = counts(state, seat);
      if (out.length() > 0) out.append(". ");
      out.append("قطع ").append(colorName(state, seat))
        .append(": ").append(counts[0]).append(" في القاعدة، ")
        .append(counts[1]).append(" في المسار، ")
        .append(counts[2]).append(" في مسار النهاية، ")
        .append(counts[3]).append(" وصلت");
    }
    return out.toString();
  }

  static String winnerText(JSONObject state) {
    if (state == null || !"finished".equals(state.optString("phase", ""))) return "";
    int winner = state.optInt("winnerSeat", -1);
    if (state.opt("winnerTeam") != null) return "فاز الفريق " + (state.optInt("winnerTeam", 0) + 1);
    return winner >= 0 ? "فاز " + colorName(state, winner) : "انتهت اللعبة";
  }
}
