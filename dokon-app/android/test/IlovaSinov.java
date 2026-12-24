package uz.paso.dokon;

import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Looper;
import android.view.View;
import android.webkit.*;
import java.io.*;
import java.lang.reflect.*;
import java.util.*;
import org.json.JSONObject;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.*;

/** Ilovaning o'zi: Robolectric (kompyuterdagi Android) ichida, Android 6, 8.1, 10 va 14 da. Sahifa chizilmaydi, faqat qobiq tekshiriladi. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = {23, 27, 29, 34})
public class IlovaSinov {
  ActivityController<MainActivity> c; MainActivity a; WebView w;
  @Before public void och() throws Exception { c = Robolectric.buildActivity(MainActivity.class).setup(); a = c.get(); w = (WebView) maydon("web"); }
  @After public void yop() { try { c.pause().stop().destroy(); } catch (RuntimeException ignored) { } }

  Object maydon(String n) throws Exception { Field f = MainActivity.class.getDeclaredField(n); f.setAccessible(true); return f.get(a); }
  static String oqi(InputStream i) throws IOException { return new String(i.readAllBytes(), "UTF-8"); }
  static WebResourceRequest sorov(String u) { return (WebResourceRequest) Proxy.newProxyInstance(IlovaSinov.class.getClassLoader(), new Class[]{WebResourceRequest.class}, (p, m, x) -> m.getName().equals("getUrl") ? Uri.parse(u) : m.getReturnType() == boolean.class ? (Object) false : null); }
  /** sahifa o'rniga so'raydi va Host.reply ga qaytgan javobni oladi */
  String amal(String m, JSONObject x) throws Exception {
    Object k = shadowOf(w).getJavascriptInterface("PasoAndroid"); assertNotNull(k); Method p = k.getClass().getDeclaredMethod("post", String.class); p.setAccessible(true); int id = ++n;
    p.invoke(k, new JSONObject().put("id", id).put("m", m).put("a", x).toString());
    for (int i = 0; i < 400; i++) { shadowOf(Looper.getMainLooper()).idle(); String j = shadowOf(w).getLastEvaluatedJavascript(); String bosh = "window.Host&&Host.reply(" + id + ","; if (j != null && j.startsWith(bosh)) return j.substring(bosh.length(), j.length() - 1); Thread.sleep(10); }
    return "javob kelmadi";
  }
  int n = 100; static final JSONObject B = new JSONObject();

  @Test public void ichidagiDasturOchiladi() throws Exception {
    assertEquals("https://appassets.androidplatform.net/", shadowOf(w).getLastLoadedUrl()); assertTrue(w.getSettings().getJavaScriptEnabled() && w.getSettings().getDomStorageEnabled()); assertFalse(w.getSettings().getAllowFileAccess());
    WebViewClient m = shadowOf(w).getWebViewClient(); WebResourceResponse r = m.shouldInterceptRequest(w, sorov("https://appassets.androidplatform.net/")); assertEquals("text/html", r.getMimeType()); assertTrue(oqi(r.getData()).contains("js/boot.js"));
    assertTrue(oqi(m.shouldInterceptRequest(w, sorov("https://appassets.androidplatform.net/js/core.js?v=1")).getData()).contains("APP_VERSION"));
    r = m.shouldInterceptRequest(w, sorov("https://appassets.androidplatform.net/lib/zxing/zxing_reader.wasm")); assertEquals("application/wasm", r.getMimeType()); assertNull(r.getEncoding()); assertTrue(r.getData().read() == 0);
    assertEquals(404, m.shouldInterceptRequest(w, sorov("https://appassets.androidplatform.net/sw.js")).getStatusCode()); assertNull(m.shouldInterceptRequest(w, sorov("https://firestore.googleapis.com/x")));
  }
  @Test public void sahifaSavoligaJavobBeradi() throws Exception {
    JSONObject j = new JSONObject(amal("info", B).substring(5)); assertTrue(j.getString("v").matches("\\d+\\.\\d+\\.\\d+")); assertTrue(j.getString("os").startsWith("Android ")); assertEquals(android.os.Build.MODEL, j.getString("name")); assertFalse(j.getBoolean("full"));
    assertEquals("true,true", amal("ready", B)); assertEquals("false,\"noma'lum amal: buz\"", amal("buz", B)); assertEquals("false,\"Bu havola ochilmaydi\"", amal("open", new JSONObject().put("url", "file:///etc/passwd")));
  }
  @Test public void toliqEkranVaMavzuEslabQolinadi() throws Exception {
    assertEquals("true,true", amal("set", new JSONObject().put("k", "full").put("v", true))); assertEquals("true,true", amal("set", new JSONObject().put("k", "dark").put("v", true))); assertEquals("false,\"noma'lum sozlama\"", amal("set", new JSONObject().put("k", "veb").put("v", true)));
    int f = View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION; assertEquals(f, a.getWindow().getDecorView().getSystemUiVisibility() & f); assertEquals(0xFF111111, a.getWindow().getStatusBarColor());
    yop(); och(); assertEquals(f, a.getWindow().getDecorView().getSystemUiVisibility() & f); assertEquals(0xFF111111, a.getWindow().getStatusBarColor()); assertTrue(new JSONObject(amal("info", B).substring(5)).getBoolean("full"));
  }
  @Test public void telefonSmsVaHavolalar() throws Exception {
    WebViewClient m = shadowOf(w).getWebViewClient(); assertFalse(m.shouldOverrideUrlLoading(w, "https://appassets.androidplatform.net/#x"));
    assertTrue(m.shouldOverrideUrlLoading(w, "tel:+998901234567")); Intent i = shadowOf(a).getNextStartedActivity(); assertEquals(Intent.ACTION_DIAL, i.getAction()); assertEquals("tel:+998901234567", i.getDataString());
    m.shouldOverrideUrlLoading(w, "sms:+998901234567?&body=Jami%3A%2090%20000%20so%27m%20%26%20qarz"); i = shadowOf(a).getNextStartedActivity(); assertEquals("smsto:+998901234567", i.getDataString()); assertEquals("Jami: 90 000 so'm & qarz", i.getStringExtra("sms_body"));
    assertEquals("true,true", amal("open", new JSONObject().put("url", "https://t.me/x"))); assertEquals("https://t.me/x", shadowOf(a).getNextStartedActivity().getDataString()); assertTrue(m.shouldOverrideUrlLoading(w, "javascript:alert(1)")); assertNull(shadowOf(a).getNextStartedActivity());
  }
  @Test public void faylSaqlanadi() throws Exception {
    Object k = shadowOf(w).getJavascriptInterface("PasoAndroid"); Method p = k.getClass().getDeclaredMethod("post", String.class); p.setAccessible(true);
    p.invoke(k, new JSONObject().put("id", 7).put("m", "save").put("a", new JSONObject().put("name", "a/b.csv").put("text", "Ўзбек;1").put("mime", "text/csv")).toString());
    ShadowActivity.IntentForResult s = null; for (int i = 0; i < 300 && s == null; i++) { shadowOf(Looper.getMainLooper()).idle(); s = shadowOf(a).getNextStartedActivityForResult(); Thread.sleep(10); }
    assertEquals(Intent.ACTION_CREATE_DOCUMENT, s.intent.getAction()); assertEquals("a-b.csv", s.intent.getStringExtra(Intent.EXTRA_TITLE));
    Uri u = Uri.parse("content://sinov/1"); ByteArrayOutputStream o = new ByteArrayOutputStream(); shadowOf(a.getContentResolver()).registerOutputStream(u, o); shadowOf(a).receiveResult(s.intent, Activity.RESULT_OK, new Intent().setData(u));
    for (int i = 0; i < 300 && !String.valueOf(shadowOf(w).getLastEvaluatedJavascript()).contains("reply(7,"); i++) { shadowOf(Looper.getMainLooper()).idle(); Thread.sleep(10); }
    assertEquals("Ўзбек;1", o.toString("UTF-8")); assertEquals("window.Host&&Host.reply(7,true,\"fayl\")", shadowOf(w).getLastEvaluatedJavascript());
  }
  @Test @Config(sdk = {23, 27}) public void eskiAndroiddaZaxiraIlovaPapkasida() throws Exception {
    File d = a.getExternalFilesDir("zaxira"); for (int i = 0; i < 70; i++) try (FileWriter f = new FileWriter(new File(d, String.format("paso-dokon-2026-%02d-%02d.json", 1 + i / 28, 1 + i % 28)))) { f.write("x"); }
    String j = amal("backup", new JSONObject().put("name", "paso-dokon-2026-12-23.json").put("text", "{\"a\":1}")); File f = new File(d, "paso-dokon-2026-12-23.json"); assertEquals("true," + JSONObject.quote(f.getPath()), j);
    try (InputStream i = new FileInputStream(f)) { assertEquals("{\"a\":1}", oqi(i)); } assertEquals(60, d.list().length); assertFalse(new File(d, "paso-dokon-2026-01-01.json").exists());
  }
  @Test @Config(sdk = {29, 34}) public void yangiAndroiddaZaxiraYuklanmalarda() throws Exception {
    org.robolectric.fakes.RoboCursor q = new org.robolectric.fakes.RoboCursor(); q.setColumnNames(List.of("_id", "_display_name")); Object[][] r = new Object[63][]; r[0] = new Object[]{900L, "mening faylim.json"};
    for (int i = 1; i < 63; i++) r[i] = new Object[]{(long) i, String.format("paso-dokon-2026-%02d-%02d.json", 1 + i / 28, 1 + i % 28)}; q.setResults(r); Uri T = android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI;
    ShadowContentResolver k = shadowOf(a.getContentResolver()); k.setCursor(T, q); ByteArrayOutputStream o = new ByteArrayOutputStream(); k.registerOutputStream(Uri.parse(T + "/1"), o);
    assertEquals("true,\"Download/PASO Dokon zaxira/paso-dokon-2026-12-23.json\"", amal("backup", new JSONObject().put("name", "paso-dokon-2026-12-23.json").put("text", "{\"a\":\"ў\"}")).replace("\\/", "/")); assertEquals("{\"a\":\"ў\"}", o.toString("UTF-8"));
    android.content.ContentValues v = k.getInsertStatements().get(0).getContentValues(); assertEquals("Download/PASO Dokon zaxira/", v.getAsString("relative_path")); assertEquals("paso-dokon-2026-12-23.json", v.getAsString("_display_name"));
    List<String> och = new ArrayList<>(); for (Uri u : k.getDeletedUris()) och.add(u.getLastPathSegment()); assertEquals(List.of("1", "2", "3"), och);   // 62 + bugungi = 63 ta edi, eng eski 3 tasi o'chdi, begona fayl turibdi
  }
  @Test @Config(sdk = {27, 29, 34}) public void sahifaJarayoniOchsaDasturYiqilmaydi() throws Exception {
    assertTrue(shadowOf(w).getWebViewClient().onRenderProcessGone(w, null)); shadowOf(Looper.getMainLooper()).idle(); a.onBackPressed();
  }
  @Test public void kameraFaqatOzimizgaBeriladi() throws Exception {
    WebChromeClient m = shadowOf(w).getWebChromeClient(); List<String> q = new ArrayList<>();
    class S extends PermissionRequest { final String o; final String[] r; S(String o, String... r) { this.o = o; this.r = r; } public Uri getOrigin() { return Uri.parse(o); } public String[] getResources() { return r; } public void grant(String[] x) { q.add("ha" + Arrays.toString(x)); } public void deny() { q.add("yo'q"); } }
    m.onPermissionRequest(new S("https://yomon.uz/", PermissionRequest.RESOURCE_VIDEO_CAPTURE)); m.onPermissionRequest(new S("https://appassets.androidplatform.net/", PermissionRequest.RESOURCE_AUDIO_CAPTURE)); assertEquals(List.of("yo'q", "yo'q"), q); q.clear();
    m.onPermissionRequest(new S("https://appassets.androidplatform.net/", PermissionRequest.RESOURCE_VIDEO_CAPTURE)); assertTrue(q.isEmpty());   // telefon ruxsati so'raldi
    a.onRequestPermissionsResult(3, new String[]{Manifest.permission.CAMERA}, new int[]{0}); assertEquals(List.of("ha[android.webkit.resource.VIDEO_CAPTURE]"), q); q.clear();
    shadowOf(a.getApplication()).grantPermissions(Manifest.permission.CAMERA); m.onPermissionRequest(new S("https://appassets.androidplatform.net/", PermissionRequest.RESOURCE_VIDEO_CAPTURE)); assertEquals(1, q.size());
  }
  @Test public void eskiWebViewdaNimaQilishAytiladi() throws Exception {
    Method m = MainActivity.class.getDeclaredMethod("eskiWebView", String.class); m.setAccessible(true); assertEquals(false, m.invoke(a, "Mozilla/5.0 Chrome/119.0 Mobile")); assertEquals(false, m.invoke(a, "boshqa"));
    assertEquals(true, m.invoke(a, "Mozilla/5.0 (Linux; Android 8.1) Chrome/61.0.3163.98 Mobile")); assertTrue(String.valueOf(shadowOf(ShadowAlertDialog.getLatestAlertDialog()).getMessage()).contains("eskirgan (61)"));
  }
  @Test public void chopEtishYiqitmaydi() throws Exception {
    Object k = shadowOf(w).getJavascriptInterface("PasoAndroid"); Method p = k.getClass().getDeclaredMethod("post", String.class); p.setAccessible(true);
    p.invoke(k, new JSONObject().put("id", 9).put("m", "print").put("a", new JSONObject().put("html", "<b>chek</b>").put("w", 80).put("h", 60)).toString());
    WebView q = null; for (int i = 0; i < 300 && q == null; i++) { shadowOf(Looper.getMainLooper()).idle(); q = (WebView) maydon("qogoz"); Thread.sleep(5); }
    assertEquals("<b>chek</b>", shadowOf(q).getLastLoadDataWithBaseURL().data); shadowOf(q).getWebViewClient().onPageFinished(q, "about:blank"); shadowOf(Looper.getMainLooper()).idle(); String j = shadowOf(w).getLastEvaluatedJavascript(); assertTrue(j, j.startsWith("window.Host&&Host.reply(9,"));
  }
  @Test public void skanerTugmasiKlaviaturanikidanAjraladi() throws Exception {
    Object k = shadowOf(w).getJavascriptInterface("PasoAndroid"); Method p = k.getClass().getDeclaredMethod("kl"); p.setAccessible(true); assertNotNull(p.getAnnotation(JavascriptInterface.class)); assertTrue((double) p.invoke(k) > 1e6);
    long t = android.os.SystemClock.uptimeMillis(); a.dispatchKeyEvent(new android.view.KeyEvent(t, t, 0, 8, 0, 0, -1, 0, android.view.KeyEvent.FLAG_SOFT_KEYBOARD)); assertTrue("telefon klaviaturasi", (double) p.invoke(k) > 1e6);
    a.dispatchKeyEvent(new android.view.KeyEvent(t, t, 0, 8, 0, 0, 5, 0)); assertTrue("skaner", (double) p.invoke(k) < 5000);
    yop(); och(); k = shadowOf(w).getJavascriptInterface("PasoAndroid"); assertTrue((double) p.invoke(k) > 1e6); w.dispatchKeyEventPreIme(new android.view.KeyEvent(t, t, 0, 8, 0, 0, 5, 0)); assertTrue("klaviatura ochiqda skaner", (double) p.invoke(k) < 5000);
  }
  @Test public void orqagaTugmasiSahifagaBeriladi() { a.onBackPressed(); assertTrue(shadowOf(w).getLastEvaluatedJavascript().contains("Host.back()")); }
}
