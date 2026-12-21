/* service worker: شبكة الأول للصفحة والبيانات، وكاش احتياطي لو مفيش نت.
   أي نسخة جديدة بتاخد السيطرة فورًا وتمسح كاش النسخ القديمة. */
const VERSION = 'cd-v99-2026-12-20';
const SHELL = [
  './', './index.html', '../app.css?v=42', '../app.js?v=48', '../upd.js?v=3', '../production.js?v=42', '../db.js?v=4',
  '../fonts.css?v=1', '../fonts/lemonada-bold-arabic.woff2', '../fonts/lemonada-bold-latin.woff2',
  '../manifest.webmanifest', '../logo-gold.png', '../card.jpg', '../icon-192.png', '../icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(VERSION).then(c => c.addAll(SHELL)).catch(()=>{}).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() => self.clients.matchAll({type:'window'}))
      .then(cs => cs.forEach(c => c.postMessage({type:'SW_ACTIVE', version:VERSION})))
  );
});

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // الصفحة: من الشبكة الأول عشان أي تحديث يوصل فورًا
  if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html')) {
    e.respondWith(
      fetch(req, {cache:'no-store'}).then(res => {
        const copy = res.clone();
        caches.open(VERSION).then(c => c.put(req, copy)).catch(()=>{});
        return res;
      }).catch(() => caches.match(req).then(hit => hit || caches.match('./index.html')))
    );
    return;
  }

  // بيانات JSON: شبكة الأول، وكاش احتياطي
  if (url.pathname.endsWith('.json')) {
    e.respondWith(
      fetch(req, {cache:'no-store'}).then(res => {
        const copy = res.clone();
        caches.open(VERSION).then(c => c.put(req, copy)).catch(()=>{});
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // الكود (js/css): شبكة الأول — عشان أي نسخة جديدة توصل فورًا مش تعلق على كاش قديم
  if (url.pathname.endsWith('.js') || url.pathname.endsWith('.css')) {
    e.respondWith(
      fetch(req, {cache:'no-store'}).then(res => {
        const copy = res.clone();
        caches.open(VERSION).then(c => c.put(req, copy)).catch(()=>{});
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // الصور والخطوط والوسائط: كاش الأول (سريع ومش بيتغيّر)
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)).catch(()=>{}); }
      return res;
    }))
  );
});
