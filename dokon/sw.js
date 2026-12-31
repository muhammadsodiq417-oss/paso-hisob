// PASO Do'kon — internetsiz ishlash (service worker).
// Har versiya — bitta butun to'plam: hamma fayli yuklab bo'lingandagina eskisining o'rnini oladi.
const VER = '2.3.0', CACHE = 'dokon-v' + VER, V = '?v=' + VER;
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './styles.css' + V,
  ...['logo', 'core', 'host', 'keys', 'sync', 'logic', 'views', 'views2', 'dash', 'koprik', 'sms', 'pos', 'scan', 'boot'].map(f => `./js/${f}.js${V}`),
  ...['app', 'auth', 'firestore'].map(f => `./lib/fb/firebase-${f}.js`),
  ...['latin', 'cyrillic'].flatMap(s => [600, 700].map(w => `./fonts/montserrat-${s}-${w}-normal.woff2`))];

// Yetishmagan fayllarni oladi va to'plam butunligini qayta tekshiradi. 1.2.2 dagi «Yangilash» hamma «dokon-» keshni o'chiradi:
// endi to'layotgan yangisi ham o'chib ketsa, u shu yerda qaytadan to'ldiriladi (aks holda dastur internetsiz ochilmay qolardi)
const toldir = async () => {
  for (let i = 0; i < 4; i++) {
    const c = await caches.open(CACHE), bor = new Set((await c.keys()).map(r => r.url)), kam = CORE.filter(u => !bor.has(new URL(u, location.href).href)); if (!kam.length) return;
    await c.addAll(kam.map(u => new Request(u, {cache: 'reload'})));
  }
};
self.addEventListener('install', e => e.waitUntil((async () => {
  try { await toldir() } catch (err) { await caches.delete(CACHE); throw err }
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  // faqat o'zining eski keshlarini o'chiradi (PASO hisob keshiga tegmaydi)
  for (const k of await caches.keys()) if (k.startsWith('dokon-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim(); await toldir().catch(() => {});
})()));
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('version.json')) return;   // yangilanish tekshiruvi doim tarmoqdan
  e.respondWith((async () => {
    const c = await caches.open(CACHE), hit = req.mode === 'navigate' ? await c.match('./index.html') : await c.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok && url.pathname.includes('/lib/')) c.put(req, res.clone());   // katta kutubxonalar birinchi kerak bo'lganda saqlanadi
    return res;
  })());
});
