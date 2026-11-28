package com.palesocial.nativeapp;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.util.AttributeSet;
import android.view.MotionEvent;
import android.view.View;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Locale;

/**
 * Native game surface. Renders the authoritative server state and implements
 * TableX-style touch handling: tap to select, drag to play, pinch to zoom,
 * one-finger pan, two-finger rotation, double-tap to reset the view, plus a
 * spoken board description for blind players.
 */
final class BoardView extends View {
  interface SelectionListener {
    void onSelected(String kind, int index, String id);
    void onDropped(String kind, int index, float x, float y);
    void onSwipe(String direction);
    void onTwoFinger(String direction);
  }

  private final Paint boardPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
  private final Paint cellPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
  private final Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
  private final Paint tokenPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
  private final Paint linkPaint = new Paint(Paint.ANTI_ALIAS_FLAG);

  private JSONObject state;
  private String gameKey = "";
  private int mySeat;
  private SelectionListener listener;
  private int selectedIndex = -1;
  private String selectedId;
  private int selectedPiece = -1;

  private float scale = 1f;
  private float offsetX;
  private float offsetY;
  private float downX;
  private float downY;
  private float lastX;
  private float lastY;
  private float pinchStartDistance;
  private float pinchStartScale;
  private float pinchStartAngle;
  private int pinchStartRotation;
  private int rotation;
  private boolean highContrast;
  private boolean dragging;
  private boolean multiTouch;
  private boolean gestureMaster = true;
  private boolean gestureSingle = true;
  private boolean gestureDouble = true;
  private boolean gestureReader;
  private float twoFingerStartX;
  private float twoFingerStartY;
  private float twoFingerLastX;
  private float twoFingerLastY;
  private long lastTapTime;

  public BoardView(Context context) { super(context); init(); }
  public BoardView(Context context, AttributeSet attrs) { super(context, attrs); init(); }

  private void init() {
    setClickable(true);
    setLongClickable(true);
    boardPaint.setColor(Color.parseColor("#123D2A"));
    cellPaint.setColor(Color.parseColor("#E8F3EC"));
    cellPaint.setStyle(Paint.Style.FILL);
    textPaint.setColor(Color.WHITE);
    textPaint.setTextSize(30f);
    linkPaint.setColor(Color.parseColor("#F5C542"));
    linkPaint.setStyle(Paint.Style.STROKE);
    linkPaint.setStrokeWidth(4f);
    tokenPaint.setStyle(Paint.Style.FILL);
  }

  void setListener(SelectionListener value) { listener = value; }

  void setRotation(int degrees) {
    rotation = ((degrees % 360) + 360) % 360;
    invalidate();
  }

  int rotation() { return rotation; }

  void setHighContrast(boolean value) {
    highContrast = value;
    boardPaint.setColor(Color.parseColor(value ? "#000000" : "#123D2A"));
    linkPaint.setColor(Color.parseColor(value ? "#FFEB3B" : "#F5C542"));
    invalidate();
  }

  void setShowHints(boolean value) { showHints = value; invalidate(); }
  private boolean showHints = true;

  void setGestures(boolean master, boolean single, boolean twoFinger, boolean reader) {
    gestureMaster = master;
    gestureSingle = single;
    gestureDouble = twoFinger;
    gestureReader = reader;
  }

  private boolean singleGestures() { return gestureMaster && gestureSingle && !gestureReader; }
  private boolean doubleGestures() { return gestureMaster && gestureDouble; }

  void setGame(String key, int seat) {
    gameKey = key == null ? "" : key;
    mySeat = seat;
    scale = 1f;
    offsetX = 0f;
    offsetY = 0f;
    selectedIndex = -1;
    selectedId = null;
    selectedPiece = -1;
    invalidate();
  }

  void setState(JSONObject value) {
    state = value;
    if (state != null) gameKey = state.optString("gameKey", gameKey);
    setContentDescription(describe());
    invalidate();
  }

