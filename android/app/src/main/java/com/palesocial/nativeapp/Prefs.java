package com.palesocial.nativeapp;

import android.content.Context;
import android.content.SharedPreferences;

/** Locally stored session and sound preferences. */
final class Prefs {
  static final String DEFAULT_SERVER = "https://palesocial-trial-host.ethiodeploy.app";
  private static final String NAME = "palesocial_native";

  private final SharedPreferences store;

  Prefs(Context context) {
    store = context.getSharedPreferences(NAME, Context.MODE_PRIVATE);
  }

  String server() {
    String value = store.getString("server", DEFAULT_SERVER);
    return value == null || value.trim().isEmpty() ? DEFAULT_SERVER : value.trim();
  }

  void server(String value) {
    store.edit().putString("server", value == null ? DEFAULT_SERVER : value.trim()).apply();
  }

  String token() { return store.getString("token", ""); }
  void token(String value) { store.edit().putString("token", value == null ? "" : value).apply(); }

  String username() { return store.getString("username", ""); }
  void username(String value) { store.edit().putString("username", value == null ? "" : value).apply(); }

  boolean sound() { return store.getBoolean("sound", true); }
  void sound(boolean value) { store.edit().putBoolean("sound", value).apply(); }

  /** Voice commentary is exclusive to CityShadows; table games stay text-only. */
  boolean botVoice() { return store.getBoolean("botVoice", false); }
  void botVoice(boolean value) { store.edit().putBoolean("botVoice", value).apply(); }

  /** Spoken description of every move and turn change for blind players. */
  boolean narration() { return store.getBoolean("narration", true); }
  void narration(boolean value) { store.edit().putBoolean("narration", value).apply(); }

  float speechRate() { return store.getFloat("speechRate", 1f); }
  void speechRate(float value) { store.edit().putFloat("speechRate", Math.max(0.5f, Math.min(2f, value))).apply(); }

  /** TableX interrupt_speech: flush older bot speech when a new line arrives. */
  boolean interruptSpeech() { return store.getBoolean("interruptSpeech", true); }
  void interruptSpeech(boolean value) { store.edit().putBoolean("interruptSpeech", value).apply(); }

  boolean highContrast() { return store.getBoolean("highContrast", false); }
  void highContrast(boolean value) { store.edit().putBoolean("highContrast", value).apply(); }

  boolean showHints() { return store.getBoolean("showHints", true); }
  void showHints(boolean value) { store.edit().putBoolean("showHints", value).apply(); }

  /** Rotate the whole board; saved so each game opens in the player's orientation. */
  int boardRotation() { return store.getInt("boardRotation", 0); }
  void boardRotation(int value) { store.edit().putInt("boardRotation", ((value % 360) + 360) % 360).apply(); }

  /** TableX-style gesture gates: reader mode disables all one-finger gestures. */
  boolean gestureMaster() { return store.getBoolean("gestureMaster", true); }
  void gestureMaster(boolean value) { store.edit().putBoolean("gestureMaster", value).apply(); }
  boolean gestureSingle() { return store.getBoolean("gestureSingle", true); }
  void gestureSingle(boolean value) { store.edit().putBoolean("gestureSingle", value).apply(); }
  boolean gestureDouble() { return store.getBoolean("gestureDouble", true); }
  void gestureDouble(boolean value) { store.edit().putBoolean("gestureDouble", value).apply(); }
  boolean gestureReader() { return store.getBoolean("gestureReader", false); }
  void gestureReader(boolean value) { store.edit().putBoolean("gestureReader", value).apply(); }

  boolean loggedIn() { return !token().isEmpty(); }

  void clearSession() {
    store.edit().remove("token").remove("username").apply();
  }

  void resetSettings() {
    store.edit().putBoolean("sound", true).putBoolean("botVoice", false)
      .putBoolean("narration", true).putFloat("speechRate", 1f)
      .putBoolean("interruptSpeech", true)
      .putBoolean("highContrast", false).putBoolean("showHints", true)
      .putBoolean("gestureMaster", true).putBoolean("gestureSingle", true)
      .putBoolean("gestureDouble", true).putBoolean("gestureReader", false)
      .putInt("boardRotation", 0).apply();
  }
}
