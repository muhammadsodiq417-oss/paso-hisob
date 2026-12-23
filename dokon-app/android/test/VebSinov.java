package uz.paso.dokon;

import com.sun.net.httpserver.HttpServer;
import java.io.*;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONObject;

/** Veb sinovlari: haqiqiy HTTP server va haqiqiy fayllar bilan, telefonsiz (android/sinov.sh yurgizadi). */
public class VebSinov {
  static final Map<String, byte[]> sayt = new ConcurrentHashMap<>();                                   // «sayt»dagi fayllar
  static final List<String> olindi = Collections.synchronizedList(new ArrayList<>());                 // so'ralgan yo'llar
  static HttpServer srv; static String manzil;

  static byte[] b(String s) { return s.getBytes(StandardCharsets.UTF_8); }
  static String sha(byte[] x) throws Exception { StringBuilder s = new StringBuilder(); for (byte c : MessageDigest.getInstance("SHA-256").digest(x)) s.append(String.format("%02x", c)); return s.toString(); }
  static final Map<String, byte[]> V1 = new HashMap<>();
  static { V1.put("index.html", b("<h1>1</h1>")); V1.put("js/core.js", b("ver=1")); V1.put("js/pos.js", b("pos")); V1.put("lib/z/r.wasm", new byte[]{0, 97, 115, 109}); V1.put("version.json", b("{\"version\":\"2.0.0\"}")); }

  /** Bitta «telefon»: papkasi va eslab qolgan belgilari qayta ochilganda ham turadi. */
  static class Tel {
    final File d = Files.createTempDirectory("veb").toFile(); final Map<String, String> soz = new HashMap<>(); Map<String, byte[]> ichki = new HashMap<>(V1); Veb v;
    Tel() throws IOException { och(); }
    Veb och() {   // dastur qayta ochildi
      v = new Veb(d, manzil, f -> { byte[] x = ichki.get(f); if (x == null) throw new FileNotFoundException(f); return new ByteArrayInputStream(x); },
        new Veb.Soz() { public String ol(String k) { return soz.getOrDefault(k, ""); } public void yoz(String... kv) { for (int i = 0; i < kv.length; i += 2) soz.put(kv[i], kv[i + 1]); } });
      return v;
    }
    String oqi(String f) throws IOException { InputStream in = v.fayl(f); return in == null ? null : new String(in.readAllBytes(), StandardCharsets.UTF_8); }
    List<String> papkalar() { String[] n = d.list(); if (n == null) return List.of(); Arrays.sort(n); return Arrays.asList(n); }
  }
  /** saytga yangi versiya qo'yadi */
  static void chiqar(String ver, Object... f) throws Exception {
    sayt.clear(); olindi.clear(); for (Map.Entry<String, byte[]> e : V1.entrySet()) sayt.put(e.getKey(), e.getValue());
    for (int i = 0; i < f.length; i += 2) sayt.put((String) f[i], b((String) f[i + 1]));
    JSONObject files = new JSONObject(); for (Map.Entry<String, byte[]> e : sayt.entrySet()) if (!e.getKey().equals("version.json")) files.put(e.getKey(), sha(e.getValue()));
    sayt.put("version.json", b(new JSONObject().put("version", ver).put("files", files).toString()));
  }
  static void teng(Object a, Object k, String n) { if (!Objects.equals(a, k)) throw new AssertionError(n + ": kutilgan " + k + ", chiqdi " + a); }
  interface Ish { void qil() throws Exception; }
  static String xato(Ish i) throws Exception { try { i.qil(); } catch (IOException e) { return e.getMessage(); } return "xato chiqmadi"; }

