// Service worker: makes the app open instantly and show a friendly page when offline.
// API calls (/api/...) are NEVER cached, so marks, attendance and logins are always live.
const V = 'erp-v7';
const SHELL = ['/', '/index.html', '/dashboard.html', '/style.css', '/intro.js', '/fx.js', '/visual3d.js', '/download.js', '/pwa.js', '/jec-logo.png', '/intro-emblem.png', '/intro-name.png', '/favicon.ico', '/manifest.json', '/icons/icon-32.png', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => Promise.allSettled(SHELL.map(u => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api')) return;
  if (req.mode === 'navigate') {            // pages: network first, cached copy if offline
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(req, c)); return r; })
      .catch(() => caches.match(req).then(r => r || caches.match('/index.html')).then(r => r || new Response(
        '<meta name=viewport content="width=device-width"><body style="font-family:sans-serif;background:#060a1c;color:#eaf0ff;display:grid;place-items:center;height:100vh;margin:0;text-align:center"><div><h2>You are offline</h2><p>Connect to the internet and reload.</p></div>',
        { headers: { 'Content-Type': 'text/html' } }))));
    return;
  }
  e.respondWith(caches.match(req).then(hit => {   // files: instant from cache, refreshed in background
    const net = fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(req, c)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
