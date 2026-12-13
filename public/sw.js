// Service worker: makes the app open instantly and show a friendly page when offline.
// API calls (/api/...) are NEVER cached, so marks, attendance and logins are always live.
const V = 'erp-v20';
const SHELL = ['/', '/index.html', '/dashboard.html', '/style.css', '/style.css?v=19', '/intro.js', '/intro.js?v=18', '/fx.js', '/visual3d.js', '/download.js', '/pwa.js', '/jec-logo.png', '/intro-emblem.png', '/intro-name.png', '/favicon.ico', '/manifest.json', '/icons/icon-32.png', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => Promise.allSettled(SHELL.map(u => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api')) return;
  if (req.mode === 'navigate' || /\.(html|css|js)$/i.test(url.pathname)) { // app shell & assets: network first so updates apply immediately
    e.respondWith(fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(req, c)); } return r; })
      .catch(() => caches.match(req).then(r => r || (req.mode === 'navigate' ? caches.match('/index.html') : null)).then(r => r || new Response(
        req.mode === 'navigate' ? '<meta name=viewport content="width=device-width"><body style="font-family:sans-serif;background:#060a1c;color:#eaf0ff;display:grid;place-items:center;height:100vh;margin:0;text-align:center"><div><h2>You are offline</h2><p>Connect to the internet and reload.</p></div>' : '',
        { status: req.mode === 'navigate' ? 200 : 503, headers: { 'Content-Type': req.mode === 'navigate' ? 'text/html' : 'text/plain' } }))));
    return;
  }
  e.respondWith(caches.match(req).then(hit => {   // files: instant from cache, refreshed in background
    const net = fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(req, c)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
