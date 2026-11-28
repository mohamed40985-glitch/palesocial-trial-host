package com.palesocial.nativeapp;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.os.Handler;
import android.text.InputType;
import android.view.Gravity;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Native play screen: authoritative moves, gestures, chat, bots and voice. */
public class GameActivity extends Activity {
  private final ExecutorService executor = Executors.newSingleThreadExecutor();
  private final Handler handler = new Handler();
  private final Runnable poll = new Runnable() {
    @Override public void run() {
      fetchState();
      handler.postDelayed(this, 4000);
    }
  };

  private String tableId;
  private String gameKey;
  private String userId;
  private Prefs prefs;
  private Api api;
  private SoundManager sound;
  private BoardView board;
  private TextView status;
  private TextView chatLog;
  private EditText chatInput;
  private EditText botInput;
  private LinearLayout actionRow;
  private LinearLayout botRow;

  private JSONObject state;
  private JSONArray players = new JSONArray();
  private int version;
  private int lastNoticeVersion;
  private int mySeat = -1;
  private boolean owner;
  private String selectedCardId;
  private int selectedIndex = -1;
  private int selectedPiece = -1;
  private String selectedCell;
  private boolean messagesLoaded;
  private int lastAnnouncedTurn = -99;
  private int lastAnnouncedVersion = -1;
  private String lastAnnouncedPhase = "";
  private final List<Integer> farkleIndices = new ArrayList<>();

