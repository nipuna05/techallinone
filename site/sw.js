// App shell is cached for offline use; data files use network-first so news stays fresh.
const V = 'taio-v1', SHELL = ['./', 'index.html', 'style.css', 'app.js', 'lab.js', 'manifest.webmanifest', 'icons/icon.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const net = /\/(data|rss)\//.test(u.pathname) || /\.(js|css|html)$/.test(u.pathname) || u.pathname.endsWith('/');
  e.respondWith(net
    ? fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request))
    : caches.match(e.request).then(m => m || fetch(e.request)));
});
