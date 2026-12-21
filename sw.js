importScripts('https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.23.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyA__vW3RPMCMD9y1Uh7KvyBDDUXO9qXreY',
  authDomain: 'delta-perf.firebaseapp.com',
  projectId: 'delta-perf',
  storageBucket: 'delta-perf.firebasestorage.app',
  messagingSenderId: '335271116250',
  appId: '1:335271116250:web:f8a26e13f1e248a42814e3'
});

firebase.messaging().onBackgroundMessage(payload => {
  const data = payload.data || {};
  const targetUrl = data.url
    ? new URL(data.url, self.registration.scope).href
    : self.registration.scope;
  return self.registration.showNotification(data.title || 'Nouveau message de votre coach', {
    body: data.body || 'Ouvre DELTA pour lire ton message.',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    tag: data.messageId || 'delta-coach-message',
    data: { url: targetUrl }
  });
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || self.registration.scope;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
    for (const client of windows) {
      if ('focus' in client) {
        client.navigate(targetUrl);
        return client.focus();
      }
    }
    return self.clients.openWindow(targetUrl);
  }));
});

const CACHE = 'delta-performance-ad716a118012';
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
