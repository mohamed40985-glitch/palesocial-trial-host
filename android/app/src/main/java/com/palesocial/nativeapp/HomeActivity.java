package com.palesocial.nativeapp;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Main native screen: create a table, browse joinable tables, manage settings. */
public class HomeActivity extends Activity {
  private final ExecutorService executor = Executors.newSingleThreadExecutor();
  private Prefs prefs;
  private Api api;
  private LinearLayout gamesPane;
  private LinearLayout joinPane;
  private LinearLayout profilePane;
  private TextView joinSummary;
  private LinearLayout tableList;
  private Button gamesTab;
  private Button joinTab;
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
    profileTab = tab("الحساب");
    tabs.addView(gamesTab, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));
    tabs.addView(joinTab, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));
    tabs.addView(profileTab, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f));
    root.addView(tabs, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 110));

    ScrollView scroll = new ScrollView(this);
    LinearLayout panes = new LinearLayout(this);
    panes.setOrientation(LinearLayout.VERTICAL);
    panes.setPadding(28, 24, 28, 40);

    gamesPane = new LinearLayout(this);
    gamesPane.setOrientation(LinearLayout.VERTICAL);
    panes.addView(gamesPane);

    joinPane = new LinearLayout(this);
    joinPane.setOrientation(LinearLayout.VERTICAL);
    joinPane.setVisibility(View.GONE);
    panes.addView(joinPane);

    profilePane = new LinearLayout(this);
    profilePane.setOrientation(LinearLayout.VERTICAL);
    profilePane.setVisibility(View.GONE);
    panes.addView(profilePane);

    scroll.addView(panes, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
    root.addView(scroll, new LinearLayout.LayoutParams(0, 0, 1f));
    setContentView(root);

    gamesTab.setOnClickListener(v -> showPane(0));
    joinTab.setOnClickListener(v -> { showPane(1); loadJoinDirectory(); });
    profileTab.setOnClickListener(v -> { showPane(2); renderProfile(); });

    buildGamesPane();
    buildJoinPane();
    loadJoinDirectory();
  }

  private Button tab(String label) {
    Button button = new Button(this);
    button.setText(label);
    return button;
  }

  private void showPane(int index) {
    gamesPane.setVisibility(index == 0 ? View.VISIBLE : View.GONE);
    joinPane.setVisibility(index == 1 ? View.VISIBLE : View.GONE);
    profilePane.setVisibility(index == 2 ? View.VISIBLE : View.GONE);
    if (index == 1) loadJoinDirectory();
    if (index == 2) renderProfile();
  }

  private void buildGamesPane() {
    gamesPane.removeAllViews();
    TextView title = heading("اختر لعبة لإنشاء طاولة جديدة");
    gamesPane.addView(title);
    for (String key : Games.KEYS) {
      Button button = new Button(this);
      button.setText(Games.label(key));
      button.setAllCaps(false);
      button.setOnClickListener(v -> createTableDialog(key));
      gamesPane.addView(button, fullWidth());
    }
    TextView note = small("كل الحركات تُرسل إلى الخادم الموثوق؛ البوت يلعب بحركات حقيقية ويُنطق صوته عبر TTS الأصلي.");
    gamesPane.addView(note);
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

  private void renderProfile() {
    profilePane.removeAllViews();
    profilePane.addView(heading("حسابك: " + prefs.username()));
    profilePane.addView(small("الخادم: " + prefs.server()));

    CheckBox sound = new CheckBox(this);
    sound.setText("أصوات اللعبة");
    sound.setChecked(prefs.sound());
    sound.setOnCheckedChangeListener((button, checked) -> prefs.sound(checked));
    profilePane.addView(sound);

    CheckBox voice = new CheckBox(this);
    voice.setText("نطق كلام البوت صوتياً");
    voice.setChecked(prefs.botVoice());
    voice.setOnCheckedChangeListener((button, checked) -> prefs.botVoice(checked));
    profilePane.addView(voice);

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
    LinearLayout form = new LinearLayout(this);
    form.setOrientation(LinearLayout.VERTICAL);
    form.setPadding(40, 24, 40, 12);
    EditText maxPlayers = new EditText(this);
    maxPlayers.setInputType(InputType.TYPE_CLASS_NUMBER);
    maxPlayers.setText(String.valueOf(Games.defaultMaxPlayers(gameKey)));
    maxPlayers.setHint("عدد اللاعبين الأقصى");
    form.addView(maxPlayers);
    EditText cardVariant = null;
    if ("cards".equals(gameKey)) {
      cardVariant = new EditText(this);
      cardVariant.setHint("نوع الشدة: كونكان / بسرة / طرنيب / تركس / هاند / بيناكل");
      cardVariant.setText("كونكان");
      form.addView(cardVariant);
    }
    final EditText variantInput = cardVariant;
    CheckBox withBot = new CheckBox(this);
    withBot.setText("أضف بوتاً يلعب معي ويحكي");
    withBot.setChecked(Games.isBotGame(gameKey));
    withBot.setEnabled(Games.isBotGame(gameKey));
    form.addView(withBot);
    new AlertDialog.Builder(this)
      .setTitle("إنشاء طاولة " + Games.label(gameKey))
      .setView(form)
      .setPositiveButton("إنشاء", (dialog, which) -> {
        int players = Games.defaultMaxPlayers(gameKey);
        try { players = Integer.parseInt(maxPlayers.getText().toString().trim()); } catch (Exception ignored) {}
        players = Math.max(Games.minPlayers(gameKey), Math.min(Games.maxPlayers(gameKey), players));
        JSONObject settings = new JSONObject();
        if (variantInput != null) {
          String variant = variantInput.getText().toString().trim().toLowerCase();
          String key = variant.isEmpty() ? "concan" : arabicVariantToKey(variant);
          if ("tarneeb".equals(key) || "trix".equals(key) || "hand".equals(key) || "pinochle".equals(key)) players = 4;
          try { settings.put("cardVariant", key); } catch (Exception ignored) {}
        }
        createTable(gameKey, players, withBot.isChecked(), settings);
      })
      .setNegativeButton("إلغاء", null)
      .show();
  }

  private static String arabicVariantToKey(String value) {
    if (value == null) return "concan";
    if (value.contains("كونكان") || value.equals("concan")) return "concan";
    if (value.contains("بسرة") || value.equals("basra")) return "basra";
    if (value.contains("طرنيب") || value.equals("tarneeb")) return "tarneeb";
    if (value.contains("تركس") || value.equals("trix")) return "trix";
    if (value.contains("هاند") || value.equals("hand")) return "hand";
    if (value.contains("بيناكل") || value.equals("pinochle")) return "pinochle";
    return value;
  }

  private void createTable(String gameKey, int players, boolean withBot, JSONObject settings) {
    JSONObject body = new JSONObject();
    try {
      body.put("gameKey", gameKey);
      body.put("name", "طاولة " + Games.label(gameKey));
      body.put("visibility", "public");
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
      try {
        counts = api.object("GET", "/api/tables/joinable-counts", null);
      } catch (Exception ignored) {}
      try {
        tables = api.array("GET", "/api/tables", null);
      } catch (Exception e) {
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
      boolean canJoin = table.optBoolean("canJoinNow", false);
      if (!canJoin) continue;
      joinable++;
      String key = table.optString("game_key", "");
      String line = Games.label(key) + " — " + table.optString("owner", "مجهول")
        + " | لاعبون: " + table.optInt("player_count", 0) + "/" + table.optInt("max_players", 0)
        + " | بوتات: " + table.optInt("bot_count", 0);
      TextView label = new TextView(this);
      label.setText(line);
      label.setTextSize(16f);
      label.setPadding(0, 18, 0, 4);
      tableList.addView(label);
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
