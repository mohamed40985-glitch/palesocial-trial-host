package com.palesocial.nativeapp;

import android.content.Context;
import android.media.AudioAttributes;
import android.os.Handler;
import android.os.Looper;
import android.media.SoundPool;
import android.speech.tts.TextToSpeech;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Real bundled sound effects and Arabic speech. Every playable event has its own
 * audible cue so a blind player can follow the table without looking at it.
 * All WAV files are copies of assets cleared in ASSET_LICENSE_MANIFEST.json.
 */
final class SoundManager {
  static final String ROLL = "roll";
  static final String MOVE = "move";
  static final String CARD = "card";
  static final String DRAW = "draw";
  static final String CHIPS = "chips";
  static final String COIN = "coin";
  static final String BALL = "ball";
  static final String TURN = "turn";
  static final String START = "start";
  static final String WIN = "win";
  static final String ERROR = "error";
  static final String NOTICE = "notice";
  static final String PAGE = "page";
  static final String DOUBLE = "double";
  static final String CLICK = "click";
  // TableX cue names. Each alias points to a licensed bundled WAV below.
  static final String CREATE = "create";
  static final String JOIN = "join";
  static final String STOP = "stop";
  static final String LEAVE = "leave";
  static final String CAPTURE = "capture";
  static final String KICK = "kick";
  static final String FINISH = "finish";
  static final String BOT_ADD = "botAdd";
  static final String BOT_REMOVE = "botRemove";
  static final String DOMINO_DRAW = "dominoDraw";
  static final String DOMINO_PLACE = "dominoPlace";
  static final String DOMINO_DOUBLE = "dominoDouble";
  static final String DOMINO_PASS = "dominoPass";
  static final String DOMINO_WIN = "dominoWin";
  static final String DOMINO_BLOCK = "dominoBlock";
  static final String DOMINO_MATCH = "dominoMatch";
  static final String MENU = "menu";
  // Ludo's own commercially cleared audio pack, mapped 1:1 to table events.
  static final String LUDO_ROLL = "ludoRoll";
  static final String LUDO_MOVE = "ludoMove";
  static final String LUDO_CAPTURE = "ludoCapture";
  static final String LUDO_HOUSE_OPEN = "ludoHouseOpen";
  static final String LUDO_HOUSE_CLOSE = "ludoHouseClose";
  static final String LUDO_HOUSE_FINISH = "ludoHouseFinish";
  static final String LUDO_WIN = "ludoWin";
  static final String LUDO_LOSE = "ludoLose";
  static final String LUDO_TURN = "ludoTurn";

  private final SoundPool pool;
  private final Map<String, Integer> sounds = new HashMap<>();
  private TextToSpeech tts;
  private boolean ttsReady;
  private boolean enabled;
  private boolean narration;
  private boolean interruptSpeech = true;
  private float speechRate = 1f;

