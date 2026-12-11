const CACHE = 'asah-v4'; // naikkan angkanya (v2, v3…) kalau mau paksa refresh cache
const SHELL = ['./', 'index.html', 'sync.js', 'manage.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (url.pathname.startsWith('/api/')) return;                       // sinkron: selalu langsung ke jaringan
  if (url.hostname === 'generativelanguage.googleapis.com') return;   // Gemini: jangan di-cache

  // Halaman & file sendiri: jaringan dulu (supaya update langsung terlihat), cache kalau offline
  if (url.origin === location.origin) {
    e.respondWith(fetch(req).then(r => {
      const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return r;
    }).catch(() => caches.match(req).then(m => m || caches.match('index.html'))));
    return;
  }
  // Tailwind CDN & Google Fonts: cache dulu, perbarui di belakang
  e.respondWith(caches.match(req).then(m => {
    const net = fetch(req).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return r; }).catch(() => m);
    return m || net;
  }));
});
