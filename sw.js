// MONWORLD service worker: la app abre sin conexión (los datos ya viven en IndexedDB).
const CACHE = 'mw-v2.0.1';
const SHELL = ['./', 'index.html', 'css/main.css', 'js/app.js', 'js/ui.js', 'js/model.js', 'js/logic.js', 'js/nlp.js', 'js/sync.js', 'js/store.js',
  'js/data.js', 'js/remote-supabase.js', 'js/views/hoy.js', 'js/views/calendario.js', 'js/views/proyectos.js', 'js/views/bandeja.js',
  'js/views/revision.js', 'js/views/task.js', 'js/views/capture.js', 'js/views/timegrid.js', 'js/views/rows.js', 'manifest.webmanifest', 'img/icon.svg'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
// Red primero para la app (siempre la última versión), caché si no hay red. Supabase nunca se cachea.
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.hostname.endsWith('supabase.co')) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && (u.origin === location.origin || u.hostname.includes('jsdelivr') || u.hostname.includes('gstatic') || u.hostname.includes('googleapis'))) {
      const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy));
    }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