  /** Text read by TalkBack and spoken by the game screen for blind players. */
  String describe() {
    if (state == null) return "لوحة " + Games.label(gameKey) + " لم تُحمّل بعد";
    String phase = state.optString("phase", "غير معروف");
    int turn = state.optInt("turnSeat", -1);
    StringBuilder out = new StringBuilder("لوحة ")
      .append(Games.label(gameKey)).append(". الدور: ")
      .append(turn == mySeat ? "أنت" : (turn >= 0 ? "المقعد " + turn : "غير محدد"))
      .append(". المرحلة: ").append(phase);
    JSONObject last = state.optJSONObject("lastEvent");
    if (last != null) out.append(". آخر حدث: ").append(last.optString("type", ""));
    JSONArray pieces = state.optJSONArray("pieces");
    if (pieces != null && "ludo".equals(gameKey)) {
      for (int seat = 0; seat < pieces.length(); seat++) {
        JSONArray own = pieces.optJSONArray(seat);
        out.append(". قطع المقعد ").append(seat).append(": ").append(own == null ? 0 : own.length());
      }
    }
    JSONObject priv = state.optJSONObject("private");
    JSONArray hand = priv == null ? null : priv.optJSONArray("hand");
    if (hand != null) out.append(". في يدك ").append(hand.length()).append(" بطاقة");
    return out.toString();
  }

  JSONObject state() { return state; }
  int selectedIndex() { return selectedIndex; }
  String selectedId() { return selectedId; }
  int selectedPiece() { return selectedPiece; }

  @Override protected void onDraw(Canvas canvas) {
    super.onDraw(canvas);
    int width = getWidth();
    int height = getHeight();
    canvas.drawColor(Color.parseColor("#0D2C1E"));

    canvas.save();
    canvas.translate(width / 2f + offsetX, height / 2f + offsetY);
    canvas.scale(scale, scale);
    canvas.rotate(rotation, width / 2f, height / 2f);
    canvas.translate(-width / 2f, -height / 2f);

    drawBoard(canvas, width, height);
    canvas.restore();

    drawOverlay(canvas, width, height);
  }

  private void drawBoard(Canvas canvas, int width, int height) {
    float margin = 32f;
    RectF table = new RectF(margin, margin, width - margin, height - margin * 3f);
    canvas.drawRoundRect(table, 28f, 28f, boardPaint);
    canvas.drawRoundRect(table, 28f, 28f, linkPaint);

    if ("ludo".equals(gameKey) || "snakes_ladders".equals(gameKey) || "monopoly".equals(gameKey)) {
      drawGrid(canvas, table, "ludo".equals(gameKey) ? 15 : 10);
    } else if ("battleship".equals(gameKey)) {
      drawGrid(canvas, table, 10);
    } else if ("billiards".equals(gameKey)) {
      drawBilliards(canvas, table);
    } else {
      drawTableCards(canvas, table);
    }
    drawHand(canvas, width, height);
  }

  private void drawGrid(Canvas canvas, RectF table, int cells) {
    float size = Math.min(table.width(), table.height());
    float left = table.centerX() - size / 2f;
    float top = table.centerY() - size / 2f;
    float step = size / cells;
    for (int row = 0; row < cells; row++) {
      for (int col = 0; col < cells; col++) {
        boolean dark = (row + col) % 2 == 0;
        cellPaint.setColor(dark ? Color.parseColor("#E8F3EC") : Color.parseColor("#8CC6A4"));
        RectF cell = new RectF(left + col * step, top + row * step, left + (col + 1) * step, top + (row + 1) * step);
        canvas.drawRect(cell, cellPaint);
      }
    }
    if (state == null) return;
    JSONArray pieces = state.optJSONArray("pieces");
    if (pieces != null && "ludo".equals(gameKey)) {
      String[] colors = {"#E53935", "#1E88E5", "#43A047", "#FB8C00"};
      for (int seat = 0; seat < pieces.length(); seat++) {
        JSONArray own = pieces.optJSONArray(seat);
        if (own == null) continue;
        tokenPaint.setColor(Color.parseColor(colors[seat % colors.length]));
        for (int i = 0; i < own.length(); i++) {
          int pos = own.optInt(i, -1);
          float cx = left + step * (1.5f + (i % 2));
          float cy = top + step * (cells - 2.5f - seat * 1.2f - (i / 2) * 0.8f);
          if (pos >= 0) {
            int global = pos % (cells * 2);
            cx = left + step * ((global % cells) + 0.5f);
            cy = top + step * ((global / cells) + 0.5f);
          }
          if (seat == mySeat && i == selectedPiece) {
            tokenPaint.setStyle(Paint.Style.STROKE);
            tokenPaint.setStrokeWidth(6f);
            canvas.drawCircle(cx, cy, step * 0.42f, tokenPaint);
            tokenPaint.setStyle(Paint.Style.FILL);
          }
          canvas.drawCircle(cx, cy, step * 0.32f, tokenPaint);
        }
      }
    }
  }

