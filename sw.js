// Change VERSION whenever any file changes, so installed copies pick up the update.
const VERSION = 'azkar-5';
const FILES = [
  './', 'index.html', 'style.css', 'data.js', 'app.js', 'manifest.webmanifest',
  'Amiri-Regular.ttf', 'AmiriQuran-Regular.ttf',
  'icon-192.png', 'icon-512.png', 'maskable-512.png', 'apple-180.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('azkar-') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Saved copy first: opens instantly and needs no network.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(e.request, { ignoreSearch: true })
      || (e.request.mode === 'navigate' && await cache.match('index.html'));
    return hit || fetch(e.request);
  })());
});
