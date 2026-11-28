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

  private final SoundPool pool;
  private final Map<String, Integer> sounds = new HashMap<>();
  private TextToSpeech tts;
  private boolean ttsReady;
  private boolean enabled;
  private boolean narration;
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

  private void applyRate() {
    if (tts != null && ttsReady) tts.setSpeechRate(speechRate);
  }

  void setEnabled(boolean value) { enabled = value; }
  void setNarration(boolean value) { narration = value; }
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
      case "roll": play(ROLL); break;
      case "move": case "placeShips": play(MOVE); break;
      case "fire": case "shoot": play(BALL); break;
      case "draw": case "takeDiscard": play(DRAW); break;
      case "play": case "playCard": case "select": case "answer": case "discard": play(CARD); break;
      case "bid": case "buy": case "decline": case "passAuction": play(CHIPS); break;
      case "bank": case "nextRound": case "nextQuestion": case "declare": play(COIN); break;
      case "pass": case "endTurn": case "callUno": play(PAGE); break;
      case "catchUno": case "chooseColor": case "chooseCharacter":
      case "chooseContract": case "payJail": case "useJailFree": play(DOUBLE); break;
      default: play(CLICK);
    }
  }

  /** Audible cue for an event reported by the server, including bot moves. */
  void playForEvent(String eventType) {
    if (eventType == null) { play(NOTICE); return; }
    String value = eventType.toLowerCase(Locale.ROOT);
    if (value.contains("roll") || value.contains("dice")) play(ROLL);
    else if (value.contains("shoot") || value.contains("fire") || value.contains("ball")) play(BALL);
    else if (value.contains("card") || value.contains("play") || value.contains("discard")) play(CARD);
    else if (value.contains("draw")) play(DRAW);
    else if (value.contains("win") || value.contains("finish") || value.contains("round")) play(WIN);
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
    tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "palesocial-speak-" + System.currentTimeMillis());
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
