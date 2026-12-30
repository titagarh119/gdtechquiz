/* Caches only the app shell. API calls (POST to Apps Script) are never cached or queued. */
const CACHE = 'gdta-v2';
const SHELL = ['./', 'index.html', 'offline.html', 'css/style.css', 'js/config.js', 'js/app.js', 'js/home.js', 'manifest.json', 'assets/icon-192.png', 'assets/hero.webp'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  /* Network first, so updates appear immediately; cache is the fallback. */
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('offline.html') : Response.error()))));
});