  SoundManager(Context context, boolean enabled, boolean narration, float speechRate) {
    this.enabled = enabled;
    this.narration = narration;
    this.speechRate = speechRate;
    AudioAttributes attributes = new AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_GAME)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build();
    pool = new SoundPool.Builder().setMaxStreams(8).setAudioAttributes(attributes).build();
    load(context, ROLL, R.raw.sound_roll);
    load(context, MOVE, R.raw.sound_move);
    load(context, CARD, R.raw.sound_card);
    load(context, WIN, R.raw.sound_win);
    load(context, CLICK, R.raw.sound_click);
    load(context, TURN, R.raw.fx_turn);
    load(context, START, R.raw.fx_start);
    load(context, ERROR, R.raw.fx_error);
    load(context, COIN, R.raw.fx_coin);
    load(context, NOTICE, R.raw.fx_notice);
    load(context, BALL, R.raw.fx_ball);
    load(context, DRAW, R.raw.fx_draw);
    load(context, CHIPS, R.raw.fx_chips);
    load(context, PAGE, R.raw.fx_page);
    load(context, DOUBLE, R.raw.fx_double);
    load(context, LUDO_ROLL, R.raw.ludo_dice_roll);
    load(context, LUDO_MOVE, R.raw.ludo_move_step);
    load(context, LUDO_CAPTURE, R.raw.ludo_capture);
    load(context, LUDO_HOUSE_OPEN, R.raw.ludo_house_open);
    load(context, LUDO_HOUSE_CLOSE, R.raw.ludo_house_close);
    load(context, LUDO_HOUSE_FINISH, R.raw.ludo_house_finish);
    load(context, LUDO_WIN, R.raw.ludo_win_applause);
    load(context, LUDO_LOSE, R.raw.ludo_lose);
    load(context, LUDO_TURN, R.raw.ludo_turn);
    alias(CREATE, START);
    alias(JOIN, NOTICE);
    alias(STOP, ERROR);
    alias(LEAVE, PAGE);
    alias(CAPTURE, DOUBLE);
    alias(KICK, ERROR);
    alias(FINISH, WIN);
    alias(BOT_ADD, NOTICE);
    alias(BOT_REMOVE, PAGE);
    alias(DOMINO_DRAW, DRAW);
    alias(DOMINO_PLACE, MOVE);
    alias(DOMINO_DOUBLE, DOUBLE);
    alias(DOMINO_PASS, PAGE);
    alias(DOMINO_WIN, WIN);
    alias(DOMINO_BLOCK, ERROR);
    alias(DOMINO_MATCH, CARD);
    alias(MENU, CLICK);
    tts = new TextToSpeech(context.getApplicationContext(), status -> {
      if (status == TextToSpeech.SUCCESS && tts != null) {
        int arabic = tts.setLanguage(new Locale("ar"));
        ttsReady = arabic != TextToSpeech.LANG_MISSING_DATA && arabic != TextToSpeech.LANG_NOT_SUPPORTED;
        if (!ttsReady) tts.setLanguage(Locale.ENGLISH);
        applyRate();
      }
    });
  }

  private void load(Context context, String name, int resource) {
    sounds.put(name, pool.load(context, resource, 1));
  }

  private void alias(String name, String source) {
    Integer id = sounds.get(source);
    if (id != null) sounds.put(name, id);
  }

  private void applyRate() {
    if (tts != null && ttsReady) tts.setSpeechRate(speechRate);
  }

  void setEnabled(boolean value) { enabled = value; }
  void setNarration(boolean value) { narration = value; }
  void setInterruptSpeech(boolean value) { interruptSpeech = value; }
  void setSpeechRate(float value) { speechRate = value; applyRate(); }
  boolean isEnabled() { return enabled; }

  void play(String name) {
    if (!enabled) return;
    Integer id = sounds.get(name);
    if (id != null) pool.play(id, 1f, 1f, 1, 0, 1f);
  }

  /** Audible cue for an authoritative action before it is sent to the server. */
  void playForAction(String actionType) {
    if (actionType == null) { play(CLICK); return; }
    switch (actionType) {
      case "move": case "placeShips": case "dominoPlace": play(MOVE); break;
      case "fire": case "shoot": play(BALL); break;
      case "draw": case "takeDiscard": case "dominoDraw": play(DRAW); break;
      case "play": case "playCard": case "select": case "answer": case "discard": case "dominoMatch": play(CARD); break;
      case "bid": case "buy": case "decline": case "passAuction":
      case "offerTrade": case "acceptTrade": case "rejectTrade": case "cancelTrade":
      case "build": case "sellBuilding": case "mortgage": case "unmortgage": play(CHIPS); break;
      case "roll": case "continue": play(ROLL); break;
      case "declareBankrupt": play(ERROR); break;
      case "bank": case "nextRound": case "nextQuestion": case "declare": case "dominoWin": play(COIN); break;
      case "pass": case "endTurn": case "callUno": case "dominoPass": play(PAGE); break;
      case "catchUno": case "chooseColor": case "chooseCharacter":
      case "chooseContract": case "payJail": case "useJailFree": case "dominoDouble": play(DOUBLE); break;
      case "capture": play(CAPTURE); break;
      case "kick": play(KICK); break;
      case "finish": play(FINISH); break;
      default: play(CLICK);
    }
  }

  /** Authoritative Ludo actions use the game's own licensed sound pack. */
  void playForLudoAction(String actionType) {
    if (actionType == null) { play(LUDO_TURN); return; }
    switch (actionType) {
      case "roll": play(LUDO_ROLL); break;
      case "move": play(LUDO_MOVE); break;
      case "capture": play(LUDO_CAPTURE); break;
      case "chooseColor": play(LUDO_HOUSE_OPEN); break;
      case "finish": play(LUDO_HOUSE_FINISH); break;
      case "start": play(LUDO_HOUSE_OPEN); break;
      default: play(LUDO_TURN);
    }
  }

  /**
   * Map an engine/server cue (or an already exact ludo event name) to one of
   * Ludo's own licensed cues. Unknown cues fall back to the turn cue.
   */
  static String ludoEventForCue(String cue) {
    if (cue == null) return "";
    String value = cue.toLowerCase(Locale.ROOT);
    if (value.startsWith("ludo")) value = value.substring(4);
    if (value.equals("capture") || value.equals("captured") || value.equals("eat")) return LUDO_CAPTURE;
    if (value.equals("houseopen") || value.equals("house_open") || value.equals("open")) return LUDO_HOUSE_OPEN;
    if (value.equals("houseclose") || value.equals("house_close") || value.equals("housereturn")
        || value.equals("house_return") || value.equals("close")) return LUDO_HOUSE_CLOSE;
    if (value.equals("housefinish") || value.equals("house_finish") || value.equals("finish")) return LUDO_HOUSE_FINISH;
    if (value.equals("roll") || value.equals("dice")) return LUDO_ROLL;
    if (value.equals("move") || value.equals("moved") || value.equals("movestep")) return LUDO_MOVE;
    if (value.equals("win")) return LUDO_WIN;
    if (value.equals("lose")) return LUDO_LOSE;
    // Starting a game opens the board, then hands over the first turn.
    if (value.equals("start")) return LUDO_HOUSE_OPEN;
    if (value.equals("turn") || value.equals("pass")) return LUDO_TURN;
    return "";
  }

  /** Play a server-reported Ludo cue such as roll, capture or houseOpen. */
  void playForLudoCue(String cue) {
    String event = ludoEventForCue(cue);
    play(event.isEmpty() ? LUDO_TURN : event);
  }

  /** Audible cue for an event reported by the server, including bot moves. */
  void playForEvent(String eventType) {
    if (eventType == null) { play(NOTICE); return; }
    String value = eventType.toLowerCase(Locale.ROOT);
    if (value.startsWith("ludo")) {
      String ludoEvent = ludoEventForCue(value);
      if (!ludoEvent.isEmpty()) { play(ludoEvent); return; }
    }
    if (value.contains("botadd") || value.contains("bot_add")) play(BOT_ADD);
    else if (value.contains("botremove") || value.contains("bot_remove")) play(BOT_REMOVE);
    else if (value.contains("create")) play(CREATE);
    else if (value.contains("join")) play(JOIN);
    else if (value.contains("leave")) play(LEAVE);
    else if (value.contains("kick")) play(KICK);
    else if (value.contains("capture") || value.contains("eat")) play(CAPTURE);
    else if (value.contains("dominodraw")) play(DOMINO_DRAW);
    else if (value.contains("dominoplace")) play(DOMINO_PLACE);
    else if (value.contains("dominodouble")) play(DOMINO_DOUBLE);
    else if (value.contains("dominopass")) play(DOMINO_PASS);
    else if (value.contains("dominoblock")) play(DOMINO_BLOCK);
    else if (value.contains("dominomatch")) play(DOMINO_MATCH);
    else if (value.contains("dominowin")) play(DOMINO_WIN);
    else if (value.contains("roll") || value.contains("dice")) play(ROLL);
    else if (value.equals("move") || value.contains("movestep") || value.contains("ludomove")) play(MOVE);
    else if (value.contains("color") || value.contains("houseopen") || value.contains("housemove")) play(DOUBLE);
    else if (value.contains("shoot") || value.contains("fire") || value.contains("ball")) play(BALL);
    else if (value.contains("card") || value.contains("discard")) play(CARD);
    else if (value.contains("draw")) play(DRAW);
    else if (value.contains("win") || value.contains("finish")) play(FINISH);
    else if (value.contains("round")) play(WIN);
    else if (value.contains("stop")) play(STOP);
    else if (value.contains("turn")) play(TURN);
    else if (value.contains("chat") || value.contains("message") || value.contains("speech")) play(NOTICE);
    else if (value.contains("error") || value.contains("foul")) play(ERROR);
    else play(NOTICE);
  }

  void playStart() {
    play(START);
    play(TURN);
  }

  /** Speech for bot chat and explicit questions, always flushed. */
  void speak(String text) {
    if (!enabled || tts == null || !ttsReady || text == null || text.trim().isEmpty()) return;
    int queue = interruptSpeech ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD;
    tts.speak(text, queue, null, "palesocial-speak-" + System.currentTimeMillis());
  }

  /** Short spoken status line for blind players; queued behind bot speech. */
  void announce(String text) {
    if (!enabled || !narration || tts == null || !ttsReady || text == null || text.trim().isEmpty()) return;
    tts.speak(text, TextToSpeech.QUEUE_ADD, null, "palesocial-event-" + System.currentTimeMillis());
  }

  void stopSpeech() {
    try { if (tts != null) tts.stop(); } catch (Exception ignored) {}
  }

  void shutdownAfter(long delayMillis) {
    new Handler(Looper.getMainLooper()).postDelayed(this::shutdown, delayMillis);
  }

  void shutdown() {
    try { pool.release(); } catch (Exception ignored) {}
    try { if (tts != null) tts.shutdown(); } catch (Exception ignored) {}
  }
}
