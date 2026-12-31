package uz.paso.dokon;

import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.Pattern;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Dastur fayllari: APK ichidagisi yoki saytdan yuklab olingan yangisi. Qoidalari windows/main.js dagi bilan bir xil:
 * faqat o'zgargan fayl olinadi, har birining sha256 summasi tekshiriladi, ikki marta ochilmagan versiya tashlanadi.
 * Android'ga bog'liq emas, shuning uchun kompyuterda ham sinaladi (test/VebSinov.java).
 */
final class Veb {
  /** APK ichidagi fayllar */
  interface Ichki { InputStream och(String f) throws IOException; }
  /** Dastur yopilganda ham turadigan belgilar: veb (ishlayotgan yuklangan versiya), urin (nechanchi urinish), yomon (ochilmagan versiya) */
  interface Soz { String ol(String k); void yoz(String... kv); }

  private static final Pattern YOL = Pattern.compile("\\w[\\w./-]*"), VER = Pattern.compile("\\d+\\.\\d+\\.\\d+"), SHA = Pattern.compile("[0-9a-f]{64}");
  private final File papka; private final String sayt; private final Ichki ichki; private final Soz soz;
  private final String ichkiVer;
  private volatile File ildiz;      // null — APK ichidagisi
  private volatile String ver;

  Veb(File papka, String sayt, Ichki ichki, Soz soz) {
    this.papka = papka; this.sayt = sayt; this.ichki = ichki; this.soz = soz;
    String v = "0"; try { v = new JSONObject(matn(oqi(ichki.och("version.json")))).getString("version"); } catch (IOException | JSONException ignored) { }
    ichkiVer = v; tanla(); tozala(ildiz == null ? "" : ver);
  }

  String versiyasi() { return ver; }

  private int urin() { try { return Integer.parseInt(soz.ol("urin")); } catch (NumberFormatException e) { return 0; } }
  /** Qaysi fayllar bilan ochilishini tanlaydi */
  private void tanla() {
    ildiz = null; ver = ichkiVer; String v = soz.ol("veb"); if (v.isEmpty()) return;
    if (urin() >= 2) { soz.yoz("yomon", v, "veb", "", "urin", "0"); return; }                         // ikki marta ochilmadi
    File d = new File(papka, v);
    if (!kattami(v, ichkiVer) || !new File(d, "index.html").isFile()) { soz.yoz("veb", "", "urin", "0"); return; }   // o'rnatilgani yangiroq yoki papka yo'qolgan
    ildiz = d; ver = v;
  }
  /** Ochishdan oldin: yuklab olingan versiya «ochildim» demaguncha ishonilmaydi. true — kuzatish kerak */
  boolean sinash() { if (ildiz == null) return false; soz.yoz("urin", String.valueOf(urin() + 1)); return true; }
  void ochildi() { if (urin() != 0) soz.yoz("urin", "0"); }
  /** Yangi versiya vaqtida ochilmadi: ichidagisiga qaytadi */
  void ochilmadi() { if (ildiz != null) soz.yoz("yomon", ver, "veb", "", "urin", "0"); tanla(); }

  /** Sahifa so'ragan fayl; yo'q bo'lsa null */
  InputStream fayl(String f) {
    if (f.isEmpty()) f = "index.html"; if (!yaroqli(f)) return null; File d = ildiz;
    try { return d == null ? ichki.och(f) : new FileInputStream(new File(d, f)); } catch (IOException e) { return null; }
  }
  private static boolean yaroqli(String f) { return YOL.matcher(f).matches() && !f.contains("..") && !f.contains("//"); }
  static String tur(String f) {
    switch (f.substring(f.lastIndexOf('.') + 1)) {
      case "html": return "text/html"; case "js": return "text/javascript"; case "css": return "text/css"; case "json": return "application/json"; case "webmanifest": return "application/manifest+json";
      case "png": return "image/png"; case "svg": return "image/svg+xml"; case "woff2": return "font/woff2"; case "wasm": return "application/wasm"; default: return "application/octet-stream";
    }
  }

