// Service worker do Welly: guarda a app (HTML, scripts, estilos, ícones) para abrir depressa e mesmo com rede
// fraca. Os dados (/api) vão sempre ao servidor e nunca ficam em cache.
const CACHE = 'welly-app-v1';
const SHELL = ['/', '/manifest.webmanifest', '/welly.svg', '/icon-192.png'];

/** Os scripts e estilos que a página inicial pede (têm o nome com versão, por isso podem ficar em cache). */
async function shellAssets() {
  try {
    const html = await (await fetch('/', { cache: 'no-store' })).text();
    return [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  } catch { return []; }
}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => { await c.addAll(SHELL); await c.addAll(await shellAssets()); }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  // Páginas: primeiro a rede (para ter sempre a versão nova); sem rede, a app guardada.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('/', copy)); return res; })
        .catch(() => caches.match('/').then((r) => r || Response.error())),
    );
    return;
  }
  // Ficheiros com nome versionado (/assets/…) e ícones: da cache, e guardados à primeira vez.
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok && (url.pathname.startsWith('/assets/') || /\.(png|svg|webmanifest)$/.test(url.pathname))) {
        const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    })),
  );
});
