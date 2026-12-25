// Service Worker: App startet auch offline; Kartenkacheln werden zwischengespeichert.
const VERSION = 'rj-v22';
const TILES = 'rj-tiles-v2'; // alte Kacheln (mit CARTO-Fehlerbild) werden verworfen
const SHELL = ['./', 'index.html', 'style.css', 'review.css', 'manifest.webmanifest', 'js/app.js', 'js/db.js', 'js/util.js', 'js/icons.js', 'js/map.js', 'js/weather.js', 'js/tips.js', 'js/inspire.js', 'vendor/leaflet.js', 'vendor/leaflet.css', 'vendor/images/layers.png', 'vendor/images/layers-2x.png', 'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];
const TILE_HOSTS = /(tile\.openstreetmap\.org|server\.arcgisonline\.com)$/;
const FONT_HOSTS = /^fonts\.(googleapis|gstatic)\.com$/;
const MAX_TILES = 3000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== TILES && k !== 'rj-fonts').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function trimTiles() {
  const c = await caches.open(TILES);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - MAX_TILES; i++) await c.delete(keys[i]);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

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
    const name = tile ? TILES : 'rj-fonts';
    e.respondWith(caches.open(name).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') { c.put(req, res.clone()); if (tile && Math.random() < 0.02) trimTiles(); }
      return res;
    }));
  }
});