  private void drawTableCards(Canvas canvas, RectF table) {
    if (state == null) return;
    JSONArray cards = state.optJSONArray("tableCards");
    if (cards == null || cards.length() == 0) return;
    float x = table.left + 30f;
    float y = table.top + 30f;
    for (int i = 0; i < Math.min(cards.length(), 12); i++) {
      JSONObject card = cards.optJSONObject(i);
      String label = cardValue(card);
      drawCard(canvas, x, y, 92f, 132f, label, false);
      x += 100f;
      if (x + 92f > table.right - 20f) { x = table.left + 30f; y += 140f; }
    }
  }

  private void drawBilliards(Canvas canvas, RectF table) {
    if (state == null) return;
    JSONArray balls = state.optJSONArray("balls");
    if (balls == null) return;
    String[] ballColors = {"#FFFFFF", "#FDD835", "#1565C0", "#D32F2F", "#7B1FA2", "#EF6C00", "#2E7D32", "#8D6E63", "#212121"};
    float fieldWidth = table.width() / 2f;
    float fieldHeight = table.height();
    for (int i = 0; i < balls.length(); i++) {
      JSONObject ball = balls.optJSONObject(i);
      if (ball == null || ball.optBoolean("pocketed")) continue;
      float bx = (float) ball.optDouble("x", 0.5) * fieldWidth;
      float by = (float) ball.optDouble("y", 0.5) * fieldHeight;
      int number = ball.optInt("number", 0);
      tokenPaint.setColor(Color.parseColor(ballColors[Math.min(number, ballColors.length - 1)]));
      canvas.drawCircle(table.centerX() - fieldWidth / 2f + bx, table.top + by, 16f, tokenPaint);
    }
  }

  private void drawHand(Canvas canvas, int width, int height) {
    if (state == null) return;
    JSONObject priv = state.optJSONObject("private");
    JSONArray hand = priv == null ? null : priv.optJSONArray("hand");
    if (hand == null || hand.length() == 0) return;
    int count = hand.length();
    float cardWidth = Math.min(110f, (width - 40f) / Math.max(count, 1) - 6f);
    float total = count * (cardWidth + 6f) - 6f;
    float x = (width - total) / 2f;
    float y = height - 190f;
    for (int i = 0; i < count; i++) {
      JSONObject card = hand.optJSONObject(i);
      String label = cardValue(card);
      drawCard(canvas, x, y, cardWidth, 150f, label, i == selectedIndex);
      x += cardWidth + 6f;
    }
  }

  private void drawCard(Canvas canvas, float x, float y, float w, float h, String label, boolean selected) {
    cellPaint.setColor(selected ? Color.parseColor("#F5C542") : Color.WHITE);
    canvas.drawRoundRect(new RectF(x, y, x + w, y + h), 12f, 12f, cellPaint);
    textPaint.setColor(selected ? Color.parseColor("#1B1B1B") : Color.parseColor("#173A2A"));
    textPaint.setTextSize(Math.min(26f, w / 3.2f));
    canvas.drawText(label, x + 8f, y + h / 2f, textPaint);
    if (dragging && selected) {
      linkPaint.setColor(Color.parseColor("#FFEB3B"));
      canvas.drawRoundRect(new RectF(x, y, x + w, y + h), 12f, 12f, linkPaint);
    }
  }

