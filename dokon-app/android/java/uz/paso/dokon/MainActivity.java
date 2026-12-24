package uz.paso.dokon;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.*;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Rect;
import android.net.Uri;
import android.os.*;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * PASO Do'kon — Android ilova. Ichida saytdagi bilan bir xil dastur ishlaydi (dokon/ papkasi), internetsiz ham ochiladi.
 * Bu yerda faqat qobiq ishlari: chop etish, fayl, kunlik zaxira, kamera ruxsati, yangilanish.
 * Sahifa window.PasoAndroid.post('{id,m,a}') deb so'raydi, javob Host.reply(id, ok, qiymat) bo'lib qaytadi (js/host.js).
 */
public class MainActivity extends Activity {
  // Doimiy https manzil: do'konning hamma yozuvlari shu manzilga bog'lanib saqlanadi. O'zgartirmang.
  static final String HOST = "appassets.androidplatform.net", BOSH = "https://" + HOST + "/";
  static final String SAYT = "https://muhammadsodiq417-oss.github.io/paso-hisob/dokon/";   // yangi versiyalar shu yerdan
  private static final int FAYL = 1, SAQLASH = 2, KAMERA = 3, ENG_ESKI = 88;               // ENG_ESKI — dastur ishlaydigan eng eski WebView
  private static final long KUT = 45_000;                                                 // yangi versiya shuncha vaqtda ochilishi kerak

