/* sw.js — نسخة ٢: شبكة الأول، كاش احتياطي */
const VERSION = 'cd3-v3d-2026-12-22b';
const SHELL = [
  './', './index.html', './css/app.css', './js/core.js', './js/ui.js', './js/views.js', './js/boot.js',
  './fonts.css', './manifest.webmanifest', './company.html', './js/company-core.js', './js/company-ui.js',
  '../portrait.jpg', '../icon-192.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).catch(() => { }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-store' })
      .then(res => { const cp = res.clone(); caches.open(VERSION).then(c => c.put(req, cp)).catch(() => { }); return res; })
      .catch(() => caches.match(req))
  );
});