  private static String cardValue(JSONObject card) {
    if (card == null) return "?";
    String name = card.optString("name", "");
    if (!name.isEmpty()) return name;
    String value = card.optString("value", card.optString("cardId", ""));
    String suit = card.optString("suit", "");
    String type = card.optString("type", "");
    String out = type.isEmpty() ? value : type + (value.isEmpty() ? "" : ":" + value);
    if (!suit.isEmpty()) out += " " + suit;
    return out.isEmpty() ? "?" : out;
  }

  private void drawOverlay(Canvas canvas, int width, int height) {
    if (state == null) return;
    String phase = state.optString("phase", "");
    int turn = state.optInt("turnSeat", -1);
    String line = "دور: " + (turn == mySeat ? "أنت" : ("المقعد " + turn)) + "  |  " + phase;
    textPaint.setColor(Color.WHITE);
    textPaint.setTextSize(26f);
    canvas.drawText(line, 24f, height - 12f, textPaint);
    textPaint.setTextSize(20f);
    if (showHints) canvas.drawText("اسحب للعب • قرّب للتكبير • إصبعان للتدوير • نقرتان للإعادة", 24f, height - 214f, textPaint);
  }

  @Override public boolean onTouchEvent(MotionEvent event) {
    int action = event.getActionMasked();
    int count = event.getPointerCount();
    switch (action) {
      case MotionEvent.ACTION_DOWN:
        downX = lastX = event.getX(0);
        downY = lastY = event.getY(0);
        dragging = false;
        multiTouch = false;
        return true;
      case MotionEvent.ACTION_POINTER_DOWN:
        if (count >= 2) {
          multiTouch = true;
          twoFingerStartX = twoFingerLastX = midpointX(event);
          twoFingerStartY = twoFingerLastY = midpointY(event);
          if (doubleGestures()) {
            pinchStartDistance = distance(event);
            pinchStartScale = scale;
            pinchStartAngle = angle(event);
            pinchStartRotation = rotation;
          }
        }
        return true;
      case MotionEvent.ACTION_MOVE:
        if (count >= 2) {
          twoFingerLastX = midpointX(event);
          twoFingerLastY = midpointY(event);
          if (doubleGestures() && pinchStartDistance > 1f) {
            scale = Math.max(0.6f, Math.min(2.6f, pinchStartScale * distance(event) / pinchStartDistance));
            rotation = ((Math.round(pinchStartRotation + angle(event) - pinchStartAngle) % 360) + 360) % 360;
            invalidate();
          }
          return true;
        }
        if (!multiTouch && singleGestures()) {
          float x = event.getX(0);
          float y = event.getY(0);
          float dx = x - lastX;
          float dy = y - lastY;
          if (Math.hypot(x - downX, y - downY) > 14f) dragging = true;
          if (dragging && selectedIndex < 0) { offsetX += dx; offsetY += dy; }
          lastX = x;
          lastY = y;
          invalidate();
        }
        return true;
      case MotionEvent.ACTION_UP:
        float upX = event.getX(0);
        float upY = event.getY(0);
        if (multiTouch) {
          multiTouch = false;
          if (doubleGestures() && listener != null) {
            float dx = twoFingerLastX - twoFingerStartX;
            String direction = Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(twoFingerLastY - twoFingerStartY) * 1.2f
              ? (dx < 0 ? "left" : "right") : null;
            if (direction != null) listener.onTwoFinger(direction);
          }
        } else if (!singleGestures()) {
          return true;
        } else if (dragging) {
          String swipe = swipeDirection(upX - downX, upY - downY);
          if (swipe != null && listener != null) listener.onSwipe(swipe);
          else if (selectedIndex >= 0 && listener != null) listener.onDropped("card", selectedIndex, upX, upY);
          dragging = false;
        } else {
          String swipe = swipeDirection(upX - downX, upY - downY);
          long now = System.currentTimeMillis();
          if (swipe != null && listener != null) listener.onSwipe(swipe);
          else if (now - lastTapTime < 320) { scale = 1f; offsetX = 0f; offsetY = 0f; rotation = 0; }
          else handleTap(upX, upY);
          lastTapTime = now;
        }
        invalidate();
        return true;
      case MotionEvent.ACTION_CANCEL:
        dragging = false;
        multiTouch = false;
        invalidate();
        return true;
      default: return super.onTouchEvent(event);
    }
  }