  private final Handler ui = new Handler(Looper.getMainLooper());
  private final ExecutorService ish = Executors.newCachedThreadPool();
  private SharedPreferences soz; private Veb veb; private WebView web, qogoz;
  private final Runnable ochilmadi = () -> { veb.ochilmadi(); if (web != null) web.reload(); };
  private ValueCallback<Uri[]> tanlov; private PermissionRequest kamera;
  private int saqlaId; private String saqlaMatn;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    soz = getSharedPreferences("sozlama", MODE_PRIVATE);
    veb = new Veb(new File(getFilesDir(), "veb"), SAYT, f -> getAssets().open("dokon/" + f), new Veb.Soz() {
      @Override public String ol(String k) { return soz.getString(k, ""); }
      @Override public void yoz(String... kv) { SharedPreferences.Editor e = soz.edit(); for (int i = 0; i < kv.length; i += 2) e.putString(kv[i], kv[i + 1]); e.commit(); }
    });
    web = new WebView(this) { @Override public boolean dispatchKeyEventPreIme(KeyEvent e) { tugma(e); return super.dispatchKeyEventPreIme(e); } }; boya(); setContentView(web); toliq(soz.getBoolean("full", false)); web.getViewTreeObserver().addOnGlobalLayoutListener(this::klaviaturaJoyi);
    WebSettings s = web.getSettings();
    if (eskiWebView(s.getUserAgentString())) return;
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setTextZoom(100); s.setSupportZoom(false);
    s.setMediaPlaybackRequiresUserGesture(false);   // skaner signali ekranga tegilmasa ham eshitilsin
    s.setSupportMultipleWindows(true);
    web.addJavascriptInterface(new Koprik(), "PasoAndroid"); web.setWebViewClient(new Mijoz()); web.setWebChromeClient(new Oyna());
    och();
  }
  private void och() { ui.removeCallbacks(ochilmadi); if (veb.sinash()) ui.postDelayed(ochilmadi, KUT); web.loadUrl(BOSH); }

  /** Juda eski WebView'da sahifa oq bo'lib qoladi: sababi va nima qilish kerakligi aytiladi */
  private boolean eskiWebView(String ua) {
    Matcher m = Pattern.compile("Chrome/(\\d+)").matcher(ua == null ? "" : ua); if (!m.find() || Integer.parseInt(m.group(1)) >= ENG_ESKI) return false;
    PackageInfo ish = Build.VERSION.SDK_INT >= 26 ? WebView.getCurrentWebViewPackage() : null;
    String paket = ish != null ? ish.packageName : Build.VERSION.SDK_INT >= 24 && Build.VERSION.SDK_INT < 29 ? "com.android.chrome" : "com.google.android.webview";   // Android 7–9 da sahifani Chrome chizadi
    new AlertDialog.Builder(this).setCancelable(false).setTitle("Bitta dasturni yangilash kerak")
      .setMessage("Bu qurilmadagi «" + (paket.equals("com.android.chrome") ? "Google Chrome" : "Android System WebView") + "» eskirgan (" + m.group(1) + "). Play Market'da uni yangilang, keyin PASO Do'konni qayta oching.")
      .setPositiveButton("Yangilash", (d, w) -> { if (!ochTashqi(Uri.parse("market://details?id=" + paket))) ochTashqi(Uri.parse("https://play.google.com/store/apps/details?id=" + paket)); finish(); })
      .setNegativeButton("Yopish", (d, w) -> finish()).show();
    return true;
  }

  /* ---------- sahifa fayllari va havolalar ---------- */
  private class Mijoz extends WebViewClient {
    @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
      Uri u = r.getUrl(); if (!HOST.equals(u.getHost())) return null;
      String f = u.getPath() == null ? "" : u.getPath().replaceFirst("^/", ""), tur = Veb.tur(f.isEmpty() ? "index.html" : f); InputStream in = veb.fayl(f);
      if (in == null) return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
      return new WebResourceResponse(tur, tur.startsWith("text/") || tur.endsWith("json") || tur.endsWith("xml") ? "utf-8" : null, 200, "OK", Collections.singletonMap("Cache-Control", "no-cache"), in);
    }
    @SuppressWarnings("deprecation") @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { if (url.startsWith(BOSH)) return false; ochTashqi(Uri.parse(url)); return true; }
    // sahifa jarayoni xotira yetmay o'chsa oq ekran qolmasin: hammasi qayta ochiladi (yozuvlar bazada turibdi)
    @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { if (v == web) { web = null; v.destroy(); recreate(); } return true; }
  }
  private class Oyna extends WebChromeClient {
    @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
      if (tanlov != null) tanlov.onReceiveValue(null); tanlov = cb;
      try { startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), FAYL); } catch (ActivityNotFoundException e) { tanlov = null; cb.onReceiveValue(null); xabar("Fayl tanlash oynasi topilmadi"); }
      return true;
    }
    @Override public void onPermissionRequest(PermissionRequest r) {
      if (!HOST.equals(r.getOrigin().getHost()) || !Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) { r.deny(); return; }
      if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) { kameraBer(r, true); return; }
      if (kamera != null) kamera.deny(); kamera = r; requestPermissions(new String[]{Manifest.permission.CAMERA}, KAMERA);
    }
    @Override public void onPermissionRequestCanceled(PermissionRequest r) { if (kamera == r) kamera = null; }
    // target="_blank" havolalar (Telegram, yordam) tashqi ilovada ochiladi
    @Override public boolean onCreateWindow(WebView v, boolean dialog, boolean gesture, Message msg) {
      WebView t = new WebView(MainActivity.this);
      t.setWebViewClient(new WebViewClient() { @SuppressWarnings("deprecation") @Override public boolean shouldOverrideUrlLoading(WebView w, String url) { ochTashqi(Uri.parse(url)); w.destroy(); return true; } });
      ((WebView.WebViewTransport) msg.obj).setWebView(t); msg.sendToTarget(); return true;
    }
  }
  private static void kameraBer(PermissionRequest r, boolean ha) { if (ha) r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE}); else r.deny(); }
  @Override public void onRequestPermissionsResult(int k, String[] p, int[] r) { if (k == KAMERA && kamera != null) { kameraBer(kamera, r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED); kamera = null; } }

  /** Telefon, SMS, Telegram va oddiy havolalar tegishli ilovada ochiladi */
  private boolean ochTashqi(Uri u) {
    String sc = u.getScheme() == null ? "" : u.getScheme(); Intent i;
    switch (sc) {
      case "tel": i = new Intent(Intent.ACTION_DIAL, u); break;
      case "sms": case "smsto": {   // sms:+998…?&body=matn
        String xom = u.getEncodedSchemeSpecificPart(), matn = ""; int q = xom.indexOf('?'); if (q >= 0) for (String p : xom.substring(q + 1).split("&")) if (p.startsWith("body=")) matn = Uri.decode(p.substring(5));
        i = new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + Uri.encode(Uri.decode(q < 0 ? xom : xom.substring(0, q)), "+"))).putExtra("sms_body", matn); break;
      }
      case "http": case "https": case "tg": case "mailto": case "market": i = new Intent(Intent.ACTION_VIEW, u); break;
      default: return false;
    }
    try { startActivity(i); return true; } catch (ActivityNotFoundException e) { if (!"market".equals(sc)) xabar(sc.startsWith("sms") ? "SMS ilovasi topilmadi" : "Bu havolani ochadigan ilova topilmadi"); return false; }
  }
  private void xabar(String m) { Toast.makeText(this, m, Toast.LENGTH_LONG).show(); }

  /* ---------- ko'rinish ---------- */
  private void boya() {
    boolean q = soz.getBoolean("dark", false); web.setBackgroundColor(q ? 0xFF111111 : 0xFFF6F3EE);
    int k = q ? 0xFF111111 : 0xFF2F2F30; getWindow().setStatusBarColor(k); getWindow().setNavigationBarColor(k);
  }
  @SuppressWarnings("deprecation") private void toliq(boolean ha) {
    getWindow().getDecorView().setSystemUiVisibility(!ha ? 0 : View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
  }
  /** To'liq ekranda tizim oynani klaviaturaga moslab kichraytirmaydi (Android'ning eski xatosi): joyni o'zimiz qoldiramiz */
  private void klaviaturaJoyi() {
    if (web == null) return; View d = getWindow().getDecorView(); Rect r = new Rect(); d.getWindowVisibleDisplayFrame(r);
    int h = soz.getBoolean("full", false) && d.getHeight() - r.bottom > d.getHeight() / 6 ? r.bottom : ViewGroup.LayoutParams.MATCH_PARENT; ViewGroup.LayoutParams p = web.getLayoutParams();
    if (p != null && p.height != h) { p.height = h; web.setLayoutParams(p); }
  }
  @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) toliq(soz.getBoolean("full", false)); }

  /* ---------- sahifadan keladigan amallar ---------- */
  private static class Xato extends Exception { Xato(String m) { super(m); } }
  /** Haqiqiy tugma (skaner, USB yoki Bluetooth klaviatura). Ekran klaviaturasidan terilgani bu yerga kelmaydi yoki belgisi bor */
  private volatile long tugmaVaqti = Long.MIN_VALUE / 2;
  private void tugma(KeyEvent e) { if ((e.getFlags() & KeyEvent.FLAG_SOFT_KEYBOARD) == 0) tugmaVaqti = SystemClock.uptimeMillis(); }
  @Override public boolean dispatchKeyEvent(KeyEvent e) { tugma(e); return super.dispatchKeyEvent(e); }
  private class Koprik {
    /** Oxirgi haqiqiy tugmadan beri o'tgan vaqt (ms): js/scan.js skanerni klaviaturadan shu bilan ajratadi */
    @JavascriptInterface public double kl() { return SystemClock.uptimeMillis() - tugmaVaqti; }
    @JavascriptInterface public void post(String s) {
      final int id; final String m; final JSONObject a;
      try { JSONObject q = new JSONObject(s); id = q.getInt("id"); m = q.getString("m"); a = q.optJSONObject("a") == null ? new JSONObject() : q.getJSONObject("a"); } catch (JSONException e) { return; }
      ish.execute(() -> { try { Object v = amal(id, m, a); if (v != KEYIN) javob(id, true, v); } catch (Exception e) { javob(id, false, e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()); } });
    }
  }
  private static final Object KEYIN = new Object();   // javob keyinroq (oyna yopilganda) beriladi
  private void javob(int id, boolean ok, Object v) { String j = "window.Host&&Host.reply(" + id + "," + ok + "," + (v instanceof String ? JSONObject.quote((String) v) : String.valueOf(v)) + ")"; ui.post(() -> { if (web != null) web.evaluateJavascript(j, null); }); }

  private Object amal(int id, String m, JSONObject a) throws Exception {
    switch (m) {
      case "info": return new JSONObject().put("v", getPackageManager().getPackageInfo(getPackageName(), 0).versionName).put("os", "Android " + Build.VERSION.RELEASE).put("name", Build.MODEL).put("full", soz.getBoolean("full", false));
      case "ready": ui.removeCallbacks(ochilmadi); veb.ochildi(); return true;
      case "version": return veb.versiya();
      case "update": veb.yangila(); ui.post(() -> { if (veb.sinash()) { ui.removeCallbacks(ochilmadi); ui.postDelayed(ochilmadi, KUT); } }); return true;
      case "print": ui.post(() -> chop(id, a)); return KEYIN;
      case "save": ui.post(() -> saqla(id, a)); return KEYIN;
      case "backup": return zaxira(a.getString("name"), a.getString("text"));
      case "set": {
        String k = a.getString("k"); boolean v = a.getBoolean("v"); if (!"full".equals(k) && !"dark".equals(k)) throw new Xato("noma'lum sozlama");
        soz.edit().putBoolean(k, v).apply(); ui.post(() -> { if ("full".equals(k)) toliq(v); else boya(); }); return true;
      }
      case "open": { Uri u = Uri.parse(a.getString("url")); FutureTask<Boolean> t = new FutureTask<>(() -> ochTashqi(u)); ui.post(t); if (!t.get()) throw new Xato("Bu havola ochilmaydi"); return true; }
      case "min": ui.post(() -> moveTaskToBack(true)); return true;
      case "exit": ui.post(this::finishAndRemoveTask); return true;
      default: throw new Xato("noma'lum amal: " + m);
    }
  }

  /* ---------- chop etish: Android'ning o'z oynasi (printerni o'sha yerda tanlanadi) ---------- */
  private void chop(int id, JSONObject a) {
    final int w = a.optInt("w", 80), h = Math.max(a.optInt("h", 200), w + 1);   // balandlik enidan kichik bo'lsa tizim qog'ozni yonboshlab yuboradi
    final WebView q = new WebView(this); qogoz = q;                             // chop tugaguncha yo'qolib ketmasin
    q.setWebViewClient(new WebViewClient() {
      boolean bir;
      @Override public void onPageFinished(WebView v, String u) {
        if (bir) return; bir = true;
        try {
          PrintAttributes.MediaSize o = w > 100 ? PrintAttributes.MediaSize.ISO_A4 : new PrintAttributes.MediaSize("paso" + w + "x" + h, "Chek " + w + " mm", mils(w), mils(h));
          getPrint().print("PASO Do'kon — chek", q.createPrintDocumentAdapter("chek"), new PrintAttributes.Builder().setMediaSize(o).setMinMargins(PrintAttributes.Margins.NO_MARGINS).setColorMode(PrintAttributes.COLOR_MODE_MONOCHROME).setResolution(new PrintAttributes.Resolution("chek", "203 dpi", 203, 203)).build());
          javob(id, true, true);
        } catch (RuntimeException e) { javob(id, false, "bu qurilmada chop etish xizmati yo'q"); }
      }
    });
    q.loadDataWithBaseURL(null, a.optString("html"), "text/html", "utf-8", null);
  }
  private PrintManager getPrint() { return (PrintManager) getSystemService(PRINT_SERVICE); }
  private static int mils(int mm) { return Math.round(mm / 25.4f * 1000); }

  /* ---------- fayllar ---------- */
  private static String toza(String n) { n = n.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]", "-"); return n.isEmpty() ? "fayl" : n; }
  private void saqla(int id, JSONObject a) {
    if (saqlaId != 0) javob(saqlaId, true, ""); saqlaId = id; saqlaMatn = a.optString("text"); String nom = toza(a.optString("name"));
    try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(a.optString("mime", "text/plain")).putExtra(Intent.EXTRA_TITLE, nom), SAQLASH); }
    catch (ActivityNotFoundException e) {   // ba'zi kassa qurilmalarida fayl oynasi yo'q: zaxira papkasiga yoziladi
      String t = saqlaMatn; saqlaId = 0; saqlaMatn = null; ish.execute(() -> { try { javob(id, true, zaxira(nom, t)); } catch (Exception x) { javob(id, false, "fayl saqlanmadi"); } });
    }
  }
  @Override protected void onActivityResult(int req, int res, Intent d) {
    Uri u = res == RESULT_OK && d != null ? d.getData() : null;
    if (req == FAYL && tanlov != null) { tanlov.onReceiveValue(u == null ? null : new Uri[]{u}); tanlov = null; }
    if (req == SAQLASH) {
      int id = saqlaId; String t = saqlaMatn; saqlaId = 0; saqlaMatn = null; if (u == null) { if (id != 0) javob(id, true, ""); return; }
      ish.execute(() -> {
        try { if (t == null) throw new IOException(); yoz(u, t); javob(id, true, nomi(u)); }
        catch (Exception e) { try { DocumentsContract.deleteDocument(getContentResolver(), u); } catch (Exception ignored) { } if (id != 0) javob(id, false, "fayl saqlanmadi"); else ui.post(() -> xabar("Fayl saqlanmadi, yana bir marta urining")); }
      });
    }
  }
  private void yoz(Uri u, String t) throws IOException { try (OutputStream o = getContentResolver().openOutputStream(u, "wt")) { if (o == null) throw new IOException("fayl ochilmadi"); o.write(t.getBytes("UTF-8")); } }
  private String nomi(Uri u) { try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) { if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0); } catch (RuntimeException ignored) { } return "fayl"; }

  private static final String ZX = "PASO Dokon zaxira"; private static final int NECHTA = 60; private static final Pattern KUNLIK = Pattern.compile("paso-dokon-\\d{4}-\\d\\d-\\d\\d\\.json");
  /** Kunlik zaxira: Android 10+ da Yuklanmalar papkasida (ilova o'chirilsa ham qoladi), eskisida ilova papkasida. Oxirgi 60 tasi turadi. */
  private synchronized String zaxira(String nom, String matn) throws IOException {
    nom = toza(nom);
    if (Build.VERSION.SDK_INT < 29) {
      File d = getExternalFilesDir("zaxira"); if (d == null) d = new File(getFilesDir(), "zaxira"); d.mkdirs(); File f = new File(d, nom);
      try (OutputStream o = new FileOutputStream(f)) { o.write(matn.getBytes("UTF-8")); }
      List<String> n = new ArrayList<>(); for (String x : d.list()) if (KUNLIK.matcher(x).matches()) n.add(x); Collections.sort(n); for (int i = 0; i < n.size() - NECHTA; i++) new File(d, n.get(i)).delete();
      return f.getPath();
    }
    ContentResolver r = getContentResolver(); Uri T = MediaStore.Downloads.EXTERNAL_CONTENT_URI, bor = null; String joy = Environment.DIRECTORY_DOWNLOADS + "/" + ZX + "/"; TreeMap<String, Uri> kun = new TreeMap<>();
    try (Cursor c = r.query(T, new String[]{MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME}, MediaStore.MediaColumns.RELATIVE_PATH + "=?", new String[]{joy}, null)) {
      while (c != null && c.moveToNext()) { Uri u = ContentUris.withAppendedId(T, c.getLong(0)); String x = c.getString(1); if (nom.equals(x)) bor = u; else if (x != null && KUNLIK.matcher(x).matches()) kun.put(x, u); }
    }
    if (bor != null) try { yoz(bor, matn); } catch (IOException | RuntimeException e) { bor = null; }   // qo'lda o'chirilgan bo'lishi mumkin
    if (bor == null) {
      ContentValues v = new ContentValues(); v.put(MediaStore.MediaColumns.DISPLAY_NAME, nom); v.put(MediaStore.MediaColumns.MIME_TYPE, "application/json"); v.put(MediaStore.MediaColumns.RELATIVE_PATH, joy);
      bor = r.insert(T, v); if (bor == null) throw new IOException("Yuklanmalar papkasiga yozib bo'lmadi"); yoz(bor, matn);
    }
    for (int i = kun.size() + 1 - NECHTA; i > 0 && !kun.isEmpty(); i--) try { r.delete(kun.pollFirstEntry().getValue(), null, null); } catch (RuntimeException ignored) { }
    return joy + nom;
  }

  /* ---------- hayot davri ---------- */
  @Override public void onBackPressed() { if (web == null) { super.onBackPressed(); return; } web.evaluateJavascript("window.Host&&window.DOKON?Host.back():false", r -> { if (!"true".equals(r)) moveTaskToBack(true); }); }
  @Override protected void onPause() { super.onPause(); if (web != null) web.onPause(); }
  @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
  @Override protected void onDestroy() { ui.removeCallbacksAndMessages(null); ish.shutdown(); if (web != null) { web.destroy(); web = null; } super.onDestroy(); }
}
