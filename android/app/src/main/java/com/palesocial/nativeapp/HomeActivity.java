package com.palesocial.nativeapp;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Main native screen: games, joinable tables, full settings, and account. */
public class HomeActivity extends Activity {
  private final ExecutorService executor = Executors.newSingleThreadExecutor();
  private Prefs prefs;
  private Api api;
  private LinearLayout gamesPane;
  private LinearLayout joinPane;
  private LinearLayout settingsPane;
  private LinearLayout profilePane;
  private TextView joinSummary;
  private LinearLayout tableList;
  private Button gamesTab;
  private Button joinTab;
  private Button settingsTab;
  private Button profileTab;

  @Override protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    prefs = new Prefs(this);
    if (!prefs.loggedIn()) {
      startActivity(new Intent(this, LoginActivity.class));
      finish();
      return;
    }
    api = new Api(prefs.server(), prefs.token());

    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setBackgroundColor(0xFFF4F7F5);

    LinearLayout tabs = new LinearLayout(this);
    tabs.setOrientation(LinearLayout.HORIZONTAL);
    gamesTab = tab("الألعاب");
    joinTab = tab("الانضمام");
    settingsTab = tab("الإعدادات");
    profileTab = tab("الحساب");
    tabs.addView(gamesTab, tabParams());
    tabs.addView(joinTab, tabParams());
    tabs.addView(settingsTab, tabParams());
    tabs.addView(profileTab, tabParams());
    root.addView(tabs, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 110));

    ScrollView scroll = new ScrollView(this);
    LinearLayout panes = new LinearLayout(this);
    panes.setOrientation(LinearLayout.VERTICAL);
    panes.setPadding(28, 24, 28, 40);

    gamesPane = new LinearLayout(this);
    gamesPane.setOrientation(LinearLayout.VERTICAL);
    panes.addView(gamesPane);

    joinPane = pane();
    panes.addView(joinPane);
    settingsPane = pane();
    panes.addView(settingsPane);
    profilePane = pane();
    profilePane.setVisibility(View.GONE);
    panes.addView(profilePane);

    scroll.addView(panes, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
    root.addView(scroll, new LinearLayout.LayoutParams(0, 0, 1f));
    setContentView(root);

    gamesTab.setOnClickListener(v -> showPane(0));
    joinTab.setOnClickListener(v -> showPane(1));
    settingsTab.setOnClickListener(v -> showPane(2));
    profileTab.setOnClickListener(v -> showPane(3));

    buildGamesPane();
    buildJoinPane();
    buildSettingsPane();
    renderProfile();
    loadJoinDirectory();
  }

  private LinearLayout.LayoutParams tabParams() {
    return new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f);
  }

  private Button tab(String label) {
    Button button = new Button(this);
    button.setText(label);
    button.setAllCaps(false);
    button.setTextSize(13f);
    return button;
  }

  private LinearLayout pane() {
    LinearLayout layout = new LinearLayout(this);
    layout.setOrientation(LinearLayout.VERTICAL);
    layout.setVisibility(View.GONE);
    return layout;
  }

  private void showPane(int index) {
    gamesPane.setVisibility(index == 0 ? View.VISIBLE : View.GONE);
    joinPane.setVisibility(index == 1 ? View.VISIBLE : View.GONE);
    settingsPane.setVisibility(index == 2 ? View.VISIBLE : View.GONE);
    profilePane.setVisibility(index == 3 ? View.VISIBLE : View.GONE);
    if (index == 1) loadJoinDirectory();
    if (index == 2) buildSettingsPane();
    if (index == 3) renderProfile();
  }

  private void buildGamesPane() {
    gamesPane.removeAllViews();
    gamesPane.addView(heading("اختر لعبة لإنشاء طاولة جديدة"));
    for (String key : Games.KEYS) {
      Button button = new Button(this);
      button.setText(Games.label(key));
      button.setAllCaps(false);
      final String gameKey = key;
      button.setOnClickListener(v -> createTableDialog(gameKey));
      gamesPane.addView(button, fullWidth());
    }
    gamesPane.addView(small("كل الحركات تُرسل إلى الخادم الموثوق؛ البوت يلعب بحركات حقيقية ويتحدث نصاً في هذه الألعاب. التعليق الصوتي مخصص لظلال المدينة فقط."));
  }

  private void buildJoinPane() {
    joinPane.removeAllViews();
    joinSummary = heading("جارٍ تحميل الطاولات…");
    joinPane.addView(joinSummary);
    Button refresh = new Button(this);
    refresh.setText("تحديث القائمة");
    refresh.setOnClickListener(v -> loadJoinDirectory());
    joinPane.addView(refresh, fullWidth());
    tableList = new LinearLayout(this);
    tableList.setOrientation(LinearLayout.VERTICAL);
    joinPane.addView(tableList);
  }

  private void buildSettingsPane() {
    settingsPane.removeAllViews();
    settingsPane.addView(heading("الإعدادات والوصول"));
    settingsPane.addView(small("كل الأصوات أدناه مضمّنة داخل التطبيق ومرخّصة للاستخدام التجاري حسب سجل التراخيص."));

    settingsPane.addView(checkbox("أصوات اللعبة", prefs.sound(), checked -> {
      prefs.sound(checked);
      if (checked) previewSounds();
    }));
    settingsPane.addView(checkbox("نطق كلام البوت (ظلال المدينة فقط)", prefs.botVoice(), prefs::botVoice));
    settingsPane.addView(checkbox("مقاطعة النطق عند كلام جديد", prefs.interruptSpeech(), prefs::interruptSpeech));
    settingsPane.addView(checkbox("وصف صوتي لكل دور وحركة (للمكفوفين)", prefs.narration(), prefs::narration));
    settingsPane.addView(checkbox("تباين عالٍ للوحة", prefs.highContrast(), prefs::highContrast));
    settingsPane.addView(checkbox("إظهار تلميحات الأيماءات على اللوحة", prefs.showHints(), prefs::showHints));

    settingsPane.addView(small("إعدادات الإيماءات (مثل TableX):"));
    settingsPane.addView(checkbox("الإيماءات", prefs.gestureMaster(), prefs::gestureMaster));
    settingsPane.addView(checkbox("إيماءات إصبع واحد للمبصرين", prefs.gestureSingle(), prefs::gestureSingle));
    settingsPane.addView(checkbox("إيماءات إصبعين لقارئات الشاشة", prefs.gestureDouble(), prefs::gestureDouble));
    settingsPane.addView(checkbox("وضع قارئ الشاشة", prefs.gestureReader(), prefs::gestureReader));
    settingsPane.addView(small("إذا كان TalkBack يعمل، فعّل «وضع قارئ الشاشة». عندها تتوقف إيماءات الإصبع الواحد تلقائيًا وتبقى إيماءات الإصبعين فقط إذا كانت مفعّلة."));

    settingsPane.addView(small("سرعة النطق:"));
    LinearLayout rates = new LinearLayout(this);
    rates.setOrientation(LinearLayout.HORIZONTAL);
    rates.addView(smallButton("بطيء", () -> { prefs.speechRate(0.75f); toast("سرعة النطق: بطيئة"); }));
    rates.addView(smallButton("عادي", () -> { prefs.speechRate(1f); toast("سرعة النطق: عادية"); }));
    rates.addView(smallButton("سريع", () -> { prefs.speechRate(1.35f); toast("سرعة النطق: سريعة"); }));
    settingsPane.addView(rates);

    settingsPane.addView(small("اتجاه اللوحة:"));
    LinearLayout rotations = new LinearLayout(this);
    rotations.setOrientation(LinearLayout.HORIZONTAL);
    for (final int degrees : new int[]{0, 90, 180, 270}) {
      rotations.addView(smallButton(degrees + "°", () -> {
        prefs.boardRotation(degrees);
        toast("اتجاه اللوحة: " + degrees + "°");
      }));
    }
    settingsPane.addView(rotations);

    EditText server = new EditText(this);
    server.setHint("رابط السيرفر");
    server.setText(prefs.server());
    server.setSingleLine(true);
    settingsPane.addView(server);
    settingsPane.addView(smallButton("تطبيق رابط السيرفر", () -> {
      prefs.server(server.getText().toString());
      api = new Api(prefs.server(), prefs.token());
      toast("تم تطبيق الرابط");
    }));

    settingsPane.addView(smallButton("اختبر أصوات اللعبة والنطق", this::previewSounds));
    settingsPane.addView(smallButton("دليل اللعب لكل الألعاب", this::showGameGuides));
    settingsPane.addView(smallButton("إعادة ضبط الإعدادات", () -> {
      prefs.resetSettings();
      buildSettingsPane();
      toast("تمت إعادة الإعدادات للوضع الافتراضي");
    }));
    settingsPane.addView(small("الأيماءات: لمس للاختيار، سحب للعب، إصبعان للتكبير والتدوير، تحريك بإصبع لتحريك اللوحة، نقرتان لإعادة الضبط."));
  }

  private void previewSounds() {
    SoundManager test = new SoundManager(this, true, true, prefs.speechRate());
    test.setInterruptSpeech(prefs.interruptSpeech());
    test.play(SoundManager.ROLL);
    test.play(SoundManager.CARD);
    test.play(SoundManager.TURN);
    test.play(SoundManager.WIN);
    test.speak("الأصوات والنطق يعملان بشكل صحيح");
    test.shutdownAfter(5000);
  }

  private void showGameGuides() {
    new AlertDialog.Builder(this)
      .setTitle("دليل اللعب")
      .setItems(Games.KEYS, (dialog, which) -> {
        String text = Games.instructions(Games.KEYS[which]);
        new AlertDialog.Builder(this)
          .setTitle(Games.label(Games.KEYS[which]))
          .setMessage(text)
          .setPositiveButton("نطق الشرح", (d, w) -> {
            SoundManager guide = new SoundManager(this, true, true, prefs.speechRate());
            guide.setInterruptSpeech(prefs.interruptSpeech());
            guide.speak(text);
            guide.shutdownAfter(20000);
          })
          .setNegativeButton("إغلاق", null)
          .show();
      })
      .setNegativeButton("إغلاق", null)
      .show();
  }

  private void renderProfile() {
    profilePane.removeAllViews();
    profilePane.addView(heading("حسابك: " + prefs.username()));
    profilePane.addView(small("الخادم: " + prefs.server()));
    Button logout = new Button(this);
    logout.setText("تسجيل الخروج");
    logout.setOnClickListener(v -> {
      prefs.clearSession();
      startActivity(new Intent(this, LoginActivity.class));
      finish();
    });
    profilePane.addView(logout, fullWidth());
  }

  private void createTableDialog(String gameKey) {
    ScrollView scroll = new ScrollView(this);
    LinearLayout form = new LinearLayout(this);
    form.setOrientation(LinearLayout.VERTICAL);
    form.setPadding(40, 24, 40, 12);
    scroll.addView(form, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

    EditText maxPlayers = numberField("عدد اللاعبين الأقصى", String.valueOf(Games.defaultMaxPlayers(gameKey)));
    form.addView(maxPlayers);
    Spinner visibility = spinner(new String[]{"عام (قابل للانضمام)", "خاص"});
    form.addView(label("نوع الطاولة"));
    form.addView(visibility);

    CheckBox withBot = new CheckBox(this);
    withBot.setText("أضف بوتاً يلعب معي ويحكي");
    withBot.setChecked(Games.isBotGame(gameKey));
    withBot.setEnabled(Games.isBotGame(gameKey));
    form.addView(withBot);
    if (!Games.isBotGame(gameKey)) {
      form.addView(small("هذه اللعبة تحتاج لاعبين بشريين على الخادم؛ يمكنك دعوة صديق من قائمة الانضمام."));
    }

    CheckBox advanced = new CheckBox(this);
    advanced.setText("خيارات إضافية (تغيير قواعد اللعبة مثل TableX)");
    form.addView(advanced);
    LinearLayout extra = new LinearLayout(this);
    extra.setOrientation(LinearLayout.VERTICAL);
    extra.setVisibility(View.GONE);
    form.addView(extra);
    advanced.setOnCheckedChangeListener((button, checked) -> extra.setVisibility(checked ? View.VISIBLE : View.GONE));

    Spinner variant = null;
    if ("cards".equals(gameKey)) {
      extra.addView(label("نوع الشدة"));
      variant = spinner(new String[]{"كونكان", "بسرة", "طرنيب", "تركس", "هاند", "بيناكل"});
      extra.addView(variant);
    }
    EditText target = null;
    EditText first = null;
    EditText later = null;
    if ("farkle".equals(gameKey)) {
      target = numberField("الهدف للفوز (افتراضي 1000)", "1000");
      first = numberField("أقل نقطة للتجميع في الدور الأول (50)", "50");
      later = numberField("أقل نقطة للتجميع بعد ذلك (30)", "30");
      extra.addView(target); extra.addView(first); extra.addView(later);
    }
    CheckBox milleExtras = null;
    CheckBox milleSkip = null;
    CheckBox milleReverse = null;
    CheckBox milleReshuffle = null;
    CheckBox milleStationary = null;
    if ("mille".equals(gameKey)) {
      target = numberField("الهدف للفوز (افتراضي 5000)", "5000");
      extra.addView(target);
      milleExtras = checkBox("بطاقات إضافية (تيربو/عكسي)", true);
      milleSkip = checkBox("بطاقة تخطي الدور", false);
      milleReverse = checkBox("بطاقة عكس الاتجاه", false);
      milleReshuffle = checkBox("إعادة خلط الكومة عند نفادها", true);
      milleStationary = checkBox("السماح بمهاجمة السيارة الواقفة وتراكم الأعطال", false);
      extra.addView(milleExtras); extra.addView(milleSkip); extra.addView(milleReverse);
      extra.addView(milleReshuffle); extra.addView(milleStationary);
    }
    if ("domino".equals(gameKey) || "scopa".equals(gameKey)) {
      target = numberField("الهدف للفوز", "domino".equals(gameKey) ? "150" : "15");
      extra.addView(target);
    }
    Spinner billiardsMode = null;
    Spinner billiardsOrientation = null;
    EditText felt = null;
    if ("billiards".equals(gameKey)) {
      extra.addView(label("نمط اللعب"));
      billiardsMode = spinner(new String[]{"8ball", "9ball", "10ball", "straight", "blackball"});
      extra.addView(billiardsMode);
      extra.addView(label("اتجاه الطاولة"));
      billiardsOrientation = spinner(new String[]{"landscape", "portrait"});
      extra.addView(billiardsOrientation);
      felt = new EditText(this);
      felt.setHint("لون اللباد (#08734f)");
      felt.setText("#08734f");
      extra.addView(felt);
    }
    if ("monopoly".equals(gameKey)) {
      extra.addView(small("النسخة المعتمدة على الخادم: أمريكية كلاسيكية فقط."));
    }
    final EditText finalTarget = target;
    final EditText finalFirst = first;
    final EditText finalLater = later;
    final Spinner finalVariant = variant;
    final Spinner finalMode = billiardsMode;
    final Spinner finalOrientation = billiardsOrientation;
    final EditText finalFelt = felt;
    final CheckBox extras = milleExtras;
    final CheckBox skip = milleSkip;
    final CheckBox reverse = milleReverse;
    final CheckBox reshuffle = milleReshuffle;
    final CheckBox stationary = milleStationary;

    new AlertDialog.Builder(this)
      .setTitle("إنشاء طاولة " + Games.label(gameKey))
      .setView(scroll)
      .setPositiveButton("إنشاء", (dialog, which) -> {
        int players = intValue(maxPlayers, Games.defaultMaxPlayers(gameKey));
        players = Math.max(Games.minPlayers(gameKey), Math.min(Games.maxPlayers(gameKey), players));
        JSONObject settings = new JSONObject();
        try {
          if (advanced.isChecked()) {
            if (finalVariant != null) {
              String key = variantKey((String) finalVariant.getSelectedItem());
              settings.put("cardVariant", key);
              if ("tarneeb".equals(key) || "trix".equals(key) || "hand".equals(key) || "pinochle".equals(key)) players = 4;
            }
            if (finalTarget != null && !finalTarget.getText().toString().trim().isEmpty()) {
              int value = intValue(finalTarget, 0);
              if ("farkle".equals(gameKey)) settings.put("farkleTarget", value);
              else if ("mille".equals(gameKey)) settings.put("milleTarget", value);
              else if ("domino".equals(gameKey)) settings.put("dominoTarget", value);
              else if ("scopa".equals(gameKey)) settings.put("scopaTarget", value);
            }
            if (finalFirst != null) settings.put("farkleFirst", intValue(finalFirst, 50));
            if (finalLater != null) settings.put("farkleLater", intValue(finalLater, 30));
            if ("mille".equals(gameKey) && extras != null) {
              settings.put("milleExtras", extras.isChecked());
              settings.put("milleSkip", skip.isChecked());
              settings.put("milleReverse", reverse.isChecked());
              settings.put("reshuffle", reshuffle.isChecked());
              settings.put("milleStationary", stationary.isChecked());
            }
            if (finalMode != null) {
              settings.put("billiardsMode", finalMode.getSelectedItem());
              settings.put("billiardsOrientation", finalOrientation.getSelectedItem());
              settings.put("billiardsFelt", finalFelt.getText().toString().trim());
            }
          } else if ("cards".equals(gameKey)) {
            settings.put("cardVariant", "concan");
          }
        } catch (Exception ignored) {}
        createTable(gameKey, players, visibility.getSelectedItemPosition() == 0, withBot.isChecked(), settings);
      })
      .setNegativeButton("إلغاء", null)
      .show();
  }

  private static String variantKey(String label) {
    if (label == null) return "concan";
    if (label.contains("كونكان")) return "concan";
    if (label.contains("بسرة")) return "basra";
    if (label.contains("طرنيب")) return "tarneeb";
    if (label.contains("تركس")) return "trix";
    if (label.contains("هاند")) return "hand";
    if (label.contains("بيناكل")) return "pinochle";
    return "concan";
  }

  private static int intValue(EditText field, int fallback) {
    try { return Integer.parseInt(field.getText().toString().trim()); }
    catch (Exception ignored) { return fallback; }
  }

  private EditText numberField(String hint, String value) {
    EditText field = new EditText(this);
    field.setInputType(InputType.TYPE_CLASS_NUMBER);
    field.setHint(hint);
    field.setText(value);
    return field;
  }

  private TextView label(String text) {
    TextView view = new TextView(this);
    view.setText(text);
    view.setTextColor(0xFF14532D);
    view.setPadding(0, 12, 0, 2);
    return view;
  }

  private Spinner spinner(String[] values) {
    Spinner spinner = new Spinner(this);
    ArrayAdapter<String> adapter = new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, values);
    spinner.setAdapter(adapter);
    return spinner;
  }

  private CheckBox checkBox(String text, boolean checked) {
    CheckBox box = new CheckBox(this);
    box.setText(text);
    box.setChecked(checked);
    return box;
  }

  private CheckBox checkbox(String text, boolean checked, CheckBoxListener listener) {
    CheckBox box = checkBox(text, checked);
    box.setOnCheckedChangeListener((button, value) -> listener.onChanged(value));
    return box;
  }

  interface CheckBoxListener { void onChanged(boolean value); }

  private Button smallButton(String label, Runnable action) {
    Button button = new Button(this);
    button.setText(label);
    button.setAllCaps(false);
    button.setTextSize(12f);
    button.setOnClickListener(v -> action.run());
    LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
    params.setMargins(2, 4, 2, 4);
    button.setLayoutParams(params);
    return button;
  }

  private void createTable(String gameKey, int players, boolean isPublic, boolean withBot, JSONObject settings) {
    JSONObject body = new JSONObject();
    try {
      body.put("gameKey", gameKey);
      body.put("name", "طاولة " + Games.label(gameKey));
      body.put("visibility", isPublic ? "public" : "private");
      body.put("maxPlayers", players);
      body.put("withBot", withBot && Games.isBotGame(gameKey));
      body.put("settings", settings == null ? new JSONObject() : settings);
    } catch (Exception ignored) {}
    executor.execute(() -> {
      try {
        JSONObject result = api.object("POST", "/api/tables", body);
        JSONObject table = result.optJSONObject("table");
        String id = table == null ? "" : table.optString("id", "");
        if (id.isEmpty()) throw new Api.ApiException(0, "لم يُنشأ الطاولة");
        runOnUiThread(() -> openTable(id, gameKey));
      } catch (Exception e) {
        toast(e.getMessage() == null ? "فشل إنشاء الطاولة" : e.getMessage());
      }
    });
  }

  private void loadJoinDirectory() {
    if (joinSummary == null) return;
    joinSummary.setText("جارٍ تحميل الطاولات المتاحة…");
    executor.execute(() -> {
      JSONObject counts = null;
      JSONArray tables = null;
      try { counts = api.object("GET", "/api/tables/joinable-counts", null); }
      catch (Exception ignored) {}
      try { tables = api.array("GET", "/api/tables", null); }
      catch (Exception e) {
        final String message = e.getMessage();
        runOnUiThread(() -> joinSummary.setText("تعذر تحميل الطاولات: " + message));
        return;
      }
      final JSONObject finalCounts = counts;
      final JSONArray finalTables = tables;
      runOnUiThread(() -> renderJoinDirectory(finalCounts, finalTables));
    });
  }

  private void renderJoinDirectory(JSONObject counts, JSONArray tables) {
    if (joinSummary == null) return;
    StringBuilder summary = new StringBuilder("طاولات يمكنك الانضمام إليها الآن:\n");
    boolean any = false;
    for (String key : Games.KEYS) {
      int count = counts == null ? 0 : counts.optInt(key, 0);
      if (count > 0) {
        summary.append("• ").append(Games.label(key)).append(": ").append(count).append("\n");
        any = true;
      }
    }
    if (!any) summary.append("لا توجد طاولات قابلة للانضمام حالياً. أنشئ طاولة وادعُ بوتاً أو أصدقاء.");
    joinSummary.setText(summary.toString());

    tableList.removeAllViews();
    int joinable = 0;
    for (int i = 0; i < tables.length(); i++) {
      JSONObject table = tables.optJSONObject(i);
      if (table == null) continue;
      if (!table.optBoolean("canJoinNow", false)) continue;
      joinable++;
      String key = table.optString("game_key", "");
      String line = Games.label(key) + " — " + table.optString("owner", "مجهول")
        + " | لاعبون: " + table.optInt("player_count", 0) + "/" + table.optInt("max_players", 0)
        + " | بوتات: " + table.optInt("bot_count", 0);
      TextView info = new TextView(this);
      info.setText(line);
      info.setTextSize(16f);
      info.setPadding(0, 18, 0, 4);
      tableList.addView(info);
      Button join = new Button(this);
      join.setText("انضم الآن");
      final String id = table.optString("id", "");
      join.setOnClickListener(v -> joinTable(id, key));
      tableList.addView(join, fullWidth());
    }
    if (joinable == 0) tableList.addView(small("لا توجد طاولات قابلة للانضمام حالياً."));
  }

  private void joinTable(String tableId, String gameKey) {
    executor.execute(() -> {
      try {
        api.object("POST", "/api/tables/" + tableId + "/join", new JSONObject());
        runOnUiThread(() -> openTable(tableId, gameKey));
      } catch (Exception e) {
        toast(e.getMessage() == null ? "تعذر الانضمام" : e.getMessage());
      }
    });
  }

  private void openTable(String tableId, String gameKey) {
    Intent intent = new Intent(this, GameActivity.class);
    intent.putExtra("tableId", tableId);
    intent.putExtra("gameKey", gameKey);
    startActivity(intent);
  }

  private TextView heading(String text) {
    TextView view = new TextView(this);
    view.setText(text);
    view.setTextSize(20f);
    view.setTextColor(0xFF14532D);
    view.setPadding(0, 0, 0, 18);
    return view;
  }

  private TextView small(String text) {
    TextView view = new TextView(this);
    view.setText(text);
    view.setTextSize(13f);
    view.setPadding(0, 18, 0, 18);
    return view;
  }

  private LinearLayout.LayoutParams fullWidth() {
    LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    params.bottomMargin = 10;
    return params;
  }

  private void toast(String message) {
    runOnUiThread(() -> Toast.makeText(this, message, Toast.LENGTH_LONG).show());
  }

  @Override protected void onDestroy() {
    super.onDestroy();
    executor.shutdownNow();
  }
}