  /* ---------- yangilanish ---------- */
  JSONObject versiya() throws IOException {
    try { JSONObject v = new JSONObject(matn(ol("version.json?t=" + System.currentTimeMillis()))); return v.optString("version").equals(soz.ol("yomon")) ? v.put("version", ver) : v; }   // ochilmagan versiya qayta taklif qilinmaydi
    catch (JSONException e) { throw new IOException("sayt javobi buzilgan"); }
  }
  synchronized void yangila() throws IOException {
    JSONObject v = versiya(), files = v.optJSONObject("files"); String yv = v.optString("version");
    if (!kattami(yv, ver)) throw new IOException("eng so'nggi versiya o'rnatilgan");
    if (!VER.matcher(yv).matches() || files == null || !files.has("index.html")) throw new IOException("fayllar ro'yxati buzilgan");
    Map<String, String> F = new LinkedHashMap<>(); for (Iterator<String> i = files.keys(); i.hasNext(); ) { String f = i.next(), h = files.optString(f); if (!yaroqli(f) || !SHA.matcher(h).matches()) throw new IOException("fayllar ro'yxati buzilgan"); F.put(f, h); }
    File d = new File(papka, yv), t = new File(papka, yv + ".tmp"); ochir(t);
    ExecutorService ex = Executors.newFixedThreadPool(4); List<Future<?>> q = new ArrayList<>();
    try {
      for (Map.Entry<String, String> e : F.entrySet()) q.add(ex.submit(() -> {
        String f = e.getKey(); InputStream bor = fayl(f); byte[] b = bor == null ? null : oqi(bor); if (b == null || !sha(b).equals(e.getValue())) b = ol(f + "?v=" + yv);
        if (!sha(b).equals(e.getValue())) throw new IOException("fayllar to'liq yuklanmadi"); yoz(new File(t, f), b); return null;
      }));
      for (Future<?> x : q) x.get();
      yoz(new File(t, "version.json"), v.toString().getBytes("UTF-8")); ochir(d); if (!t.renameTo(d)) throw new IOException("yangi fayllarni joylab bo'lmadi");
    } catch (ExecutionException e) { ex.shutdownNow(); throw e.getCause() instanceof IOException ? (IOException) e.getCause() : new IOException(String.valueOf(e.getCause())); }
    catch (InterruptedException e) { throw new IOException("yangilanish to'xtatildi"); }
    finally { ex.shutdownNow(); try { ex.awaitTermination(5, TimeUnit.SECONDS); } catch (InterruptedException ignored) { } ochir(t); }
    soz.yoz("veb", yv, "urin", "0"); tanla(); tozala(yv);
  }
  private byte[] ol(String f) throws IOException {
    HttpURLConnection h = (HttpURLConnection) new URL(sayt + f).openConnection();
    try {
      h.setConnectTimeout(15000); h.setReadTimeout(60000); h.setUseCaches(false); int k; try { k = h.getResponseCode(); } catch (IOException e) { throw new IOException("internet yo'q"); }
      if (k != 200) throw new IOException("sayt javob bermadi (" + k + ")"); try { return oqi(h.getInputStream()); } catch (IOException e) { throw new IOException("internet uzildi"); }
    } finally { h.disconnect(); }
  }
  /** ishlatilmayotgan yuklangan versiyalar */
  private void tozala(String qolsin) { File[] x = papka.listFiles(); if (x != null) for (File f : x) if (!f.getName().equals(qolsin)) ochir(f); }

  /* ---------- mayda yordamchilar ---------- */
  static boolean kattami(String a, String b) { for (int i = 0; i < 3; i++) if (qism(a, i) != qism(b, i)) return qism(a, i) > qism(b, i); return false; }
  private static int qism(String v, int i) { String[] x = v.split("\\.", -1); try { return i < x.length ? Integer.parseInt(x[i]) : 0; } catch (NumberFormatException e) { return 0; } }
  private static byte[] oqi(InputStream in) throws IOException { try (InputStream i = in) { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[16384]; for (int n; (n = i.read(b)) > 0; ) o.write(b, 0, n); return o.toByteArray(); } }
  private static String matn(byte[] b) throws IOException { return new String(b, "UTF-8"); }
  private static void yoz(File f, byte[] b) throws IOException { File p = f.getParentFile(); if (!p.isDirectory() && !p.mkdirs() && !p.isDirectory()) throw new IOException("telefon xotirasi to'lgan"); try (FileOutputStream o = new FileOutputStream(f)) { o.write(b); } }
  private static void ochir(File f) { File[] x = f.listFiles(); if (x != null) for (File y : x) ochir(y); f.delete(); }
  private static String sha(byte[] b) { try { StringBuilder s = new StringBuilder(64); for (byte x : MessageDigest.getInstance("SHA-256").digest(b)) s.append(Character.forDigit((x >> 4) & 15, 16)).append(Character.forDigit(x & 15, 16)); return s.toString(); } catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); } }
}
