// PASO — offline kesh (service worker)
const CACHE = 'paso-v1.4.0';
const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
const CORE = ['./', './index.html', './lazer.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png',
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
    for (const k of await caches.keys()) if (k.startsWith('paso-') && k !== CACHE) await caches.delete(k); // do'kon keshiga tegmaydi
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Firebase kutubxonalari: avval keshdan
  if (url.href.startsWith(FB)) {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); return res })));
    return;
  }
  if (url.origin !== location.origin) return; // Firestore, Telegram — to'g'ridan-to'g'ri
  if (url.pathname.includes('/dokon/')) return; // PASO Do'kon o'z service worker'iga ega
  // Ilova fayllari: avval tarmoq (yangilanish uchun), bo'lmasa kesh
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)) }
    return res;
  }).catch(async () => (await caches.match(req)) || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())));
});
