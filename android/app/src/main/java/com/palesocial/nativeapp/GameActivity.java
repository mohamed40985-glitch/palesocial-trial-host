package com.palesocial.nativeapp;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.os.Handler;
import android.text.InputType;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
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
  private AlertDialog infoDialog;
  private Button startButton;
  private Button addBotButton;
  private Button removeBotButton;
  private String tableStatus = "waiting";
  private int maxPlayers = 4;

  private JSONObject state;
  private JSONArray players = new JSONArray();
  private int version;
  private int lastNoticeVersion;
  private final Set<Integer> spokenNoticeVersions = Collections.synchronizedSet(new HashSet<Integer>());
  private int mySeat = -1;
  private boolean owner;
  private String tableVisibility = "public";
  private String selectedCardId;
  private int selectedIndex = -1;
  private int selectedPiece = -1;
  private String selectedCell;
  private boolean messagesLoaded;
  private int lastAnnouncedTurn = -99;
  private int lastAnnouncedVersion = -1;
  private String lastAnnouncedPhase = "";
  // Hidden typed narrator code: «عشاشة». Never shown in the UI.
  private String hiddenNarratorBuffer = "";
  private boolean narratorForced;
  private final List<Integer> farkleIndices = new ArrayList<>();

  @Override protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    tableId = getIntent().getStringExtra("tableId");
    gameKey = getIntent().getStringExtra("gameKey");
    if (tableId == null || tableId.isEmpty()) { finish(); return; }
    prefs = new Prefs(this);
    api = new Api(prefs.server(), prefs.token());
    sound = new SoundManager(this, prefs.sound(), prefs.narration(), prefs.speechRate());
    sound.setInterruptSpeech(prefs.interruptSpeech());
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
    board.setGestures(prefs.gestureMaster(), prefs.gestureSingle(), prefs.gestureDouble(), prefs.gestureReader());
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
        if ("piece".equals(kind) && "ludo".equals(gameKey)) {
          selectedPiece = index;
          ludoPlayPiece(index);
          return;
        }
        sound.play(SoundManager.MOVE);
        refreshActions();
      }
      @Override public void onSwipe(String direction) { handleSwipe(direction); }
      @Override public void onTwoFinger(String direction) { handleTwoFinger(direction); }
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
    startButton = new Button(this);
    startButton.setText("ابدأ اللعبة");
    startButton.setOnClickListener(v -> showStartDialog());
    addBotButton = new Button(this);
    addBotButton.setText("إضافة بوت");
    addBotButton.setOnClickListener(v -> addBot());
    removeBotButton = new Button(this);
    removeBotButton.setText("إزالة بوت");
    removeBotButton.setOnClickListener(v -> removeBot());
    Button leave = new Button(this);
    leave.setText("مغادرة");
    leave.setOnClickListener(v -> leaveTable());
    for (Button button : new Button[]{refresh, startButton, addBotButton, removeBotButton, leave}) {
      system.addView(button, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    }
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
    Button tableOptions = new Button(this);
    tableOptions.setText("خيارات الطاولة");
    tableOptions.setOnClickListener(v -> showTableOptions());
    accessibility.addView(listen, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    accessibility.addView(help, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    accessibility.addView(flip, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    accessibility.addView(tableOptions, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    lowerContent.addView(accessibility);

    LinearLayout infoBar = new LinearLayout(this);
    infoBar.setOrientation(LinearLayout.HORIZONTAL);
    Button positions = new Button(this);
    positions.setText("المراكز");
    positions.setOnClickListener(v -> showPositions());
    Button log = new Button(this);
    log.setText("السجل");
    log.setOnClickListener(v -> showLog());
    Button statusButton = new Button(this);
    statusButton.setText("الحالة");
    statusButton.setOnClickListener(v -> announceStatus());
    infoBar.addView(positions, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    infoBar.addView(log, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    infoBar.addView(statusButton, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    lowerContent.addView(infoBar);

    lower.addView(lowerContent);
    root.addView(lower, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 0.75f));
    setContentView(root);
  }

  @Override protected void onResume() {
    super.onResume();
    if (sound != null) {
      sound.setEnabled(prefs.sound());
      sound.setNarration(prefs.narration());
      sound.setInterruptSpeech(prefs.interruptSpeech());
      sound.setSpeechRate(prefs.speechRate());
    }
    if (board != null) {
      board.setRotation(prefs.boardRotation());
      board.setHighContrast(prefs.highContrast());
      board.setShowHints(prefs.showHints());
      board.setGestures(prefs.gestureMaster(), prefs.gestureSingle(), prefs.gestureDouble(), prefs.gestureReader());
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
    menu.add(0, 109, 8, prefs.gestureReader() ? "إيقاف وضع قارئ الشاشة" : "تشغيل وضع قارئ الشاشة");
    menu.add(0, 110, 9, prefs.gestureSingle() ? "إيقاف إيماءات الإصبع الواحد" : "تشغيل إيماءات الإصبع الواحد");
    menu.add(0, 111, 10, prefs.gestureDouble() ? "إيقاف إيماءات الإصبعين" : "تشغيل إيماءات الإصبعين");
    menu.add(0, 112, 11, "خيارات الطاولة");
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
      case 109:
        prefs.gestureReader(!prefs.gestureReader());
        board.setGestures(prefs.gestureMaster(), prefs.gestureSingle(), prefs.gestureDouble(), prefs.gestureReader());
        toast(prefs.gestureReader() ? "قارئ الشاشة: إيماءات الإصبع الواحد متوقفة" : "قارئ الشاشة: إيماءات الإصبع الواحد مفعّلة");
        return true;
      case 110:
        prefs.gestureSingle(!prefs.gestureSingle());
        board.setGestures(prefs.gestureMaster(), prefs.gestureSingle(), prefs.gestureDouble(), prefs.gestureReader());
        toast(prefs.gestureSingle() ? "إيماءات الإصبع الواحد مفعّلة" : "إيماءات الإصبع الواحد متوقفة");
        return true;
      case 111:
        prefs.gestureDouble(!prefs.gestureDouble());
        board.setGestures(prefs.gestureMaster(), prefs.gestureSingle(), prefs.gestureDouble(), prefs.gestureReader());
        toast(prefs.gestureDouble() ? "إيماءات الإصبعين مفعّلة" : "إيماءات الإصبعين متوقفة");
        return true;
      case 112: showTableOptions(); return true;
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

  /** TableX-style in-game options panel, backed by the server's real endpoints. */
  private void showTableOptions() {
    sound.play(SoundManager.PAGE);
    final String[] items = {
      "اللاعبون", "بدء اللعبة", "احفظ الطاولة",
      "اجعل الطاولة خاصة", "اجعل الطاولة عامة",
      "إضافة روبوت", "إزالة روبوت", "طرد لاعب", "استبدال روبوت بلاعب",
      "كيفية اللعب", "المراكز", "سجل اللعب", "مغادرة الطاولة والعودة للرئيسية"
    };
    new AlertDialog.Builder(this)
      .setTitle("خيارات الطاولة (" + ("private".equals(tableVisibility) ? "خاصة" : "عامة") + ")")
      .setItems(items, (dialog, which) -> {
        sound.play(SoundManager.CLICK);
        switch (which) {
          case 0: showPlayerList(); break;
          case 1: showStartDialog(); break;
          case 2: postTable("/save", new JSONObject(), "تم حفظ الطاولة"); break;
          case 3: setPrivacy("private"); break;
          case 4: setPrivacy("public"); break;
          case 5: addBot(); break;
          case 6: removeBot(); break;
          case 7: kickPlayer(); break;
          case 8: replaceBot(); break;
          case 9: showHelp(); break;
          case 10: showPositions(); break;
          case 11: showLog(); break;
          case 12: leaveTable(); break;
          default: break;
        }
      })
      .setNegativeButton("إغلاق", null)
      .show();
  }

  private void showPlayerList() {
    StringBuilder text = new StringBuilder();
    for (int i = 0; i < players.length(); i++) {
      JSONObject player = players.optJSONObject(i);
      if (player == null) continue;
      text.append(player.optString("display_name", "لاعب"))
        .append(" — مقعد ").append(player.optInt("seat", -1))
        .append(player.optBoolean("is_bot") ? " (بوت)" : "")
        .append(player.optBoolean("online") ? " — متصل" : "")
        .append('\n');
    }
    if (text.length() == 0) text.append("لا يوجد لاعبون بعد");
    showInfo("اللاعبون", text.toString());
  }

  private void setPrivacy(String visibility) {
    JSONObject body = new JSONObject();
    try { body.put("visibility", visibility); } catch (Exception ignored) {}
    postTable("/privacy", body, "private".equals(visibility) ? "أصبحت الطاولة خاصة" : "أصبحت الطاولة عامة");
  }

  private void removeBot() {
    if (!owner) { sound.play(SoundManager.ERROR); toast("مالك الطاولة فقط يزيل الروبوتات"); return; }
    if (!beforeStart()) { sound.play(SoundManager.ERROR); toast("لا يمكن إزالة روبوت بعد بدء اللعبة"); return; }
    int seat = -1;
    for (int i = 0; i < players.length(); i++) {
      JSONObject player = players.optJSONObject(i);
      if (player != null && player.optBoolean("is_bot")) { seat = player.optInt("seat", -1); break; }
    }
    if (seat < 0) { sound.play(SoundManager.ERROR); toast("لا يوجد روبوت لإزالته"); return; }
    requestTable("DELETE", "/bots/" + seat, null, "تمت إزالة الروبوت");
  }

  private void kickPlayer() {
    final List<String> names = new ArrayList<>();
    final List<String> ids = new ArrayList<>();
    for (int i = 0; i < players.length(); i++) {
      JSONObject player = players.optJSONObject(i);
      if (player == null || player.optBoolean("is_bot")) continue;
      String id = player.optString("user_id", "");
      if (id.isEmpty() || id.equals(userId)) continue;
      names.add(player.optString("display_name", "لاعب") + " (مقعد " + player.optInt("seat", -1) + ")");
      ids.add(id);
    }
    if (ids.isEmpty()) { sound.play(SoundManager.ERROR); toast("لا يوجد لاعب آخر لطرده"); return; }
    new AlertDialog.Builder(this)
      .setTitle("طرد لاعب")
      .setItems(names.toArray(new String[0]), (dialog, which) -> {
        JSONObject body = new JSONObject();
        try { body.put("action", "kick"); body.put("targetUserId", ids.get(which)); } catch (Exception ignored) {}
        postTable("/owner-action", body, "تم طرد اللاعب");
      })
      .setNegativeButton("إلغاء", null)
      .show();
  }

  private void replaceBot() {
    if (!owner) { sound.play(SoundManager.ERROR); toast("مالك الطاولة فقط يستبدل الروبوتات"); return; }
    final List<Integer> seats = new ArrayList<>();
    final List<String> names = new ArrayList<>();
    for (int i = 0; i < players.length(); i++) {
      JSONObject player = players.optJSONObject(i);
      if (player != null && player.optBoolean("is_bot")) {
        seats.add(player.optInt("seat", -1));
        names.add(player.optString("display_name", "روبوت") + " (مقعد " + player.optInt("seat", -1) + ")");
      }
    }
    if (seats.isEmpty()) { sound.play(SoundManager.ERROR); toast("لا يوجد روبوت لاستبداله"); return; }
    new AlertDialog.Builder(this)
      .setTitle("اختر الروبوت")
      .setItems(names.toArray(new String[0]), (dialog, which) -> {
        EditText field = new EditText(this);
        field.setHint("معرف الصديق (UUID)");
        field.setSingleLine(true);
        new AlertDialog.Builder(this)
          .setTitle("استبدال الروبوت بلاعب")
          .setMessage("أدخل معرف حساب الصديق الذي تريد وضعه في هذا المقعد.")
          .setView(field)
          .setPositiveButton("استبدال", (d2, w2) -> {
            String id = field.getText().toString().trim();
            if (id.isEmpty()) { toast("أدخل معرف الصديق"); return; }
            JSONObject body = new JSONObject();
            try { body.put("seat", seats.get(which)); body.put("userId", id); } catch (Exception ignored) {}
            postTable("/replace-bot", body, "تم استبدال الروبوت");
          })
          .setNegativeButton("إلغاء", null)
          .show();
      })
      .setNegativeButton("إلغاء", null)
      .show();
  }

  /** Shared POST helper for owner/table options; refreshes seats and plays a cue. */
  private void postTable(String path, JSONObject body, String success) {
    requestTable("POST", path, body, success);
  }

  private void requestTable(String method, String path, JSONObject body, String success) {
    executor.execute(() -> {
      try {
        api.object(method, "/api/tables/" + tableId + path, body);
        runOnUiThread(() -> {
          sound.play(SoundManager.NOTICE);
          toast(success);
          fetchMeta();
          fetchState();
        });
      } catch (Exception e) {
        final String message = e.getMessage() == null ? "تعذر تنفيذ الخيار" : e.getMessage();
        runOnUiThread(() -> { sound.play(SoundManager.ERROR); sound.announce(message); toast(message); });
      }
    });
  }

  // CityShadows, Ludo and the hidden typed narrator code read moves aloud.
  // Other table games keep their sound cues and TalkBack announcements only.
  private boolean cityVoiceAllowed() {
    return narratorForced || "city".equals(gameKey) || "cityshadows".equals(gameKey) || "ظلال المدينة".equals(gameKey);
  }

  /** Silent keyboard/Ime code — typing «عشاشة» forces narration on this table. */
  private void noteHiddenNarratorCode(KeyEvent event) {
    if (event.getAction() != KeyEvent.ACTION_DOWN || event.getRepeatCount() != 0
      || event.isCtrlPressed() || event.isAltPressed() || event.isMetaPressed()) return;
    String chars = event.getCharacters();
    if ((chars == null || chars.isEmpty()) && event.getUnicodeChar() > 0) {
      chars = new String(Character.toChars(event.getUnicodeChar()));
    }
    if (chars == null || chars.isEmpty()) return;
    hiddenNarratorBuffer += chars;
    if (hiddenNarratorBuffer.length() > 12) {
      hiddenNarratorBuffer = hiddenNarratorBuffer.substring(hiddenNarratorBuffer.length() - 12);
    }
    if (hiddenNarratorBuffer.endsWith("عشاشة")) {
      narratorForced = true;
      prefs.narration(true);
      hiddenNarratorBuffer = "";
    }
  }

  private void announceState(boolean explicit) {
    String text = board.describe();
    if (explicit) {
      sound.play(SoundManager.NOTICE);
      if (cityVoiceAllowed()) sound.speak(text);
      else sound.announce(text);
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

  private void handleSwipe(String direction) {
    sound.play(SoundManager.PAGE);
    if ("right".equals(direction)) {
      if ("survival".equals(gameKey)) sound.announce("في ساحة البقاء استخدم إصبعين لعرض الحالة والسجل");
      else showLastPlay();
    } else if ("left".equals(direction)) showOpponents();
    else if ("down".equals(direction)) showPositions();
  }

  private void handleTwoFinger(String direction) {
    sound.play(SoundManager.NOTICE);
    if ("survival".equals(gameKey) || "scopa".equals(gameKey) || "cards".equals(gameKey)) {
      if ("left".equals(direction)) announceStatus();
      else showLog();
    } else if ("right".equals(direction)) showLog();
    else sound.announce(board.describe());
  }

  private void showInfo(String title, String text) {
    if (infoDialog != null && infoDialog.isShowing()) infoDialog.dismiss();
    infoDialog = new AlertDialog.Builder(this)
      .setTitle(title)
      .setMessage(text.isEmpty() ? "لا توجد بيانات بعد" : text)
      .setPositiveButton("نطق", (dialog, which) -> sound.speak(text))
      .setNegativeButton("إغلاق", null)
      .show();
    sound.announce(text);
  }

  private void showLastPlay() {
    if (state == null) { showInfo("آخر رمية", "لم تُحمّل اللعبة بعد"); return; }
    StringBuilder text = new StringBuilder();
    if ("mille".equals(gameKey)) {
      JSONObject miles = state.optJSONObject("miles");
      JSONObject problems = state.optJSONObject("problems");
      text.append("مسافتك: ").append(miles == null ? 0 : miles.optInt(String.valueOf(mySeat), 0))
        .append(" ميل. الأعطال: ").append(problems == null ? 0 : problems.optJSONArray(String.valueOf(mySeat)) == null ? 0 : problems.optJSONArray(String.valueOf(mySeat)).length());
    } else if ("farkle".equals(gameKey)) {
      text.append("النرد: ").append(state.optJSONArray("dice"))
        .append(". نقاط الدور: ").append(state.optInt("turnScore", 0));
    } else if ("ludo".equals(gameKey)) {
      Object roll = state.opt("lastRoll");
      text.append("آخر رمية: ").append(roll == null ? "لا توجد بعد" : roll);
      JSONArray queue = state.optJSONArray("rollQueue");
      text.append(". الأرقام المعلّقة: ").append(queue == null ? 0 : queue.length());
      String announcement = state.optString("lastAnnouncement", "");
      if (!announcement.isEmpty()) text.append("\n").append(announcement);
      JSONObject lastMove = state.optJSONObject("lastMove");
      if (lastMove != null) {
        text.append("\nآخر حجر: ").append(lastMove.optInt("piece", -1) + 1)
          .append(" من ").append(lastMove.optInt("from", -1))
          .append(" إلى ").append(lastMove.optInt("to", -1));
      }
      text.append("\n").append(LudoRules.describePieces(state));
    } else {
      Object roll = state.opt("lastRoll");
      text.append("آخر رمية: ").append(roll == null ? "لا توجد بعد" : roll);
    }
    String log = chatLog.getText().toString().trim();
    if (!log.isEmpty()) {
      String[] lines = log.split("\n");
      text.append("\n\nآخر الحركات:\n");
      for (int i = Math.max(0, lines.length - 5); i < lines.length; i++) text.append(lines[i]).append('\n');
    }
    showInfo("آخر رمية / ما لعبته", text.toString());
  }

  private void showOpponents() {
    StringBuilder text = new StringBuilder();
    for (int i = 0; i < players.length(); i++) {
      JSONObject player = players.optJSONObject(i);
      if (player == null || player.optInt("seat", -1) == mySeat) continue;
      text.append(player.optString("display_name", "لاعب"))
        .append(" — المقعد ").append(player.optInt("seat", -1))
        .append(player.optBoolean("is_bot") ? " (بوت)" : "").append('\n');
    }
    if (state != null) text.append("آخر رمية: ").append(state.opt("lastRoll"));
    showInfo("الخصم وآخر نتيجة", text.toString());
  }

  private void showPositions() {
    StringBuilder text = new StringBuilder();
    if (state != null) {
      JSONArray pieces = state.optJSONArray("pieces");
      if (pieces != null) {
        for (int seat = 0; seat < pieces.length(); seat++) {
          JSONArray own = pieces.optJSONArray(seat);
          text.append("المقعد ").append(seat).append(": ").append(own == null ? "—" : own).append('\n');
        }
      }
      JSONObject positions = state.optJSONObject("positions");
      if (positions != null) {
        java.util.Iterator<String> keys = positions.keys();
        while (keys.hasNext()) {
          String seat = keys.next();
          text.append("موقع المقعد ").append(seat).append(": ").append(positions.optInt(seat, 0)).append('\n');
        }
      }
      JSONObject miles = state.optJSONObject("miles");
      if (miles != null) text.append("مسافات ألف ميل: ").append(miles).append('\n');
    }
    showInfo("المراكز", text.toString());
  }

  private void showLog() {
    String log = chatLog.getText().toString().trim();
    showInfo("سجل اللعب", log.isEmpty() ? "لا توجد حركات مسجلة بعد" : log);
  }

  private void announceStatus() {
    String text;
    if ("survival".equals(gameKey) && state != null) {
      JSONObject energy = state.optJSONObject("energy");
      JSONObject hp = state.optJSONObject("hp");
      text = "طاقتك " + (energy == null ? 0 : energy.optInt(String.valueOf(mySeat), 0))
        + " من 10. طاقة الروبوت " + (energy == null ? 0 : energy.optInt("1", 0))
        + " من 10. صحتك " + (hp == null ? 0 : hp.optInt(String.valueOf(mySeat), 0));
    } else if ("scopa".equals(gameKey) && state != null) {
      JSONObject scores = state.optJSONObject("scores");
      JSONArray tableCards = state.optJSONArray("tableCards");
      text = "نقاطك " + (scores == null ? 0 : scores.optInt(String.valueOf(mySeat), 0))
        + ". بطاقات الطاولة " + (tableCards == null ? 0 : tableCards.length());
    } else if ("cards".equals(gameKey) && state != null) {
      text = "نوع الشدة: " + state.optString("variant", "كونكان") + ". " + board.describe();
    } else {
      text = board.describe();
    }
    sound.play(SoundManager.NOTICE);
    if (cityVoiceAllowed()) sound.speak(text);
    else sound.announce(text);
  }

  @Override public boolean dispatchKeyEvent(KeyEvent event) {
    noteHiddenNarratorCode(event);
    if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0
      && !event.isCtrlPressed() && !event.isAltPressed() && !event.isMetaPressed()) {
      View focus = getCurrentFocus();
      boolean typing = focus instanceof EditText;
      if (!typing) {
        if (event.getKeyCode() == KeyEvent.KEYCODE_C) { announceStatus(); return true; }
        if (event.getKeyCode() == KeyEvent.KEYCODE_A) { showPositions(); return true; }
        if (event.getKeyCode() == KeyEvent.KEYCODE_ESCAPE && infoDialog != null && infoDialog.isShowing()) {
          infoDialog.dismiss();
          return true;
        }
      }
    }
    return super.dispatchKeyEvent(event);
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
        final String statusValue = table == null ? "waiting" : table.optString("status", "waiting");
        final int seats = table == null ? 4 : table.optInt("max_players", 4);
        final JSONArray ps = meta.optJSONArray("players");
        runOnUiThread(() -> {
          userId = currentUserId;
          mySeat = seat;
          owner = isOwner;
          tableStatus = statusValue;
          maxPlayers = seats;
          tableVisibility = table == null ? "public" : table.optString("visibility", "public");
          players = ps == null ? new JSONArray() : ps;
          board.setGame(gameKey, mySeat);
          renderBots();
          refreshActions();
        });
      } catch (Exception e) {
        final String message = e.getMessage() == null ? "تعذر قراءة بيانات الطاولة" : e.getMessage();
        runOnUiThread(() -> {
          status.setText(Games.label(gameKey) + " — " + message);
          toast(message);
        });
      }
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
          refreshSystemButtons();
          if (version != lastAnnouncedVersion) {
            lastAnnouncedVersion = version;
            JSONObject event = state == null ? null : state.optJSONObject("lastEvent");
            String eventType = event == null ? "turn" : event.optString("type", "turn");
            if (LudoRules.isLudo(state)) {
              JSONObject lastMove = state.optJSONObject("lastMove");
              eventType = "ludoTurn";
              if ("finished".equals(phase)) {
                JSONArray winners = state.optJSONArray("winnerSeats");
                boolean iWon = state.optInt("winnerSeat", -1) == mySeat;
                if (winners != null) for (int i = 0; i < winners.length(); i++) if (winners.optInt(i) == mySeat) iWon = true;
                eventType = iWon ? "ludoWin" : "ludoLose";
              } else {
                String ludoEvent = ludoEventFromCue(ludoCueFromState(state, lastMove));
                if (!ludoEvent.isEmpty()) eventType = ludoEvent;
              }
              sound.playForLudoCue(eventType);
            } else {
              sound.playForEvent(eventType);
            }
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
            if (noticeVersion > lastNoticeVersion && !spokenNoticeVersions.contains(noticeVersion)) fresh.add(notice);
          }
        }
        final int latest = maxVersion;
        runOnUiThread(() -> {
          if (latest > lastNoticeVersion) lastNoticeVersion = latest;
          for (JSONObject notice : fresh) {
            int noticeVersion = notice.optInt("version", -1);
            if (noticeVersion >= 0 && !spokenNoticeVersions.add(noticeVersion)) continue;
            String speech = notice.optString("speech", "");
            String noticeType = notice.optString("type", "turn");
            boolean ludo = LudoRules.isLudo(state);
            if (ludo) {
              sound.playForLudoCue(ludoEventFromNotice(notice, noticeType));
            } else {
              sound.playForEvent(noticeType);
            }
            if (!speech.isEmpty()) {
              chatLog.append(speech + "\n");
              // Ludo bot moves must be spoken even when bot voice is off.
              if (ludo || (cityVoiceAllowed() && prefs.botVoice())) sound.speak(speech);
              else sound.announce(speech);
            }
          }
        });
      } catch (Exception ignored) {}
    });
  }

  /** Exact Ludo event name from a cue; empty when the cue is unknown. */
  private static String ludoEventFromCue(String cue) {
    String event = SoundManager.ludoEventForCue(cue);
    return event == null ? "" : event;
  }

  /** Cue for the authoritative state, preferring lastMove metadata. */
  private static String ludoCueFromState(JSONObject state, JSONObject lastMove) {
    if (lastMove != null) {
      String cue = lastMove.optString("cue", "");
      if (!cue.isEmpty()) return cue;
      JSONArray captured = lastMove.optJSONArray("captured");
      if (lastMove.optBoolean("captured", false) || lastMove.optBoolean("capture", false)
          || (captured != null && captured.length() > 0)) return "capture";
      int from = lastMove.optInt("from", -1);
      int to = lastMove.optInt("to", -1);
      if (from < 0 && to >= 0) return "houseOpen";
      if (to >= 58) return "houseFinish";
      if (from >= 0) return "move";
    }
    // Older states have no cue field. Keep the announcement narrated as-is, but
    // fall back to a neutral turn cue instead of matching its Arabic text.
    return state != null && !state.optString("lastAnnouncement", "").isEmpty() ? "turn" : "";
  }

  /** Cue for a pollable notice, using its own metadata before the action type. */
  private static String ludoCueFromNotice(JSONObject notice, String noticeType) {
    String cue = notice.optString("cue", "");
    if (!cue.isEmpty()) return cue;
    if (notice.optBoolean("captured", false)) return "capture";
    JSONArray applied = notice.optJSONArray("appliedMoves");
    if (applied != null) {
      for (int i = applied.length() - 1; i >= 0; i--) {
        JSONObject move = applied.optJSONObject(i);
        if (move == null) continue;
        String moveCue = move.optString("cue", "");
        if (!moveCue.isEmpty()) return moveCue;
        if (move.optBoolean("captured", false)) return "capture";
        int from = move.optInt("from", -1);
        int to = move.optInt("to", -1);
        if (from < 0 && to >= 0) return "houseOpen";
        if (to >= 58) return "houseFinish";
        if (from >= 0) return "move";
      }
    }
    if (!notice.optString("fromSquare", "").isEmpty() || !notice.optString("toSquare", "").isEmpty()) return "move";
    String type = noticeType == null ? "" : noticeType.toLowerCase(java.util.Locale.ROOT);
    if (type.equals("choosecolor")) return "houseOpen";
    if (type.equals("start")) return "start";
    return "";
  }

  /** Exact Ludo event name for a notice, including a legacy type fallback. */
  private static String ludoEventFromNotice(JSONObject notice, String noticeType) {
    String event = ludoEventFromCue(ludoCueFromNotice(notice, noticeType));
    return event.isEmpty() ? ludoNoticeType(noticeType) : event;
  }

  /** Map a legacy notice type to the matching cue in Ludo's own sound pack. */
  private static String ludoNoticeType(String type) {
    if (type == null) return "ludoTurn";
    String value = type.toLowerCase(java.util.Locale.ROOT);
    if (value.equals("capture") || value.equals("captured") || value.equals("eat")) return "ludoCapture";
    if (value.equals("roll") || value.equals("dice")) return "ludoRoll";
    if (value.equals("housefinish") || value.equals("house_finish") || value.equals("finish")) return "ludoHouseFinish";
    if (value.equals("houseopen") || value.equals("house_open") || value.equals("choosecolor")) return "ludoHouseOpen";
    if (value.equals("houseclose") || value.equals("house_close")) return "ludoHouseClose";
    if (value.equals("move") || value.equals("movestep")) return "ludoMove";
    if (value.equals("win")) return "ludoWin";
    if (value.equals("lose")) return "ludoLose";
    return "ludoTurn";
  }

  /** Seat changes are only legal while the server still reports a waiting table. */
  private boolean beforeStart() {
    if (!"waiting".equals(tableStatus)) return false;
    if (state == null) return true;
    String phase = state.optString("phase", "waiting");
    return "waiting".equals(phase) || phase.isEmpty();
  }

  private void refreshSystemButtons() {
    if (startButton == null) return;
    boolean waiting = beforeStart();
    startButton.setVisibility(owner && waiting ? View.VISIBLE : View.GONE);
    boolean botSeats = owner && waiting && Games.isBotGame(gameKey);
    addBotButton.setVisibility(botSeats && players.length() < maxPlayers ? View.VISIBLE : View.GONE);
    boolean hasBot = false;
    for (int i = 0; i < players.length(); i++) {
      JSONObject player = players.optJSONObject(i);
      if (player != null && player.optBoolean("is_bot")) { hasBot = true; break; }
    }
    // A full table must still be able to release a robot seat before the game starts.
    removeBotButton.setVisibility(botSeats && hasBot ? View.VISIBLE : View.GONE);
  }

  private void refreshActions() {
    if (actionRow == null) return;
    refreshSystemButtons();
    actionRow.removeAllViews();
    if (state == null) {
      if (owner && beforeStart()) actionButton("ابدأ", this::showStartDialog);
      else actionButton("تحديث", this::fetchState);
      return;
    }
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
    if (owner && "waiting".equals(state.optString("phase", "waiting"))) actionButton("ابدأ اللعبة", this::showStartDialog);
  }

  private void ludoActions(String phase) {
    // The engine keeps its setup step in ludoPhase while phase stays "playing".
    if ("finished".equals(phase)) {
      actionLabel(LudoRules.winnerText(state));
      actionButton("تحديث", this::fetchState);
      return;
    }
    String ludoPhase = state.optString("ludoPhase", "playing");
    int turn = state.optInt("turnSeat", -1);
    if ("awaitColor".equals(ludoPhase)) {
      if (state.optInt("colorSeat", -1) != mySeat) {
        actionLabel("بانتظار اختيار " + LudoRules.playerName(state, state.optInt("colorSeat", -1)) + " للون");
        return;
      }
      String[] colors = {"red", "blue", "green", "yellow"};
      String[] labels = {"الأحمر", "الأزرق", "الأخضر", "الأصفر"};
      for (int i = 0; i < colors.length; i++) {
        final String color = colors[i];
        actionButton(labels[i], () -> {
          JSONObject extras = new JSONObject();
          try { extras.put("color", color); } catch (Exception ignored) {}
          send("chooseColor", extras);
        });
      }
      return;
    }
    if (turn != mySeat) {
      actionLabel("الدور: " + LudoRules.playerName(state, turn));
      return;
    }
    if ("colorSelect".equals(ludoPhase)) {
      actionButton("ارمِ النرد لتحديد اللون", () -> send("roll", new JSONObject()));
      return;
    }
    JSONArray queue = state.optJSONArray("rollQueue");
    boolean rolling = state.optBoolean("rolling", false);
    int die = queue == null || queue.length() == 0 ? -1 : queue.optInt(0, -1);
    if (rolling || die < 1) {
      actionButton(rolling ? "ارمِ النرد مرة إضافية" : "ارمِ النرد", () -> send("roll", new JSONObject()));
      return;
    }
    actionLabel("الرقم الحالي: " + die + (queue.length() > 1 ? " • المتبقي " + (queue.length() - 1) : ""));
    List<Integer> pieces = LudoRules.playablePieces(state, mySeat, die);
    if (pieces.isEmpty()) {
      actionButton("لا حركة قانونية؛ تمرير الدور", () -> send("pass", new JSONObject()));
      return;
    }
    for (int piece : pieces) {
      final int index = piece;
      String label = LudoRules.pieceLabel(state, mySeat, piece) + (LudoRules.wouldCapture(state, mySeat, piece, die) ? " ⚔" : "");
      actionButton(label, () -> ludoPlayPiece(index));
    }
    if (selectedPiece >= 0 && pieces.contains(selectedPiece)) {
      actionButton("حرّك " + LudoRules.pieceLabel(state, mySeat, selectedPiece), () -> ludoPlayPiece(selectedPiece));
    }
  }

  private void ludoPlayPiece(int piece) {
    if (state == null || !LudoRules.isLudo(state)) return;
    if (state.optInt("turnSeat", -1) != mySeat) { toast("ليس دورك الآن"); return; }
    if (state.optBoolean("rolling", false)) { toast("أكمل رميات النرد أولاً"); return; }
    int die = LudoRules.currentDie(state);
    if (!LudoRules.playablePieces(state, mySeat, die).contains(piece)) { toast("هذه القطعة لا تملك حركة قانونية"); return; }
    JSONObject extras = new JSONObject();
    try { extras.put("piece", piece); } catch (Exception ignored) {}
    send("move", extras);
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

  private void actionLabel(String text) {
    TextView label = new TextView(this);
    label.setText(text);
    label.setTextColor(0xFFFFFFFF);
    label.setTextSize(13f);
    label.setPadding(12, 0, 12, 0);
    actionRow.addView(label, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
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
    final boolean ludo = LudoRules.isLudo(state);
    if (ludo) sound.playForLudoAction(type);
    else sound.playForAction(type);
    executor.execute(() -> {
      try {
        JSONObject response = api.object("POST", "/api/multiplayer/" + tableId + "/action", body);
        JSONObject next = response.optJSONObject("state");
        JSONObject result = response.optJSONObject("result");
        final int newVersion = response.optInt("version", version);
        final String announcement = result == null ? "" : result.optString("announcement", "");
        runOnUiThread(() -> {
          if (next != null) { state = next; board.setState(state); }
          version = newVersion;
          String text = announcement.isEmpty() && next != null ? next.optString("lastAnnouncement", "") : announcement;
          if (ludo && "roll".equals(type)) {
            int rolled = ludoRolled(result, next);
            if (rolled > 0) text = "رميت نرد " + rolled;
          }
          if (!text.isEmpty()) {
            chatLog.append(text + "\n");
            // Ludo replies are spoken for every player, not just CityShadows bots.
            if (ludo) sound.speak(text);
            else sound.announce(text);
            toast(text);
          }
          refreshActions();
          fetchState();
        });
      } catch (Exception e) {
        final String message = e.getMessage() == null ? "حركة غير مقبولة" : e.getMessage();
        runOnUiThread(() -> {
          sound.play(SoundManager.ERROR);
          if (ludo) sound.speak(message);
          else sound.announce(message);
          toast(message);
          fetchState();
        });
      }
    });
  }

  /** Die value for a local Ludo roll, from the action result or public state. */
  private static int ludoRolled(JSONObject result, JSONObject state) {
    int rolled = result == null ? -1 : result.optInt("rolled", -1);
    if (rolled < 1 && state != null) {
      rolled = state.optInt("dice", -1);
      JSONObject lastRoll = state.optJSONObject("lastRoll");
      if (lastRoll != null) rolled = lastRoll.optInt("value", lastRoll.optInt("roll", -1));
    }
    return rolled;
  }

  private void showStartDialog() {
    if (!owner) { sound.play(SoundManager.ERROR); toast("مالك الطاولة فقط يبدأ اللعبة"); return; }
    if (!beforeStart()) { sound.play(SoundManager.ERROR); toast("بدأت اللعبة بالفعل"); return; }
    if (players.length() < 2 && !"millionaire".equals(gameKey)) {
      sound.play(SoundManager.ERROR);
      toast("يلزم لاعب حقيقي واحد على الأقل وريبوت أو لاعب ثانٍ لبدء اللعبة؛ أضف ريبوتاً أو ادعُ لاعباً آخر.");
      return;
    }
    ScrollView scroll = new ScrollView(this);
    LinearLayout form = new LinearLayout(this);
    form.setOrientation(LinearLayout.VERTICAL);
    form.setPadding(40, 20, 40, 8);
    scroll.addView(form, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

    EditText farkleTarget = null;
    EditText farkleFirst = null;
    EditText farkleLater = null;
    EditText milleTarget = null;
    CheckBox milleExtras = null;
    CheckBox milleSkip = null;
    CheckBox milleReverse = null;
    CheckBox milleReshuffle = null;
    CheckBox milleStationary = null;
    CheckBox ludoFree = null;
    CheckBox ludoSafe = null;
    CheckBox ludoFast = null;
    CheckBox forcedCapture = null;
    CheckBox ludoTeams = null;

    if ("farkle".equals(gameKey)) {
      farkleTarget = optionNumber("معدل الفوز (النقاط)", "1000");
      farkleFirst = optionNumber("أقل نقطة للتخزين الأول", "50");
      farkleLater = optionNumber("أقل نقطة للتخزين بعد المرة الأولى", "30");
      form.addView(farkleTarget); form.addView(farkleFirst); form.addView(farkleLater);
    } else if ("mille".equals(gameKey)) {
      milleTarget = optionNumber("الهدف للفوز", "5000");
      form.addView(milleTarget);
      milleExtras = optionCheck("بطاقات إضافية (تيربو/عكسي)", true);
      milleSkip = optionCheck("بطاقة تخطي الدور", false);
      milleReverse = optionCheck("بطاقة الاتجاه المعاكس", false);
      milleReshuffle = optionCheck("إعادة خلط الكومة عند نفاد السحب", true);
      milleStationary = optionCheck("السماح بمهاجمة السيارة الواقفة وتراكم الأعطال", false);
      form.addView(milleExtras); form.addView(milleSkip); form.addView(milleReverse);
      form.addView(milleReshuffle); form.addView(milleStationary);
    } else if ("ludo".equals(gameKey)) {
      ludoFree = optionCheck("نمط حر — كل لون يأكل الآخرين ومربعات الأمان مفعّلة", false);
      ludoSafe = optionCheck("تفعيل المربعات الآمنة", true);
      ludoFast = optionCheck("لودو سريع — الفوز بإيصال قطعتين", false);
      forcedCapture = optionCheck("القتل الإجباري — يجب أسر قطعة قبل دخول منطقة الأمان", false);
      form.addView(ludoFree); form.addView(ludoSafe); form.addView(ludoFast); form.addView(forcedCapture);
      if (players.length() == 4) {
        ludoTeams = optionCheck("فرق (الأحمر والأصفر ضد الأزرق والأخضر) — الفوز بإيصال قطع الفريق", false);
        form.addView(ludoTeams);
      }
    } else {
      TextView note = new TextView(this);
      note.setText("هذه اللعبة تبدأ بالإعدادات الافتراضية التي يفرضها الخادم الموثوق.");
      form.addView(note);
    }
    final EditText targetF = farkleTarget;
    final EditText firstF = farkleFirst;
    final EditText laterF = farkleLater;
    final EditText milleT = milleTarget;
    final CheckBox milleX = milleExtras;
    final CheckBox milleS = milleSkip;
    final CheckBox milleR = milleReverse;
    final CheckBox milleSh = milleReshuffle;
    final CheckBox milleSt = milleStationary;
    final CheckBox ludoF = ludoFree;
    final CheckBox ludoSafeBox = ludoSafe;
    final CheckBox ludoFastBox = ludoFast;
    final CheckBox forced = forcedCapture;
    final CheckBox teamsBox = ludoTeams;

    new AlertDialog.Builder(this)
      .setTitle("إعدادات لعبة " + Games.label(gameKey))
      .setView(scroll)
      .setPositiveButton("احفظ وابدأ اللعب", (dialog, which) -> {
        JSONObject options = new JSONObject();
        try {
          if (targetF != null) {
            options.put("farkleTarget", optionInt(targetF, 1000));
            options.put("farkleFirst", optionInt(firstF, 50));
            options.put("farkleLater", optionInt(laterF, 30));
          }
          if (milleT != null) {
            options.put("milleTarget", optionInt(milleT, 5000));
            options.put("milleExtras", milleX.isChecked());
            options.put("milleSkip", milleS.isChecked());
            options.put("milleReverse", milleR.isChecked());
            options.put("reshuffle", milleSh.isChecked());
            options.put("milleStationary", milleSt.isChecked());
          }
          if (ludoF != null) {
            options.put("ludoMode", ludoF.isChecked() ? "free" : "normal");
            options.put("ludoSafe", ludoSafeBox.isChecked());
            options.put("ludoFast", ludoFastBox.isChecked());
            options.put("forcedCapture", forced.isChecked());
            if (teamsBox != null) options.put("ludoTeams", teamsBox.isChecked());
          }
        } catch (Exception ignored) {}
        startGame(options);
      })
      .setNeutralButton("ابدأ بالافتراضي", (dialog, which) -> startGame(new JSONObject()))
      .setNegativeButton("إلغاء", null)
      .show();
  }

  private EditText optionNumber(String hint, String value) {
    EditText field = new EditText(this);
    field.setInputType(InputType.TYPE_CLASS_NUMBER);
    field.setHint(hint);
    field.setText(value);
    return field;
  }

  private CheckBox optionCheck(String label, boolean checked) {
    CheckBox box = new CheckBox(this);
    box.setText(label);
    box.setChecked(checked);
    return box;
  }

  private static int optionInt(EditText field, int fallback) {
    try { return Integer.parseInt(field.getText().toString().trim()); }
    catch (Exception ignored) { return fallback; }
  }

  private void startGame(JSONObject options) {
    executor.execute(() -> {
      try {
        JSONObject body = new JSONObject();
        body.put("options", options == null ? new JSONObject() : options);
        JSONObject response = api.object("POST", "/api/multiplayer/" + tableId + "/start", body);
        JSONObject next = response.optJSONObject("state");
        final int newVersion = response.optInt("version", version);
        runOnUiThread(() -> {
          if (next != null) { state = next; board.setState(state); }
          version = newVersion;
          sound.playStart();
          if (LudoRules.isLudo(state)) sound.play(SoundManager.LUDO_TURN);
          sound.announce("بدأت اللعبة");
          refreshActions();
          fetchState();
          fetchMeta();
        });
      } catch (Exception e) {
        final String message = e.getMessage() == null ? "تعذر بدء اللعبة" : e.getMessage();
        runOnUiThread(() -> { sound.play(SoundManager.ERROR); sound.announce(message); toast(message); });
      }
    });
  }

  private void addBot() {
    if (!owner) { sound.play(SoundManager.ERROR); toast("مالك الطاولة فقط يضيف الروبوتات"); return; }
    if (!beforeStart()) { sound.play(SoundManager.ERROR); toast("لا يمكن إضافة روبوت بعد بدء اللعبة"); return; }
    if (!Games.isBotGame(gameKey)) { sound.play(SoundManager.ERROR); toast("هذه اللعبة لا تدعم الروبوتات"); return; }
    if (players.length() >= maxPlayers) { sound.play(SoundManager.ERROR); toast("الطاولة ممتلئة"); return; }
    executor.execute(() -> {
      try {
        JSONObject body = new JSONObject();
        body.put("count", 1);
        JSONObject response = api.object("POST", "/api/tables/" + tableId + "/bots", body);
        JSONArray bots = response.optJSONArray("bots");
        JSONObject first = bots == null || bots.length() == 0 ? null : bots.optJSONObject(0);
        final String name = first == null ? "روبوت" : first.optString("display_name", "روبوت");
        final int seat = first == null ? -1 : first.optInt("seat", -1);
        runOnUiThread(() -> {
          sound.play(SoundManager.BOT_ADD);
          toast("تمت إضافة " + name + (seat >= 0 ? " في المقعد " + seat : "") + "؛ سيلعب عبر المحرك الخادمي");
          fetchMeta();
          fetchState();
        });
      } catch (Exception e) {
        final String message = e.getMessage() == null ? "تعذر إضافة البوت" : e.getMessage();
        runOnUiThread(() -> { sound.play(SoundManager.ERROR); sound.announce(message); toast(message); });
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
          if (cityVoiceAllowed() && prefs.botVoice()) sound.speak(answer);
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