  static final Map<String, Ish> S = new LinkedHashMap<>();
  static {
    S.put("ichidagi fayllar beriladi, papkadan tashqariga yo'l yo'q", () -> {
      Tel t = new Tel(); teng(t.v.versiyasi(), "2.0.0", "versiya"); teng(t.oqi(""), "<h1>1</h1>", "bosh sahifa"); teng(t.oqi("js/core.js"), "ver=1", "js"); teng(t.oqi("yo'q.js"), null, "yo'q fayl");
      for (String y : new String[]{"../soz.xml", "js/../../x", "/etc/passwd", ".git/config", "a//b", "js\\core.js"}) teng(t.oqi(y), null, y);
      teng(Veb.tur("index.html") + Veb.tur("a/b.wasm") + Veb.tur("f.woff2") + Veb.tur("x"), "text/htmlapplication/wasmfont/woff2application/octet-stream", "turlari");
    });
    S.put("yangilanish: faqat o'zgargan fayl olinadi, qayta ochilganda ham yangisi", () -> {
      Tel t = new Tel(); chiqar("2.0.1", "index.html", "<h1>2</h1>", "js/yangi.js", "y"); teng(t.v.versiya().getString("version"), "2.0.1", "saytdagi versiya"); olindi.clear();
      t.v.yangila(); teng(new TreeSet<>(olindi), new TreeSet<>(List.of("version.json", "index.html", "js/yangi.js")), "olingan fayllar");
      teng(t.oqi(""), "<h1>2</h1>", "yangi sahifa"); teng(t.oqi("js/pos.js"), "pos", "o'zgarmagani"); teng(t.oqi("js/yangi.js"), "y", "yangi fayl"); teng(new JSONObject(t.oqi("version.json")).getString("version"), "2.0.1", "ichidagi versiya");
      t.och(); teng(t.oqi(""), "<h1>2</h1>", "qayta ochilganda"); teng(t.v.versiyasi(), "2.0.1", "versiyasi"); teng(t.papkalar(), List.of("2.0.1"), "ortiqcha papka yo'q");
      teng(xato(() -> t.v.yangila()), "eng so'nggi versiya o'rnatilgan", "ikkinchi marta");
    });
    S.put("fayl buzuq kelsa eskisi butun qoladi", () -> {
      Tel t = new Tel(); chiqar("2.0.1", "index.html", "<h1>2</h1>"); sayt.put("index.html", b("<h1>yarmi"));
      teng(xato(() -> t.v.yangila()), "fayllar to'liq yuklanmadi", "xato"); teng(t.oqi(""), "<h1>1</h1>", "eskisi"); t.och(); teng(t.oqi(""), "<h1>1</h1>", "qayta ochilganda"); teng(t.papkalar(), List.of(), "chala papka qolmaydi");
      sayt.remove("index.html"); teng(xato(() -> t.v.yangila()), "sayt javob bermadi (404)", "fayl yo'q");
    });
    S.put("internet yo'q bo'lsa tushunarli xato", () -> {
      Tel t = new Tel(); String m = manzil; try { manzil = "http://127.0.0.1:1/"; t.och(); teng(xato(() -> t.v.versiya()), "internet yo'q", "xato"); } finally { manzil = m; }
    });
    S.put("ro'yxatdagi yo'l papkadan chiqsa yoki summa noto'g'ri bo'lsa olinmaydi", () -> {
      for (String y : new String[]{"../../x.js", "/x.js", "a/../../b"}) {
        Tel t = new Tel(); chiqar("2.0.1", "index.html", "<h1>2</h1>"); JSONObject v = new JSONObject(new String(sayt.get("version.json"), StandardCharsets.UTF_8)); v.getJSONObject("files").put(y, sha(b("x"))); sayt.put("version.json", b(v.toString()));
        teng(xato(() -> t.v.yangila()), "fayllar ro'yxati buzilgan", y); teng(t.oqi(""), "<h1>1</h1>", "eskisi");
      }
      Tel t = new Tel(); chiqar("../../2.0.1", "index.html", "x"); teng(xato(() -> t.v.yangila()), "eng so'nggi versiya o'rnatilgan", "versiya nomi"); chiqar("9.9.9/..", "index.html", "x"); teng(xato(() -> t.v.yangila()), "fayllar ro'yxati buzilgan", "versiya nomi 2");
    });
    S.put("yangisi ikki marta ochilmasa eskisi qaytadi va u qayta taklif qilinmaydi", () -> {
      Tel t = new Tel(); chiqar("2.0.1", "index.html", "buzuq"); t.v.yangila(); teng(t.v.sinash(), true, "kuzatiladi");           // 1-urinish
      t.och(); teng(t.oqi(""), "buzuq", "ikkinchi urinish"); t.v.sinash(); t.och(); teng(t.oqi(""), "<h1>1</h1>", "eskisi qaytdi"); teng(t.v.sinash(), false, "o'zinikini kuzatmaydi");
      teng(t.v.versiya().getString("version"), "2.0.0", "taklif qilinmaydi"); chiqar("2.0.2", "index.html", "tuzatilgan"); teng(t.v.versiya().getString("version"), "2.0.2", "keyingisi taklif qilinadi"); t.v.yangila(); teng(t.oqi(""), "tuzatilgan", "keyingisi");
    });
    S.put("ochilgan versiya keyin ham qoladi, ochilmagani shu zahoti almashadi", () -> {
      Tel t = new Tel(); chiqar("2.0.1", "index.html", "yaxshi"); t.v.yangila(); for (int i = 0; i < 5; i++) { t.v.sinash(); t.v.ochildi(); t.och(); } teng(t.oqi(""), "yaxshi", "besh marta ochilganda");
      t.v.ochilmadi(); teng(t.oqi(""), "<h1>1</h1>", "vaqt tugadi"); t.och(); teng(t.oqi(""), "<h1>1</h1>", "qayta ochilganda");
    });
    S.put("yangi APK o'rnatilsa uning ichidagisi ishlaydi, eski yuklangani o'chadi", () -> {
      Tel t = new Tel(); chiqar("2.0.1", "index.html", "saytdan"); t.v.yangila(); t.v.ochildi(); t.ichki.put("index.html", b("apk 2.1")); t.ichki.put("version.json", b("{\"version\":\"2.1.0\"}"));
      t.och(); teng(t.oqi(""), "apk 2.1", "APK ichidagisi"); teng(t.v.versiyasi(), "2.1.0", "versiya"); teng(t.papkalar(), List.of(), "eski papka o'chdi");
    });
    S.put("yuklangan papka yo'qolgan bo'lsa ham dastur ochiladi", () -> {
      Tel t = new Tel(); chiqar("2.0.1", "index.html", "saytdan"); t.v.yangila(); t.v.ochildi(); Files.delete(new File(t.d, "2.0.1/index.html").toPath()); t.och(); teng(t.oqi(""), "<h1>1</h1>", "ichidagisi"); teng(t.v.versiya().getString("version"), "2.0.1", "qayta taklif qilinadi");
    });
  }

  public static void main(String[] a) throws Exception {
    srv = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0); manzil = "http://127.0.0.1:" + srv.getAddress().getPort() + "/dokon/";
    srv.createContext("/dokon/", x -> { String f = x.getRequestURI().getPath().substring(7); olindi.add(f); byte[] d = sayt.get(f); x.sendResponseHeaders(d == null ? 404 : 200, d == null || d.length == 0 ? -1 : d.length); if (d != null) x.getResponseBody().write(d); x.close(); });
    srv.setExecutor(java.util.concurrent.Executors.newCachedThreadPool()); srv.start();
    int ok = 0; for (Map.Entry<String, Ish> e : S.entrySet()) try { e.getValue().qil(); ok++; System.out.println("o'tdi    " + e.getKey()); } catch (Throwable x) { System.out.println("YIQILDI " + e.getKey() + "\n         " + x); }
    System.out.println("VebSinov: " + ok + "/" + S.size() + " o'tdi"); srv.stop(0); System.exit(ok == S.size() ? 0 : 1);
  }
}
