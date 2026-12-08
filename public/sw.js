const BUILD = '__BUILD__';
const C = 'lwn-' + BUILD;
const SHELL = ['./', './manifest.json', './icon-192.png', './logo.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let u;
  try { u = new URL(req.url); } catch (err) { return; }
  if (u.origin !== self.location.origin) return;
  // the build stamp check must always hit the network
  if (u.pathname.endsWith('/version.json')) return;
  // page loads: network first so a new build always arrives, cache as offline fallback
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => {
      const cp = res.clone();
      caches.open(C).then(c => c.put(req, cp)).catch(() => {});
      return res;
    }).catch(() => caches.match(req).then(hit => hit || caches.match('./'))));
    return;
  }
  // assets: network first, fall back to the cached copy when offline
  e.respondWith(fetch(req).then(res => {
    if (res && res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put(req, cp)).catch(() => {}); }
    return res;
  }).catch(() => caches.match(req).then(hit => hit || caches.match(req, { ignoreSearch: true }))));
});
