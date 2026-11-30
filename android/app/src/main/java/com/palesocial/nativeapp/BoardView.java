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

import java.util.ArrayList;
import java.util.List;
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
  private int draggingPiece = -1;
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
    draggingPiece = -1;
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
    if (LudoRules.isLudo(state)) {
      out.append(". الدور: ").append(turn == mySeat ? "أنت" : LudoRules.playerName(state, turn));
      String ludoPhase = state.optString("ludoPhase", "playing");
      if ("colorSelect".equals(ludoPhase)) out.append(". رمِ ٦ لتحديد اللون");
      else if ("awaitColor".equals(ludoPhase)) out.append(". بانتظار اختيار اللون");
      else {
        int die = LudoRules.currentDie(state);
        if (die > 0) out.append(". الرقم الحالي ").append(die);
        if (state.optBoolean("rolling", false)) out.append(". رميات إضافية متاحة");
      }
      out.append(". ").append(LudoRules.describePieces(state));
      String winner = LudoRules.winnerText(state);
      if (!winner.isEmpty()) out.append(". ").append(winner);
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
    RectF table = boardRect(width, height);
    canvas.drawRoundRect(table, 28f, 28f, boardPaint);
    canvas.drawRoundRect(table, 28f, 28f, linkPaint);

    if ("ludo".equals(gameKey)) {
      drawLudo(canvas, table);
    } else if ("snakes_ladders".equals(gameKey) || "monopoly".equals(gameKey)) {
      drawGrid(canvas, table, 10);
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
  }

  // ---- Authoritative Ludo board -------------------------------------------------
  // The server pieces are track-relative (0..51, 52..57 home lane, 58 finished).
  // This mirrors those values directly instead of inventing a client-side board.
  private static final class GridPoint {
    final int row;
    final int col;
    GridPoint(int row, int col) { this.row = row; this.col = col; }
  }

  private static final class LudoLayout {
    final float left;
    final float top;
    final float step;
    LudoLayout(RectF table) {
      float size = Math.min(table.width(), table.height());
      left = table.centerX() - size / 2f;
      top = table.centerY() - size / 2f;
      step = size / 15f;
    }
    float x(int col) { return left + (col + 0.5f) * step; }
    float y(int row) { return top + (row + 0.5f) * step; }
  }

  private static GridPoint[] buildLudoRing() {
    GridPoint[] ring = new GridPoint[52];
    int k = 0;
    for (int col = 1; col <= 13; col++) ring[k++] = new GridPoint(0, col);
    for (int row = 1; row <= 13; row++) ring[k++] = new GridPoint(row, 14);
    for (int col = 13; col >= 1; col--) ring[k++] = new GridPoint(14, col);
    for (int row = 13; row >= 1; row--) ring[k++] = new GridPoint(row, 0);
    return ring;
  }

  private static final GridPoint[] LUDO_RING = buildLudoRing();

  private static GridPoint homePoint(int seat, int pos) {
    int lane = pos - 51; // 1..6
    if (seat == 0) return new GridPoint(lane, 1);
    if (seat == 1) return new GridPoint(lane, 13);
    if (seat == 2) return new GridPoint(14 - lane, 13);
    return new GridPoint(14 - lane, 1);
  }

  private static GridPoint basePoint(int seat, int piece) {
    int row = seat == 0 || seat == 1 ? 2 + (piece / 2) * 2 : 10 + (piece / 2) * 2;
    int col = seat == 0 || seat == 3 ? 2 + (piece % 2) * 2 : 10 + (piece % 2) * 2;
    return new GridPoint(row, col);
  }

  private static int ludoColor(String value, int fallback) {
    if (value != null) {
      if ("red".equals(value)) return Color.parseColor("#E53935");
      if ("blue".equals(value)) return Color.parseColor("#1E88E5");
      if ("green".equals(value)) return Color.parseColor("#43A047");
      if ("yellow".equals(value)) return Color.parseColor("#FDD835");
      if (value.startsWith("#")) {
        try { return Color.parseColor(value); } catch (IllegalArgumentException ignored) {}
      }
    }
    return fallback;
  }

  private float[] ludoTokenPoint(LudoLayout layout, int seat, int pos, int piece) {
    GridPoint point;
    if (pos < 0) point = basePoint(seat, piece);
    else if (pos < 52) point = LUDO_RING[LudoRules.global(state, seat, pos) % 52];
    else if (pos < 58) point = homePoint(seat, pos);
    else point = new GridPoint(7, 7);
    float jitter = pos >= 58 ? (piece - 1.5f) * 0.16f * layout.step : 0f;
    return new float[]{layout.x(point.col) + jitter, layout.y(point.row)};
  }

  private RectF boardRect(int width, int height) {
    return new RectF(32f, 32f, width - 32f, height - 96f);
  }

  private void drawLudo(Canvas canvas, RectF table) {
    LudoLayout layout = new LudoLayout(table);
    int[] fallbacks = {Color.parseColor("#E53935"), Color.parseColor("#1E88E5"),
      Color.parseColor("#43A047"), Color.parseColor("#FDD835")};

    // Home bases and home lanes are tinted with the colour assigned by the server.
    for (int seat = 0; seat < LudoRules.STARTS.length; seat++) {
      int color = ludoColor(LudoRules.colorOf(state, seat), fallbacks[seat % fallbacks.length]);
      GridPoint corner = basePoint(seat, 0);
      float bx = layout.left + (corner.col - 1f) * layout.step;
      float by = layout.top + (corner.row - 1f) * layout.step;
      cellPaint.setColor(Color.argb(70, Color.red(color), Color.green(color), Color.blue(color)));
      canvas.drawRect(bx, by, bx + layout.step * 4f, by + layout.step * 4f, cellPaint);
      for (int pos = 52; pos < 58; pos++) {
        GridPoint home = homePoint(seat, pos);
        cellPaint.setColor(Color.argb(120, Color.red(color), Color.green(color), Color.blue(color)));
        canvas.drawRect(layout.x(home.col) - layout.step * 0.42f, layout.y(home.row) - layout.step * 0.42f,
          layout.x(home.col) + layout.step * 0.42f, layout.y(home.row) + layout.step * 0.42f, cellPaint);
      }
    }

    List<Integer> legalPieces = new ArrayList<>();
    List<Integer> targets = new ArrayList<>();
    int die = -1;
    if (LudoRules.isLudo(state) && state.optInt("turnSeat", -1) == mySeat
        && !state.optBoolean("rolling", false) && !"finished".equals(state.optString("phase", ""))) {
      die = LudoRules.currentDie(state);
      if (die > 0) {
        legalPieces = LudoRules.playablePieces(state, mySeat, die);
        JSONArray own = state.optJSONArray("pieces") == null ? null : state.optJSONArray("pieces").optJSONArray(mySeat);
        for (int piece : legalPieces) {
          int from = own == null ? -1 : own.optInt(piece, -1);
          int to = from < 0 ? 0 : from + die;
          if (to < 52) targets.add(LudoRules.global(state, mySeat, to));
        }
      }
    }

    // The 52-cell ring, with safe cells and the four coloured entry cells marked.
    for (int cell = 0; cell < LUDO_RING.length; cell++) {
      GridPoint point = LUDO_RING[cell];
      int seat = -1;
      // Red/green and blue/yellow share entry squares, so prefer the viewer's seat
      // when both colours map to the same cell.
      for (int i = 0; i < LudoRules.STARTS.length; i++) {
        if (LudoRules.isStartCell(state, i, cell) && (seat < 0 || i == mySeat)) seat = i;
      }
      boolean safe = LudoRules.isSafe(state, cell);
      boolean target = targets.contains(cell);
      int fill = target ? Color.parseColor("#FFE082") : safe ? Color.parseColor("#B8E0C2") : Color.parseColor("#E8F3EC");
      cellPaint.setColor(fill);
      canvas.drawRect(layout.x(point.col) - layout.step * 0.45f, layout.y(point.row) - layout.step * 0.45f,
        layout.x(point.col) + layout.step * 0.45f, layout.y(point.row) + layout.step * 0.45f, cellPaint);
      if (seat >= 0) {
        int color = ludoColor(LudoRules.colorOf(state, seat), fallbacks[seat % fallbacks.length]);
        cellPaint.setColor(color);
        cellPaint.setAlpha(180);
        canvas.drawRect(layout.x(point.col) - layout.step * 0.45f, layout.y(point.row) - layout.step * 0.45f,
          layout.x(point.col) + layout.step * 0.45f, layout.y(point.row) + layout.step * 0.45f, cellPaint);
        cellPaint.setAlpha(255);
      }
    }

    cellPaint.setColor(highContrast ? Color.YELLOW : Color.parseColor("#F5C542"));
    canvas.drawRect(layout.x(5) - layout.step * 1.9f, layout.y(5) - layout.step * 1.9f,
      layout.x(9) + layout.step * 1.9f, layout.y(9) + layout.step * 1.9f, cellPaint);
    cellPaint.setColor(Color.parseColor("#123D2A"));
    canvas.drawRect(layout.x(6) - layout.step * 1.4f, layout.y(6) - layout.step * 1.4f,
      layout.x(8) + layout.step * 1.4f, layout.y(8) + layout.step * 1.4f, cellPaint);

    JSONArray pieces = state == null ? null : state.optJSONArray("pieces");
    if (pieces == null) return;
    for (int seat = 0; seat < pieces.length() && seat < fallbacks.length; seat++) {
      JSONArray own = pieces.optJSONArray(seat);
      if (own == null) continue;
      int color = ludoColor(LudoRules.colorOf(state, seat), fallbacks[seat]);
      tokenPaint.setColor(color);
      tokenPaint.setStyle(Paint.Style.FILL);
      for (int piece = 0; piece < own.length(); piece++) {
        float[] point = ludoTokenPoint(layout, seat, own.optInt(piece, -1), piece);
        canvas.drawCircle(point[0], point[1], layout.step * 0.30f, tokenPaint);
        boolean legal = seat == mySeat && legalPieces.contains(piece);
        if ((seat == mySeat && selectedPiece == piece) || legal) {
          tokenPaint.setStyle(Paint.Style.STROKE);
          tokenPaint.setStrokeWidth(legal ? 5f : 7f);
          tokenPaint.setColor(legal ? Color.parseColor("#FFEB3B") : Color.WHITE);
          canvas.drawCircle(point[0], point[1], layout.step * 0.40f, tokenPaint);
          tokenPaint.setColor(color);
          tokenPaint.setStyle(Paint.Style.FILL);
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
    String who = LudoRules.isLudo(state) ? LudoRules.playerName(state, turn) : ("المقعد " + turn);
    String line = "دور: " + (turn == mySeat ? "أنت" : who) + "  |  " + phase;
    textPaint.setColor(Color.WHITE);
    textPaint.setTextSize(26f);
    canvas.drawText(line, 24f, height - 12f, textPaint);
    textPaint.setTextSize(20f);
    if (LudoRules.isLudo(state)) {
      int die = LudoRules.currentDie(state);
      canvas.drawText("لودو • " + state.optString("ludoPhase", "playing")
        + (die > 0 ? " • الرقم " + die : "") + " • " + LudoRules.winnerText(state).replace(".", " "),
        24f, height - 38f, textPaint);
    }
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
        float[] downPoint = toBoard(lastX, lastY);
        draggingPiece = "ludo".equals(gameKey) && singleGestures() ? ludoTokenAt(downPoint[0], downPoint[1]) : -1;
        return true;
      case MotionEvent.ACTION_POINTER_DOWN:
        if (count >= 2) {
          multiTouch = true;
          draggingPiece = -1;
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
          if (dragging && selectedIndex < 0 && draggingPiece < 0) { offsetX += dx; offsetY += dy; }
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
          if (draggingPiece >= 0 && listener != null) {
            listener.onDropped("piece", draggingPiece, upX, upY);
            dragging = false;
            draggingPiece = -1;
            invalidate();
            return true;
          }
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
        draggingPiece = -1;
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

  /** Nearest own Ludo token in board coordinates, or -1 when the tap missed. */
  private int ludoTokenAt(float x, float y) {
    if (!LudoRules.isLudo(state)) return -1;
    LudoLayout layout = new LudoLayout(boardRect(getWidth(), getHeight()));
    JSONArray pieces = state.optJSONArray("pieces");
    JSONArray own = pieces == null ? null : pieces.optJSONArray(mySeat);
    if (own == null) return -1;
    int best = -1;
    float bestDistance = Float.MAX_VALUE;
    float radius = layout.step * 0.48f;
    for (int i = 0; i < own.length(); i++) {
      float[] point = ludoTokenPoint(layout, mySeat, own.optInt(i, -1), i);
      float distance = (float) Math.hypot(point[0] - x, point[1] - y);
      if (distance < bestDistance && distance <= radius) { best = i; bestDistance = distance; }
    }
    return best;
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
      int piece = ludoTokenAt(localX, localY);
      if (piece >= 0) {
        selectedPiece = piece;
        listener.onSelected("piece", piece, String.valueOf(piece));
      }
      return;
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
