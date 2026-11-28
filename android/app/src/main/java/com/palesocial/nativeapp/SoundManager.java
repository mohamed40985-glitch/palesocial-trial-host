package com.palesocial.nativeapp;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.SoundPool;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Real bundled sound effects plus Arabic bot speech. No Web Audio, no browser. */
final class SoundManager {
  static final String ROLL = "roll";
  static final String MOVE = "move";
  static final String CARD = "card";
  static final String WIN = "win";
  static final String CLICK = "click";

  private final SoundPool pool;
  private final Map<String, Integer> sounds = new HashMap<>();
  private TextToSpeech tts;
  private boolean ttsReady;
  private boolean enabled;

  SoundManager(Context context, boolean enabled) {
    this.enabled = enabled;
    AudioAttributes attributes = new AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_GAME)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build();
    pool = new SoundPool.Builder().setMaxStreams(8).setAudioAttributes(attributes).build();
    sounds.put(ROLL, pool.load(context, R.raw.sound_roll, 1));
    sounds.put(MOVE, pool.load(context, R.raw.sound_move, 1));
    sounds.put(CARD, pool.load(context, R.raw.sound_card, 1));
    sounds.put(WIN, pool.load(context, R.raw.sound_win, 1));
    sounds.put(CLICK, pool.load(context, R.raw.sound_click, 1));
    tts = new TextToSpeech(context.getApplicationContext(), status -> {
      if (status == TextToSpeech.SUCCESS) {
        int arabic = tts.setLanguage(new Locale("ar"));
        ttsReady = arabic != TextToSpeech.LANG_MISSING_DATA && arabic != TextToSpeech.LANG_NOT_SUPPORTED;
        if (!ttsReady) tts.setLanguage(Locale.ENGLISH);
        tts.setSpeechRate(1.0f);
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
          @Override public void onStart(String utteranceId) {}
          @Override public void onDone(String utteranceId) {}
          @Override public void onError(String utteranceId) {}
        });
      }
    });
  }

  void setEnabled(boolean value) { enabled = value; }
  boolean isEnabled() { return enabled; }

  void play(String name) {
    if (!enabled) return;
    Integer id = sounds.get(name);
    if (id != null) pool.play(id, 1f, 1f, 1, 0, 1f);
  }

  void playForAction(String actionType) {
    if (actionType == null) { play(CLICK); return; }
    switch (actionType) {
      case "roll": play(ROLL); break;
      case "move": case "fire": case "shoot": case "placeShips": play(MOVE); break;
      case "play": case "playCard": case "draw": case "discard": case "select": case "answer": play(CARD); break;
      case "nextRound": case "nextQuestion": play(WIN); break;
      default: play(CLICK);
    }
  }

  void speak(String text) {
    if (!enabled || tts == null || !ttsReady || text == null || text.trim().isEmpty()) return;
    tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "palesocial-bot-" + System.currentTimeMillis());
  }

  void shutdown() {
    try { pool.release(); } catch (Exception ignored) {}
    try { if (tts != null) tts.shutdown(); } catch (Exception ignored) {}
  }
}
