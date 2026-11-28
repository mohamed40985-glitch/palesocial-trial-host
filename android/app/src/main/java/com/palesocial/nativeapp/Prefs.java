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

  boolean botVoice() { return store.getBoolean("botVoice", true); }
  void botVoice(boolean value) { store.edit().putBoolean("botVoice", value).apply(); }

  boolean loggedIn() { return !token().isEmpty(); }

  void clearSession() {
    store.edit().remove("token").remove("username").apply();
  }
}
