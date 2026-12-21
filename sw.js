const CACHE = 'delta-performance-21a4db432d11';
const CACHE_PREFIX = 'delta-performance-';
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(
  caches.keys()
    .then(keys => Promise.all(keys
      .filter(key => (key === 'delta-v2' || key.startsWith(CACHE_PREFIX)) && key !== CACHE)
      .map(key => caches.delete(key))))
    .then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then(async response => {
      if (response.ok && response.type === 'basic') {
        try {
          await (await caches.open(CACHE)).put(req, response.clone());
        } catch (_) {}
      }
      return response;
    }).catch(async () => {
      const cached = await (await caches.open(CACHE)).match(req);
      return cached || Response.error();
    })
  );
});
