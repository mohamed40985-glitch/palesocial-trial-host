package com.palesocial.nativeapp;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** Minimal authenticated HTTP/JSON client for the Palesocial server. No third-party libraries. */
final class Api {
  static final class ApiException extends Exception {
    final int code;
    ApiException(int code, String message) { super(message); this.code = code; }
  }

  private final String base;
  private final String token;

  Api(String base, String token) {
    this.base = base.replaceAll("/+$", "");
    this.token = token;
  }

  JSONObject object(String method, String path, JSONObject body) throws ApiException {
    try {
      return new JSONObject(parse(method, path, body, false).toString());
    } catch (Exception e) {
      throw new ApiException(0, "استجابة خادم غير صالحة");
    }
  }

  JSONArray array(String method, String path, JSONObject body) throws ApiException {
    Object parsed = parse(method, path, body, true);
    if (parsed instanceof JSONArray) return (JSONArray) parsed;
    return new JSONArray();
  }

  private Object parse(String method, String path, JSONObject body, boolean wantArray) throws ApiException {
    HttpURLConnection connection = null;
    try {
      URL url = new URL(base + path);
      connection = (HttpURLConnection) url.openConnection();
      connection.setRequestMethod(method);
      connection.setConnectTimeout(15000);
      connection.setReadTimeout(30000);
      connection.setRequestProperty("Accept", "application/json");
      connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
      if (token != null && !token.isEmpty()) connection.setRequestProperty("Authorization", "Bearer " + token);
      if (body != null) {
        connection.setDoOutput(true);
        byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
        connection.setFixedLengthStreamingMode(bytes.length);
        OutputStream out = connection.getOutputStream();
        try { out.write(bytes); } finally { out.close(); }
      }
      int code = connection.getResponseCode();
      InputStream stream = code >= 200 && code < 300 ? connection.getInputStream() : connection.getErrorStream();
      String text = read(stream);
      if (code < 200 || code >= 300) {
        String message = "HTTP " + code;
        try {
          JSONObject error = new JSONObject(text);
          if (error.has("error")) message = error.getString("error");
        } catch (Exception ignored) {
          if (text != null && !text.trim().isEmpty()) message = text.trim().substring(0, Math.min(240, text.trim().length()));
        }
        throw new ApiException(code, message);
      }
      if (text == null || text.trim().isEmpty()) return wantArray ? new JSONArray() : new JSONObject();
      Object parsed = wantArray ? new JSONArray(text) : new JSONObject(text);
      return parsed;
    } catch (ApiException e) {
      throw e;
    } catch (Exception e) {
      throw new ApiException(0, e.getMessage() == null ? "تعذر الاتصال بالخادم" : e.getMessage());
    } finally {
      if (connection != null) connection.disconnect();
    }
  }

  private static String read(InputStream stream) throws Exception {
    if (stream == null) return "";
    BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8));
    StringBuilder builder = new StringBuilder();
    String line;
    while ((line = reader.readLine()) != null) builder.append(line);
    reader.close();
    return builder.toString();
  }
}
