// Installed app support for the POS, kitchen, customer display and driver screens.
// Only build files (hashed, never change), icons, menu photos, the face models and the time clock page are cached: signed-in pages and the API always go to
// the server, so nothing private or stale stays on a shared tablet. With no connection a page shows /offline.html
// instead of the browser's error; a till that is already open keeps working and resends unsent sales (lib/posOutbox.ts).
const VERSION = 'v2';
const STATIC = `static-${VERSION}`;
const OFFLINE = '/offline.html';
const cacheable = (url) => url.origin === self.location.origin && (url.pathname.startsWith('/_astro/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/media/products/') || url.pathname.startsWith('/vendor/') || url.pathname === '/favicon.svg');

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(STATIC).then((c) => c.addAll([OFFLINE, '/icons/pos-192.png', '/favicon.svg'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
    e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== STATIC).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    // The time clock opens with no connection too (its punches queue on the device): the last copy of the page
    if (req.mode === 'navigate' && url.pathname === '/kiosk') {
        e.respondWith(fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(STATIC).then((c) => c.put('/kiosk', copy)); } return res; })
            .catch(() => caches.match('/kiosk').then((hit) => hit || caches.match(OFFLINE))));
        return;
    }
    if (req.mode === 'navigate') {
        e.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
        return;
    }
    if (!cacheable(url)) return;
    e.respondWith(caches.open(STATIC).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok && res.type === 'basic') c.put(req, res.clone());
        return res;
    }));
});