  @Override protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    tableId = getIntent().getStringExtra("tableId");
    gameKey = getIntent().getStringExtra("gameKey");
    if (tableId == null || tableId.isEmpty()) { finish(); return; }
    prefs = new Prefs(this);
    api = new Api(prefs.server(), prefs.token());
    sound = new SoundManager(this, prefs.sound(), prefs.narration(), prefs.speechRate());
    buildUi();
    fetchMeta();
    fetchState();
    loadMessages();
    handler.postDelayed(poll, 4000);
  }

  private void buildUi() {
    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setBackgroundColor(0xFF0D2C1E);

    status = new TextView(this);
    status.setText(Games.label(gameKey) + " — جارٍ التحميل…");
    status.setTextColor(0xFFFFFFFF);
    status.setTextSize(18f);
    status.setPadding(24, 18, 24, 10);
    root.addView(status);

    board = new BoardView(this);
    board.setGame(gameKey, mySeat);
    board.setRotation(prefs.boardRotation());
    board.setHighContrast(prefs.highContrast());
    board.setShowHints(prefs.showHints());
    board.setContentDescription(board.describe());
    board.setListener(new BoardView.SelectionListener() {
      @Override public void onSelected(String kind, int index, String id) {
        sound.play(SoundManager.CLICK);
        if ("card".equals(kind)) {
          selectedCardId = id;
          selectedIndex = index;
          farkleIndices.clear();
          JSONObject card = selectedCard();
          sound.announce("تم اختيار البطاقة " + (index + 1)
            + (card == null ? "" : " " + card.optString("name", card.optString("value", ""))));
        }
        if ("piece".equals(kind)) { selectedPiece = index; sound.announce("تم اختيار القطعة " + (index + 1)); }
        if ("cell".equals(kind)) { selectedCell = id; sound.announce("تم اختيار الخلية " + id); }
        refreshActions();
      }
      @Override public void onDropped(String kind, int index, float x, float y) {
        sound.play(SoundManager.MOVE);
        refreshActions();
      }
    });
    root.addView(board, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

    HorizontalScrollView actionsScroll = new HorizontalScrollView(this);
    actionRow = new LinearLayout(this);
    actionRow.setOrientation(LinearLayout.HORIZONTAL);
    actionRow.setGravity(Gravity.CENTER_VERTICAL);
    actionsScroll.addView(actionRow);
    root.addView(actionsScroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 120));

    ScrollView lower = new ScrollView(this);
    LinearLayout lowerContent = new LinearLayout(this);
    lowerContent.setOrientation(LinearLayout.VERTICAL);
    lowerContent.setPadding(20, 10, 20, 20);

    chatLog = new TextView(this);
    chatLog.setTextColor(0xFFE8F3EC);
    chatLog.setTextSize(14f);
    chatLog.setMinHeight(90);
    lowerContent.addView(chatLog);

    LinearLayout chatLine = new LinearLayout(this);
    chatLine.setOrientation(LinearLayout.HORIZONTAL);
    chatInput = new EditText(this);
    chatInput.setHint("اكتب رسالة…");
    chatInput.setTextColor(0xFF1B1B1B);
    chatInput.setBackgroundColor(0xFFFFFFFF);
    Button sendChat = new Button(this);
    sendChat.setText("إرسال");
    sendChat.setOnClickListener(v -> sendChat());
    chatLine.addView(chatInput, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    chatLine.addView(sendChat);
    lowerContent.addView(chatLine);

    botRow = new LinearLayout(this);
    botRow.setOrientation(LinearLayout.VERTICAL);
    lowerContent.addView(botRow);

    LinearLayout botLine = new LinearLayout(this);
    botLine.setOrientation(LinearLayout.HORIZONTAL);
    botInput = new EditText(this);
    botInput.setHint("اسأل البوت أو اطلب منه نصيحة…");
    botInput.setTextColor(0xFF1B1B1B);
    botInput.setBackgroundColor(0xFFFFFFFF);
    Button ask = new Button(this);
    ask.setText("اسأل");
    ask.setOnClickListener(v -> askFirstBot());
    botLine.addView(botInput, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    botLine.addView(ask);
    lowerContent.addView(botLine);

    LinearLayout system = new LinearLayout(this);
    system.setOrientation(LinearLayout.HORIZONTAL);
    Button refresh = new Button(this);
    refresh.setText("تحديث");
    refresh.setOnClickListener(v -> { fetchState(); loadMessages(); });
    Button start = new Button(this);
    start.setText("ابدأ اللعبة");
    start.setOnClickListener(v -> startGame());
    Button addBot = new Button(this);
    addBot.setText("إضافة بوت");
    addBot.setOnClickListener(v -> addBot());
    Button leave = new Button(this);
    leave.setText("مغادرة");
    leave.setOnClickListener(v -> leaveTable());
    system.addView(refresh, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    system.addView(start, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    system.addView(addBot, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    system.addView(leave, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    lowerContent.addView(system);

    LinearLayout accessibility = new LinearLayout(this);
    accessibility.setOrientation(LinearLayout.HORIZONTAL);
    Button listen = new Button(this);
    listen.setText("استمع للحالة");
    listen.setOnClickListener(v -> announceState(true));
    Button help = new Button(this);
    help.setText("دليل اللعب");
    help.setOnClickListener(v -> showHelp());
    Button flip = new Button(this);
    flip.setText("تدوير 180°");
    flip.setOnClickListener(v -> flipBoard());
    accessibility.addView(listen, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    accessibility.addView(help, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    accessibility.addView(flip, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    lowerContent.addView(accessibility);

    lower.addView(lowerContent);
    root.addView(lower, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 0.75f));
    setContentView(root);
  }

  @Override protected void onResume() {
    super.onResume();
    if (sound != null) {
      sound.setEnabled(prefs.sound());
      sound.setNarration(prefs.narration());
      sound.setSpeechRate(prefs.speechRate());
    }
    if (board != null) {
      board.setRotation(prefs.boardRotation());
      board.setHighContrast(prefs.highContrast());
      board.setShowHints(prefs.showHints());
    }
  }

  @Override public boolean onCreateOptionsMenu(Menu menu) {
    menu.add(0, 101, 0, "استمع للحالة");
    menu.add(0, 102, 1, "دليل اللعب");
    menu.add(0, 103, 2, "تدوير 90°");
    menu.add(0, 104, 3, "قلب اللوحة 180°");
    menu.add(0, 105, 4, "إعادة ضبط العرض");
    menu.add(0, 106, 5, prefs.sound() ? "إيقاف أصوات اللعبة" : "تشغيل أصوات اللعبة");
    menu.add(0, 107, 6, prefs.narration() ? "إيقاف الوصف الصوتي" : "تشغيل الوصف الصوتي");
    menu.add(0, 108, 7, "تبديل التباين العالي");
    return true;
  }

  @Override public boolean onOptionsItemSelected(MenuItem item) {
    switch (item.getItemId()) {
      case 101: announceState(true); return true;
      case 102: showHelp(); return true;
      case 103:
        prefs.boardRotation(prefs.boardRotation() + 90);
        board.setRotation(prefs.boardRotation());
        sound.play(SoundManager.DOUBLE);
        sound.announce("تم تدوير اللوحة " + prefs.boardRotation() + " درجة");
        return true;
      case 104: flipBoard(); return true;
      case 105:
        prefs.boardRotation(0);
        board.setRotation(0);
        sound.play(SoundManager.DOUBLE);
        sound.announce("تمت إعادة ضبط العرض");
        return true;
      case 106:
        prefs.sound(!prefs.sound());
        sound.setEnabled(prefs.sound());
        if (prefs.sound()) sound.play(SoundManager.CLICK);
        toast(prefs.sound() ? "الأصوات مفعّلة" : "الأصوات متوقفة");
        return true;
      case 107:
        prefs.narration(!prefs.narration());
        sound.setNarration(prefs.narration());
        toast(prefs.narration() ? "الوصف الصوتي مفعّل" : "الوصف الصوتي متوقف");
        return true;
      case 108:
        prefs.highContrast(!prefs.highContrast());
        board.setHighContrast(prefs.highContrast());
        sound.announce(prefs.highContrast() ? "تباين عالٍ مفعّل" : "تباين عالٍ متوقف");
        return true;
      default: return super.onOptionsItemSelected(item);
    }
  }

  private void flipBoard() {
    prefs.boardRotation(prefs.boardRotation() + 180);
    board.setRotation(prefs.boardRotation());
    sound.play(SoundManager.DOUBLE);
    sound.announce("تم قلب اللوحة");
  }

  private void showHelp() {
    String text = Games.instructions(gameKey);
    new AlertDialog.Builder(this)
      .setTitle("طريقة لعب " + Games.label(gameKey))
      .setMessage(text)
      .setPositiveButton("نطق الشرح", (dialog, which) -> sound.speak(text))
      .setNegativeButton("إغلاق", null)
      .show();
  }

  private void announceState(boolean explicit) {
    String text = board.describe();
    if (explicit) {
      sound.play(SoundManager.NOTICE);
      sound.speak(text);
      toast(text);
    } else {
      sound.announce(text);
    }
  }

  private void narrateTurnChange(int turn, String phase) {
    if (turn == lastAnnouncedTurn && phase.equals(lastAnnouncedPhase)) return;
    lastAnnouncedTurn = turn;
    lastAnnouncedPhase = phase == null ? "" : phase;
    if (turn == mySeat) sound.announce("الدور لك الآن");
    else if (turn >= 0) sound.announce("الدور للمقعد " + turn);
    else sound.announce("لا دور حالياً");
  }

  private void fetchMeta() {
    executor.execute(() -> {
      try {
        JSONObject me = api.object("GET", "/api/me", null);
        JSONObject user = me.optJSONObject("user");
        String currentUserId = user == null ? "" : user.optString("id", "");
        JSONObject meta = api.object("GET", "/api/tables/" + tableId, null);
        JSONObject table = meta.optJSONObject("table");
        final int seat = meta.optInt("mySeat", -1);
        final boolean isOwner = table != null && !currentUserId.isEmpty() && table.optString("owner_id", "").equals(currentUserId);
        final JSONArray ps = meta.optJSONArray("players");
        runOnUiThread(() -> {
          userId = currentUserId;
          mySeat = seat;
          owner = isOwner;
          players = ps == null ? new JSONArray() : ps;
          board.setGame(gameKey, mySeat);
          renderBots();
          refreshActions();
        });
      } catch (Exception ignored) {}
    });
  }

  private void fetchState() {
    executor.execute(() -> {
      try {
        JSONObject response = api.object("GET", "/api/multiplayer/" + tableId + "/state", null);
        final JSONObject viewState = response.optJSONObject("state");
        final int newVersion = response.optInt("version", 0);
        final String statusText = response.optString("status", "");
        final boolean firstState = state == null;
        runOnUiThread(() -> {
          if (viewState != null) {
            state = viewState;
            version = newVersion;
            // Version 0 replays every bot notice persisted at start. Starting at
            // the current state version would silently skip the opening bot move.
            if (firstState) fetchNotices(0);
            else fetchNotices(lastNoticeVersion);
            board.setState(state);
            refreshActions();
          }
          String phase = state == null ? "" : state.optString("phase", "");
          int turn = state == null ? -1 : state.optInt("turnSeat", -1);
          status.setText(Games.label(gameKey) + "  |  الإصدار " + version
            + "  |  الدور: " + (turn == mySeat ? "أنت" : (turn >= 0 ? "المقعد " + turn : "—"))
            + "  |  " + phase + "  |  " + statusText);
          if (version != lastAnnouncedVersion) {
            lastAnnouncedVersion = version;
            JSONObject event = state == null ? null : state.optJSONObject("lastEvent");
            sound.playForEvent(event == null ? "turn" : event.optString("type", "turn"));
            narrateTurnChange(turn, phase);
          }
        });
      } catch (Exception e) {
        final String message = e.getMessage() == null ? "تعذر تحديث الحالة" : e.getMessage();
        runOnUiThread(() -> status.setText(Games.label(gameKey) + " — " + message));
      }
    });
  }

  private void fetchNotices(int since) {
    executor.execute(() -> {
      try {
        JSONObject response = api.object("GET", "/api/multiplayer/" + tableId + "/notices?since=" + since, null);
        JSONArray notices = response.optJSONArray("notices");
        final List<JSONObject> fresh = new ArrayList<>();
        int maxVersion = since;
        if (notices != null) {
          for (int i = 0; i < notices.length(); i++) {
            JSONObject notice = notices.optJSONObject(i);
            if (notice == null) continue;
            int noticeVersion = notice.optInt("version", since);
            if (noticeVersion > maxVersion) maxVersion = noticeVersion;
            if (noticeVersion > lastNoticeVersion) fresh.add(notice);
          }
        }
        final int latest = maxVersion;
        runOnUiThread(() -> {
          if (latest > lastNoticeVersion) lastNoticeVersion = latest;
          for (JSONObject notice : fresh) {
            String speech = notice.optString("speech", "");
            sound.playForEvent(notice.optString("type", "turn"));
            if (!speech.isEmpty()) {
              chatLog.append(speech + "\n");
              if (prefs.botVoice()) sound.speak(speech);
              else sound.announce(speech);
            }
          }
        });
      } catch (Exception ignored) {}
    });
  }

  private void refreshActions() {
    if (actionRow == null) return;
    actionRow.removeAllViews();
    if (state == null) { actionButton("ابدأ", this::startGame); return; }
    String phase = state.optString("phase", "");
    switch (gameKey == null ? "" : gameKey) {
      case "ludo": ludoActions(phase); break;
      case "farkle": farkleActions(phase); break;
      case "uno": unoActions(); break;
      case "domino": dominoActions(phase); break;
      case "mille": milleActions(phase); break;
      case "scopa": scopaActions(); break;
      case "cards": cardActions(phase); break;
      case "snakes_ladders": actionButton("رمي النرد", () -> send("roll", new JSONObject())); break;
      case "billiards": billiardsActions(); break;
      case "battleship": battleshipActions(phase); break;
      case "monopoly": monopolyActions(phase); break;
      case "millionaire": millionaireActions(phase); break;
      case "survival": survivalActions(phase); break;
      default: actionButton("تحديث", this::fetchState);
    }
    if (owner && "waiting".equals(state.optString("phase", "waiting"))) actionButton("ابدأ اللعبة", this::startGame);
  }

  private void ludoActions(String phase) {
    // The engine keeps its setup step in ludoPhase, while phase stays "playing".
    String ludoPhase = state.optString("ludoPhase", "");
    int colorSeat = state.optInt("colorSeat", -1);
    if ("awaitColor".equals(ludoPhase) && colorSeat == mySeat) {
      for (String color : new String[]{"red", "blue", "green", "yellow"}) {
        actionButton("لون " + color, () -> {
          JSONObject extras = new JSONObject();
          try { extras.put("color", color); } catch (Exception ignored) {}
          send("chooseColor", extras);
        });
      }
      return;
    }
    if ("colorSelect".equals(ludoPhase)) {
      actionButton("ارمِ لتحديد اللون", () -> send("roll", new JSONObject()));
      return;
    }
    actionButton("رمي النرد", () -> send("roll", new JSONObject()));
    for (int i = 0; i < 4; i++) {
      final int piece = selectedPiece >= 0 ? selectedPiece : i;
      actionButton("قطعة " + (i + 1), () -> {
        JSONObject extras = new JSONObject();
        try { extras.put("piece", piece); } catch (Exception ignored) {}
        send("move", extras);
      });
    }
    actionButton("تخطي", () -> send("pass", new JSONObject()));
  }

  private void farkleActions(String phase) {
    actionButton("رمي", () -> send("roll", new JSONObject()));
    JSONArray dice = state.optJSONArray("dice");
    if ("select".equals(phase) && dice != null) {
      for (int i = 0; i < dice.length(); i++) {
        final int index = i;
        actionButton("نرد " + (i + 1) + (farkleIndices.contains(i) ? " ✓" : ""), () -> {
          if (farkleIndices.contains(index)) farkleIndices.remove(Integer.valueOf(index));
          else farkleIndices.add(index);
          refreshActions();
        });
      }
      actionButton("اختيار النرد", () -> {
        JSONObject extras = new JSONObject();
        try { extras.put("indices", new JSONArray(farkleIndices)); } catch (Exception ignored) {}
        if (farkleIndices.isEmpty()) { toast("اختر نرداً واحداً على الأقل"); return; }
        send("select", extras);
      });
    }
    actionButton("تجميع النقاط", () -> send("bank", new JSONObject()));
    actionButton("متابعة", () -> send("continue", new JSONObject()));
  }

  private void unoActions() {
    actionButton("اسحب", () -> send("draw", new JSONObject()));
    actionButton("العب البطاقة", () -> {
      if (selectedCardId == null) { toast("انقر على بطاقة من يدك أولاً"); return; }
      JSONObject card = selectedCard();
      String color = card == null ? "" : card.optString("color", "");
      if ("wild".equals(color)) chooseColorForPlay();
      else playSelected(new JSONObject());
    });
    actionButton("pass", () -> send("pass", new JSONObject()));
    actionButton("UNO!", () -> send("callUno", new JSONObject()));
    actionButton("اصطد UNO", () -> send("catchUno", new JSONObject()));
  }

  private void chooseColorForPlay() {
    String[] colors = {"red", "blue", "green", "yellow"};
    new AlertDialog.Builder(this).setTitle("اختر اللون")
      .setItems(new CharSequence[]{"أحمر", "أزرق", "أخضر", "أصفر"}, (dialog, which) -> {
        JSONObject extras = new JSONObject();
        try { extras.put("color", colors[which]); } catch (Exception ignored) {}
        playSelected(extras);
      }).show();
  }

  private void playSelected(JSONObject extras) {
    if (selectedCardId == null) { toast("انقر على بطاقة من يدك أولاً"); return; }
    try { extras.put("cardId", selectedCardId); } catch (Exception ignored) {}
    send("play", extras);
  }

  private void dominoActions(String phase) {
    if ("roundReview".equals(phase)) { actionButton("جولة جديدة", () -> send("nextRound", new JSONObject())); return; }
    actionButton("اسحب", () -> send("draw", new JSONObject()));
    actionButton("يسار", () -> {
      JSONObject extras = new JSONObject();
      try { extras.put("tileId", selectedCardId); extras.put("end", "left"); } catch (Exception ignored) {}
      send("play", extras);
    });
    actionButton("يمين", () -> {
      JSONObject extras = new JSONObject();
      try { extras.put("tileId", selectedCardId); extras.put("end", "right"); } catch (Exception ignored) {}
      send("play", extras);
    });
    actionButton("pass", () -> send("pass", new JSONObject()));
  }

  private void milleActions(String phase) {
    if ("roundReview".equals(phase)) { actionButton("جولة جديدة", () -> send("nextRound", new JSONObject())); return; }
    actionButton("اسحب", () -> send("draw", new JSONObject()));
    actionButton("العب البطاقة", () -> {
      if (selectedCardId == null) { toast("اختر بطاقة"); return; }
      JSONObject extras = new JSONObject();
      try { extras.put("cardId", selectedCardId); } catch (Exception ignored) {}
      send("play", extras);
    });
    actionButton("استبعد البطاقة", () -> {
      if (selectedCardId == null) { toast("اختر بطاقة"); return; }
      JSONObject extras = new JSONObject();
      try { extras.put("cardId", selectedCardId); } catch (Exception ignored) {}
      send("discard", extras);
    });
  }

  private void scopaActions() {
    actionButton("العب البطاقة", () -> {
      if (selectedCardId == null) { toast("اختر بطاقة"); return; }
      JSONObject extras = new JSONObject();
      try {
        extras.put("cardId", selectedCardId);
        extras.put("captureIds", bestCapture(selectedCard()));
      } catch (Exception ignored) {}
      send("play", extras);
    });
  }

  private JSONArray bestCapture(JSONObject card) {
    JSONArray ids = new JSONArray();
    if (card == null) return ids;
    int target = card.optInt("value", -1);
    JSONArray table = state == null ? null : state.optJSONArray("tableCards");
    if (table == null || target < 0) return ids;
    for (int i = 0; i < table.length(); i++) if (table.optJSONObject(i).optInt("value", -999) == target) { ids.put(table.optJSONObject(i).optString("id")); return ids; }
    int sum = 0;
    for (int i = 0; i < table.length(); i++) {
      JSONObject item = table.optJSONObject(i);
      int value = item.optInt("value", 0);
      if (sum + value <= target) { ids.put(item.optString("id")); sum += value; if (sum == target) break; }
    }
    return sum == target ? ids : new JSONArray();
  }

  private void cardActions(String phase) {
    if ("roundReview".equals(phase)) { actionButton("جولة جديدة", () -> send("nextRound", new JSONObject())); return; }
    if ("bidding".equals(phase)) {
      actionButton("مزاد", () -> promptNumber("قيمة المزاد", 7, 13, value -> {
        JSONObject extras = new JSONObject();
        try { extras.put("bid", value); extras.put("trump", "S"); } catch (Exception ignored) {}
        send("bid", extras);
      }));
      actionButton("pass", () -> send("pass", new JSONObject()));
      return;
    }
    if ("contractSelect".equals(phase)) {
      for (String contract : new String[]{"king", "queens", "diamonds", "collections", "trix"}) {
        actionButton(contract, () -> {
          JSONObject extras = new JSONObject();
          try { extras.put("contract", contract); } catch (Exception ignored) {}
          send("chooseContract", extras);
        });
      }
      return;
    }
    if ("draw".equals(phase)) {
      actionButton("اسحب", () -> send("draw", new JSONObject()));
      actionButton("خذ من المكشوفة", () -> send("takeDiscard", new JSONObject()));
      return;
    }
    if ("discard".equals(phase)) {
      actionButton("استبعد البطاقة", () -> {
        if (selectedCardId == null) { toast("اختر بطاقة"); return; }
        JSONObject extras = new JSONObject();
        try { extras.put("cardId", selectedCardId); } catch (Exception ignored) {}
        send("discard", extras);
      });
      return;
    }
    actionButton("العب البطاقة", () -> {
      if (selectedCardId == null) { toast("اختر بطاقة"); return; }
      JSONObject extras = new JSONObject();
      try { extras.put("cardId", selectedCardId); } catch (Exception ignored) {}
      send("play", extras);
    });
    actionButton("declare", () -> send("declare", new JSONObject()));
    actionButton("pass", () -> send("pass", new JSONObject()));
  }

  private void billiardsActions() {
    actionButton("تصويب 0°", () -> shoot(0));
    actionButton("45°", () -> shoot(45));
    actionButton("90°", () -> shoot(90));
    actionButton("135°", () -> shoot(135));
    actionButton("180°", () -> shoot(180));
    actionButton("225°", () -> shoot(225));
    actionButton("270°", () -> shoot(270));
    actionButton("315°", () -> shoot(315));
  }

  private void shoot(int angle) {
    JSONObject extras = new JSONObject();
    try { extras.put("angle", angle); extras.put("power", 0.62); } catch (Exception ignored) {}
    send("shoot", extras);
  }

  private void battleshipActions(String phase) {
    if ("placement".equals(phase)) actionButton("ضع السفن", () -> send("placeShips", placement()));
    else {
      actionButton("أطلق النار", () -> {
        if (selectedCell == null) { toast("انقر على خلية في الشبكة"); return; }
        String[] xy = selectedCell.split(",");
        JSONObject extras = new JSONObject();
        try { extras.put("x", Integer.parseInt(xy[0])); extras.put("y", Integer.parseInt(xy[1])); } catch (Exception ignored) {}
        send("fire", extras);
      });
    }
  }

  private JSONObject placement() {
    JSONObject extras = new JSONObject();
    JSONArray ships = new JSONArray();
    int[] lengths = {5, 4, 3, 3, 2};
    for (int i = 0; i < lengths.length; i++) {
      JSONObject ship = new JSONObject();
      try { ship.put("x", 0); ship.put("y", i * 2); ship.put("length", lengths[i]); ship.put("orientation", "h"); } catch (Exception ignored) {}
      ships.put(ship);
    }
    try { extras.put("ships", ships); } catch (Exception ignored) {}
    return extras;
  }

  private void monopolyActions(String phase) {
    actionButton("رمي النرد", () -> send("roll", new JSONObject()));
    actionButton("اشترِ", () -> send("buy", new JSONObject()));
    actionButton("ارفض", () -> send("decline", new JSONObject()));
    actionButton("مزاد +1", () -> {
      JSONObject extras = new JSONObject();
      try {
        JSONObject auction = state.optJSONObject("auction");
        extras.put("amount", auction == null ? 1 : auction.optInt("highBid", 0) + 1);
      } catch (Exception ignored) {}
      send("bid", extras);
    });
    actionButton("تخطي المزاد", () -> send("passAuction", new JSONObject()));
    actionButton("ادفع السجن", () -> send("payJail", new JSONObject()));
    actionButton("بطاقة خروج", () -> send("useJailFree", new JSONObject()));
    actionButton("إنهاء الدور", () -> send("endTurn", new JSONObject()));
  }

  private void millionaireActions(String phase) {
    if ("finished".equals(phase)) return;
    for (int i = 0; i < 4; i++) {
      final int option = i;
      actionButton("إجابة " + (i + 1), () -> {
        JSONObject extras = new JSONObject();
        try { extras.put("option", option); } catch (Exception ignored) {}
        send("answer", extras);
      });
    }
    actionButton("السؤال التالي", () -> send("nextQuestion", new JSONObject()));
  }

  private void survivalActions(String phase) {
    if ("characterSelect".equals(phase)) {
      for (int i = 0; i < 3; i++) {
        final int character = i;
        actionButton("شخصية " + (i + 1), () -> {
          JSONObject extras = new JSONObject();
          try { extras.put("character", character); } catch (Exception ignored) {}
          send("chooseCharacter", extras);
        });
      }
      return;
    }
    actionButton("العب البطاقة", () -> {
      if (selectedCardId == null) { toast("اختر بطاقة"); return; }
      promptNumber("مقعد الخصم", 0, 8, value -> {
        JSONObject extras = new JSONObject();
        try { extras.put("cardId", selectedCardId); extras.put("targetSeat", value); } catch (Exception ignored) {}
        send("playCard", extras);
      });
    });
    actionButton("إنهاء الدور", () -> send("endTurn", new JSONObject()));
  }

  private JSONObject selectedCard() {
    if (state == null || selectedIndex < 0) return null;
    JSONObject priv = state.optJSONObject("private");
    JSONArray hand = priv == null ? null : priv.optJSONArray("hand");
    return hand == null || selectedIndex >= hand.length() ? null : hand.optJSONObject(selectedIndex);
  }

  private void actionButton(String label, Runnable runnable) {
    Button button = new Button(this);
    button.setText(label);
    button.setAllCaps(false);
    button.setTextSize(13f);
    button.setOnClickListener(v -> runnable.run());
    actionRow.addView(button, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
  }

  private void promptNumber(String title, int min, int max, ValueListener listener) {
    EditText input = new EditText(this);
    input.setInputType(InputType.TYPE_CLASS_NUMBER);
    new AlertDialog.Builder(this).setTitle(title).setView(input)
      .setPositiveButton("موافق", (dialog, which) -> {
        int value;
        try { value = Integer.parseInt(input.getText().toString().trim()); } catch (Exception e) { value = min; }
        listener.onValue(Math.max(min, Math.min(max, value)));
      }).setNegativeButton("إلغاء", null).show();
  }

  interface ValueListener { void onValue(int value); }

  private void send(String type, JSONObject extras) {
    if (state == null) { toast("لم تُحمّل حالة اللعبة بعد"); return; }
    JSONObject action = new JSONObject();
    JSONObject body = new JSONObject();
    try {
      action.put("type", type);
      java.util.Iterator<String> keys = extras.keys();
      while (keys.hasNext()) {
        String key = keys.next();
        action.put(key, extras.get(key));
      }
      body.put("expectedVersion", version);
      body.put("action", action);
    } catch (Exception ignored) {}
    sound.playForAction(type);
    executor.execute(() -> {
      try {
        JSONObject response = api.object("POST", "/api/multiplayer/" + tableId + "/action", body);
        JSONObject next = response.optJSONObject("state");
        final int newVersion = response.optInt("version", version);
        runOnUiThread(() -> {
          if (next != null) { state = next; board.setState(state); }
          version = newVersion;
          refreshActions();
          fetchState();
        });
      } catch (Exception e) {
        final String message = e.getMessage() == null ? "حركة غير مقبولة" : e.getMessage();
        runOnUiThread(() -> {
          sound.play(SoundManager.ERROR);
          sound.announce(message);
          toast(message);
          fetchState();
        });
      }
    });
  }

  private void startGame() {
    executor.execute(() -> {
      try {
        JSONObject body = new JSONObject();
        body.put("options", new JSONObject());
        JSONObject response = api.object("POST", "/api/multiplayer/" + tableId + "/start", body);
        JSONObject next = response.optJSONObject("state");
        final int newVersion = response.optInt("version", version);
        runOnUiThread(() -> {
          if (next != null) { state = next; board.setState(state); }
          version = newVersion;
          sound.playStart();
          sound.announce("بدأت اللعبة");
          refreshActions();
          fetchState();
        });
      } catch (Exception e) {
        final String message = e.getMessage() == null ? "تعذر بدء اللعبة" : e.getMessage();
        runOnUiThread(() -> { sound.play(SoundManager.ERROR); sound.announce(message); toast(message); });
      }
    });
  }

  private void addBot() {
    executor.execute(() -> {
      try {
        JSONObject body = new JSONObject();
        body.put("count", 1);
        api.object("POST", "/api/tables/" + tableId + "/bots", body);
        runOnUiThread(() -> { toast("تمت إضافة بوت يلعب ويحكي"); fetchMeta(); });
      } catch (Exception e) {
        final String message = e.getMessage() == null ? "تعذر إضافة البوت" : e.getMessage();
        runOnUiThread(() -> toast(message));
      }
    });
  }

  private void renderBots() {
    if (botRow == null) return;
    botRow.removeAllViews();
    for (int i = 0; i < players.length(); i++) {
      JSONObject player = players.optJSONObject(i);
      if (player == null || !player.optBoolean("is_bot")) continue;
      final int seat = player.optInt("seat", -1);
      Button button = new Button(this);
      button.setText("اسأل " + player.optString("display_name", "البوت") + " (مقعد " + seat + ")");
      button.setOnClickListener(v -> askBot(seat));
      botRow.addView(button, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
    }
  }

  private void askFirstBot() {
    for (int i = 0; i < players.length(); i++) {
      JSONObject player = players.optJSONObject(i);
      if (player != null && player.optBoolean("is_bot")) { askBot(player.optInt("seat", -1)); return; }
    }
    toast("أضف بوتاً أولاً");
  }

  private void askBot(int seat) {
    String message = botInput.getText().toString().trim();
    if (message.isEmpty()) message = "ما أفضل حركة لي الآن؟";
    JSONObject body = new JSONObject();
    try { body.put("message", message); body.put("history", new JSONArray()); } catch (Exception ignored) {}
    executor.execute(() -> {
      try {
        JSONObject response = api.object("POST", "/api/tables/" + tableId + "/bots/" + seat + "/chat", body);
        final String answer = response.optString("answer", "");
        runOnUiThread(() -> {
          String entry = "البوت (مقعد " + seat + "): " + answer + "\n";
          chatLog.append(entry);
          sound.play(SoundManager.NOTICE);
          if (prefs.botVoice()) sound.speak(answer);
          else sound.announce(answer);
        });
      } catch (Exception e) {
        final String message2 = e.getMessage() == null ? "تعذر سؤال البوت" : e.getMessage();
        runOnUiThread(() -> { sound.play(SoundManager.ERROR); sound.announce(message2); toast(message2); });
      }
    });
  }

  private void sendChat() {
    String bodyText = chatInput.getText().toString().trim();
    if (bodyText.isEmpty()) return;
    JSONObject body = new JSONObject();
    try { body.put("body", bodyText); } catch (Exception ignored) {}
    chatInput.setText("");
    executor.execute(() -> {
      try {
        api.object("POST", "/api/tables/" + tableId + "/messages", body);
        loadMessages();
      } catch (Exception e) {
        final String message = e.getMessage() == null ? "تعذر إرسال الرسالة" : e.getMessage();
        runOnUiThread(() -> toast(message));
      }
    });
  }

  private void loadMessages() {
    executor.execute(() -> {
      try {
        JSONArray messages = api.array("GET", "/api/tables/" + tableId + "/messages", null);
        final StringBuilder builder = new StringBuilder();
        for (int i = 0; i < messages.length(); i++) {
          JSONObject message = messages.optJSONObject(i);
          if (message == null) continue;
          builder.append(message.optString("sender", "؟")).append(": ").append(message.optString("body", "")).append('\n');
        }
        runOnUiThread(() -> {
          if (!messagesLoaded) {
            chatLog.setText(builder.toString());
            messagesLoaded = true;
          } else if (builder.length() > 0) {
            chatLog.append("\n" + builder.toString());
          }
        });
      } catch (Exception ignored) {}
    });
  }

  private void leaveTable() {
    executor.execute(() -> {
      try { api.object("POST", "/api/tables/" + tableId + "/leave", new JSONObject()); } catch (Exception ignored) {}
      runOnUiThread(() -> finish());
    });
  }

  private void toast(String message) {
    runOnUiThread(() -> Toast.makeText(this, message, Toast.LENGTH_LONG).show());
  }

  @Override protected void onDestroy() {
    super.onDestroy();
    handler.removeCallbacks(poll);
    executor.shutdownNow();
    if (sound != null) { sound.stopSpeech(); sound.shutdown(); }
  }
}
