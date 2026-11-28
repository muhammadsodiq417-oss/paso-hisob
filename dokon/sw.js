// PASO Do'kon — offline kesh (service worker)
const CACHE = 'dokon-v1.2.2';
const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
const V = '?v=1.2.2';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './styles.css' + V,
  ...['logo', 'core', 'logic', 'views', 'views2', 'pos', 'boot'].map(f => `./js/${f}.js${V}`),
  ...['latin', 'cyrillic'].flatMap(s => [600, 700].map(w => `./fonts/montserrat-${s}-${w}-normal.woff2`))];
const FB_FILES = ['firebase-app.js', 'firebase-firestore.js', 'firebase-auth.js'].map(f => FB + f);

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(CORE);
    await Promise.all(FB_FILES.map(u => c.add(u).catch(() => {})));
    self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    // faqat o'zining eski keshlarini o'chiradi (PASO hisob keshiga tegmaydi)
    for (const k of await caches.keys()) if (k.startsWith('dokon-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting() });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.href.startsWith(FB)) {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); return res })));
    return;
  }
  if (url.origin !== location.origin) return;
  if (url.pathname.endsWith('version.json')) return; // yangilanish tekshiruvi doim tarmoqdan
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)) }
    return res;
  }).catch(async () => (await caches.match(req)) || (await caches.match(req, {ignoreSearch: true})) || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())));
});
