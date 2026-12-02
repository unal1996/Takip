/* Öğretmen Takip - service worker
   Uygulama dosyalarını önbelleğe alır; internet olmadan açılmasını sağlar.
   Öğrenci verileri burada DEĞİL, tarayıcının IndexedDB veri tabanında durur.
   Uygulamayı güncellediğinizde aşağıdaki sürüm numarasını artırın. */
const CACHE = 'ogretmen-takip-v1.0.1';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.indexOf('ogretmen-takip-') === 0 && k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // dış sitelere hiç dokunma
  // Sayfa açılışı: önce internet, olmazsa önbellek. Önbellek boşalmışsa bile asla boş yanıt dönme.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./'))
          .then((hit) => hit || new Response('Çevrimdışı ve önbellek boş. İnternete bağlanıp tekrar deneyin.', {
            status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          })))
    );
    return;
  }
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).catch(() => new Response('', { status: 504 }));
    })
  );
});
