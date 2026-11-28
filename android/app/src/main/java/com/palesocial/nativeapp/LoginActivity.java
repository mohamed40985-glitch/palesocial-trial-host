package com.palesocial.nativeapp;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Native login and registration against the hosted Palesocial API. */
public class LoginActivity extends Activity {
  private final ExecutorService executor = Executors.newSingleThreadExecutor();
  private Prefs prefs;
  private EditText serverField;
  private EditText identifierField;
  private EditText passwordField;
  private EditText usernameField;
  private Button actionButton;
  private boolean registerMode;

  @Override protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    prefs = new Prefs(this);

    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setGravity(Gravity.CENTER_HORIZONTAL);
    root.setPadding(48, 80, 48, 40);
    int gap = 22;

    TextView title = new TextView(this);
    title.setText("Palesocial");
    title.setTextSize(34f);
    title.setGravity(Gravity.CENTER);
    title.setTextColor(0xFF14532D);
    root.addView(title, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

    TextView subtitle = new TextView(this);
    subtitle.setText("تطبيق أندرويد أصلي — الخادم على الرابط");
    subtitle.setGravity(Gravity.CENTER);
    subtitle.setPadding(0, 8, 0, gap);
    root.addView(subtitle);

    serverField = field("عنوان الخادم", prefs.server(), InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
    root.addView(serverField);

    identifierField = field("البريد أو اسم المستخدم", "", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
    root.addView(identifierField);

    usernameField = field("اسم المستخدم (للتسجيل فقط)", "", InputType.TYPE_CLASS_TEXT);
    usernameField.setVisibility(android.view.View.GONE);
    root.addView(usernameField);

    passwordField = field("كلمة المرور", "", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
    root.addView(passwordField);

    actionButton = new Button(this);
    actionButton.setText("دخول");
    root.addView(actionButton, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

    Button toggle = new Button(this);
    toggle.setText("إنشاء حساب جديد");
    root.addView(toggle, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

    TextView hint = new TextView(this);
    hint.setText("الخادم الافتراضي: EthioDeploy. لا يتم تعديل Railway.");
    hint.setTextSize(13f);
    hint.setPadding(0, 26, 0, 0);
    root.addView(hint);

    setContentView(root);

    actionButton.setOnClickListener(v -> submit());
    toggle.setOnClickListener(v -> {
      registerMode = !registerMode;
      usernameField.setVisibility(registerMode ? android.view.View.VISIBLE : android.view.View.GONE);
      actionButton.setText(registerMode ? "إنشاء حساب وتسجيل الدخول" : "دخول");
      toggle.setText(registerMode ? "لدي حساب بالفعل" : "إنشاء حساب جديد");
    });

    if (prefs.loggedIn()) {
      startActivity(new Intent(this, HomeActivity.class));
      finish();
    }
  }

  private EditText field(String hint, String value, int inputType) {
    EditText edit = new EditText(this);
    edit.setHint(hint);
    edit.setText(value);
    edit.setInputType(inputType);
    edit.setSingleLine(true);
    edit.setPadding(16, 20, 16, 20);
    LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    params.bottomMargin = 12;
    edit.setLayoutParams(params);
    return edit;
  }

  private void submit() {
    String server = serverField.getText().toString().trim();
    String identifier = identifierField.getText().toString().trim();
    String password = passwordField.getText().toString();
    String username = usernameField.getText().toString().trim();
    if (server.isEmpty() || identifier.isEmpty() || password.isEmpty() || (registerMode && username.isEmpty())) {
      Toast.makeText(this, "أكمل جميع الحقول المطلوبة", Toast.LENGTH_SHORT).show();
      return;
    }
    prefs.server(server);
    actionButton.setEnabled(false);
    actionButton.setText("جارٍ الاتصال…");
    String path = registerMode ? "/api/auth/register" : "/api/auth/login";
    JSONObject body = new JSONObject();
    try {
      if (registerMode) {
        body.put("email", identifier.contains("@") ? identifier : identifier + "@palesocial.local");
        body.put("username", username);
      } else {
        if (identifier.contains("@")) body.put("email", identifier);
        else body.put("identifier", identifier);
      }
      body.put("password", password);
    } catch (Exception ignored) {}
    Api api = new Api(server, "");
    executor.execute(() -> {
      try {
        JSONObject response = api.object("POST", path, body);
        String token = response.optString("token", "");
        if (token.isEmpty()) throw new Api.ApiException(0, "لم يستلم التطبيق رمز دخول من الخادم");
        JSONObject user = response.optJSONObject("user");
        prefs.token(token);
        prefs.username(user == null ? identifier : user.optString("username", identifier));
        runOnUiThread(() -> {
          Toast.makeText(this, registerMode ? "تم إنشاء الحساب" : "تم الدخول", Toast.LENGTH_SHORT).show();
          startActivity(new Intent(this, HomeActivity.class));
          finish();
        });
      } catch (Exception e) {
        String message = e.getMessage() == null ? "فشل الدخول" : e.getMessage();
        runOnUiThread(() -> {
          actionButton.setEnabled(true);
          actionButton.setText(registerMode ? "إنشاء حساب وتسجيل الدخول" : "دخول");
          Toast.makeText(this, message, Toast.LENGTH_LONG).show();
        });
      }
    });
  }

  @Override protected void onDestroy() {
    super.onDestroy();
    executor.shutdownNow();
  }
}