  private float distance(MotionEvent event) {
    if (event.getPointerCount() < 2) return 1f;
    return (float) Math.hypot(event.getX(0) - event.getX(1), event.getY(0) - event.getY(1));
  }

  private float angle(MotionEvent event) {
    if (event.getPointerCount() < 2) return 0f;
    return (float) Math.toDegrees(Math.atan2(event.getY(1) - event.getY(0), event.getX(1) - event.getX(0)));
  }

  private float midpointX(MotionEvent event) {
    return (event.getX(0) + event.getX(Math.min(1, event.getPointerCount() - 1))) / 2f;
  }

  private float midpointY(MotionEvent event) {
    return (event.getY(0) + event.getY(Math.min(1, event.getPointerCount() - 1))) / 2f;
  }

  /** TableX thresholds: 65 px and a 1.2 dominance ratio. */
  private String swipeDirection(float dx, float dy) {
    if (Math.abs(dx) > 65f && Math.abs(dx) > Math.abs(dy) * 1.2f) return dx < 0 ? "left" : "right";
    if (dy > 65f && dy > Math.abs(dx) * 1.2f) return "down";
    return null;
  }

  /** Inverse of the canvas transform, so taps stay accurate after zoom/rotate. */
  private float[] toBoard(float x, float y) {
    float cx = getWidth() / 2f;
    float cy = getHeight() / 2f;
    float sx = (x - cx - offsetX) / scale + cx;
    float sy = (y - cy - offsetY) / scale + cy;
    double radians = Math.toRadians(-rotation);
    double cos = Math.cos(radians);
    double sin = Math.sin(radians);
    float dx = sx - cx;
    float dy = sy - cy;
    return new float[]{(float) (cx + dx * cos - dy * sin), (float) (cy + dx * sin + dy * cos)};
  }

  private void handleTap(float x, float y) {
    if (state == null || listener == null) return;
    float[] point = toBoard(x, y);
    float localX = point[0];
    float localY = point[1];
    JSONObject priv = state.optJSONObject("private");
    JSONArray hand = priv == null ? null : priv.optJSONArray("hand");
    if (hand != null && hand.length() > 0 && localY > getHeight() - 205f) {
      float cardWidth = Math.min(110f, (getWidth() - 40f) / Math.max(hand.length(), 1) - 6f);
      float total = hand.length() * (cardWidth + 6f) - 6f;
      int index = (int) Math.floor((localX - (getWidth() - total) / 2f) / (cardWidth + 6f));
      if (index >= 0 && index < hand.length()) {
        selectedIndex = index;
        selectedId = idOf(hand.optJSONObject(index));
        listener.onSelected("card", index, selectedId);
        return;
      }
    }
    if ("ludo".equals(gameKey)) {
      JSONArray pieces = state.optJSONArray("pieces");
      JSONArray own = pieces == null ? null : pieces.optJSONArray(mySeat);
      if (own != null) {
        selectedPiece = Math.max(0, Math.min(own.length() - 1, (int) (localX / (getWidth() / 4f))));
        listener.onSelected("piece", selectedPiece, String.valueOf(selectedPiece));
        return;
      }
    }
    if ("battleship".equals(gameKey)) {
      float size = Math.min(getWidth(), getHeight() - 240f) * 0.8f;
      int cell = (int) Math.floor(((localX - (getWidth() - size) / 2f) / size) * 10);
      int row = (int) Math.floor(((localY - ((getHeight() - 240f - size) / 2f)) / size) * 10);
      if (cell >= 0 && cell < 10 && row >= 0 && row < 10) {
        listener.onSelected("cell", row * 10 + cell, cell + "," + row);
      }
    }
  }

  private static String idOf(JSONObject card) {
    if (card == null) return null;
    String id = card.optString("cardId", card.optString("id", ""));
    return id.isEmpty() ? null : id;
  }
}
