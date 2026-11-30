/**
 * Service worker de la versión sin servidor. Guarda la aplicación para que
 * abra sin red (los datos están en el navegador; Gemini, el banco y los mapas
 * sí necesitan conexión). Red primero: así una versión nueva entra sola.
 */
const VERSION = '__VERSION__';
const CACHE = `ticket-scanner-sin-servidor-${VERSION}`;
const BASE = new URL('./', self.location).pathname;
const PRECARGA = ['', 'index.html', 'app.js', 'apariencia.css', 'apariencia.js', 'i18n.js', 'pwa.js',
    'sqlite3.wasm', 'ajustes.html', 'vuelta.html', 'manifest.webmanifest', 'icono.svg']
    .map(p => BASE + p);

self.addEventListener('install', (ev) => {
    ev.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECARGA)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (ev) => {
    ev.waitUntil((async () => {
        for (const k of await caches.keys()) if (k.startsWith('ticket-scanner-') && k !== CACHE) await caches.delete(k);
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', (ev) => {
    const req = ev.request;
    const url = new URL(req.url);
    if (req.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
    ev.respondWith((async () => {
        try {
            // no-cache: revalida siempre con el servidor (Pages cachea 10 min).
            const r = await fetch(req, { cache: 'no-cache' });
            if (r.ok) { const c = await caches.open(CACHE); c.put(req, r.clone()); }
            return r;
        } catch (e) {
            const guardado = await caches.match(req, { ignoreSearch: true });
            if (guardado) return guardado;
            throw e;
        }
    })());
});
