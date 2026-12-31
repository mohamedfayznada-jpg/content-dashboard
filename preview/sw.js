/* sw.js — شبكة أولًا لملفات الواجهة والداتا (تحديث فوري، كاش للأوفلاين فقط) */
const VERSION = 'cd-obsidian-2026-12-27a';
const SHELL = [
  './',
  './index.html',
  './agents.html',
  './chain.html',
  './company.html',
  './css/tokens.css?v=20261227f',
  './css/app.css?v=20261227f',
  './fonts.css',
  './js/core.js?v=20261227f',
  './js/jobs.js?v=20261227f',
  './js/ui.js?v=20261227f',
  './js/app.js?v=20261227f',
  './manifest.webmanifest',
  './portrait.jpg',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(VERSION)
      .then(cache => Promise.all(
        SHELL.map(url => fetch(url, { cache: 'reload' }).then(res => {
          if (res && res.ok) return cache.put(url, res);
        }).catch(() => {}))
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // ملفات الخطوط والصور الثابتة: كاش أولًا مع تحديث بالخلفية
  const isImmutable = /\.(woff2?|ttf|png|jpg|jpeg|webp|svg|ico)$/i.test(url.pathname);
  if (isImmutable) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then(cached => {
        const net = fetch(req).then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then(c => c.put(req, copy)).catch(() => {});
          }
          return res;
        }).catch(() => cached);
        return cached || net;
      })
    );
    return;
  }

  // HTML / CSS / JS / JSON: شبكة أولًا مع cache: 'no-cache' لمنع تعليق النسخة القديمة
  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
