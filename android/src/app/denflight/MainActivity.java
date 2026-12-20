package app.denflight;
import android.app.Activity;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.net.*;
import java.util.*;
/** Оболочка Tornado Deck: показывает только вложенную страницу, чужие страницы не открывает. Моста из JavaScript нет. */
public class MainActivity extends Activity {
    private static final String WX = "aviationweather.gov";
    private static final String RELEASES = "https://github.com/DenisUgarov/Tornado-Deck/releases/download/", DONE = "app.denflight.INSTALL";
    private WebView web;
    private volatile boolean updating;
    private final BroadcastReceiver installed = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { onInstall(i); } };
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        final long t0 = SystemClock.uptimeMillis();
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " DENFlight/0.3");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if ("denflight".equals(r.getUrl().getScheme()) && r.hasGesture()) open(r.getUrl().getEncodedSchemeSpecificPart());
                return true;
            }
            /** AviationWeather.gov не разрешает запросы со страниц, поэтому погоду берёт сама программа. Выполняется в фоновом потоке. */
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!"https".equals(u.getScheme()) || !"GET".equals(r.getMethod())) return null;
                boolean sim = "bridge.denflight".equals(u.getHost());             // данные симулятора: компьютер на другом конце USB-кабеля
                if (!sim && !WX.equals(u.getHost())) return null;
                Map<String, String> h = new HashMap<>(); h.put("Access-Control-Allow-Origin", "*"); h.put("Cache-Control", "no-store");
                try {
                    HttpURLConnection c = (HttpURLConnection) new URL(sim ? "http://127.0.0.1:8777/state" : u.toString()).openConnection();
                    c.setConnectTimeout(sim ? 1500 : 12000); c.setReadTimeout(15000); c.setRequestProperty("User-Agent", "DENFlight/0.3");
                    int code = c.getResponseCode();
                    if (code >= 300 && code < 400) throw new IOException("redirect");
                    InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
                    if (in == null) in = new ByteArrayInputStream(new byte[0]);
                    String m = c.getResponseMessage();
                    return new WebResourceResponse("application/json", "utf-8", code, m == null || m.isEmpty() ? "OK" : m, h, in);
                } catch (IOException | RuntimeException e) {
                    return new WebResourceResponse("application/json", "utf-8", 503, "Unavailable", h, new ByteArrayInputStream("{}".getBytes()));
                }
            }
            @Override public void onPageFinished(WebView v, String u) { sendApps(); android.util.Log.i("DENFLIGHT", "page ready ms=" + (SystemClock.uptimeMillis() - t0)); }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage m) { android.util.Log.i("DENFLIGHT", m.message()); return true; }
        });
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(installed, new IntentFilter(DONE), Context.RECEIVER_NOT_EXPORTED); else registerReceiver(installed, new IntentFilter(DONE));
        setContentView(web);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) { c.hide(WindowInsets.Type.systemBars()); c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); }
            // клавиатура не должна закрывать поле ввода
            web.setOnApplyWindowInsetsListener((v, i) -> { v.setPadding(0, 0, 0, 0); ((ViewGroup.MarginLayoutParams) v.getLayoutParams()).bottomMargin = i.getInsets(WindowInsets.Type.ime()).bottom; v.requestLayout(); return i; });
        }
        web.loadUrl("file:///android_asset/index.html" + (getIntent().getBooleanExtra("bench", false) ? "?bench=1" : ""));
    }
    /** Сообщение странице. Текст только наш, без данных из сети. */
    private void tell(String s, String v) { runOnUiThread(() -> web.evaluateJavascript("window.dfUpd&&dfUpd('" + s + "','" + v.replaceAll("[^\\p{L}\\p{N} ,.%:-]", "") + "')", null)); }
    /** Обновление: файл только со страницы нашей программы, сверка контрольной суммы и номера, подпись проверяет Android, установку подтверждает человек. */
    private void update(String tag, String sha) {
        if (updating) return;
        if (!getPackageManager().canRequestPackageInstalls()) {
            tell("allow", "");
            try { startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); } catch (ActivityNotFoundException e) { tell("fail", "нет настройки Android для установки приложений"); }
            return;
        }
        updating = true; tell("load", "0");
        new Thread(() -> {
            File f = new File(getCacheDir(), "update.apk");
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(RELEASES + tag + "/Tornado-Deck.apk").openConnection();
                c.setConnectTimeout(15000); c.setReadTimeout(30000); c.setRequestProperty("User-Agent", "TornadoDeck");
                if (c.getResponseCode() != 200) throw new IOException("GitHub ответил " + c.getResponseCode());
                long all = c.getContentLengthLong(), got = 0; int old = 0; java.security.MessageDigest d = java.security.MessageDigest.getInstance("SHA-256"); byte[] b = new byte[65536];
                try (InputStream in = c.getInputStream(); OutputStream o = new FileOutputStream(f)) {
                    for (int n; (n = in.read(b)) > 0; ) { got += n; if (got > 60000000) throw new IOException("файл слишком большой"); d.update(b, 0, n); o.write(b, 0, n); int p = all > 0 ? (int) (got * 100 / all) : 0; if (p >= old + 5) { old = p; tell("load", "" + p); } }
                }
                StringBuilder h = new StringBuilder(); for (byte x : d.digest()) h.append(String.format("%02x", x));
                if (!h.toString().equals(sha)) throw new IOException("файл повреждён при загрузке");
                PackageInfo p = getPackageManager().getPackageArchiveInfo(f.getPath(), 0), me = getPackageManager().getPackageInfo(getPackageName(), 0);
                if (p == null || !getPackageName().equals(p.packageName)) throw new IOException("это другая программа");
                if ((Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode) <= (Build.VERSION.SDK_INT >= 28 ? me.getLongVersionCode() : me.versionCode)) throw new IOException("эта версия не новее твоей");
                PackageInstaller pi = getPackageManager().getPackageInstaller(); PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL); sp.setAppPackageName(getPackageName()); sp.setSize(f.length());
                int id = pi.createSession(sp);
                try (PackageInstaller.Session s = pi.openSession(id)) {
                    try (InputStream in = new FileInputStream(f); OutputStream o = s.openWrite("apk", 0, f.length())) { for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n); s.fsync(o); }
                    s.commit(android.app.PendingIntent.getBroadcast(this, id, new Intent(DONE).setPackage(getPackageName()), android.app.PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? android.app.PendingIntent.FLAG_MUTABLE : 0)).getIntentSender());
                }
                tell("install", "");
            } catch (Exception e) { android.util.Log.w("DENFLIGHT", "update", e); tell("fail", e instanceof UnknownHostException || e instanceof SocketTimeoutException ? "нет связи" : e.getMessage() == null ? "ошибка" : e.getMessage()); }
            finally { f.delete(); updating = false; }
        }).start();
    }
    @SuppressWarnings("deprecation") private void onInstall(Intent i) {
        int s = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (s == PackageInstaller.STATUS_PENDING_USER_ACTION) { Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT); if (ask != null) startActivity(ask); return; }
        if (s != PackageInstaller.STATUS_SUCCESS) tell("fail", s == PackageInstaller.STATUS_FAILURE_ABORTED ? "установка отменена" : s == PackageInstaller.STATUS_FAILURE_STORAGE ? "мало места" : "Android отказал, код " + s);
    }
    /** Список приложений для раздела «Ещё»: название и пакет. Значков нет, вид строгий. */
    private void sendApps() {
        new Thread(() -> {
            PackageManager pm = getPackageManager(); TreeMap<String, String> m = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
            for (ResolveInfo r : pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) { String p = r.activityInfo.packageName; if (!p.equals(getPackageName())) m.put(r.loadLabel(pm) + "\u0000" + p, p); }
            org.json.JSONArray a = new org.json.JSONArray(); for (Map.Entry<String, String> e : m.entrySet()) a.put(new org.json.JSONArray().put(e.getKey().substring(0, e.getKey().indexOf('\u0000'))).put(e.getValue()));
            String js = "window.dfApps&&dfApps(" + a + ")"; runOnUiThread(() -> web.evaluateJavascript(js, null));
        }).start();
    }
    private boolean isHome() { ResolveInfo r = getPackageManager().resolveActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY); return r != null && getPackageName().equals(r.activityInfo.packageName); }
    private void open(String id) {
        if ("androidsettings".equals(id) || "homeset".equals(id)) { try { startActivity(new Intent("homeset".equals(id) ? android.provider.Settings.ACTION_HOME_SETTINGS : android.provider.Settings.ACTION_SETTINGS)); } catch (ActivityNotFoundException e) { Toast.makeText(this, "Нет такой настройки", Toast.LENGTH_LONG).show(); } return; }
        if (id.startsWith("app?") && id.substring(4).matches("[A-Za-z0-9_.]{3,200}")) {
            Intent i = getPackageManager().getLaunchIntentForPackage(id.substring(4));
            try { if (i == null) throw new ActivityNotFoundException(); startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (ActivityNotFoundException | SecurityException e) { Toast.makeText(this, "Приложение выключено или удалено", Toast.LENGTH_LONG).show(); sendApps(); }
            return;
        }
        java.util.regex.Matcher u = java.util.regex.Pattern.compile("update\\?(v\\d+\\.\\d+\\.\\d+(?:-beta\\.\\d+)?)&([0-9a-f]{64})").matcher(id);
        if (u.matches()) { update(u.group(1), u.group(2)); return; }
        if (id.startsWith("simbrief?")) {
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://dispatch.simbrief.com/options/custom?" + id.substring(9))).addCategory(Intent.CATEGORY_BROWSABLE)); }
            catch (ActivityNotFoundException e) { Toast.makeText(this, "Нет браузера", Toast.LENGTH_LONG).show(); }
            return;
        }
        String p = "navigraph".equals(id) ? "com.navigraph.chartsrn" : "youtube".equals(id) ? "com.google.android.youtube" : "gallery".equals(id) ? "com.sec.android.gallery3d" : "auto".equals(id) ? "com.google.android.projection.gearhead" : null;
        if (p == null) return;
        Intent i = getPackageManager().getLaunchIntentForPackage(p);
        if (i == null && "auto".equals(id)) i = new Intent("com.google.android.projection.gearhead.SETTINGS").setPackage(p);
        try { if (i == null) throw new ActivityNotFoundException(); startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
        catch (ActivityNotFoundException | SecurityException e) { Toast.makeText(this, "Приложение выключено или не установлено", Toast.LENGTH_LONG).show(); }
    }
    /** «Назад» сначала закрывает окно расшифровки, потом программу. */
    @SuppressWarnings("deprecation") @Override public void onBackPressed() { web.evaluateJavascript("!!(window.dfBack&&dfBack())", r -> { if (!"true".equals(r) && !isHome()) super.onBackPressed(); }); }
    @Override protected void onResume() { super.onResume(); web.onResume(); sendApps(); }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onDestroy() { unregisterReceiver(installed); web.destroy(); super.onDestroy(); }
}
