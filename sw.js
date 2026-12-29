// Guarda la app (nunca los datos) para que abra al instante. Primero la red, luego la copia.
const COPIA = 'finanzas-2026-12-29.17';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('finanzas-') && x !== COPIA).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/version.js') && url.search) return;
  // no-cache: pregunta siempre al servidor, para no quedarse con archivos antiguos.
  e.respondWith(fetch(url.href, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(COPIA).then(x => x.put(e.request, c))); }
    return r;
  }).catch(async () => (await caches.match(e.request)) || (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
