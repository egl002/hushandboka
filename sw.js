// Øk versjonen når noe endres. Nett først, lagret kopi når det ikke er dekning.
const V = 'hushandboka-5';
const FILES = ['./', 'app.css', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', ...['app', 'db', 'files', 'guide', 'logic', 'pdf', 'prep', 'sync'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('hushandboka-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => { if (res.redirected && r.mode === 'navigate') return Response.redirect(res.url); if (res.ok && !res.redirected) { const c = res.clone(); e.waitUntil(caches.open(V).then(x => x.put(r, c))); } return res; })
    .catch(() => caches.open(V).then(c => c.match(r, { ignoreSearch: true })).then(m => m || (r.mode === 'navigate' ? caches.match('./') : Response.error()))));
});
