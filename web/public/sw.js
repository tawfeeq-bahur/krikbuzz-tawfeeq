// Krikbuzz Live service worker
//  - app shell: network-first navigation, cached fallback  -> the app opens offline
//  - hashed assets + fonts: cache-first
//  - match snapshot / scorecard API: network-first with cached fallback -> last scorecard offline
//  - push: match starts, wickets and results for followed teams
const VERSION = 'kb-v4';
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/favicon-32.png', '/brand/logo-h.webp'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

const networkFirst = async (req, fallbackUrl) => {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(fallbackUrl || req, res.clone());
    return res;
  } catch {
    const hit = await cache.match(fallbackUrl || req);
    if (hit) return hit;
    throw new Error('offline');
  }
};

const cacheFirst = async (req) => {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  // never store an HTML page under an asset URL: it would blank the app on every reload
  if (res.ok && !res.headers.get('content-type')?.includes('text/html')) cache.put(req, res.clone());
  return res;
};

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') { e.respondWith(networkFirst(req, '/')); return; }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) { e.respondWith(cacheFirst(req)); return; }
  if (/^\/api\/matches\/[^/]+(\/scorecard)?$/.test(url.pathname) || url.pathname === '/api/matches') {
    e.respondWith(networkFirst(req));
  }
});

self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch { data = { title: 'Krikbuzz Live', body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(data.title || 'Krikbuzz Live', {
    body: data.body || '',
    tag: data.tag,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { url: data.url || '/' },
    vibrate: [120, 60, 120],
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.focus().then((w) => (w && 'navigate' in w ? w.navigate(url) : w)).catch(() => self.clients.openWindow(url));
      return self.clients.openWindow(url);
    }),
  );
});
