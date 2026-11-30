/* streamOX · service worker mínimo
   - Cachea solo el "cascarón" de la app (HTML, CSS, JS, íconos) para abrir rápido y funcionar como app instalada.
   - NO toca Supabase, TMDB, video, HLS ni ningún otro dominio: todo lo externo va directo a la red. */
const V = 'streamOX-shell-v19';
const SHELL = ['./', './index.html', './manifest.webmanifest', './assets/logo.svg', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;      // dominios externos: red directa
  if (r.headers.has('range')) return;                                  // nunca interceptar video
  if (r.mode === 'navigate') {                                         // HTML: red primero, caché si no hay conexión
    e.respondWith(fetch(r).then(res => { caches.open(V).then(c => c.put('./index.html', res.clone())); return res; })
      .catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(r).then(hit => {                          // assets: caché + actualización en segundo plano
    const net = fetch(r).then(res => { if (res.ok) caches.open(V).then(c => c.put(r, res.clone())); return res; }).catch(() => hit);
    return hit || net;
  }));
});
