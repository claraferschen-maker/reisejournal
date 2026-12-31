// Service Worker: App startet auch offline; Kartenkacheln werden zwischengespeichert.
const TEST = self.registration.scope.includes('/reisejournal-test/');
const PRE = TEST ? 'rjtest-' : 'rj-'; // Testversion und Live-App teilen sich die Adresse: nur eigene Zwischenspeicher anfassen
const VERSION = PRE + 'v33';
const TILES = PRE + 'tiles-v2'; // alte Kacheln (mit CARTO-Fehlerbild) werden verworfen
const SHELL = ['./', 'index.html', 'style.css', 'review.css', 'manifest.webmanifest', 'manifest-test.webmanifest', 'js/app.js', 'js/db.js', 'js/env.js', 'js/backup.js', 'js/vault.js', 'js/util.js', 'js/icons.js', 'js/map.js', 'js/weather.js', 'js/tips.js', 'js/inspire.js', 'vendor/leaflet.js', 'vendor/leaflet.css', 'vendor/images/layers.png', 'vendor/images/layers-2x.png', 'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];
const TILE_HOSTS = /(tile\.openstreetmap\.org|server\.arcgisonline\.com)$/;
const FONT_HOSTS = /^fonts\.(googleapis|gstatic)\.com$/;
const MAX_TILES = 3000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(PRE) && k !== VERSION && k !== TILES && k !== PRE + 'fonts' && k !== PRE + 'shared').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function trimTiles() {
  const c = await caches.open(TILES);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - MAX_TILES; i++) await c.delete(keys[i]);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  // Über das Teilen-Menü von Android (z. B. aus WhatsApp) geschickte Dateien: zwischenlegen, dann die App öffnen
  if (req.method === 'POST' && url.origin === location.origin && url.pathname.endsWith('/share-target')) {
    e.respondWith((async () => {
      try {
        const fd = await req.formData();
        const c = await caches.open(PRE + 'shared');
        for (const k of await c.keys()) await c.delete(k);
        let i = 0;
        for (const f of fd.getAll('files')) {
          if (!(f instanceof File) || !f.size) continue;
          await c.put(new URL(`./shared/${i++}`, self.registration.scope).href, new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name || 'datei') } }));
        }
      } catch (err) { /* App zeigt dann „keine Datei“ */ }
      return Response.redirect(new URL('./#/shared', self.registration.scope).href, 303);
    })());
    return;
  }
  if (req.method !== 'GET') return;

  // Eigene Dateien: erst Netz (für Updates), sonst Cache (offline)
  if (url.origin === location.origin) {
    // no-cache: der Browser fragt immer beim Server nach, statt bis zu 10 Minuten eine alte Kopie zu nehmen
    e.respondWith(fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
    return;
  }
  // Kartenkacheln und Schriften: erst Cache, sonst Netz
  const tile = TILE_HOSTS.test(url.hostname), font = FONT_HOSTS.test(url.hostname);
  if (tile || font) {
    const name = tile ? TILES : PRE + 'fonts';
    e.respondWith(caches.open(name).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') { c.put(req, res.clone()); if (tile && Math.random() < 0.02) trimTiles(); }
      return res;
    }));
  }
});
