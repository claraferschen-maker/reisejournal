// Reisejournal – App-Logik
import { db, STORES, GLOBAL, dbInfo } from './db.js';
import * as W from './weather.js';
import * as T from './tips.js';
import * as I from './inspire.js';
import * as B from './backup.js';
import { vault } from './vault.js';
import { ls, TEST, SHARED_CACHE } from './env.js';
import * as U from './util.js';
import { ico, CATS, EXP_CATS, MOODS } from './icons.js';
import { makeMap, pinIcon, photoIcon, meIcon, ROUTE_COLORS } from './map.js';

const { esc } = U;
const L = window.L;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $('#app');
const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'DKK', 'SEK', 'NOK', 'PLN', 'CZK', 'HUF', 'HRK', 'TRY', 'MAD', 'EGP', 'AED', 'THB', 'JPY', 'AUD', 'CAD', 'MXN'];
const TABS = [['overview', 'Übersicht', 'home'], ['map', 'Karte', 'map'], ['places', 'Orte', 'pin'], ['journal', 'Tagebuch', 'book'], ['photos', 'Fotos', 'image']];

let route = parseHash();
let D = null;            // Daten der geöffneten Reise
let maps = [];           // Karten der aktuellen Ansicht
let tripMap = null;
let renderId = 0;
let FORM = null;         // aktives Formular
let LB = null;           // Foto-Ansicht
let installPrompt = null;
let persistAsked = false;
const APP_VERSION = 35;
const ui = { insp: (() => { try { return JSON.parse(ls.getItem('rj.insp')) || {}; } catch { return {}; } })(), placeFilter: 'all', placeQuery: '', expAll: false, focus: null, focusRoute: null };

// ---------- kleine Bausteine ----------
const urls = new Map();
const VID_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#0b3440"/><path d="M26 22l18 10-18 10z" fill="#fff"/></svg>';
function purl(p, full) {
  const k = p.id + (full ? 'f' : 't');
  let u = urls.get(k);
  if (!u) { u = URL.createObjectURL(full ? p.blob : (p.thumb || (p.video ? new Blob([VID_SVG], { type: 'image/svg+xml' }) : p.blob))); urls.set(k, u); }
  return u;
}
function killMap(m) { try { m.stop(); m.remove(); } catch { /* schon entfernt */ } }
function fixSize(m) { setTimeout(() => { if (m._loaded && m.getContainer().isConnected) m.invalidateSize(); }, 320); }
function dropUrls(id) { for (const s of ['f', 't']) { const u = urls.get(id + s); if (u) { URL.revokeObjectURL(u); urls.delete(id + s); } } }

let toastT;
function toast(msg, ms = 2800) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
}
const stars = n => `<span class="stars" role="img" aria-label="${n} von 5 Sternen">${[1, 2, 3, 4, 5].map(i => ico('star', i <= n ? 'fill' : 'fill off')).join('')}</span>`;
const initials = s => (s || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const stat = (v, l) => `<div><b>${esc(String(v))}</b><span>${esc(l)}</span></div>`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const fill = (sel, v) => { const el = $(sel); if (el && !el.value.trim() && v) el.value = v; };
const ll = o => o && o.lat != null ? { lat: o.lat, lng: o.lng } : null;
const geoErr = e => ({ 1: 'Zugriff auf den Standort wurde nicht erlaubt', 2: 'Position nicht verfügbar', 3: 'Zeitüberschreitung' })[e?.code] || 'unbekannter Fehler';
const defDate = () => !D ? U.today() : U.today() > D.t.end ? D.t.end : U.today();
function agoText(n) {
  if (n <= 0) return 'Heute zurückgekehrt';
  if (n === 1) return 'Gestern zurückgekehrt';
  if (n < 45) return `Vor ${n} Tagen`;
  if (n < 365) return `Vor ${Math.round(n / 30)} Monaten`;
  const y = Math.round(n / 365);
  return y === 1 ? 'Vor einem Jahr' : `Vor ${y} Jahren`;
}
function persistOnce() { if (!persistAsked) { persistAsked = true; navigator.storage?.persist?.().catch(() => {}); } }

// Titelbild ohne Foto: gezeichnetes Küstenmotiv
const PALS = [ // Himmel oben, Himmel unten, Sonne, Meer oben, Meer unten, Sand hell, Sand dunkel, Segel
  ['#7fd6f2', '#dcf6fb', '#ffd66b', '#3fd6cb', '#0b98a6', '#fdebc9', '#f2d29d', '#ff8a6b'],
  ['#ff9f80', '#ffe0c2', '#fff1cf', '#33c9c1', '#0a7e93', '#fbe4c0', '#ecc48f', '#ffffff'],
  ['#9ee6e0', '#effcfa', '#ffcf5c', '#4dd3c9', '#138aa0', '#fff0d4', '#f3d6a6', '#ff7a59'],
  ['#8cc8f5', '#e6f5ff', '#fff4c2', '#28c4c8', '#0b6f93', '#fde8c6', '#efcb96', '#ffb347']
];
function poster(seed = '') {
  let h = 7; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [s1, s2, sun, sea1, sea2, l1, l2, sail] = PALS[h % PALS.length];
  const g = 'p' + (h % 1e6);
  const sx = 200 + (h % 50), bx = 112 + (h % 36);
  return `<svg class="cover" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="${g}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s1}"/><stop offset="1" stop-color="${s2}"/></linearGradient><linearGradient id="${g}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sea1}"/><stop offset="1" stop-color="${sea2}"/></linearGradient></defs>
<rect width="400" height="260" fill="url(#${g}a)"/>
<circle cx="${sx}" cy="72" r="48" fill="${sun}" opacity=".3"/><circle cx="${sx}" cy="72" r="30" fill="${sun}"/>
<path d="M${sx - 120} 56q6-7 12 0q6-7 12 0M${sx - 88} 42q5-6 10 0q5-6 10 0" stroke="#24606b" stroke-opacity=".55" stroke-width="2.4" fill="none" stroke-linecap="round"/>
<path d="M0 108q30-10 60-2t70 0 80-4 60 2 70-4 60 2V128H0Z" fill="#fff" opacity=".35"/>
<rect y="120" width="400" height="140" fill="url(#${g}b)"/>
<path d="M-10 140q20-8 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0M10 162q20-8 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0M-10 186q20-8 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0" stroke="#fff" stroke-opacity=".35" stroke-width="2.4" fill="none" stroke-linecap="round"/>
<path d="M${bx} 148h46l-7 10h-32z" fill="#fff"/><path d="M${bx + 23} 146V100l22 46z" fill="${sail}"/><path d="M${bx + 20} 146V108l-16 38z" fill="#fff" opacity=".92"/>
<path d="M0 260V214C80 196 170 202 250 220S360 236 400 222V260Z" fill="${l1}"/>
<path d="M0 214C80 196 170 202 250 220S360 236 400 222" stroke="#fff" stroke-width="5" stroke-opacity=".8" fill="none" stroke-dasharray="14 8" stroke-linecap="round"/>
<path d="M0 260V238C100 228 190 236 280 250S370 256 400 252V260Z" fill="${l2}" opacity=".55"/>
<g transform="translate(-44 0)"><path d="M352 246C348 222 342 196 326 172" stroke="#a26b45" stroke-width="7" fill="none" stroke-linecap="round"/>
<path d="M326 172c-18-14-42-12-54 0 20-4 36-2 54 0zM326 172c-4-20-22-32-40-30 16 6 28 16 40 30zM326 172c10-18 30-26 48-20-18 2-34 10-48 20zM326 172c18-8 40-2 50 12-18-8-34-10-50-12zM326 172c2-20 14-34 30-38-12 10-22 22-30 38z" fill="#2fae7a"/>
<circle cx="321" cy="176" r="4" fill="#7a4a2c"/><circle cx="330" cy="177" r="4" fill="#7a4a2c"/></g>
</svg>`;
}
const coverHtml = (t, p) => p ? `<img class="cover" src="${purl(p, true)}" alt="">` : poster(t.id + t.title);

// ---------- Sheets, Dialoge ----------
const sheets = [];
function openSheet(html, { onClose } = {}) {
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  bg.style.zIndex = 2000 + sheets.length;
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  bg.addEventListener('click', e => { if (e.target === bg) closeSheet(s); });
  document.body.append(bg);
  const s = { el: bg, onClose, maps: [] };
  sheets.push(s);
  document.body.style.overflow = 'hidden';
  return s;
}
function closeSheet(s = sheets[sheets.length - 1]) {
  const i = sheets.indexOf(s);
  if (i < 0) return;
  sheets.splice(i, 1);
  s.maps.forEach(killMap);
  s.el.remove();
  if (!sheets.length && !LB) document.body.style.overflow = '';
  const cb = s.onClose; s.onClose = null; cb?.();
}
function closeAll() { while (sheets.length) closeSheet(); closeLightbox(); }
function ask(text, ok = 'Löschen', danger = true, only = false) {
  return new Promise(res => {
    const s = openSheet(`<div class="sheet-body"><p style="font-size:17px;margin:6px 0 2px;white-space:pre-line">${esc(text)}</p></div><div class="sheet-foot">${only ? '' : '<button class="btn" data-no>Abbrechen</button>'}<button class="btn ${danger ? 'primary' : 'sea'}" data-yes>${esc(ok)}</button></div>`, { onClose: () => res(false) });
    s.el.querySelector('[data-yes]').onclick = () => { s.onClose = null; closeSheet(s); res(true); };
    const no = s.el.querySelector('[data-no]'); if (no) no.onclick = () => closeSheet(s);
  });
}
const head = t => `<div class="sheet-head"><h2>${esc(t)}</h2><button type="button" class="icon-btn" data-act="closeSheet" aria-label="Schließen">${ico('close')}</button></div>`;

// Ohne Dateityp bietet Android nur Kamera und Galerie an. Mit diesen Typen öffnet sich die Dateiauswahl („Downloads“ usw.).
const DOCS = '.zip,.html,.htm,application/zip,application/x-zip-compressed,text/html,application/octet-stream';
function pickFiles(accept = 'image/*', multiple = true) {
  return new Promise(res => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.multiple = multiple; inp.style.display = 'none';
    if (accept) inp.accept = accept;
    document.body.append(inp);
    inp.addEventListener('change', () => { res([...inp.files]); inp.remove(); });
    inp.addEventListener('cancel', () => { res([]); inp.remove(); });
    inp.click();
  });
}

// Video: Datei unverändert speichern, dazu ein Vorschaubild aus der ersten Sekunde
function processVideo(file) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    const url = URL.createObjectURL(file);
    let done = false;
    const finish = thumb => {
      if (done) return; done = true;
      const out = { blob: file, thumb, w: v.videoWidth || 0, h: v.videoHeight || 0, takenAt: file.lastModified || Date.now(), video: true, mime: file.type || 'video/mp4', name: file.name || '', dur: isFinite(v.duration) ? Math.round(v.duration) : 0 };
      URL.revokeObjectURL(url); v.removeAttribute('src'); v.load();
      resolve(out);
    };
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.onloadeddata = () => { try { v.currentTime = Math.min(0.5, (v.duration || 1) / 2); } catch { finish(null); } };
    v.onseeked = () => {
      const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight, 1));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(v.videoWidth * k)); c.height = Math.max(1, Math.round(v.videoHeight * k));
      try { c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); c.toBlob(b => finish(b), 'image/jpeg', 0.8); } catch { finish(null); }
    };
    v.onerror = () => finish(null); // Vorschau nicht möglich (z. B. HEVC-Format) – das Video wird trotzdem gespeichert
    setTimeout(() => finish(null), 8000);
    v.src = url;
  });
}
const isVid = p => !!p?.video;
const VID_EXT = /\.(mp4|m4v|mov|3gp|3g2|mkv|webm|avi)$/i;
const isVideoFile = f => (f.type || '').startsWith('video/') || (!f.type && VID_EXT.test(f.name || ''));
const fDur = s => s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '';

async function addPhotos(files, tripId, link = {}) {
  if (!files.length) return [];
  const ids = []; let geo = 0, bad = 0, lastErr = null;
  for (let i = 0; i < files.length; i++) {
    const what = isVideoFile(files[i]) ? 'Video' : 'Foto';
    toast(files.length > 1 ? `${what} ${i + 1} von ${files.length} wird gespeichert …` : `${what} wird gespeichert …`, 60000);
    try {
      const r = isVideoFile(files[i]) ? await processVideo(files[i]) : await U.processPhoto(files[i]);
      const p = { id: U.uid(), tripId, caption: '', comments: [], ...r, ...link };
      if (p.lat == null) { delete p.lat; delete p.lng; } else geo++;
      await db.put('photos', p);
      ids.push(p.id);
    } catch (err) { bad++; lastErr = err; console.error(err); }
  }
  const nv = files.filter(isVideoFile).length;
  if (bad) {
    const why = !lastErr ? '' : lastErr.name === 'QuotaExceededError' ? 'Der Speicher auf dem Handy ist voll.' : /decode|lesbar|gelesen|load/i.test(lastErr.message || '') ? 'Die Datei konnte nicht gelesen werden. Ist es wirklich ein Foto oder Video?' : `${lastErr.name || 'Fehler'}: ${lastErr.message || ''}`;
    await ask(`${plural(bad, 'Datei', 'Dateien')} konnte${bad === 1 ? '' : 'n'} nicht gespeichert werden.\n\n${why}`, 'OK', false, true).catch(() => {});
  }
  toast(`${nv && nv === ids.length ? plural(ids.length, 'Video', 'Videos') : nv ? plural(ids.length, 'Datei', 'Dateien') : plural(ids.length, 'Foto', 'Fotos')} gespeichert${geo ? ` · ${geo} mit Standort auf der Karte` : ''}${bad ? ` · ${bad} nicht lesbar` : ''}`);
  persistOnce();
  return ids;
}

// ---------- Routing ----------
function parseHash() {
  const h = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (h[0] === 'trip' && h[1]) return { view: 'trip', id: h[1], tab: h[2] || 'overview' };
  if (h[0] === 'shared') return { view: 'home', tab: 'trips', shared: true };
  return { view: 'home', tab: ['memories', 'inspire'].includes(h[0]) ? h[0] : 'trips' };
}
addEventListener('hashchange', () => { sel = null; closeAll(); route = parseHash(); scrollTo(0, 0); render().then(() => route.shared && takeShared()); });

// Dateien, die über „Teilen → Reisejournal“ ankamen (der Service Worker legt sie im Cache ab)
async function takeShared() {
  history.replaceState(null, '', location.pathname + location.search + '#/');
  route = parseHash();
  let files = [];
  try {
    const c = await caches.open(SHARED_CACHE);
    for (const k of await c.keys()) {
      const r = await c.match(k);
      files.push(new File([await r.blob()], decodeURIComponent(r.headers.get('x-name') || 'datei'), { type: r.headers.get('content-type') || '' }));
      await c.delete(k);
    }
  } catch { /* kein Cache */ }
  if (!files.length) { toast('Es ist keine Datei angekommen. Versuch es nochmal über „Teilen“.', 5000); return; }
  for (const f of files) {
    const head = new Uint8Array(await f.slice(0, 2).arrayBuffer());
    try {
      if (head[0] === 0x50 && head[1] === 0x4b) await importBackup(f);                  // ZIP = Backup
      else if (/^\s*</.test(await f.slice(0, 300).text())) await importReviewFile(f);  // HTML = Rückblick
      else toast(`„${f.name}“ kann das Reisejournal nicht einlesen. Teilen kannst du Backups (.zip) und Rückblick-Dateien.`, 6000);
    } catch (err) { toast(err.message || 'Die Datei konnte nicht gelesen werden.', 5000); }
  }
}

async function render() {
  const my = ++renderId;
  maps.forEach(killMap); maps = []; tripMap = null; rec.onPoint = null;
  try {
    if (route.view === 'trip') await renderTrip(my);
    else { D = null; await renderHome(my); }
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="empty"><h2>Da ist etwas schiefgelaufen</h2><p>${esc(e.message)}</p><a class="btn" href="#">Zur Startseite</a></div>`;
  }
}
async function refresh() { const y = scrollY; await render(); scrollTo(0, y); }
function goTab(tab) {
  const h = `#/trip/${D.t.id}/${tab}`;
  if (location.hash === h) { closeAll(); render(); } else location.hash = h;
}

// ---------- Startseite ----------
const byStart = (a, b) => a.t.start.localeCompare(b.t.start);
function statusBlock(t, s, tag) {
  const dest = t.destination && t.destination !== t.title ? `${esc(t.destination)} · ` : '';
  let top, bottom;
  if (s.phase === 'soon') {
    const days = Math.ceil(s.ms / 864e5);
    top = t.countdown === false ? 'Geplante Reise' : 'Countdown bis zur Abreise';
    if (t.countdown === false) bottom = `<span class="status-pill">${days === 1 ? 'Morgen geht’s los' : `In ${days} Tagen`}</span>`;
    else {
      const p = U.countdownParts(s.ms);
      bottom = `<div class="cd" data-cd="${U.parseDate(t.start, t.startTime).getTime()}">${[[p.d, 'Tage'], [p.h, 'Std.'], [p.m, 'Min.'], [p.s, 'Sek.']].map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>`;
    }
  } else if (s.phase === 'now') {
    top = 'Gerade unterwegs';
    bottom = `<span class="status-pill">Tag ${s.day} von ${s.total}</span><div class="progress"><i style="width:${Math.round(s.day / s.total * 100)}%"></i></div>`;
  } else {
    top = s.ago <= 30 ? 'Willkommen zurück' : 'Erinnerung';
    bottom = `<span class="status-pill past">${agoText(s.ago)}</span>`;
  }
  return `<div class="kicker">${top}</div><${tag}>${esc(t.title)}</${tag}><p class="dates">${dest}${esc(U.fRange(t.start, t.end))} · ${plural(s.total, 'Tag', 'Tage')}</p>${bottom}`;
}
function shortStatus(s) {
  if (s.phase === 'soon') { const d = Math.ceil(s.ms / 864e5); return d <= 1 ? 'Morgen geht’s los' : `Noch ${d} Tage`; }
  if (s.phase === 'now') return `Tag ${s.day} von ${s.total}`;
  return agoText(s.ago);
}
const tripCard = ({ t, s }, cover) => `<a class="trip-card" href="#/trip/${esc(t.id)}"><div class="thumb">${cover ? `<img src="${purl(cover)}" alt="">` : poster(t.id + t.title)}</div><div><h3>${esc(t.title)}</h3><p>${esc(U.fRange(t.start, t.end))}</p>${t.destination ? `<p>${esc(t.destination)}</p>` : ''}<span class="tag">${shortStatus(s)}</span></div></a>`;
const tripSection = (title, items, covers) => items.length ? `<section class="sec"><div class="sec-head"><h2>${title}</h2></div><div class="trips">${items.map(x => tripCard(x, covers[x.t.id])).join('')}</div></section>` : '';

async function renderHome(my) {
  const trips = await db.all('trips');
  const mems = await memories(trips).catch(() => []);
  const orphans = await orphanTrips(trips).catch(() => []);
  const covers = {};
  for (const t of trips) if (t.coverId) { const p = await db.get('photos', t.coverId); if (p) covers[t.id] = p; }
  if (my !== renderId) return;
  const now = new Date();
  const list = trips.map(t => ({ t, s: U.tripStatus(t, now) }));
  const cur = list.filter(x => x.s.phase === 'now').sort(byStart);
  const soon = list.filter(x => x.s.phase === 'soon').sort(byStart);
  const past = list.filter(x => x.s.phase === 'past').sort(byStart).reverse();
  // Gerade beendete Reise bleibt 30 Tage groß oben, solange nichts Neues geplant ist
  const feat = cur[0] || soon[0] || (past[0] && past[0].s.ago <= 30 ? past[0] : null);
  document.body.className = 'home';
  const tab = route.tab || 'trips';
  const tabs = [['trips', '', 'cal', 'Reisen'], ['memories', 'memories', 'heart', 'Erinnerungen'], ['inspire', 'inspire', 'compass', 'Inspiration']];
  const nav = `<nav class="home-tabs">${tabs.map(([k, h, i, l]) => `<a href="#/${h}" class="${k === tab ? 'on' : ''}"${k === tab ? ' aria-current="page"' : ''}>${ico(i)}<span>${l}</span></a>`).join('')}</nav>`;
  const rescue = orphans.map(o => `<section class="sec"><div class="card rescue"><h3>${ico('heart', 'fill')} Daten einer Reise gefunden</h3><p>Es gibt gespeicherte Inhalte, deren Reise fehlt: ${esc(o.summary)}${o.start ? ` aus der Zeit vom ${esc(U.fRange(o.start, o.end))}` : ''}${o.hotel ? `, Unterkunft „${esc(o.hotel)}“` : ''}.</p><button class="btn primary" data-act="rescueTrip" data-id="${esc(o.id)}">${ico('check')} Reise wiederherstellen</button></div></section>`).join('');
  const head = `<header class="bar"><h1 class="brand">Reisejournal${TEST ? ' <small class="test-tag">TEST</small>' : ''}</h1><button class="icon-btn" data-act="settings" aria-label="Einstellungen und Backup">${ico('settings')}</button></header>${nav}<div id="cloudBar" class="wrap cloud-bar">${cloudBar()}</div>`;
  const fab = `<button class="fab" data-act="newTrip">${ico('plus')}<span>Neue Reise</span></button>`;

  if (tab === 'memories') {
    const years = [...new Set(past.map(x => x.t.start.slice(0, 4)))];
    app.innerHTML = `${head}<main class="wrap">
      ${rescue}
      ${memoryHtml(mems)}
      ${past.length ? years.map(y => `<section class="sec"><div class="sec-head"><h2>${y}</h2><span class="muted">${plural(past.filter(x => x.t.start.startsWith(y)).length, 'Reise', 'Reisen')}</span></div><div class="mem-trips">${past.filter(x => x.t.start.startsWith(y)).map(({ t, s }) => `<article class="mem-trip"><a href="#/trip/${esc(t.id)}" class="mem-trip-img">${coverHtml(t, covers[t.id])}<div class="mem-trip-in"><h3>${esc(t.title)}</h3><p>${esc([t.destination && t.destination !== t.title ? t.destination : '', U.fRange(t.start, t.end)].filter(Boolean).join(' · '))}</p><span class="status-pill past">${agoText(s.ago)}</span></div></a><div class="mem-trip-act"><a class="btn sm ghost" href="#/trip/${esc(t.id)}/photos">${ico('image')} Fotos</a><a class="btn sm ghost" href="#/trip/${esc(t.id)}/journal">${ico('book')} Tagebuch</a><a class="btn sm sea" href="#/trip/${esc(t.id)}/review">${ico('star')} Rückblick</a></div></article>`).join('')}</div></section>`).join('')
        : `<div class="empty">${ico('heart')}<h2>Noch keine Erinnerungen</h2><p>Sobald eine Reise vorbei ist, landet sie hier – mit Fotos, Tagebuch und Rückblick.</p><p class="muted small">Eine Reise verloren? Hast du ihren Rückblick als Datei geteilt, kannst du sie daraus wiederherstellen.</p><button class="btn" data-act="importReview">${ico('upload')} Reise aus Rückblick-Datei</button></div>`}
      ${past.some(x => x.t.center) ? '<section class="sec"><div class="sec-head"><h2>Hier warst du schon</h2></div><div id="worldmap" class="world-map"></div></section>' : ''}
    </main>${fab}`;
    worldMap(past.map(x => x.t));
    return;
  }

  if (tab === 'inspire') {
    app.innerHTML = `${head}<main class="wrap insp">
      <section class="sec"><h2 class="insp-title">Wohin als Nächstes?</h2><p class="muted">Ideen für eure nächste Reise – filtere nach Reisezeit, Art und Anreise.</p></section>
      <section class="sec ideas" id="inspIdeas"></section>
      <div class="insp-ask${ui.insp.len ? '' : ' open'}" id="inspAsk"><h3>Wie lange soll die Reise werden?</h3><div class="filters">${[['', 'Noch offen', ''], ...I.LENS].map(([v, l, , sub]) => `<button class="chip${(ui.insp.len || '') === v ? ' on' : ''}" data-act="inspF" data-k="len" data-v="${v}">${l}${sub ? `<small>${sub}</small>` : ''}</button>`).join('')}</div></div>
      <div class="insp-f"><label>Wann?</label><div class="filters">${[['', 'Egal'], ...I.MONTHS_LONG.map((m, i) => [String(i + 1), m])].map(([v, l]) => `<button class="chip${String(ui.insp.month || '') === v ? ' on' : ''}" data-act="inspF" data-k="month" data-v="${v}">${l}</button>`).join('')}</div></div>
      <div class="insp-f"><label>Was?</label><div class="filters">${[['', 'Alles'], ...I.KINDS].map(([v, l]) => `<button class="chip${(ui.insp.kind || '') === v ? ' on' : ''}" data-act="inspF" data-k="kind" data-v="${v}">${l}</button>`).join('')}</div></div>
      <div class="insp-f"><label>Anreise</label><div class="filters">${[['', 'Egal'], ...I.TRAVEL].map(([v, l]) => `<button class="chip${(ui.insp.travel || '') === v ? ' on' : ''}" data-act="inspF" data-k="travel" data-v="${v}">${l}</button>`).join('')}</div></div>
      <div class="insp-f"><label>Budget</label><div class="filters">${[['', 'Egal'], ['1', '€ günstig'], ['2', 'bis €€'], ['3', 'auch €€€']].map(([v, l]) => `<button class="chip${String(ui.insp.budget || '') === v ? ' on' : ''}" data-act="inspF" data-k="budget" data-v="${v}">${l}</button>`).join('')}</div></div>
      <div id="inspList"></div>
      <p class="muted small">Flugzeiten ab Hamburg aus der Entfernung berechnet (reine Flugzeit, Direktflug angenommen) – echte Verbindungen können länger dauern. Autofahrten ohne Pausen. Fotos: Wikipedia. Wetter vom Vorjahr: Open-Meteo.</p>
    </main>${fab}`;
    loadIdeas().catch(() => {}).then(() => { renderInspList(); renderIdeas(); });
    return;
  }

  const heroHtml = feat
    ? `<a class="hero" href="#/trip/${esc(feat.t.id)}">${coverHtml(feat.t, covers[feat.t.id])}<div class="hero-in">${statusBlock(feat.t, feat.s, 'h2')}</div></a>`
    : `<section class="hero">${poster('start')}<div class="hero-in"><div class="kicker">${trips.length ? 'Zeit für die nächste Reise' : 'Willkommen'}</div><h2>Wohin geht’s als Nächstes?</h2><p class="dates">Leg die Reise schon vorher an, hinterlege dein Hotel und zähl die Tage bis zur Abreise.</p><div class="hero-btns"><button class="btn primary" data-act="newTrip">${ico('plus')} Reise anlegen</button><a class="btn ghost light" href="#/inspire">${ico('compass')} Inspiration</a></div></div></section>`;
  const pastLeft = past.filter(x => x !== feat);
  app.innerHTML = `${head}
  ${heroHtml}
  <main class="wrap">
    ${lossHtml()}
    ${rescue}
    ${memoryHtml(mems)}
    ${tripSection('Gerade unterwegs', cur.filter(x => x !== feat), covers)}
    ${tripSection('Geplant', soon.filter(x => x !== feat), covers)}
    ${tripSection('Kürzlich zurück', pastLeft.filter(x => x.s.ago <= 60), covers)}
    ${pastLeft.length ? `<section class="sec"><a class="card mem-link" href="#/memories">${ico('heart', 'fill')}<div><b>Erinnerungen</b><small>${plural(past.length, 'vergangene Reise', 'vergangene Reisen')} – mit Fotos, Tagebuch und Rückblick</small></div><span>›</span></a></section>` : ''}
    ${trips.some(t => t.center) ? '<section class="sec"><div class="sec-head"><h2>Deine Reisekarte</h2></div><div id="worldmap" class="world-map"></div></section>' : ''}
  </main>
  ${fab}`;
  worldMap(trips);
}
function worldMap(trips) {
  const wm = $('#worldmap');
  if (!wm) return;
  const m = makeMap(wm, { center: [30, 0], zoom: 2, layers: false });
  maps.push(m);
  const pts = trips.filter(t => t.center).map(t => {
    L.marker(t.center, { icon: pinIcon('sight') }).addTo(m)
      .bindPopup(`<b>${esc(t.title)}</b><br>${esc(U.fRange(t.start, t.end))}<br><a class="btn sm sea" href="#/trip/${esc(t.id)}">Öffnen</a>`);
    return t.center;
  });
  if (!pts.length) return;
  if (pts.length === 1) m.setView(pts[0], 6, { animate: false }); else m.fitBounds(pts, { padding: [40, 40], maxZoom: 6, animate: false });
}

// ---------- Inspiration ----------
let destImg = null;
function renderInspList() {
  const box = $('#inspList');
  if (!box) return;
  const f = ui.insp;
  const list = I.DESTS.filter(d => I.matches(d, f));
  const mon = f.month ? I.MONTHS_LONG[f.month - 1] : '';
  const len = I.LENS.find(l => l[0] === f.len);
  list.sort((a, b) => I.flightH(a) - I.flightH(b));
  box.innerHTML = `<p class="insp-n">${plural(list.length, 'Reiseziel', 'Reiseziele')}${len ? ` für ${len[0] === 'long' ? 'eine längere Reise' : len[0] === 'weekend' ? 'ein Wochenende' : len[1]}` : ''}${mon ? ` mit guter Reisezeit im ${mon}` : ''}</p>` + (list.length ? `<div class="insp-grid">${list.map(d => `<article class="insp-card">
    <div class="insp-img" data-wiki="${esc(d.wiki)}">${destImg?.[d.wiki] ? `<img loading="lazy" src="${esc(destImg[d.wiki])}" alt="">` : poster(d.id)}<span class="insp-tag">${esc(I.budgetText(d.budget))}</span></div>
    <div class="insp-body"><h3>${esc(d.name)}</h3><p class="muted small">${esc(d.country)}</p>
    <p>${esc(d.pitch)}</p>
    <ul class="insp-hi">${d.hi.map(h => `<li>${esc(h)}</li>`).join('')}</ul>
    <p class="insp-meta">${ico('cal', 'sm')} Beste Zeit: ${esc(I.bestText(d.best))}<br>${ico('route', 'sm')} ${esc(I.travelText(d))}<br>${ico('clock', 'sm')} ${esc(I.daysText(d))}</p>
    <div class="insp-wx" id="wx-${d.id}">${f.month ? `<button class="btn sm ghost" data-act="inspClimate" data-id="${d.id}">☀️ Wie war das Wetter im ${mon}?</button>` : ''}</div>
    <div class="row-btns"><button class="btn sm primary" data-act="inspPlan" data-id="${d.id}">${ico('plus')} Als Reise planen</button><button class="btn sm ghost idea-heart${ideaRefs.has(d.id) ? ' on' : ''}" data-act="ideaToggle" data-id="${d.id}" aria-pressed="${ideaRefs.has(d.id)}">${ico('heart', ideaRefs.has(d.id) ? 'fill' : '')} ${ideaRefs.has(d.id) ? 'Gemerkt' : 'Merken'}</button><a class="btn sm ghost" href="https://de.wikivoyage.org/wiki/${encodeURIComponent(d.wiki)}" target="_blank" rel="noopener">${ico('ext')} Reiseführer</a></div></div></article>`).join('')}</div>`
    : `<div class="empty"><p>Dazu passt nichts aus der Liste. Lockere einen Filter, z. B. die Anreise oder das Budget.</p></div>`);
  if (!destImg) I.destImages().then(m => { destImg = m; for (const el of document.querySelectorAll('.insp-img[data-wiki]')) { const u = m[el.dataset.wiki]; if (u && !el.querySelector('img')) { const svg = el.querySelector('svg.cover'); const img = new Image(); img.loading = 'lazy'; img.alt = ''; img.src = u; img.onload = () => svg?.remove(); el.prepend(img); } } }).catch(() => { destImg = {}; });
}
async function inspClimate(id, btn) {
  const d = I.DESTS.find(x => x.id === id), month = ui.insp.month, box = $('#wx-' + id);
  if (!d || !month || !box) return;
  box.innerHTML = '<span class="muted small">Wetter wird geladen …</span>';
  try {
    const c = await I.lastYearClimate(d, month);
    const r = n => n == null ? '–' : Math.round(n);
    box.innerHTML = `<div class="insp-clim"><b>${I.MONTHS_LONG[month - 1]} ${c.y}</b><span>☀️ ${r(c.max)} °C tags · ${r(c.min)} °C nachts</span><span>🌧️ ${plural(c.rainDays, 'Regentag', 'Regentage')}${c.sun != null ? ` · ☀ ${String(Math.round(c.sun * 10) / 10).replace('.', ',')} Std. Sonne/Tag` : ''}</span></div>`;
  } catch { box.innerHTML = `<button class="btn sm ghost" data-act="inspClimate" data-id="${id}">Wetter gerade nicht erreichbar – nochmal</button>`; }
}
// ---------- Eure Ideen: eigene Ziele und gemerkte Ziele ----------
let ideas = [], ideaRefs = new Set();
async function loadIdeas() {
  ideas = (await db.all('templates')).filter(x => x.kind === 'dest').sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  ideaRefs = new Set(ideas.filter(x => x.ref).map(x => x.ref));
}
const ideaDest = x => x.ref ? I.DESTS.find(d => d.id === x.ref) : x.ll ? { id: 'own-' + x.id, ll: x.ll, car: I.driveH({ ll: x.ll }) <= 12, tags: x.cat ? [x.cat] : [] } : null;
async function renderIdeas() {
  const box = $('#inspIdeas');
  if (!box) return;
  await loadIdeas();
  const card = x => {
    const d = ideaDest(x);
    if (x.ref) {
      if (!d) return '';
      return `<article class="idea"><div class="idea-ico">${ico('heart', 'fill')}</div><div class="idea-body"><h3>${esc(d.name)}</h3><p class="muted small">${esc(d.country)} · Beste Zeit: ${esc(I.bestText(d.best))}</p><p class="small">${ico('route', 'sm')} ${esc(I.travelText(d))}</p>
        <div class="row-btns"><button class="btn sm primary" data-act="inspPlan" data-id="${esc(d.id)}">${ico('plus')} Als Reise planen</button><button class="btn sm ghost" data-act="ideaToggle" data-id="${esc(d.id)}">Entfernen</button></div></div></article>`;
    }
    const kind = (I.KINDS.find(k => k[0] === x.cat) || [])[1];
    const meta = [x.region, kind, x.when && `Wann: ${x.when}`, x.budget && I.budgetText(+x.budget)].filter(Boolean).join(' · ');
    return `<article class="idea own"><div class="idea-ico">${ico('compass')}</div><div class="idea-body"><h3>${esc(x.name)}</h3>${meta ? `<p class="muted small">${esc(meta)}</p>` : ''}
      ${d ? `<p class="small">${ico('route', 'sm')} ${esc(I.travelText(d))}</p>` : ''}
      ${x.notes ? `<p class="small idea-notes">${esc(x.notes)}</p>` : ''}
      ${x.link ? `<p class="small"><a href="${esc(/^https?:/i.test(x.link) ? x.link : 'https://' + x.link)}" target="_blank" rel="noopener">${ico('ext', 'sm')} Link öffnen</a></p>` : ''}
      <div class="row-btns"><button class="btn sm primary" data-act="ideaPlan" data-id="${esc(x.id)}">${ico('plus')} Als Reise planen</button><button class="btn sm ghost" data-act="ideaEdit" data-id="${esc(x.id)}">${ico('edit', 'sm')} Bearbeiten</button></div></div></article>`;
  };
  box.innerHTML = `<div class="sec-head"><h2>Eure Ideen</h2><button class="btn sm sea" data-act="ideaNew">${ico('plus', 'sm')} Eigenes Ziel</button></div>
    ${ideas.length ? `<div class="ideas-list">${ideas.map(card).join('')}</div>` : `<div class="card empty slim"><p>Sammelt hier Ziele, die euch gefallen: eigene Ideen über „Eigenes Ziel“ oder mit <b>♡ Merken</b> aus der Liste unten.</p></div>`}`;
}
function ideaForm(x) {
  formSheet({
    title: x ? 'Ziel bearbeiten' : 'Eigenes Ziel',
    fields: [
      { k: 'name', label: 'Wohin?', req: true, ph: 'z. B. Gardasee, Japan, Oma in Freiburg' },
      { k: 'region', label: 'Land oder Region', ph: 'z. B. Italien' },
      { k: 'loc', label: 'Wo auf der Karte? (für die Flug- und Fahrzeit ab Hamburg)', type: 'location' },
      { type: 'row', fields: [{ k: 'cat', label: 'Art', type: 'select', opts: [['', '—'], ...I.KINDS] }, { k: 'budget', label: 'Budget', type: 'select', opts: [['', '—'], ['1', '€ günstig'], ['2', '€€ mittel'], ['3', '€€€ teuer']] }] },
      { k: 'when', label: 'Wann am besten? (optional)', ph: 'z. B. im Frühling, zur Kirschblüte' },
      { k: 'notes', label: 'Warum dorthin? Ideen, Tipps', type: 'textarea', ph: 'z. B. Empfehlung von Anna, Hotel mit Seeblick …' },
      { k: 'link', label: 'Link (optional)', ph: 'z. B. Hotel, Artikel, Instagram' }
    ],
    values: x ? { ...x, loc: x.ll ? { lat: x.ll[0], lng: x.ll[1] } : null } : {},
    center: x?.ll,
    pin: 'sight',
    onPick: r => { fill('#f_name', r.name); fill('#f_region', r.label.split(',').slice(-1)[0].trim()); },
    onSave: async v => {
      const o = x ? { ...x } : { id: U.uid(), kind: 'dest' };
      Object.assign(o, { name: v.name, region: v.region, cat: v.cat, budget: v.budget, when: v.when, notes: v.notes, link: v.link, ll: v.loc ? [v.loc.lat, v.loc.lng] : null });
      await db.put('templates', o); persistOnce();
      toast(x ? 'Gespeichert' : `„${o.name}“ steht jetzt bei euren Ideen`);
      renderIdeas();
    },
    onDelete: x ? async () => { await db.del('templates', x.id); renderIdeas(); } : null,
    delLabel: 'Ziel löschen',
    delAsk: x ? `„${x.name}“ aus euren Ideen löschen?` : ''
  });
}
async function ideaToggle(ref) {
  await loadIdeas();
  const ex = ideas.find(x => x.ref === ref);
  if (ex) await db.del('templates', ex.id); else await db.put('templates', { id: U.uid(), kind: 'dest', ref });
  const d = I.DESTS.find(x => x.id === ref);
  toast(ex ? `„${d?.name}“ entfernt` : `„${d?.name}“ gemerkt – steht oben bei euren Ideen`);
  await renderIdeas();
  for (const b of document.querySelectorAll(`.idea-heart[data-id="${ref}"]`)) { const on = !ex; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.innerHTML = `${ico('heart', on ? 'fill' : '')} ${on ? 'Gemerkt' : 'Merken'}`; }
}
function ideaPlan(id) {
  const x = ideas.find(i => i.id === id);
  if (!x) return;
  const d = ideaDest(x);
  const len = I.LENS.find(l => l[0] === ui.insp.len);
  tripForm(null, { title: x.name, destination: x.region || '', loc: x.ll ? { lat: x.ll[0], lng: x.ll[1] } : null, notes: [len && `Geplante Dauer: ${len[1]} (${len[3]})`, d && `Anreise: ${I.travelText(d)}`, x.when && `Wann: ${x.when}`, x.notes, x.link].filter(Boolean).join('\n') });
}
function inspPlan(id) {
  const d = I.DESTS.find(x => x.id === id);
  if (!d) return;
  const len = I.LENS.find(l => l[0] === ui.insp.len);
  tripForm(null, { title: d.name, destination: d.country, loc: { lat: d.ll[0], lng: d.ll[1] }, notes: `${len ? `Geplante Dauer: ${len[1]} (${len[3]})\n` : ''}Anreise: ${I.travelText(d)}\n\nIdeen:\n${d.hi.map(h => '• ' + h).join('\n')}` });
}

// ---------- Reise-Rückblick (in der App, als PDF und als Datei zum Teilen) ----------
const pickEven = (arr, n) => arr.length <= n ? arr : Array.from({ length: n }, (_, i) => arr[Math.round(i * (arr.length - 1) / (n - 1))]);
const photoDay = p => U.dateStr(new Date(p.takenAt || p.createdAt));
function reviewModel(d) {
  const t = d.t;
  const visited = d.places.filter(p => p.status !== 'wish');
  const extra = new Set([...d.entries.map(e => e.date), ...d.photos.map(photoDay)].filter(x => x && (x < t.start || x > t.end)));
  const dates = [...tripDays(t), ...extra].sort();
  const days = dates.map(date => ({
    date,
    n: date >= t.start && date <= t.end ? U.daysBetween(t.start, date) + 1 : 0,
    w: t.weather?.days?.[date],
    entries: d.entries.filter(e => e.date === date).sort((a, b) => a.createdAt - b.createdAt),
    places: visited.filter(p => p.date === date),
    km: d.routes.filter(r => r.date === date).reduce((a, r) => a + (r.distance || 0), 0),
    photos: d.photos.filter(p => photoDay(p) === date)
  })).filter(x => x.n || x.entries.length || x.photos.length);
  const score = p => (p.fav ? 10 : 0) + (p.rating || 0) + Math.min(3, d.photos.filter(x => x.placeId === p.id).length) * 0.3;
  const top = visited.filter(p => p.fav || p.rating >= 4).sort((a, b) => score(b) - score(a)).slice(0, 8);
  return { t, visited, days, top, km: d.routes.reduce((a, r) => a + (r.distance || 0), 0), tot: expTotals(d.expenses, t.currency) };
}
function reviewHtml(d, o) {
  const m = reviewModel(d), t = m.t, op = o.opts;
  const img = (p, cls = '') => o.share ? `<img class="${cls}" src="${o.src(p)}" alt="${esc(p.caption || '')}">` : `<button class="rv-ph ${cls}" data-act="lb" data-scope="trip" data-id="${esc(p.id)}" aria-label="Foto öffnen"><img loading="lazy" src="${purl(p)}" alt="${esc(p.caption || '')}"></button>`;
  const sum = wxSummary(t);
  const statsArr = [[m.days.filter(x => x.n).length || U.daysBetween(t.start, t.end) + 1, 'Tage'], [m.km ? U.fKm(m.km) : '–', 'unterwegs'], [m.visited.length, 'Orte'], [d.photos.length, 'Fotos']];
  if (op.expenses && m.tot.main) statsArr.push([U.money(m.tot.main.sum, m.tot.main.cur, 0), 'Ausgaben']);
  const placeLine = p => { const c = CATS[p.cat] || CATS.other; return `<span class="rv-pl" style="--c:${c.color}">${ico(CATS[p.cat] ? p.cat : 'other', 'sm')}${esc(pLabel(p, d))}</span>`; };
  const dayHtml = x => {
    const meta = [x.km ? `${U.fKm(x.km)} unterwegs` : '', x.w ? W.wLong(x.w) : ''].filter(Boolean);
    const texts = op.journal ? x.entries.filter(e => e.title || e.text) : [];
    const ph = op.photos ? pickEven(x.photos, 4) : [];
    if (!texts.length && !ph.length && !x.places.length && !meta.length) return '';
    return `<section class="rv-day"><div class="rv-day-head">${x.n ? `<b>Tag ${x.n}</b>` : ''}<span>${esc(U.fWeek(x.date))}</span></div>
      ${meta.length ? `<p class="rv-meta">${esc(meta.join(' · '))}</p>` : ''}
      ${x.places.length ? `<div class="rv-pls">${x.places.map(placeLine).join('')}</div>` : ''}
      ${texts.map(e => `<div class="rv-entry">${e.title ? `<h4>${esc(e.title)}</h4>` : ''}${e.mood ? `<span class="rv-mood">${esc(MOODS[e.mood])}</span>` : ''}${e.text ? `<p>${esc(e.text)}</p>` : ''}</div>`).join('')}
      ${ph.length ? `<div class="rv-grid n${ph.length}">${ph.map(p => img(p)).join('')}</div>` : ''}
      ${op.photos && x.photos.length > ph.length ? `<p class="rv-more">+ ${plural(x.photos.length - ph.length, 'weiteres Foto', 'weitere Fotos')}</p>` : ''}</section>`;
  };
  const cover = o.coverSrc ? `<img class="rv-cover" src="${o.coverSrc}" alt="">` : poster(t.id + t.title).replace('class="cover"', 'class="rv-cover"');
  return `<article class="review">
  <header class="rv-hero">${cover}<div class="rv-hero-in"><div class="rv-kicker">Reise-Rückblick</div><h1>${esc(t.title)}</h1><p>${esc([t.destination && t.destination !== t.title ? t.destination : '', U.fRange(t.start, t.end)].filter(Boolean).join(' · '))}</p>${t.companions && o.share === false ? `<p class="rv-who">mit ${esc(t.companions)}</p>` : ''}</div></header>
  <div class="rv-body">
    <div class="rv-stats" style="--n:${statsArr.length}">${statsArr.map(([v, l]) => `<div><b>${esc(String(v))}</b><span>${esc(l)}</span></div>`).join('')}</div>
    ${op.map ? '<div class="rv-map" id="rvmap"></div>' : ''}
    ${sum ? `<section class="rv-sec"><h2>Wetter</h2><p class="rv-lead">${esc(sum)}</p><div class="rv-wx">${m.days.filter(x => x.w).map(x => `<div><span>${esc(wkDay(x.date))}</span><i>${W.wInfo(x.w.c).icon}</i><b>${Math.round(x.w.max)}°</b></div>`).join('')}</div></section>` : ''}
    ${m.top.length ? `<section class="rv-sec"><h2>Lieblingsorte</h2><div class="rv-top">${m.top.map(p => { const c = CATS[p.cat] || CATS.other; const ph = op.photos ? d.photos.find(x => x.placeId === p.id) : null; return `<div class="rv-place">${ph ? img(ph, 'rv-place-ph') : `<span class="rv-place-ico" style="--c:${c.color}">${ico(CATS[p.cat] ? p.cat : 'other')}</span>`}<div><b>${p.fav ? '♥ ' : ''}${esc(pLabel(p, d))}</b><small>${esc(c.label)}${p.rating ? ' · ' + '★'.repeat(p.rating) : ''}</small>${p.prices ? `<small>${esc(p.prices)}</small>` : ''}</div></div>`; }).join('')}</div></section>` : ''}
    <section class="rv-sec"><h2>Tag für Tag</h2>${m.days.map(dayHtml).join('') || '<p class="rv-lead">Noch keine Einträge, Orte oder Fotos.</p>'}</section>
    ${op.expenses && m.tot.main ? `<section class="rv-sec"><h2>Ausgaben</h2><p class="rv-lead">${m.tot.list.map(g => U.money(g.sum, g.cur)).join(' + ')} insgesamt</p><div class="rv-exp">${Object.entries(m.tot.main.cats).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div><span>${esc(EXP_CATS[k] || k)}</span><b>${U.money(v, m.tot.main.cur, 0)}</b></div>`).join('')}</div></section>` : ''}
    <footer class="rv-foot">Erstellt mit dem Reisejournal · ${esc(U.fDate(U.today()))}</footer>
  </div></article>`;
}
function reviewMapData(d) {
  const r5 = n => Math.round(n * 1e5) / 1e5;
  return {
    routes: d.routes.filter(r => r.points?.length > 1).map(r => ({ c: r.color || ROUTE_COLORS[0], p: r.points.map(x => [r5(x[0]), r5(x[1])]) })),
    places: d.places.filter(p => p.status !== 'wish' && p.lat != null).map(p => ({ ll: [r5(p.lat), r5(p.lng)], n: pLabel(p, d), c: (CATS[p.cat] || CATS.other).color })),
    center: d.t.center || null
  };
}
const reviewView = d => ({
  html: `<div class="rv-actions"><a class="btn sm" href="#/trip/${esc(d.t.id)}">${ico('back', 'sm')} Zurück</a><button class="btn sm sea" data-act="shareTrip">${ico('share', 'sm')} Teilen</button><button class="btn sm" data-act="printReview">${ico('book', 'sm')} Als PDF</button></div>${reviewHtml(d, { share: false, opts: { journal: true, photos: true, expenses: true, map: true }, coverSrc: (x => x && purl(x, true))(d.photos.find(p => p.id === d.t.coverId)) })}`,
  after: () => {
    const el = $('#rvmap'); if (!el) return;
    const md = reviewMapData(d);
    const m = makeMap(el, { center: md.center || [30, 0], zoom: md.center ? 10 : 2, layers: false });
    maps.push(m);
    const g = L.featureGroup().addTo(m);
    for (const r of md.routes) L.polyline(r.p, { color: r.c, weight: 4, opacity: .85 }).addTo(g);
    for (const p of md.places) L.circleMarker(p.ll, { radius: 7, color: '#fff', weight: 2, fillColor: p.c, fillOpacity: 1 }).bindTooltip(p.n).addTo(g);
    if (g.getBounds().isValid()) m.fitBounds(g.getBounds(), { padding: [24, 24], maxZoom: 14, animate: false });
  }
});
function shareOptions() {
  const fs = formSheet({
    title: 'Rückblick teilen',
    fields: [
      { type: 'hint', label: 'Du bekommst eine einzelne Datei, die jeder im Browser öffnen kann – ohne App. Zimmernummer, Buchungsnummern, Telefonnummern, Personal und Mietwagen sind nie enthalten.' },
      { k: 'journal', label: 'Tagebuch-Texte', type: 'check' },
      { k: 'photos', label: 'Fotos (bis zu 4 pro Tag)', type: 'check' },
      { k: 'map', label: 'Karte mit Routen und Orten', type: 'check' },
      { k: 'expenses', label: 'Ausgaben', type: 'check' }
    ],
    values: { journal: true, photos: true, map: true, expenses: false },
    onSave: async v => { setTimeout(() => shareReview(v).catch(e => toast(e.message || 'Rückblick konnte nicht erstellt werden', 5000)), 50); }
  });
  $('[type=submit]', fs.el).textContent = 'Datei erstellen';
}
async function photoData(p, max) {
  const bmp = await createImageBitmap(p.blob);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return c.toDataURL('image/jpeg', 0.8);
}
async function shareReview(opts) {
  const d = D;
  toast('Rückblick wird erstellt …', 120000);
  const get = async u => (await fetch(u)).text();
  const [css, lcss, ljs] = await Promise.all([get('review.css'), opts.map ? get('vendor/leaflet.css') : '', opts.map ? get('vendor/leaflet.js') : '']);
  const src = new Map();
  const cover = d.photos.find(p => p.id === d.t.coverId);
  if (opts.photos) {
    const m = reviewModel(d);
    const need = new Set([...m.days.flatMap(x => pickEven(x.photos, 4)), ...m.top.map(p => d.photos.find(x => x.placeId === p.id)).filter(Boolean)]);
    let i = 0;
    for (const p of need) { toast(`Fotos werden verkleinert … ${++i} von ${need.size}`, 120000); try { src.set(p.id, await photoData(p, 1100)); } catch { /* Foto überspringen */ } }
  }
  const coverSrc = cover ? await photoData(cover, 1600).catch(() => null) : null;
  const body = reviewHtml(d, { share: true, opts, coverSrc, src: p => src.get(p.id) || '' }).replace(/<img class="[^"]*" src="" alt="[^"]*">/g, '');
  const json = JSON.stringify(reviewMapData(d)).replace(/</g, '\\u003c');
  const mapJs = opts.map ? `<script>${ljs.replace(/<\/script/gi, '<\\/script')}</script><script>(function(){var d=${json};var m=L.map('rvmap',{scrollWheelZoom:false});L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap-Mitwirkende'}).addTo(m);var g=L.featureGroup().addTo(m);d.routes.forEach(function(r){L.polyline(r.p,{color:r.c,weight:4,opacity:.85}).addTo(g)});d.places.forEach(function(p){L.circleMarker(p.ll,{radius:7,color:'#fff',weight:2,fillColor:p.c,fillOpacity:1}).bindTooltip(p.n).addTo(g)});if(g.getBounds().isValid())m.fitBounds(g.getBounds(),{padding:[24,24],maxZoom:14});else m.setView(d.center||[30,0],d.center?10:2);})();</script>` : '';
  const html = `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(d.t.title)} – Reise-Rückblick</title><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600&family=Nunito:wght@400;600;700;800&display=swap" rel="stylesheet"><style>${lcss}\n${css}</style></head><body class="rv-page">${body}${mapJs}</body></html>`;
  const name = `${(d.t.title || 'Reise').replace(/[^\wäöüÄÖÜß\- ]+/g, '').trim().replace(/\s+/g, '-') || 'Reise'}-Rueckblick.html`;
  const file = new File([html], name, { type: 'text/html' });
  toast('Fertig', 1000);
  // Teilen braucht einen frischen Tipp (Browser-Regel), deshalb ein kurzer Zwischenschritt
  const canShare = navigator.canShare?.({ files: [file] });
  const sh = openSheet(`${head('Rückblick ist fertig')}<div class="sheet-body"><p><b>${esc(name)}</b><br><span class="muted">${fmtBytes(file.size)} · öffnet sich in jedem Browser</span></p><p class="hint">Per WhatsApp, Mail oder Signal verschicken – oder in Google Drive ablegen. Für die Karte braucht der Empfänger Internet.</p></div><div class="sheet-foot">${canShare ? `<button class="btn" id="rvDl">${ico('upload', 'sm')} Speichern</button><button class="btn primary" id="rvShare">${ico('share')} Teilen</button>` : `<button class="btn primary" id="rvDl">${ico('upload', 'sm')} Herunterladen</button>`}</div>`);
  const dl = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); closeSheet(sh); };
  $('#rvDl', sh.el).onclick = dl;
  const sb = $('#rvShare', sh.el);
  if (sb) sb.onclick = async () => { try { await navigator.share({ files: [file], title: `${d.t.title} – Reise-Rückblick` }); closeSheet(sh); } catch (e) { if (e.name !== 'AbortError') dl(); } };
}

// ---------- Rettung: Inhalte, deren Reise-Eintrag fehlt ----------
const STORE_LABEL = { hotels: ['Unterkunft', 'Unterkünfte'], places: ['Ort', 'Orte'], entries: ['Tagebucheintrag', 'Tagebucheinträge'], photos: ['Foto', 'Fotos'], routes: ['Route', 'Routen'], people: ['Person', 'Personen'], expenses: ['Ausgabe', 'Ausgaben'], cars: ['Mietwagen', 'Mietwagen'] };
async function orphanTrips(trips) {
  const have = new Set(trips.map(t => t.id));
  const found = new Map();
  for (const s of STORES) {
    if (s === 'trips') continue;
    for (const r of await db.all(s)) {
      if (!r.tripId || have.has(r.tripId)) continue;
      if (!found.has(r.tripId)) found.set(r.tripId, { id: r.tripId, counts: {}, dates: [], ll: [], hotel: '' });
      const f = found.get(r.tripId);
      f.counts[s] = (f.counts[s] || 0) + 1;
      for (const d of [r.date, r.checkIn, r.checkOut, r.takenAt && U.dateStr(new Date(r.takenAt))]) if (/^\d{4}-\d{2}-\d{2}$/.test(d || '')) f.dates.push(d);
      if (r.lat != null && s !== 'photos') f.ll.push([r.lat, r.lng]);
      if (s === 'hotels' && r.name) f.hotel = r.name;
    }
  }
  return [...found.values()].map(f => {
    f.dates.sort();
    f.start = f.dates[0]; f.end = f.dates.at(-1);
    f.summary = Object.entries(f.counts).map(([k, n]) => plural(n, ...STORE_LABEL[k])).join(', ');
    return f;
  });
}
async function rescueTrip(id) {
  const o = (await orphanTrips(await db.all('trips'))).find(x => x.id === id);
  if (!o) return;
  const c = o.ll.length ? [o.ll.reduce((a, x) => a + x[0], 0) / o.ll.length, o.ll.reduce((a, x) => a + x[1], 0) / o.ll.length] : null;
  await db.put('trips', { id, title: o.hotel ? `Reise (${o.hotel})` : 'Wiederhergestellte Reise', destination: '', start: o.start || U.today(), end: o.end || o.start || U.today(), startTime: '', countdown: false, center: c, currency: 'EUR', companions: '', notes: '', packing: [] });
  persistOnce();
  toast('Reise wiederhergestellt – gib ihr über den Stift wieder ihren Namen', 5000);
  location.hash = `#/trip/${id}`;
}
async function storeCounts() {
  const out = [];
  for (const s of [...STORES, ...GLOBAL]) { try { out.push([s, await db.count(s)]); } catch { out.push([s, '?']); } }
  return out;
}

// ---------- „Heute vor einem Jahr“ ----------
async function memories(trips) {
  const td = U.today(), md = td.slice(5), year = +td.slice(0, 4);
  const hit = s => s && s.slice(5) === md && +s.slice(0, 4) < year;
  const [photos, entries, places] = await Promise.all(['photos', 'entries', 'places'].map(s => db.all(s)));
  const groups = new Map();
  const g = (tripId, date) => { const k = tripId + '|' + date; if (!groups.has(k)) groups.set(k, { tripId, date, photos: [], entries: [], places: [] }); return groups.get(k); };
  for (const p of photos) if (!p.carId && hit(photoDay(p))) g(p.tripId, photoDay(p)).photos.push(p);
  for (const e of entries) if (hit(e.date)) g(e.tripId, e.date).entries.push(e);
  for (const p of places) if (p.status !== 'wish' && hit(p.date)) g(p.tripId, p.date).places.push(p);
  const byId = Object.fromEntries(trips.map(t => [t.id, t]));
  return [...groups.values()].filter(x => byId[x.tripId]).map(x => ({ ...x, t: byId[x.tripId], years: year - +x.date.slice(0, 4) })).sort((a, b) => a.years - b.years);
}
function memoryHtml(list) {
  if (!list.length) return '';
  const yrs = n => n === 1 ? 'Heute vor einem Jahr' : `Heute vor ${n} Jahren`;
  return `<section class="sec"><div class="sec-head"><h2>${yrs(list[0].years)}</h2></div><div class="cards">${list.map(x => {
    const e = x.entries.find(e => e.text || e.title);
    const ph = pickEven(x.photos.sort((a, b) => (a.takenAt || 0) - (b.takenAt || 0)), 4);
    const bits = [x.photos.length && plural(x.photos.length, 'Foto', 'Fotos'), x.entries.length && plural(x.entries.length, 'Tagebucheintrag', 'Tagebucheinträge'), x.places.length && plural(x.places.length, 'Ort', 'Orte')].filter(Boolean);
    return `<a class="card memory" href="#/trip/${esc(x.tripId)}/${x.entries.length ? 'journal' : x.photos.length ? 'photos' : 'places'}">
      <div class="mem-head"><span class="mem-ico">${ico('heart', 'fill')}</span><div><b>${esc(x.t.title)}</b><small>${esc(x.years > 1 ? yrs(x.years) + ' · ' : '')}${esc(U.fDate(x.date))}</small></div></div>
      ${ph.length ? `<div class="mem-ph n${ph.length}">${ph.map(p => `<img loading="lazy" src="${purl(p)}" alt="">`).join('')}</div>` : ''}
      ${e ? `<p class="mem-txt">${e.title ? `<b>${esc(e.title)}</b> ` : ''}${esc((e.text || '').slice(0, 180))}${(e.text || '').length > 180 ? ' …' : ''}</p>` : ''}
      ${x.places.length ? `<p class="mem-txt muted">${esc(x.places.slice(0, 4).map(p => p.name).join(' · '))}</p>` : ''}
      <small class="muted">${esc(bits.join(' · '))}</small></a>`;
  }).join('')}</div></section>`;
}

// ---------- Tipps & Fotospots ----------
const TIP_RADIUS = 40000;
function tipsCenter(d) {
  const h = d.hotels.find(x => x.lat != null);
  return d.t.center || (h ? [h.lat, h.lng] : null);
}
const tipsState = { busy: null, step: '', err: '' };
async function updateTips(d, force = false) {
  const c = tipsCenter(d);
  if (!c || tipsState.busy) return;
  const old = d.t.tips;
  const fresh = old && old.v === T.TIPS_VERSION && U.dist(old.center, c) < 2000 && Date.now() - old.at < 30 * 864e5;
  if (fresh && !force) return;
  if (!navigator.onLine) { tipsState.err = 'Keine Internetverbindung – die Tipps werden geladen, sobald du online bist.'; return; }
  const id = d.t.id;
  tipsState.busy = id; tipsState.err = '';
  const step = txt => { tipsState.step = txt; const el = $('#tipsStep'); if (el) el.textContent = txt; };
  try {
    step('Land und Zeitzone …');
    const info = await T.fetchPlaceInfo(c[0], c[1]);
    step('Sehenswertes und Fotospots auf OpenStreetMap …');
    let spots = await T.fetchSpots(c[0], c[1], TIP_RADIUS);
    step(`${spots.length} Orte gefunden – Beschreibungen und Fotos von Wikipedia …`);
    spots = await T.enrichWiki(spots).catch(() => spots);
    step('Reiseführer-Infos von Wikivoyage …');
    const voyage = await T.fetchVoyage([d.t.title, info.area, ...(d.t.destination || '').split(',')], c[0], c[1]).catch(() => null);
    const t = await db.get('trips', id);
    if (!t) return;
    t.tips = { v: T.TIPS_VERSION, at: Date.now(), center: c, ...info, spots, voyage };
    await db.raw('trips', t);
    if (D?.t.id === id) D.t.tips = t.tips;
  } catch (e) {
    console.warn(e);
    tipsState.err = 'Die Tipps konnten gerade nicht geladen werden (' + (e.message || 'Fehler') + '). Versuch es später nochmal.';
  } finally {
    tipsState.busy = null;
    if (route.tab === 'tips' && D?.t.id === id && !sheets.length && !LB) refresh();
  }
}
const isSaved = (d, s) => d.places.some(p => normName(p.name) === normName(s.name) || (p.lat != null && U.dist([p.lat, p.lng], [s.lat, s.lng]) < 80));
function tipCard(d, s) {
  const k = T.KINDS[s.kind], w = s.wiki, saved = isSaved(d, s);
  const meta = [s.type, s.ele ? `${s.ele} m` : '', s.km != null ? `${U.num(s.km, s.km < 10 ? 1 : 0)} km entfernt` : ''].filter(Boolean).join(' · ');
  return `<article class="tip" data-kind="${s.kind}">
    ${w?.img ? `<img class="tip-img" src="${esc(w.img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="tip-ico" style="--c:${k.color}">${ico(k.cat)}</span>`}
    <div class="tip-in"><h3>${esc(s.name)}</h3><small>${esc(meta)}</small>
      ${w?.text ? `<p data-act="tipMore">${esc(w.text)}${w.lang === 'en' ? ' <span class="muted">(englisch)</span>' : ''}</p><a class="tip-wp" href="${esc(w.url)}" target="_blank" rel="noopener">Mehr bei Wikipedia ›</a>` : ''}
      <div class="btns">${saved ? `<span class="chip on-chip">${ico('check', 'sm')} Auf der Wunschliste</span>` : `<button class="btn sm sea" data-act="tipSave" data-id="${esc(s.id)}">${ico('heart', 'sm')} Merken</button>`}<a class="btn sm" href="${U.gmaps(s.lat, s.lng)}" target="_blank" rel="noopener">${ico('ext', 'sm')} Maps</a></div>
    </div></article>`;
}
function tipsView(d) {
  const t = d.t, c = tipsCenter(d), tp = t.tips;
  const bar = `<div class="rv-actions"><a class="btn sm" href="#/trip/${esc(t.id)}">${ico('back', 'sm')} Zurück</a>${tp ? `<button class="btn sm" data-act="tipsReload">${ico('route', 'sm')} Neu laden</button>` : ''}</div>`;
  if (!c) return { html: `${bar}<div class="wrap"><div class="empty">${ico('pin')}<h2>Wo geht’s hin?</h2><p>Leg in der Reise den Ort auf der Karte fest (Stift oben rechts → „Ort auf der Karte“) oder trag die Lage deiner Unterkunft ein. Dann sucht die App Tipps rund um diesen Ort.</p><button class="btn primary" data-act="editTrip">${ico('edit')} Reise bearbeiten</button></div></div>` };
  if (!tp || tipsState.busy === t.id) {
    if (!tipsState.busy && !tipsState.err) setTimeout(() => updateTips(d), 0);
    return { html: `${bar}<div class="wrap"><div class="empty">${ico('search')}<h2>${tipsState.err ? 'Das hat nicht geklappt' : 'Tipps werden gesucht …'}</h2><p id="tipsStep">${esc(tipsState.err || tipsState.step || 'Einen Moment …')}</p>${tipsState.err ? `<button class="btn primary" data-act="tipsReload">Nochmal versuchen</button>` : ''}</div></div>` };
  }
  const days = tripDays(t);
  const first = T.sunTimes(days[0], c[0], c[1]), last = T.sunTimes(days.at(-1), c[0], c[1]);
  const clk = x => T.fClockTz(x, tp.tz);
  const diff = T.tzDiff(tp.tz, t.start);
  const cn = T.COUNTRIES[tp.cc];
  const facts = [];
  if (first) facts.push(['Sonne', `${clk(first.rise)} – ${clk(first.set)} Uhr${days.length > 1 && last && clk(last.set) !== clk(first.set) ? ` (am letzten Tag bis ${clk(last.set)})` : ''}`]);
  if (first) facts.push(['Goldene Stunde', `morgens bis ca. ${clk(new Date(+first.rise + 36e5))}, abends ab ca. ${clk(new Date(+first.set - 36e5))} Uhr`]);
  if (diff != null) facts.push(['Zeitverschiebung', diff === 0 ? 'keine' : `${diff > 0 ? '+' : '−'}${U.num(Math.abs(diff), diff % 1 ? 1 : 0)} Std. gegenüber der Uhrzeit zu Hause`]);
  if (cn) facts.push(['Währung', cn.cur], ['Steckdose', cn.plug], ['Notruf', cn.sos], ['Straßenverkehr', cn.side === 'l' ? 'Linksverkehr!' : 'Rechtsverkehr'], ['Trinkgeld', cn.tip], ['Hallo · Danke', cn.words]);
  const by = k => tp.spots.filter(s => s.kind === k);
  const kinds = Object.keys(T.KINDS).filter(k => by(k).length);
  const sec = (k, extra = '') => `<section class="sec" id="tk-${k}"><div class="sec-head"><h2>${esc(T.KINDS[k].label)}</h2><span class="muted small">${by(k).length}</span></div>${extra}<div class="tips">${by(k).map(s => tipCard(d, s)).join('')}</div></section>`;
  const v = tp.voyage;
  const html = `${bar}<div class="wrap tips-page">
    <h1 class="tips-h">Tipps für ${esc(t.title)}</h1>
    <p class="muted">${esc([tp.area, tp.country].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(', '))}${tp.area || tp.country ? ' · ' : ''}Umkreis ${TIP_RADIUS / 1000} km · Stand ${esc(U.fDate(U.dateStr(new Date(tp.at))))}</p>
    ${v?.intro ? `<div class="card tips-intro"><p>${esc(v.intro.split(/(?<=[.!?])\s+/).slice(0, 4).join(' '))}</p><a href="${esc(v.url)}" target="_blank" rel="noopener">Mehr auf Wikivoyage ${ico('ext', 'sm')}</a></div>` : ''}
    ${facts.length ? `<section class="sec"><div class="sec-head"><h2>Gut zu wissen</h2></div><dl class="card facts tips-facts">${facts.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>${!cn && tp.country ? `<p class="hint">Für ${esc(tp.country)} habe ich keine Länder-Infos hinterlegt – schau bei Wikivoyage unter „Praktische Hinweise“.</p>` : ''}</section>` : ''}
    ${tp.spots.length ? `<div class="filters tips-jump">${kinds.map(k => `<a class="chip" href="#tk-${k}" data-act="tipJump" data-k="${k}">${esc(T.KINDS[k].label)} · ${by(k).length}</a>`).join('')}</div><div id="tipsmap" class="tips-map"></div>` : '<p class="empty">In der Umgebung wurden auf OpenStreetMap keine passenden Orte gefunden.</p>'}
    ${kinds.map(k => sec(k, k === 'photo' && first ? `<p class="hint tips-golden">📸 Am schönsten zur goldenen Stunde: abends ca. ${clk(new Date(+first.set - 36e5))}–${clk(first.set)} Uhr, morgens ab ${clk(first.rise)} Uhr.</p>` : '')).join('')}
    ${v?.sections?.length ? `<section class="sec"><div class="sec-head"><h2>Aus dem Reiseführer</h2></div>${v.sections.map(x => `<details class="card voy"><summary>${esc(x.title)}</summary>${x.blocks.map(b => b.h ? `<h4>${esc(b.h)}</h4>` : b.li ? `<p class="li">${esc(b.li)}</p>` : `<p>${esc(b.p)}</p>`).join('')}</details>`).join('')}</section>` : ''}
    <p class="hint tips-src">Orte © OpenStreetMap-Mitwirkende · Texte und Bilder: Wikipedia${v ? `, <a href="${esc(v.url)}" target="_blank" rel="noopener">Wikivoyage</a>` : ''} (CC BY-SA 4.0) · Sonnenzeiten berechnet, auf wenige Minuten genau</p>
  </div>`;
  return {
    html,
    after: () => {
      const el = $('#tipsmap'); if (!el) return;
      const m = makeMap(el, { center: c, zoom: 10, layers: false });
      maps.push(m);
      const g = L.featureGroup().addTo(m);
      for (const s of tp.spots) L.marker([s.lat, s.lng], { icon: pinIcon(T.KINDS[s.kind].cat, { wish: !isSaved(d, s) }), title: s.name }).bindPopup(`<b>${esc(s.name)}</b><br><span class="muted">${esc(s.type)}</span><br>${isSaved(d, s) ? '✓ Auf der Wunschliste' : `<button class="btn sm sea" data-act="tipSave" data-id="${esc(s.id)}">Merken</button>`}`).addTo(g);
      for (const h of d.hotels) if (h.lat != null) L.marker([h.lat, h.lng], { icon: pinIcon(null, { hotel: true }), zIndexOffset: 500, title: h.name }).addTo(g);
      if (g.getBounds().isValid()) m.fitBounds(g.getBounds(), { padding: [24, 24], maxZoom: 13, animate: false });
    }
  };
}
async function saveTip(id) {
  const s = D?.t.tips?.spots.find(x => x.id === id);
  if (!s) return;
  if (isSaved(D, s)) { toast('Steht schon auf der Wunschliste'); return; }
  await db.put('places', { id: U.uid(), tripId: D.t.id, name: s.name, cat: T.KINDS[s.kind].cat, status: 'wish', lat: s.lat, lng: s.lng, notes: s.wiki?.text || s.type, link: s.wiki?.url || s.web || '', comments: [], source: 'tips' });
  persistOnce();
  toast(`„${s.name}“ steht jetzt auf der Wunschliste`);
  closeAll(); refresh();
}

// ---------- Gleichnamige Orte unterscheiden (z. B. zwei Eurospar) ----------
const normName = n => (n || '').trim().toLowerCase();
function placeSuffix(p, d = D) {
  const grp = (d?.places || []).filter(x => normName(x.name) === normName(p.name));
  if (grp.length < 2) return '';
  const a = p.area || {};
  for (const k of ['town', 'quarter', 'street'])
    if (a[k] && grp.filter(x => x.area?.[k] === a[k]).length === 1) return k === 'town' ? a.town : [a.town, a[k]].filter(Boolean).join(', ');
  const fromAddr = (p.address || '').split(',').map(x => x.trim()).filter(x => x && normName(x) !== normName(p.name) && !/^\d+\w?$/.test(x)).slice(0, 2).join(', ');
  return fromAddr || a.town || `Nr. ${grp.indexOf(p) + 1}`;
}
const pLabel = (p, d = D) => { const s = placeSuffix(p, d); return s ? `${p.name} · ${s}` : p.name; };
const areaFresh = p => p.area && Math.abs(p.area.lat - p.lat) < 1e-5 && Math.abs(p.area.lng - p.lng) < 1e-5;
const areaTried = new Set();
let areaBusy = false;
// Für gleichnamige Orte im Hintergrund Ort/Straße nachschlagen (max. 1 Anfrage pro Sekunde)
async function fillAreas(d) {
  if (areaBusy || !navigator.onLine) return;
  const todo = d.places.filter(p => p.lat != null && !areaFresh(p) && !areaTried.has(p.id) && d.places.some(x => x !== p && normName(x.name) === normName(p.name)));
  if (!todo.length) return;
  areaBusy = true; let changed = false;
  try {
    for (const p of todo) {
      areaTried.add(p.id);
      const r = await U.reverseGeocode(p.lat, p.lng);
      if (r?.area) { p.area = { ...r.area, lat: p.lat, lng: p.lng }; const o = await db.get('places', p.id); if (o) { o.area = p.area; await db.put('places', o); } changed = true; }
      await new Promise(res => setTimeout(res, 1100));
    }
  } finally { areaBusy = false; }
  if (changed && D === d && !sheets.length) refresh();
}

// ---------- Reise ----------
async function loadTrip(id) {
  const t = await db.get('trips', id);
  if (!t) return null;
  const [hotels, places, entries, allPhotos, routes, people, expenses, cars] = await Promise.all(['hotels', 'places', 'entries', 'photos', 'routes', 'people', 'expenses', 'cars'].map(s => db.byTrip(s, id)));
  allPhotos.sort((a, b) => (a.takenAt || 0) - (b.takenAt || 0));
  const photos = allPhotos.filter(p => !p.carId), carPhotos = allPhotos.filter(p => p.carId); // Schadensfotos nicht in der Galerie
  cars.sort((a, b) => (a.pickDate || '').localeCompare(b.pickDate || '') || a.createdAt - b.createdAt);
  routes.sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.createdAt - b.createdAt);
  return { t, hotels, places, entries, photos, carPhotos, routes, people, expenses, cars };
}

async function renderTrip(my) {
  const d = await loadTrip(route.id);
  if (my !== renderId) return;
  if (!d) { location.hash = ''; return; }
  D = d;
  fillAreas(d);
  updateWeather(d);
  const tab = TABS.some(x => x[0] === route.tab) || route.tab === 'review' || route.tab === 'tips' ? route.tab : 'overview';
  const view = VIEWS[tab](d);
  document.body.className = 'trip';
  app.innerHTML = `<header class="bar"><a class="icon-btn" href="#" aria-label="Alle Reisen">${ico('back')}</a><div class="bar-title"><b>${esc(d.t.title)}</b><small>${esc(U.fRange(d.t.start, d.t.end))}</small></div><button class="icon-btn" data-act="editTrip" aria-label="Reise bearbeiten">${ico('edit')}</button></header>
  <main class="tab-${tab}">${view.html}</main>
  ${view.fab || ''}
  <nav class="nav" aria-label="Bereiche der Reise">${TABS.map(([k, l, i]) => `<a href="#/trip/${esc(d.t.id)}/${k}" class="${k === tab ? 'on' : ''}"${k === tab ? ' aria-current="page"' : ''}>${ico(i)}<span>${l}</span></a>`).join('')}</nav>`;
  view.after?.();
}

const VIEWS = { review: reviewView, tips: d => tipsView(d) };
const dayHead = (t, date) => {
  const within = date >= t.start && date <= t.end;
  const w = t.weather?.days?.[date];
  return `<div class="day-head">${within ? `<b>Tag ${U.daysBetween(t.start, date) + 1}</b>` : ''}<span>${esc(U.fWeek(date))}</span>${w ? `<span class="wx-chip" title="${esc(W.wLong(w))}">${esc(W.wShort(w))}</span>` : ''}</div>`;
};

// Übersicht
VIEWS.overview = d => {
  const { t } = d;
  const s = U.tripStatus(t);
  const cover = d.photos.find(p => p.id === t.coverId);
  const km = d.routes.reduce((a, r) => a + (r.distance || 0), 0);
  const tot = expTotals(d.expenses, t.currency);
  const html = `<section class="hero trip-hero">${coverHtml(t, cover)}<div class="hero-in">${statusBlock(t, s, 'h1')}</div></section>
  <div class="wrap">
    <div class="stats">${stat(s.total, s.total === 1 ? 'Tag' : 'Tage')}${stat(d.places.filter(p => p.status !== 'wish').length, 'Orte')}${stat(d.photos.length, 'Fotos')}${stat(km ? U.fKm(km) : '–', 'Strecke')}${stat(tot.main ? U.money(tot.main.sum, tot.main.cur, 0) : '–', 'Ausgaben')}</div>
    ${s.phase !== 'past' ? `<a class="rv-teaser tips" href="#/trip/${esc(t.id)}/tips"><span class="rv-spark">${ico('view')}</span><div><b>Tipps & Fotospots</b><span>Sehenswertes, schöne Fotospots, Strände, Natur und Reiseführer-Infos für ${esc(t.title)} – auf die Wunschliste mit einem Tipp.</span></div>${ico('back', 'fwd')}</a>` : ''}
    ${s.phase !== 'soon' ? `<a class="rv-teaser" href="#/trip/${esc(t.id)}/review"><span class="rv-spark">${ico('star')}</span><div><b>Reise-Rückblick</b><span>Karte, Lieblingsorte, Wetter und jeder Tag auf einer Seite – zum Anschauen, als PDF oder zum Teilen.</span></div>${ico('back', 'fwd')}</a>` : ''}
    ${weatherSection(d)}
    ${hotelSection(d)}
    ${carSection(d)}
    ${peopleSection(d)}
    ${routeSection(d)}
    ${expenseSection(d, tot)}
    ${s.phase !== 'past' || (t.packing || []).length ? packSection(t) : ''}
    ${t.notes || t.companions ? `<section class="sec"><div class="sec-head"><h2>Notizen</h2><button class="btn sm" data-act="editTrip">${ico('edit', 'sm')} Bearbeiten</button></div><div class="card">${t.companions ? `<p><b>Mitreisende:</b> ${esc(t.companions)}</p>` : ''}${t.notes ? `<p class="notes">${esc(t.notes)}</p>` : ''}</div></section>` : ''}
  </div>`;
  return { html, fab: `<button class="fab" data-act="quickAdd">${ico('plus')}<span>Hinzufügen</span></button>` };
};

function hotelSection(d) {
  const hs = [...d.hotels].sort((a, b) => (a.checkIn || '').localeCompare(b.checkIn || ''));
  return `<section class="sec"><div class="sec-head"><h2>Unterkunft</h2>${hs.length ? `<button class="btn sm" data-act="addHotel">${ico('plus', 'sm')} Weitere</button>` : ''}</div>
  ${hs.length ? `<div class="cards">${hs.map(h => hotelCard(h, d)).join('')}</div>`
    : `<div class="card empty"><p>Noch kein Hotel hinterlegt. Trag Name, Adresse, Zimmernummer, Buchungsnummer und das nette Personal ein – dann hast du alles griffbereit.</p><button class="btn primary" data-act="addHotel">${ico('bed')} Hotel hinterlegen</button></div>`}</section>`;
}
function hotelCard(h, d) {
  const staff = d.people.filter(p => p.hotelId === h.id);
  const web = h.website ? (/^https:\/\//.test(h.website) || /^http:\/\//.test(h.website) ? `<a href="${esc(h.website)}" target="_blank" rel="noopener">${esc(h.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>` : esc(h.website)) : '';
  const facts = [
    ['Check-in', esc([U.fWeek(h.checkIn), h.checkInTime && `ab ${h.checkInTime} Uhr`].filter(Boolean).join(', '))],
    ['Check-out', esc([U.fWeek(h.checkOut), h.checkOutTime && `bis ${h.checkOutTime} Uhr`].filter(Boolean).join(', '))],
    ['Gebucht', esc([h.bookedVia && `bei ${h.bookedVia}`, h.bookedOn && `am ${U.fDate(h.bookedOn)}`].filter(Boolean).join(' '))],
    ['Buchungsnummer', esc(h.booking)],
    ['Telefon', h.phone ? `<a href="tel:${esc(h.phone.replace(/[^+\d]/g, ''))}">${esc(h.phone)}</a>` : ''],
    ['WLAN', esc(h.wifi)],
    ['Website', web]
  ].filter(f => f[1]);
  return `<article class="card">
    <div class="hotel-head"><span class="badge-ico">${ico('bed')}</span><div><h3>${esc(h.name)}</h3>${h.address ? `<p>${esc(h.address)}</p>` : ''}${h.rating ? stars(h.rating) : ''}</div><button class="icon-btn" data-act="editHotel" data-id="${esc(h.id)}" aria-label="Unterkunft bearbeiten">${ico('edit')}</button></div>
    ${h.room ? `<div class="room"><span>Zimmer</span><b>${esc(h.room)}</b></div>` : ''}
    ${facts.length ? `<dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}
    ${h.notes ? `<p class="notes" style="margin-top:12px">${esc(h.notes)}</p>` : ''}
    <h4 class="sub">Personal & Kontakte</h4>
    ${staff.length ? staff.map(p => personRow(p, d)).join('') : '<p class="muted small">Noch niemand eingetragen – z. B. die nette Dame an der Rezeption.</p>'}
    <div class="btns"><button class="btn sm" data-act="addPerson" data-hotel="${esc(h.id)}">${ico('users', 'sm')} Person hinzufügen</button>${h.lat != null ? `<button class="btn sm" data-act="showOnMap" data-lat="${h.lat}" data-lng="${h.lng}">${ico('map', 'sm')} Karte</button><a class="btn sm" href="${U.gmaps(h.lat, h.lng)}" target="_blank" rel="noopener">${ico('ext', 'sm')} Google Maps</a>` : ''}</div>
  </article>`;
}
function personRow(p, d) {
  const where = p.hotelId ? d.hotels.find(h => h.id === p.hotelId)?.name : p.placeId ? (x => x && pLabel(x, d))(d.places.find(x => x.id === p.placeId)) : '';
  const info = [p.role, where].filter(Boolean).join(' · ');
  return `<div class="person" data-act="editPerson" data-id="${esc(p.id)}" role="button" tabindex="0"><span class="avatar">${esc(initials(p.name))}</span><div><b>${esc(p.name)}</b>${info ? `<p>${esc(info)}</p>` : ''}${p.contact ? `<p>${esc(p.contact)}</p>` : ''}${p.note ? `<p>${esc(p.note)}</p>` : ''}</div></div>`;
}
function peopleSection(d) {
  const others = d.people.filter(p => !p.hotelId);
  return `<section class="sec"><div class="sec-head"><h2>Menschen</h2><button class="btn sm" data-act="addPerson">${ico('plus', 'sm')} Person</button></div><div class="card">${others.length ? others.map(p => personRow(p, d)).join('') : '<p class="muted" style="margin:0">Kellner, Guides, nette Bekanntschaften – damit dir die Namen nicht entfallen.</p>'}</div></section>`;
}
function routeSection(d) {
  const recHere = rec.active && rec.route.tripId === d.t.id;
  return `<section class="sec"><div class="sec-head"><h2>Routen</h2></div><div class="card">
    ${d.routes.length ? `<ul class="rows">${d.routes.map(r => `<li class="click" data-act="routeMenu" data-id="${esc(r.id)}"><span class="dot" style="background:${esc(r.color || ROUTE_COLORS[0])}"></span><div class="grow">${esc(r.name)}<small>${esc(U.fWeek(r.date))} · ${U.fKm(r.distance || 0)}${r.duration ? ' · ' + U.fDur(r.duration) : ''}${r.source === 'gpx' ? ' · GPX' : r.source === 'timeline' ? ' · Google' : ''}${r.active ? ' · wird aufgezeichnet' : ''}</small></div>${ico('route', 'sm')}</li>`).join('')}</ul>` : '<p class="muted" style="margin:0">Zeichne eure Wege per GPS auf oder importiere GPX-Dateien aus einer Tracking-App.</p>'}
    <div class="btns">${recHere ? `<button class="btn primary" data-act="stopRec">${ico('stop')} Aufzeichnung beenden</button>` : `<button class="btn primary" data-act="startRec">${ico('rec')} Route aufzeichnen</button>`}<button class="btn" data-act="importGpx">${ico('upload')} GPX importieren</button><button class="btn" data-act="importTimeline">${ico('map')} Google-Zeitachse</button></div>
    <p class="hint">Die Aufzeichnung läuft, solange die App geöffnet und der Bildschirm an ist. Für lange Touren mit gesperrtem Handy: mit einer Tracking-App aufzeichnen (z. B. Komoot oder Strava) und die GPX-Datei hier importieren.</p>
  </div></section>`;
}
function expTotals(list, cur = 'EUR') {
  const by = {};
  for (const e of list) {
    const c = e.currency || cur;
    const g = by[c] ??= { cur: c, sum: 0, cats: {} };
    g.sum += e.amount || 0;
    const k = e.cat || 'other';
    g.cats[k] = (g.cats[k] || 0) + (e.amount || 0);
  }
  const arr = Object.values(by).sort((a, b) => (b.cur === cur) - (a.cur === cur) || b.sum - a.sum);
  return { list: arr, main: arr[0] };
}
function expenseSection(d, tot) {
  const items = [...d.expenses].sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt);
  const shown = ui.expAll ? items : items.slice(0, 5);
  const m = tot.main;
  const max = m ? Math.max(1e-9, ...Object.values(m.cats)) : 1;
  return `<section class="sec"><div class="sec-head"><h2>Ausgaben</h2><button class="btn sm" data-act="addExpense">${ico('plus', 'sm')} Ausgabe</button></div><div class="card">
  ${m ? `<div class="big-num">${U.money(m.sum, m.cur)}</div>${tot.list.slice(1).map(g => `<p class="muted small" style="margin:4px 0 0">und ${U.money(g.sum, g.cur)}</p>`).join('')}
    <div class="bars">${Object.entries(m.cats).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="bar-row"><span>${esc(EXP_CATS[k] || k)}</span><div class="track"><i style="width:${(v / max * 100).toFixed(1)}%"></i></div><span class="amt">${U.money(v, m.cur, 0)}</span></div>`).join('')}</div>
    <ul class="rows">${shown.map(e => `<li class="click" data-act="editExpense" data-id="${esc(e.id)}"><div class="grow">${esc(e.title)}<small>${esc([U.fShort(e.date), EXP_CATS[e.cat], e.placeId && (x => x && pLabel(x, d))(d.places.find(p => p.id === e.placeId))].filter(Boolean).join(' · '))}</small></div><span class="amt">${U.money(e.amount, e.currency)}</span></li>`).join('')}</ul>
    ${items.length > 5 ? `<button class="btn sm ghost" data-act="expAll">${ui.expAll ? 'Weniger anzeigen' : `Alle ${items.length} anzeigen`}</button>` : ''}`
    : '<p class="muted" style="margin:0">Essen, Mietwagen, Ausflüge – trag Ausgaben mit Betrag und Kategorie ein und sieh, wofür das Geld weg ist.</p>'}
  </div></section>`;
}
function packSection(t) {
  const items = t.packing || [];
  const done = items.filter(i => i.done).length;
  return `<section class="sec"><div class="sec-head"><h2>Packliste & To-dos</h2>${items.length ? `<span class="muted small">${done} von ${items.length} erledigt</span>` : ''}</div><div class="card">
    ${items.map(it => `<label class="check-row${it.done ? ' done' : ''}"><input type="checkbox" data-pack="${esc(it.id)}"${it.done ? ' checked' : ''}><span>${esc(it.text)}</span><button class="icon-btn" data-act="delPack" data-id="${esc(it.id)}" aria-label="Eintrag entfernen">${ico('close', 'sm')}</button></label>`).join('')}
    <form class="add-row" data-form="pack"><input id="packText" placeholder="z. B. Sonnencreme, Adapter, Online-Check-in" aria-label="Neuer Eintrag" autocomplete="off"><button class="btn sea" type="submit" aria-label="Hinzufügen">${ico('plus')}</button></form>
    <div class="btns"><button class="btn sm" data-act="packTpl">${ico('list', 'sm')} Vorlage laden</button>${items.length ? `<button class="btn sm" data-act="packSave">${ico('check', 'sm')} Als Vorlage speichern</button>` : ''}${done ? `<button class="btn sm ghost" data-act="packReset">Haken zurücksetzen</button>` : ''}</div>
  </div></section>`;
}

// ---------- Wetter ----------
function weatherLoc(d) {
  const h = d.hotels.find(x => x.lat != null);
  if (h) return [h.lat, h.lng];
  // sonst: der besuchte Ort, der am nächsten an der Mitte aller Orte liegt (meist näher an der Küste als der Kartenmittelpunkt)
  const ps = d.places.filter(x => x.lat != null && x.status !== 'wish');
  if (ps.length) {
    const c = [ps.reduce((a, x) => a + x.lat, 0) / ps.length, ps.reduce((a, x) => a + x.lng, 0) / ps.length];
    const m = ps.reduce((best, x) => U.dist([x.lat, x.lng], c) < U.dist([best.lat, best.lng], c) ? x : best);
    return [m.lat, m.lng];
  }
  return d.t.center || null;
}
let wxBusy = false;
const wxFail = {};
async function updateWeather(d) {
  const loc = weatherLoc(d);
  if (wxBusy || !navigator.onLine || Date.now() - (wxFail[d.t.id] || 0) < 6e5 || !W.weatherDue(d.t, loc)) return;
  wxBusy = true;
  try {
    const days = await W.fetchWeather(loc[0], loc[1], d.t.start, d.t.end);
    const t = await db.get('trips', d.t.id);
    if (!t) return;
    const same = t.weather?.v === W.WX_VERSION && Math.abs(t.weather.lat - loc[0]) <= 0.05 && Math.abs(t.weather.lng - loc[1]) <= 0.05;
    t.weather = { v: W.WX_VERSION, lat: loc[0], lng: loc[1], at: Date.now(), days: { ...(same ? t.weather.days : {}), ...days } };
    await db.raw('trips', t); // ohne updatedAt: Wetter zählt nicht als Bearbeitung
    if (D?.t.id === t.id) { D.t.weather = t.weather; if (!sheets.length && !LB) refresh(); }
  } catch (e) { console.warn(e); wxFail[d.t.id] = Date.now(); } finally { wxBusy = false; }
}
const wkDay = s => new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric' }).format(U.parseDate(s));
function tripDays(t) { const out = []; for (let x = t.start; x <= t.end && out.length < 400; x = U.addDays(x, 1)) out.push(x); return out; }
function wxSummary(t) {
  const w = t.weather?.days || {}, td = U.today();
  const past = tripDays(t).map(x => x < td || (x === td && !w[x]?.fc) ? w[x] : null).filter(Boolean);
  if (!past.length) return '';
  const avg = Math.round(past.reduce((a, x) => a + x.max, 0) / past.length);
  const sun = past.filter(W.SUNNY).length, rain = past.filter(W.RAINY).length;
  return [`Ø ${avg} °C tagsüber`, sun && plural(sun, 'Sonnentag', 'Sonnentage'), rain && plural(rain, 'Regentag', 'Regentage')].filter(Boolean).join(' · ');
}
function weatherSection(d) {
  const t = d.t, w = t.weather?.days || {}, td = U.today();
  if (t.start > U.addDays(td, 15)) return `<section class="sec"><div class="sec-head"><h2>Wetter</h2></div><div class="card"><p class="muted" style="margin:0">Die Vorhersage für ${esc(t.title)} erscheint hier automatisch etwa zwei Wochen vor der Abreise, ab ${esc(U.fDate(U.addDays(t.start, -15)))}.</p></div></section>`;
  const days = tripDays(t);
  if (!days.some(x => w[x])) return weatherLoc(d) && navigator.onLine ? `<section class="sec"><div class="sec-head"><h2>Wetter</h2></div><div class="card"><p class="muted" style="margin:0">Wetter wird geladen …</p></div></section>` : '';
  const sum = wxSummary(t);
  return `<section class="sec"><div class="sec-head"><h2>Wetter</h2></div>${sum ? `<p class="muted small" style="margin:-4px 0 10px;font-weight:700">${esc(sum)}</p>` : ''}
  <div class="wx">${days.map(x => { const v = w[x]; return `<div class="wx-day${x === td ? ' today' : ''}${v?.fc ? ' fc' : ''}" title="${esc(v ? W.wLong(v) : '')}"><span class="wx-d">${esc(x === td ? 'Heute' : wkDay(x))}</span><span class="wx-i">${v ? W.wInfo(v.c).icon : '·'}</span><b>${v ? Math.round(v.max) + '°' : '–'}</b><small>${v ? Math.round(v.min) + '°' : ''}</small>${v?.sun != null ? `<small class="wx-s">☀ ${String(Math.round(v.sun)).replace('.', ',')} h</small>` : ''}${v && v.rain >= 0.5 ? `<small class="wx-r">${U.num(v.rain, 1)} mm</small>` : ''}</div>`; }).join('')}</div>
  <p class="hint" style="margin-top:6px">${d.hotels.some(x => x.lat != null) ? 'Am Ort deiner Unterkunft' : 'Ohne Hotel-Standort: an einem eurer Orte – trag die Lage deiner Unterkunft ein, dann wird es genauer'} · ${days.some(x => w[x]?.fc) ? 'Vorhersage wird automatisch aktualisiert' : 'gemessene Werte'} · Daten: Open-Meteo</p></section>`;
}

// ---------- Mietwagen ----------
const CAR_CO = ['Cicar', 'Cabrera Medina', 'AutoReisen', 'TopCar', 'PlusCar', 'Sixt', 'Europcar', 'Hertz', 'Avis', 'Goldcar'];
const FUEL = { full: 'Voll abholen, voll zurückgeben', same: 'Wie übernommen zurückgeben', pre: 'Tank vorausbezahlt – leer zurück' };
function agoShort(ms) {
  const m = Math.round((Date.now() - ms) / 6e4);
  if (m < 2) return 'gerade eben';
  if (m < 60) return `vor ${m} Min.`;
  if (m < 60 * 24) return `vor ${Math.round(m / 60)} Std.`;
  return `am ${U.fWeek(U.dateStr(new Date(ms)))}, ${U.fTime(ms)} Uhr`;
}
function carSection(d) {
  return `<section class="sec"><div class="sec-head"><h2>Mietwagen</h2>${d.cars.length ? `<button class="btn sm" data-act="addCar">${ico('plus', 'sm')} Weiterer</button>` : ''}</div>
  ${d.cars.length ? `<div class="cards">${d.cars.map(c => carCard(c, d)).join('')}</div>`
    : `<div class="card empty slim"><p>Kennzeichen, Tankregel, Abholung und Rückgabe griffbereit – plus Fotos von Kratzern bei der Übernahme und „Wo hab ich geparkt?“.</p><button class="btn" data-act="addCar">${ico('car')} Mietwagen hinterlegen</button></div>`}</section>`;
}
function carCard(c, d) {
  const ph = d.carPhotos.filter(p => p.carId === c.id);
  const facts = [
    ['Abholung', [U.fWeek(c.pickDate), c.pickTime && `${c.pickTime} Uhr`, c.pickPlace].filter(Boolean).join(', ')],
    ['Rückgabe', [U.fWeek(c.retDate), c.retTime && `${c.retTime} Uhr`, c.retPlace || (c.pickPlace && c.retDate ? c.pickPlace : '')].filter(Boolean).join(', ')],
    ['Tankregel', FUEL[c.fuel] || ''],
    ['Versicherung', c.insurance],
    ['Gebucht', [c.bookedVia && `bei ${c.bookedVia}`, c.bookedOn && `am ${U.fDate(c.bookedOn)}`].filter(Boolean).join(' ')],
    ['Buchungsnummer', c.booking],
    ['Preis', c.price != null && c.price !== '' ? U.money(c.price, d.t.currency || 'EUR') : '']
  ].filter(f => f[1]).map(([k, v]) => [k, esc(v)]);
  if (c.phone) facts.push(['Telefon', `<a href="tel:${esc(c.phone.replace(/[^+\d]/g, ''))}">${esc(c.phone)}</a>`]);
  const pk = c.parked;
  return `<article class="card car">
    <div class="hotel-head"><span class="badge-ico car-ico">${ico('car')}</span><div><h3>${esc(c.model || c.company || 'Mietwagen')}</h3>${c.model && c.company ? `<p>${esc(c.company)}</p>` : ''}</div><button class="icon-btn" data-act="editCar" data-id="${esc(c.id)}" aria-label="Mietwagen bearbeiten">${ico('edit')}</button></div>
    ${c.plate ? `<div class="room"><span>Kennzeichen</span><b class="plate">${esc(c.plate)}</b></div>` : ''}
    ${facts.length ? `<dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}
    <div class="park"><span class="park-ico">P</span><div>${pk ? `<b>Geparkt ${esc(agoShort(pk.at))}</b>${pk.note ? `<p>${esc(pk.note)}</p>` : ''}` : '<b>Wo steht das Auto?</b><p>Tippe beim Aussteigen auf „Hier geparkt“.</p>'}</div></div>
    <div class="btns"><button class="btn sm sea" data-act="carPark" data-id="${esc(c.id)}">${ico('locate', 'sm')} Hier geparkt</button>${pk ? `<a class="btn sm" href="https://www.google.com/maps/dir/?api=1&destination=${pk.lat},${pk.lng}&travelmode=walking" target="_blank" rel="noopener">${ico('ext', 'sm')} Zum Auto</a><button class="btn sm" data-act="showOnMap" data-lat="${pk.lat}" data-lng="${pk.lng}">${ico('map', 'sm')} Karte</button>` : ''}</div>
    ${c.notes ? `<p class="notes" style="margin-top:12px">${esc(c.notes)}</p>` : ''}
    <h4 class="sub">Schäden bei Übernahme</h4>
    ${ph.length ? `<div class="grid">${ph.map(p => `<button class="${isVid(p) ? 'vid' : ''}" data-act="lb" data-scope="car" data-sid="${esc(c.id)}" data-id="${esc(p.id)}" aria-label="${isVid(p) ? 'Video abspielen' : 'Foto öffnen'}"><img loading="lazy" src="${purl(p)}" alt="">${isVid(p) ? `<span class="vid-badge">▶ ${fDur(p.dur)}</span>` : ''}</button>`).join('')}</div><p class="hint">Aufgenommen ${esc(U.fStamp(ph[0].takenAt || ph[0].createdAt))}</p>` : '<p class="muted small">Fotografiere oder filme Kratzer und Dellen vor der Abfahrt – ein Video einmal rund ums Auto ist bei der Rückgabe der beste Beweis.</p>'}
    <div class="btns"><button class="btn sm" data-act="carPhotos" data-id="${esc(c.id)}">${ico('camera', 'sm')} Fotos & Videos</button></div>
  </article>`;
}
function carForm(c) {
  const photos = c ? D.carPhotos.filter(p => p.carId === c.id) : [];
  formSheet({
    title: c ? 'Mietwagen bearbeiten' : 'Mietwagen hinterlegen',
    fields: [
      { type: 'row', fields: [{ k: 'company', label: 'Vermieter', ph: 'z. B. Cicar', ac: false }, { k: 'model', label: 'Auto', ph: 'z. B. VW Polo, weiß' }] },
      { type: 'chips', target: 'company', opts: CAR_CO },
      { k: 'plate', label: 'Kennzeichen', ph: 'z. B. 1234 LKM' },
      { type: 'row', fields: [{ k: 'pickDate', label: 'Abholung', type: 'date' }, { k: 'pickTime', label: 'Uhrzeit', type: 'time' }] },
      { k: 'pickPlace', label: 'Abholort', ph: 'z. B. Flughafen Fuerteventura' },
      { type: 'row', fields: [{ k: 'retDate', label: 'Rückgabe', type: 'date' }, { k: 'retTime', label: 'Uhrzeit', type: 'time' }] },
      { k: 'retPlace', label: 'Rückgabeort', ph: 'leer lassen, wenn wie Abholort' },
      { k: 'fuel', label: 'Tankregel', type: 'select', opts: [['', '—'], ...Object.entries(FUEL)] },
      { k: 'insurance', label: 'Versicherung / Selbstbeteiligung', ph: 'z. B. Vollkasko ohne Selbstbeteiligung' },
      { type: 'row', fields: [{ k: 'booking', label: 'Buchungsnummer' }, { k: 'price', label: 'Preis gesamt', type: 'decimal', ph: 'z. B. 189' }] },
      { type: 'row', fields: [{ k: 'bookedOn', label: 'Gebucht am', type: 'date' }, { k: 'bookedVia', label: 'Gebucht bei', ph: 'z. B. Check24' }] },
      { k: 'phone', label: 'Telefon Vermieter / Pannenhilfe', type: 'tel' },
      { k: 'notes', label: 'Notizen', type: 'textarea', rows: 3, ph: 'Kindersitz, Zusatzfahrer, Schlüsselübergabe …' },
      { k: 'photos', label: 'Fotos & Videos von Schäden bei Übernahme', type: 'photos', accept: 'image/*,video/*', hint: 'Erscheinen nicht in der Foto-Galerie der Reise. Tipp: ein Video einmal rund ums Auto.' }
    ],
    values: c ? { ...c, photos } : { pickDate: D.t.start, retDate: D.t.end },
    onSave: async v => {
      const { photos: ph, ...rest } = v;
      const o = c ? { ...c } : { id: U.uid(), tripId: D.t.id };
      Object.assign(o, rest);
      o.plate = (o.plate || '').toUpperCase();
      await db.put('cars', o);
      await applyCarPhotos(ph, o.id);
      persistOnce();
    },
    onDelete: c ? async () => { for (const p of D.carPhotos.filter(p => p.carId === c.id)) { await db.del('photos', p.id); dropUrls(p.id); } await db.del('cars', c.id); } : null,
    delAsk: 'Diesen Mietwagen und seine Schadensfotos löschen?'
  });
}
async function applyCarPhotos(val, carId) {
  for (const pid of val.drop) { await db.del('photos', pid); dropUrls(pid); }
  if (val.add.length) await addPhotos(val.add, D.t.id, { carId });
}
function carPark(id) {
  if (!navigator.geolocation) { toast('Standort wird von diesem Gerät nicht unterstützt', 4000); return; }
  toast('Standort wird bestimmt …', 30000);
  navigator.geolocation.getCurrentPosition(async pos => {
    const c = await db.get('cars', id);
    if (!c) return;
    c.parked = { lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6), acc: Math.round(pos.coords.accuracy), at: Date.now(), note: '' };
    await db.put('cars', c);
    toast(`Parkplatz gespeichert (auf ca. ${c.parked.acc} m genau)`);
    await refresh();
    formSheet({
      title: 'Parkplatz gespeichert',
      fields: [{ k: 'note', label: 'Notiz (optional)', ph: 'z. B. Parkhaus Ebene −1, Platz 41' }, { type: 'hint', label: 'Mit „Zum Auto“ führt dich Google Maps später zu Fuß zurück.' }],
      values: {},
      onSave: async v => { const o = await db.get('cars', id); if (o?.parked) { o.parked.note = v.note; await db.put('cars', o); } }
    });
  }, e => toast('Standort nicht verfügbar: ' + geoErr(e), 4000), { enableHighAccuracy: true, timeout: 25000, maximumAge: 15000 });
}

// ---------- Packlisten-Vorlagen ----------
const PACK_TPL = [
  { id: 'b-strand', builtin: true, name: 'Strandurlaub', items: ['Reisepass / Personalausweis', 'Führerschein', 'Krankenversicherungskarte', 'Bankkarte & etwas Bargeld', 'Handy-Ladekabel & Powerbank', 'Sonnencreme', 'After-Sun', 'Sonnenbrille', 'Sonnenhut / Cap', 'Badesachen', 'Strandtuch', 'Flip-Flops', 'Schnorchel & Taucherbrille', 'Reiseapotheke', 'Mückenschutz', 'Leichte Jacke für abends', 'Online-Check-in', 'Bordkarte aufs Handy', 'Kopien wichtiger Dokumente', 'Pflanzen & Briefkasten versorgt'] },
  { id: 'b-stadt', builtin: true, name: 'Städtetrip', items: ['Personalausweis', 'Bankkarte & etwas Bargeld', 'Handy-Ladekabel & Powerbank', 'Bequeme Schuhe', 'Regenschirm / Regenjacke', 'Kleiner Rucksack', 'Tickets & Reservierungen aufs Handy', 'Stadtplan offline speichern', 'Reiseadapter', 'Wasserflasche', 'Online-Check-in'] },
  { id: 'b-wandern', builtin: true, name: 'Wandern & Aktiv', items: ['Wanderschuhe', 'Wandersocken', 'Rucksack', 'Trinkflasche', 'Snacks', 'Regenjacke', 'Fleece / warme Schicht', 'Sonnencreme', 'Kappe', 'Blasenpflaster', 'Erste-Hilfe-Set', 'Offline-Karte / GPX-Track', 'Stirnlampe', 'Taschenmesser'] }
];
async function openPackTemplates() {
  const own = (await db.all('templates')).filter(x => x.kind === 'pack').sort((a, b) => a.name.localeCompare(b.name));
  const row = (x, mine) => `<li class="click" data-act="packUse" data-id="${esc(x.id)}"><div class="grow">${esc(x.name)}<small>${plural(x.items.length, 'Eintrag', 'Einträge')}${mine ? ' · eigene Vorlage' : ''}</small></div>${mine ? `<button class="icon-btn" data-act="packTplDel" data-id="${esc(x.id)}" aria-label="Vorlage löschen">${ico('trash', 'sm')}</button>` : ico('plus', 'sm')}</li>`;
  openSheet(`${head('Vorlage laden')}<div class="sheet-body"><p class="hint" style="margin-top:0">Die Einträge der Vorlage kommen zu deiner Packliste dazu. Was schon draufsteht, wird nicht doppelt eingetragen.</p>
    ${own.length ? `<h4 class="sub">Deine Vorlagen</h4><ul class="rows">${own.map(x => row(x, true)).join('')}</ul>` : ''}
    <h4 class="sub">Vorschläge</h4><ul class="rows">${PACK_TPL.map(x => row(x, false)).join('')}</ul></div>`);
}
async function usePackTemplate(id) {
  const tpl = PACK_TPL.find(x => x.id === id) || await db.get('templates', id);
  if (!tpl) return;
  const have = new Set((D.t.packing || []).map(i => i.text.trim().toLowerCase()));
  const add = tpl.items.filter(x => !have.has(x.trim().toLowerCase()));
  D.t.packing = [...(D.t.packing || []), ...add.map(text => ({ id: U.uid(), text, done: false }))];
  await db.put('trips', D.t);
  closeAll();
  toast(add.length ? `${plural(add.length, 'Eintrag', 'Einträge')} aus „${tpl.name}“ hinzugefügt` : 'Alles aus dieser Vorlage steht schon auf der Liste');
  refresh();
}
function savePackTemplate() {
  const items = (D.t.packing || []).map(i => i.text);
  formSheet({
    title: 'Als Vorlage speichern',
    fields: [{ k: 'name', label: 'Name der Vorlage', req: true, ph: 'z. B. Kanaren im Winter' }, { type: 'hint', label: `${plural(items.length, 'Eintrag', 'Einträge')} werden gespeichert, ohne Haken. Du findest die Vorlage bei jeder Reise unter „Vorlage laden“.` }],
    values: { name: D.t.title },
    onSave: async v => { await db.put('templates', { id: U.uid(), kind: 'pack', name: v.name, items }); toast('Vorlage gespeichert'); }
  });
}

// Karte
VIEWS.map = d => {
  const recHere = rec.active && rec.route.tripId === d.t.id;
  return {
    html: `<div id="tripmap" class="trip-map"></div><div class="map-tools">${recHere ? `<button class="btn" data-act="stopRec">${ico('stop')} Stopp</button>` : `<button class="btn" data-act="startRec">${ico('rec')} Aufzeichnen</button>`}<button class="btn" data-act="mapLocate">${ico('locate')} Mein Standort</button><button class="btn" data-act="mapAll">${ico('map')} Alles zeigen</button></div><div class="map-hint" id="mapHint">Tippe auf die Karte, um einen Ort zu speichern</div>`,
    after: () => { buildTripMap(d); setTimeout(() => $('#mapHint')?.remove(), 5000); }
  };
};
function placePopup(p) {
  return `<b>${esc(pLabel(p))}</b><br><span class="muted">${esc((CATS[p.cat] || CATS.other).label)}${p.status === 'wish' ? ' · Wunschliste' : ''}</span>${p.rating ? '<br>' + stars(p.rating) : ''}<br><button class="btn sm sea" data-act="place" data-id="${esc(p.id)}">Details</button>`;
}
function mapViews() { try { return JSON.parse(ls.getItem('rj.mapview')) || {}; } catch { return {}; } }
function saveMapView(id, v) { const all = mapViews(); all[id] = v; try { ls.setItem('rj.mapview', JSON.stringify(all)); } catch { /* voll */ } }
function buildTripMap(d) {
  const el = $('#tripmap');
  if (!el) return;
  const m = makeMap(el, { center: d.t.center || [28.4, -14.0], zoom: d.t.center ? 10 : 3 });
  maps.push(m); tripMap = m;
  const g = { Orte: L.featureGroup(), Unterkunft: L.featureGroup(), Routen: L.featureGroup(), Fotos: L.featureGroup() };
  for (const p of d.places) if (p.lat != null) L.marker([p.lat, p.lng], { icon: pinIcon(p.cat, { wish: p.status === 'wish' }), title: pLabel(p) }).bindPopup(placePopup(p)).addTo(g.Orte);
  for (const h of d.hotels) if (h.lat != null) L.marker([h.lat, h.lng], { icon: pinIcon(null, { hotel: true }), zIndexOffset: 500, title: h.name }).bindPopup(`<b>${esc(h.name)}</b>${h.room ? `<br>Zimmer ${esc(h.room)}` : ''}${h.address ? `<br><span class="muted">${esc(h.address)}</span>` : ''}`).addTo(g.Unterkunft);
  const lines = {};
  for (const r of d.routes) if (r.points?.length > 1) lines[r.id] = L.polyline(r.points.map(p => [p[0], p[1]]), { color: r.color || ROUTE_COLORS[0], weight: 5, opacity: .85 }).bindPopup(`<b>${esc(r.name)}</b><br>${esc(U.fWeek(r.date))} · ${U.fKm(r.distance || 0)}`).addTo(g.Routen);
  for (const c of d.cars) if (c.parked) L.marker([c.parked.lat, c.parked.lng], { icon: pinIcon(null, { icon: 'car', color: '#2563eb' }), zIndexOffset: 400, title: 'Mietwagen' }).bindPopup(`<b>${esc(c.model || c.company || 'Mietwagen')}</b>${c.plate ? ` · ${esc(c.plate)}` : ''}<br><span class="muted">Geparkt ${esc(agoShort(c.parked.at))}${c.parked.note ? ` · ${esc(c.parked.note)}` : ''}</span><br><a class="btn sm sea" href="https://www.google.com/maps/dir/?api=1&destination=${c.parked.lat},${c.parked.lng}&travelmode=walking" target="_blank" rel="noopener">Zum Auto</a>`).addTo(g.Unterkunft);
  const geoPhotos = d.photos.filter(p => p.lat != null);
  for (const p of geoPhotos) L.marker([p.lat, p.lng], { icon: photoIcon(purl(p)) }).on('click', () => openLightbox(geoPhotos, p.id)).addTo(g.Fotos);
  for (const [k, grp] of Object.entries(g)) { grp.addTo(m); m._rjLayers.addOverlay(grp, k); }
  if (rec.active && rec.route.tripId === d.t.id) {
    const live = L.polyline(rec.route.points.map(p => [p[0], p[1]]), { color: '#c62828', weight: 5, dashArray: '2 9' }).addTo(m);
    rec.onPoint = pt => live.addLatLng([pt[0], pt[1]]);
  }
  const all = L.featureGroup(Object.values(g)).getBounds();
  m._rjAll = all;
  // Zuletzt gesehenen Ausschnitt, Kartenart und ausgeblendete Ebenen wiederherstellen
  const saved = mapViews()[d.t.id];
  if (saved?.base === 'Satellit') { const b = m._rjLayers._layers.map(l => l.layer); b[0].remove(); b[1].addTo(m); }
  for (const k of saved?.hide || []) g[k]?.remove();
  if (ui.focus) { m.setView(ui.focus, 17, { animate: false }); ui.focus = null; }
  else if (ui.focusRoute && lines[ui.focusRoute]) { m.fitBounds(lines[ui.focusRoute].getBounds(), { padding: [30, 30], animate: false }); lines[ui.focusRoute].openPopup(); ui.focusRoute = null; }
  else if (saved?.c) m.setView(saved.c, saved.z, { animate: false });
  else if (all.isValid()) m.fitBounds(all, { padding: [50, 50], maxZoom: 15, animate: false });
  const remember = () => {
    const c = m.getCenter();
    saveMapView(d.t.id, {
      c: [+c.lat.toFixed(6), +c.lng.toFixed(6)], z: m.getZoom(),
      base: m.hasLayer(m._rjLayers._layers[1].layer) ? 'Satellit' : 'Karte',
      hide: Object.keys(g).filter(k => !m.hasLayer(g[k]))
    });
  };
  m.on('moveend zoomend baselayerchange overlayadd overlayremove', remember);
  m.on('click', e => {
    const { lat, lng } = e.latlng;
    L.popup().setLatLng(e.latlng).setContent(`<b>Neuer Ort</b><br><span class="muted">${U.fCoord(lat, lng)}</span><br><button class="btn sm primary" data-act="placeHere" data-lat="${lat}" data-lng="${lng}">${ico('pin', 'sm')} Hier speichern</button>`).openOn(m);
  });
}

// Orte
VIEWS.places = d => ({
  html: `<div class="wrap"><div class="search">${ico('search')}<input id="placeQ" type="search" placeholder="Orte durchsuchen" value="${esc(ui.placeQuery)}" aria-label="Orte durchsuchen" autocomplete="off"></div><div class="filters" id="placeFilters"></div><div id="placeList"></div></div>`,
  fab: `<button class="fab" data-act="addPlace">${ico('plus')}<span>Ort</span></button>`,
  after: () => { drawPlaces(); $('#placeQ').addEventListener('input', e => { ui.placeQuery = e.target.value; drawPlaces(); }); }
});
function drawPlaces() {
  const d = D;
  const cats = Object.keys(CATS).filter(c => d.places.some(p => p.cat === c));
  const chips = [['all', 'Alle'], ['visited', 'Waren wir'], ['wish', 'Wunschliste'], ['fav', 'Favoriten'], ...cats.map(c => [c, CATS[c].label])];
  $('#placeFilters').innerHTML = d.places.length ? chips.map(([k, l]) => `<button class="chip${ui.placeFilter === k ? ' on' : ''}" data-act="placeFilter" data-f="${k}">${esc(l)}</button>`).join('') : '';
  const q = ui.placeQuery.trim().toLowerCase();
  const f = ui.placeFilter;
  const list = d.places.filter(p => (f === 'all' || (f === 'visited' && p.status !== 'wish') || (f === 'wish' && p.status === 'wish') || (f === 'fav' && p.fav) || p.cat === f)
    && (!q || [p.name, p.notes, p.prices, p.address, p.area?.town].some(x => (x || '').toLowerCase().includes(q))))
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt);
  $('#placeList').innerHTML = list.length ? list.map(p => {
    const c = CATS[p.cat] || CATS.other;
    const ph = d.photos.find(x => x.placeId === p.id);
    return `<article class="place" data-act="place" data-id="${esc(p.id)}" role="button" tabindex="0"><span class="cat-ico${p.status === 'wish' ? ' wish' : ''}" style="--c:${c.color}">${ico(CATS[p.cat] ? p.cat : 'other')}</span><div><h3>${p.fav ? `<span class="fav">${ico('heart', 'sm fill')}</span> ` : ''}${esc(p.name)}${placeSuffix(p) ? ` <span class="name-sub">${esc(placeSuffix(p))}</span>` : ''}</h3><p>${esc([c.label, p.date && U.fShort(p.date), p.status === 'wish' && 'Wunschliste'].filter(Boolean).join(' · '))}</p>${p.rating ? stars(p.rating) : ''}${p.prices ? `<p>${esc(p.prices)}</p>` : ''}</div>${ph ? `<img class="ph" src="${purl(ph)}" alt="">` : ''}</article>`;
  }).join('') : d.places.length ? '<p class="empty">Keine Orte für diesen Filter.</p>'
    : `<div class="empty">${ico('pin')}<h2>Eure Lieblingsorte</h2><p>Restaurants, Strände, Aussichtspunkte – mit Bewertung, Preisen, Notizen und Fotos. Orte, die ihr noch besuchen wollt, kommen auf die Wunschliste.</p><button class="btn primary" data-act="addPlace">${ico('plus')} Ersten Ort speichern</button></div>`;
}

// Tagebuch
VIEWS.journal = d => {
  const es = [...d.entries].sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.createdAt - b.createdAt);
  let html = '', last = null;
  for (const e of es) {
    if (e.date !== last) { html += dayHead(d.t, e.date); last = e.date; }
    const ph = d.photos.filter(p => p.entryId === e.id);
    const cm = e.comments || [];
    html += `<article class="card entry">${e.title ? `<h3>${esc(e.title)}</h3>` : ''}
      ${e.mood || e.weather ? `<div class="meta">${e.mood ? `<span class="chip">${ico('heart', 'sm')} ${esc(MOODS[e.mood])}</span>` : ''}${e.weather ? `<span class="chip">${esc(e.weather)}</span>` : ''}</div>` : ''}
      ${e.text ? `<div class="text">${esc(e.text)}</div>` : ''}
      ${(e.memos || []).map(m => `<div class="memo">${ico('mic', 'sm')}<audio controls preload="metadata" src="${memoUrl(m)}"></audio><span>${fMemo(m.dur)}</span></div>`).join('')}
      ${ph.length ? `<div class="grid">${ph.map(p => `<button data-act="lb" data-scope="entry" data-sid="${esc(e.id)}" data-id="${esc(p.id)}" aria-label="Foto öffnen"><img loading="lazy" src="${purl(p)}" alt=""></button>`).join('')}</div>` : ''}
      ${cm.map(c => `<div class="comment"><p>${esc(c.text)}</p><small>${esc(U.fStamp(c.at))}</small></div>`).join('')}
      <div class="entry-foot"><button class="btn sm" data-act="editEntry" data-id="${esc(e.id)}">${ico('edit', 'sm')} Bearbeiten</button><button class="btn sm" data-act="comments" data-store="entries" data-id="${esc(e.id)}">${ico('chat', 'sm')} Kommentieren</button></div></article>`;
  }
  return {
    html: `<div class="wrap">${html || `<div class="empty">${ico('book')}<h2>Euer Reisetagebuch</h2><p>Haltet fest, was ihr erlebt habt – mit Text, Stimmung, Wetter und Fotos. Jeder Eintrag landet beim passenden Reisetag.</p><div class="btns" style="justify-content:center"><button class="btn primary" data-act="addEntry">${ico('plus')} Ersten Eintrag schreiben</button><button class="btn" data-act="voiceEntry">${ico('mic')} Per Sprache</button></div></div>`}</div>`,
    fab: `<button class="fab mic" data-act="voiceEntry" aria-label="Eintrag diktieren">${ico('mic')}<span>Sprechen</span></button><button class="fab" data-act="addEntry">${ico('plus')}<span>Eintrag</span></button>`
  };
};

// Fotos
// ---------- Fotos auswählen, doppelte finden ----------
let sel = null; // Set der ausgewählten Foto-IDs, null = keine Auswahl
const sigs = new Map();
const noDup = () => { try { return JSON.parse(ls.getItem('rj.nodup')) || []; } catch { return []; } };
const pairKey = (a, b) => [a, b].sort().join('|');
async function findDups(photos) {
  const skip = new Set(noDup()), groups = [];
  for (const p of photos) {
    if (isVid(p)) continue;
    if (!sigs.has(p.id)) sigs.set(p.id, await U.photoSig(p.thumb || p.blob).catch(() => null));
    const s = sigs.get(p.id); if (!s) continue;
    const g = groups.find(g => U.samePhoto(sigs.get(g[0].id), s) && !g.some(q => skip.has(pairKey(p.id, q.id))));
    if (g) g.push(p); else groups.push([p]);
  }
  return groups.filter(g => g.length > 1);
}
// Bestes Exemplar zuerst: mit Ort/Tagebuch/Text verknüpft, dann mit Standort, dann größer
const photoWorth = p => (p.id === D?.t.coverId ? 4 : 0) + (p.placeId ? 8 : 0) + (p.entryId ? 8 : 0) + (p.caption ? 4 : 0) + (p.comments?.length ? 4 : 0) + (p.lat != null ? 2 : 0) + Math.min(1, (p.blob?.size || 0) / 1e7);
const dupClash = (a, b) => ['placeId', 'entryId', 'caption'].some(k => a[k] && b[k] && a[k] !== b[k]);
async function deletePhotos(ids, into = new Map()) {
  const t = D.t;
  for (const id of ids) {
    const p = await db.get('photos', id); if (!p) continue;
    const keep = into.has(id) && await db.get('photos', into.get(id));
    if (keep) { // Verknüpfungen, Text und Kommentare auf das behaltene Foto übertragen
      let ch = false;
      for (const k of ['placeId', 'entryId', 'caption']) if (p[k] && !keep[k]) { keep[k] = p[k]; ch = true; }
      if (p.lat != null && keep.lat == null) { keep.lat = p.lat; keep.lng = p.lng; ch = true; }
      if (p.comments?.length) { keep.comments = [...(keep.comments || []), ...p.comments]; ch = true; }
      if (ch) await db.put('photos', keep);
    }
    if (t.coverId === id) { t.coverId = keep ? keep.id : null; await db.put('trips', t); }
    await db.del('photos', id); dropUrls(id); sigs.delete(id);
  }
}
async function dupBar() {
  const el = $('#dupBar'); if (!el || !D) return;
  const g = await findDups(D.photos);
  if (!el.isConnected) return;
  const n = g.reduce((a, x) => a + x.length - 1, 0);
  el.innerHTML = n ? `<button class="cloud warn" data-act="dups"><i></i><span><b>${plural(n, 'doppeltes Foto', 'doppelte Fotos')} gefunden</b><small>Du entscheidest, was gelöscht wird.</small></span><em>Ansehen</em></button>` : '';
}
async function openDups() {
  toast('Fotos werden verglichen …', 60000);
  const groups = (await findDups(D.photos)).map(g => [...g].sort((a, b) => photoWorth(b) - photoWorth(a)));
  toast(groups.length ? 'Vergleich fertig' : 'Keine doppelten Fotos gefunden', groups.length ? 500 : 3000);
  if (!groups.length) return;
  const pName = id => { const p = D.places.find(x => x.id === id); return p ? pLabel(p) : ''; };
  const s = openSheet(`${head('Doppelte Fotos')}<div class="sheet-body"><p>Angekreuzte Fotos werden gelöscht. Tipp ein Foto an, um das zu ändern.</p>
    ${groups.map((g, gi) => `<section class="dup" data-g="${gi}"><div class="grid photo-grid picking">${g.map((p, i) => `<button type="button" class="${i && !dupClash(g[0], p) ? 'sel' : ''}" data-pid="${esc(p.id)}" aria-pressed="${!!(i && !dupClash(g[0], p))}" aria-label="Foto zum Löschen markieren"><img src="${purl(p)}" alt=""><span class="tick">${ico('check')}</span></button>`).join('')}</div>
      <p class="small muted">${g.map(p => esc([U.fStamp(p.takenAt), p.placeId && pName(p.placeId), p.entryId && 'im Tagebuch', p.id === D.t.coverId && 'Titelbild'].filter(Boolean).join(' · '))).join('<br>')}</p>
      <button class="btn sm ghost" data-keep="${gi}">Alle behalten</button></section>`).join('')}</div>
    <div class="sheet-foot"><button class="btn primary" id="dupDel"></button></div>`);
  const btn = $('#dupDel', s.el);
  const marked = () => $$('.dup .sel', s.el).map(b => b.dataset.pid);
  const upd = () => { const n = marked().length; btn.disabled = !n; btn.textContent = n ? `${plural(n, 'Foto', 'Fotos')} löschen` : 'Nichts ausgewählt'; };
  upd();
  s.el.addEventListener('click', e => {
    const b = e.target.closest('[data-pid]'), k = e.target.closest('[data-keep]');
    if (b) { b.setAttribute('aria-pressed', b.classList.toggle('sel')); upd(); }
    if (k) {
      const g = groups[+k.dataset.keep], l = noDup();
      for (const a of g) for (const c of g) if (a.id < c.id) l.push(pairKey(a.id, c.id));
      try { ls.setItem('rj.nodup', JSON.stringify([...new Set(l)].slice(-2000))); } catch { /* voll */ }
      k.closest('.dup').remove(); upd(); dupBar();
      if (!$('.dup', s.el)) closeSheet(s);
    }
  });
  btn.onclick = async () => {
    const ids = new Set(marked()), into = new Map(); let gone = 0;
    for (const g of groups) { const keep = g.find(p => !ids.has(p.id)); if (keep) g.forEach(p => { if (ids.has(p.id)) into.set(p.id, keep.id); }); else gone++; }
    if (!await ask(`${plural(ids.size, 'Foto', 'Fotos')} endgültig löschen?${gone ? `\n\nAchtung: Bei ${plural(gone, 'Motiv', 'Motiven')} sind alle Exemplare ausgewählt, dann bleibt davon keins übrig.` : '\n\nVon jedem Motiv bleibt ein Foto.'}`)) return;
    await deletePhotos(ids, into); closeSheet(s); await refresh(); toast(`${plural(ids.size, 'Foto', 'Fotos')} gelöscht`);
  };
}
function selBar() {
  const b = $('#selBar'); if (!b) return;
  b.innerHTML = sel ? `<button class="btn sm ghost" data-act="selEnd">Abbrechen</button><b>${sel.size} ausgewählt</b><button class="btn sm primary" data-act="selDel"${sel.size ? '' : ' disabled'}>${ico('trash', 'sm')} Löschen</button>` : '';
  b.hidden = !sel;
}

VIEWS.photos = d => {
  const groups = [];
  for (const p of d.photos) {
    const k = U.dateStr(new Date(p.takenAt || p.createdAt));
    if (groups.at(-1)?.[0] !== k) groups.push([k, []]);
    groups.at(-1)[1].push(p);
  }
  const html = groups.map(([date, ps]) => dayHead(d.t, date) + `<div class="grid photo-grid">${ps.map(p => `<button data-act="${sel ? 'selPick' : 'lb'}" data-scope="trip" data-id="${esc(p.id)}" class="${sel?.has(p.id) ? 'sel' : ''}" aria-label="${sel ? 'Foto auswählen' : 'Foto öffnen'}"${sel ? ` aria-pressed="${sel.has(p.id)}"` : ''}><img loading="lazy" src="${purl(p)}" alt="${esc(p.caption || '')}">${p.lat != null ? `<span class="geo">${ico('pin')}</span>` : ''}${sel ? `<span class="tick">${ico('check')}</span>` : ''}</button>`).join('')}</div>`).join('');
  if (sel) setTimeout(selBar); else if (d.photos.length > 1) setTimeout(dupBar, 300);
  return {
    html: `<div class="wrap${sel ? ' picking' : ''}">${html ? `<div id="dupBar" class="dup-bar"></div>${sel ? '' : `<div class="btns photo-tools"><button class="btn sm" data-act="selStart">${ico('check', 'sm')} Auswählen</button><button class="btn sm" data-act="dups">Doppelte suchen</button></div>`}<div id="selBar" class="sel-bar"${sel ? '' : ' hidden'}></div><p class="muted small" style="margin:16px 0 0">${plural(d.photos.length, 'Foto', 'Fotos')} · ${d.photos.filter(p => p.lat != null).length} davon mit Standort auf der Karte</p>${html}` : `<div class="empty">${ico('image')}<h2>Eure Fotos</h2><p>Füge Fotos hinzu – sie werden nach Tagen sortiert. Fotos mit Standort erscheinen automatisch auf der Karte.</p><button class="btn primary" data-act="addPhotos">${ico('camera')} Fotos hinzufügen</button></div>`}</div>`,
    fab: sel ? '' : `<button class="fab" data-act="addPhotos">${ico('camera')}<span>Fotos</span></button>`
  };
};

// ---------- Detailansichten ----------
function commentsHtml(store, o) {
  const list = o.comments || [];
  return `<div class="comments" data-comments="${store}:${esc(o.id)}"><h4 class="sub">Kommentare${list.length ? ` (${list.length})` : ''}</h4>
    ${list.map(c => `<div class="comment"><p>${esc(c.text)}</p><small>${esc(U.fStamp(c.at))}<button data-act="delComment" data-store="${store}" data-id="${esc(o.id)}" data-c="${esc(c.id)}" aria-label="Kommentar löschen">${ico('trash', 'sm')}</button></small></div>`).join('')}
    <div class="comment-add"><textarea id="cmt-${esc(o.id)}" rows="2" placeholder="Kommentar schreiben …" aria-label="Kommentar"></textarea><button class="btn sea" data-act="addComment" data-store="${store}" data-id="${esc(o.id)}" aria-label="Kommentar speichern">${ico('check')}</button></div></div>`;
}
async function openComments(store, id, after) {
  const o = await db.get(store, id);
  if (!o) return;
  const title = store === 'photos' ? 'Foto' : store === 'entries' ? (o.title || U.fWeek(o.date)) : o.name;
  openSheet(`${head(title)}<div class="sheet-body">${store === 'photos' ? `<img src="${purl(o)}" alt="" style="max-height:200px;border-radius:12px">` : ''}${commentsHtml(store, o)}</div>`, { onClose: () => { refresh(); after?.(); } });
  setTimeout(() => document.getElementById('cmt-' + id)?.focus(), 300);
}

async function openPlace(id) {
  const p = await db.get('places', id);
  if (!p) return;
  const photos = (await db.byTrip('photos', p.tripId)).filter(x => x.placeId === p.id).sort((a, b) => a.takenAt - b.takenAt);
  const people = D ? D.people.filter(x => x.placeId === p.id) : [];
  const c = CATS[p.cat] || CATS.other;
  const s = openSheet(`${head(pLabel(p))}<div class="sheet-body detail">
    ${p.lat != null ? '<div class="detail-map" id="pmap"></div>' : ''}
    <div class="meta"><span class="chip" style="background:${c.color};color:#fff">${ico(CATS[p.cat] ? p.cat : 'other', 'sm')} ${esc(c.label)}</span>${p.status === 'wish' ? '<span class="chip">Wunschliste</span>' : ''}${p.fav ? `<span class="chip">${ico('heart', 'sm fill')} Favorit</span>` : ''}${p.date ? `<span class="chip">${ico('cal', 'sm')} ${esc(U.fWeek(p.date))}</span>` : ''}</div>
    ${p.rating ? stars(p.rating) : ''}
    ${p.prices ? `<h4 class="sub">Preise</h4><p>${esc(p.prices)}</p>` : ''}
    ${p.address ? `<h4 class="sub">Adresse</h4><p>${esc(p.address)}</p>` : ''}
    ${p.notes ? `<h4 class="sub">Notizen</h4><p class="notes">${esc(p.notes)}</p>` : ''}
    ${people.length ? `<h4 class="sub">Menschen</h4>${people.map(x => personRow(x, D)).join('')}` : ''}
    <h4 class="sub">Fotos</h4>
    <div class="strip">${photos.map(ph => `<button data-act="lb" data-scope="place" data-sid="${esc(p.id)}" data-id="${esc(ph.id)}" aria-label="Foto öffnen"><img src="${purl(ph)}" alt=""></button>`).join('')}<button class="pick" data-act="addPlacePhotos" data-id="${esc(p.id)}" aria-label="Fotos hinzufügen">${ico('camera')}</button></div>
    <div class="btns">${p.lat != null ? `<button class="btn sm" data-act="showOnMap" data-lat="${p.lat}" data-lng="${p.lng}">${ico('map', 'sm')} Auf der Karte</button><a class="btn sm" href="${U.gmaps(p.lat, p.lng)}" target="_blank" rel="noopener">${ico('ext', 'sm')} Google Maps</a>` : ''}${/^https?:\/\//.test(p.link || '') ? `<a class="btn sm" href="${esc(p.link)}" target="_blank" rel="noopener">${ico('link', 'sm')} Link</a>` : ''}</div>
    ${commentsHtml('places', p)}
  </div><div class="sheet-foot"><button class="btn ghost danger" data-act="delPlace" data-id="${esc(p.id)}">${ico('trash')} Löschen</button><button class="btn sea" data-act="editPlace" data-id="${esc(p.id)}">${ico('edit')} Bearbeiten</button></div>`, { onClose: refresh });
  s.placeId = p.id;
  if (p.lat != null) {
    const m = makeMap($('#pmap', s.el), { center: [p.lat, p.lng], zoom: 15, layers: false });
    L.marker([p.lat, p.lng], { icon: pinIcon(p.cat, { wish: p.status === 'wish' }) }).addTo(m);
    s.maps.push(m);
    fixSize(m);
  }
}

// ---------- Foto-Ansicht ----------
function openLightbox(list, id) {
  closeLightbox();
  if (!list.length) return;
  const pname = pid => { const p = D?.places.find(p => p.id === pid); return p && pLabel(p); };
  const el = document.createElement('div');
  el.className = 'lb'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Fotos'); el.tabIndex = -1;
  el.innerHTML = `<div class="lb-top"><button class="icon-btn" data-act="lbClose" aria-label="Schließen">${ico('close')}</button><span id="lbN"></span><button class="icon-btn" data-act="lbComments" aria-label="Kommentare">${ico('chat')}</button><button class="icon-btn" data-act="lbEdit" aria-label="Foto bearbeiten">${ico('edit')}</button></div>
  <div class="lb-track">${list.map(p => `<figure class="lb-slide" style="margin:0"><div class="img">${isVid(p) ? `<video src="${purl(p, true)}" poster="${p.thumb ? purl(p) : ''}" controls playsinline preload="metadata" onerror="this.parentNode.querySelector('.vid-err').hidden=false;this.hidden=true"></video><div class="vid-err" hidden><p>Dieses Video kann der Browser nicht abspielen – es ist aber sicher gespeichert.</p><a class="btn sm sea" href="${purl(p, true)}" download="${esc(p.name || 'mietwagen-video.mp4')}">Video aufs Handy speichern</a></div>` : `<img src="${purl(p, true)}" alt="${esc(p.caption || '')}" loading="lazy">`}</div><figcaption class="lb-cap">${p.caption ? `<p>${esc(p.caption)}</p>` : ''}<small>${esc([U.fStamp(p.takenAt), pname(p.placeId), p.comments?.length && plural(p.comments.length, 'Kommentar', 'Kommentare')].filter(Boolean).join(' · '))}${p.lat != null ? ` · <a href="${U.gmaps(p.lat, p.lng)}" target="_blank" rel="noopener">Aufnahmeort</a>` : ''}</small><div class="btns">${isVid(p) ? '' : '<button class="btn sm ghost" style="color:#fff;border-color:rgba(255,255,255,.35)" data-act="lbCover">Als Titelbild</button>'}<button class="btn sm ghost" style="color:#fff;border-color:rgba(255,255,255,.35)" data-act="lbDelete">${ico('trash', 'sm')} Löschen</button></div></figcaption></figure>`).join('')}</div>`;
  document.body.append(el);
  document.body.style.overflow = 'hidden';
  const track = el.querySelector('.lb-track');
  LB = { el, list, track, i: Math.max(0, list.findIndex(p => p.id === id)) };
  const upd = () => {
    LB.i = Math.min(list.length - 1, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))); el.querySelector('#lbN').textContent = `${LB.i + 1} / ${list.length}`;
    el.querySelectorAll('video').forEach((v, j) => { if (v.closest('.lb-slide') !== track.children[LB.i] && !v.paused) v.pause(); });
  };
  track.addEventListener('scroll', upd, { passive: true });
  const start = LB.i;
  requestAnimationFrame(() => { track.scrollTo({ left: start * track.clientWidth, behavior: 'auto' }); LB.i = start; el.querySelector('#lbN').textContent = `${start + 1} / ${list.length}`; el.focus(); });
}
function closeLightbox() { if (!LB) return; LB.el.remove(); LB = null; if (!sheets.length) document.body.style.overflow = ''; }
const lbPhoto = () => LB?.list[LB.i];
async function reopenLb(id) {
  if (!LB) return;
  const list = (await Promise.all(LB.list.map(p => db.get('photos', p.id)))).filter(Boolean);
  openLightbox(list, id);
}
function lbMove(dir) { if (!LB) return; const i = Math.max(0, Math.min(LB.list.length - 1, LB.i + dir)); LB.track.scrollTo({ left: i * LB.track.clientWidth, behavior: 'smooth' }); }

// ---------- Formulare ----------
const flat = fields => fields.flatMap(f => f.type === 'row' ? f.fields : [f]);
function fieldHtml(f, vals) {
  if (f.type === 'row') return `<div class="fld-row">${f.fields.map(x => fieldHtml(x, vals)).join('')}</div>`;
  const v = vals[f.k] ?? f.def ?? '';
  const id = 'f_' + f.k;
  const lab = `<label for="${id}">${esc(f.label)}${f.req ? ' *' : ''}</label>`;
  const hint = f.hint ? `<p class="hint">${esc(f.hint)}</p>` : '';
  switch (f.type) {
    case 'chips': return `<div class="chips pick-chips" data-for="f_${f.target}">${f.opts.map(o => `<button type="button" class="chip${vals[f.target] === o ? ' on' : ''}" data-act="pickChip" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
    case 'textarea': return `<div class="fld">${lab}<textarea id="${id}" rows="${f.rows || 4}" placeholder="${esc(f.ph || '')}">${esc(v)}</textarea>${hint}</div>`;
    case 'select': return `<div class="fld">${lab}<select id="${id}">${f.opts.map(([a, b]) => `<option value="${esc(a)}"${String(a) === String(v) ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>${hint}</div>`;
    case 'check': return `<label class="fld check"><input type="checkbox" id="${id}"${v ? ' checked' : ''}><span>${esc(f.label)}</span></label>`;
    case 'rating': return `<div class="fld"><span class="lbl">${esc(f.label)}</span><div class="rating" id="${id}">${[1, 2, 3, 4, 5].map(n => `<input type="radio" name="${id}" id="${id}${n}" value="${n}"${+v === n ? ' checked' : ''}><label for="${id}${n}" class="${n <= +v ? 'on' : ''}" aria-label="${n} von 5 Sternen">${ico('star')}</label>`).join('')}</div><p class="hint">Nochmal tippen entfernt die Bewertung.</p></div>`;
    case 'decimal': return `<div class="fld">${lab}<input id="${id}" type="text" inputmode="decimal" autocomplete="off" value="${esc(v === '' || v == null ? '' : String(v).replace('.', ','))}" placeholder="${esc(f.ph || '')}"></div>`;
    case 'location': return `<div class="fld"><span class="lbl">${esc(f.label)}</span><div class="loc">
      <div class="loc-search"><input id="locQ" type="search" enterkeyhint="search" placeholder="Ort oder Adresse suchen" aria-label="Ort oder Adresse suchen" autocomplete="off"><button type="button" class="btn sea sm" data-act="locSearch" aria-label="Suchen">${ico('search', 'sm')}</button></div>
      <div class="loc-res" id="locRes"></div>
      <div class="loc-map" id="locMap"></div>
      <div class="loc-row"><span id="locTxt">Tippe auf die Karte oder suche oben</span><button type="button" class="btn sm" data-act="locMe">${ico('locate', 'sm')} Mein Standort</button><button type="button" class="btn sm ghost" data-act="locClear" aria-label="Ort entfernen">${ico('close', 'sm')}</button></div>
      <div class="loc-link"><input id="locLink" type="text" inputmode="url" autocomplete="off" placeholder="… oder Google-Maps-Link / Koordinaten einfügen" aria-label="Google-Maps-Link oder Koordinaten"></div>
    </div>${hint}</div>`;
    case 'photos': return `<div class="fld"><span class="lbl">${esc(f.label)}</span><div class="thumbs" id="ph_${f.k}">${(v || []).map(p => `<div class="t${isVid(p) ? ' vid' : ''}" data-pid="${esc(p.id)}"><img src="${purl(p)}" alt=""><button type="button" data-act="phToggle" aria-label="Foto entfernen">${ico('close')}</button></div>`).join('')}<label class="pick" aria-label="Fotos auswählen">${ico('camera')}<input type="file" accept="${f.accept || 'image/*'}"${f.single ? '' : ' multiple'} id="${id}"></label></div>${hint}</div>`;
    case 'voice': return `<div class="fld voice"><div class="btns" style="margin-top:-6px">${SR ? `<button type="button" class="btn sm" id="dictBtn" data-act="dictate" data-target="f_${f.target}">${ico('mic', 'sm')} Diktieren</button>` : ''}<button type="button" class="btn sm" id="memoBtn" data-act="memoRec">${ico('rec', 'sm')} Sprachnotiz aufnehmen</button><button type="button" class="btn sm" data-act="tidy" data-target="f_${f.target}">${ico('check', 'sm')} Text aufräumen</button></div><div class="memos" id="memoList"></div><p class="hint">${SR ? '„Diktieren“ schreibt mit, was du sagst, und räumt „äh“ und Wiederholungen automatisch weg (braucht Internet). Sag „Punkt“, „Komma“ oder „neuer Absatz“ für Satzzeichen. Eine Sprachnotiz speichert deine Stimme zum Anhören.' : 'Eine Sprachnotiz speichert deine Stimme zum späteren Anhören. Zum Diktieren kannst du auch die Mikrofon-Taste deiner Tastatur nutzen.'}</p></div>`;
    case 'hint': return `<p class="hint" style="margin:-6px 0 16px">${esc(f.label)}</p>`;
    default: return `<div class="fld">${lab}<input id="${id}" type="${f.type || 'text'}" value="${esc(v)}" placeholder="${esc(f.ph || '')}"${f.type === 'url' ? ' inputmode="url" autocomplete="off"' : ''}${f.ac === false ? ' autocomplete="off"' : ''}>${hint}</div>`;
  }
}
function collect(form, fields) {
  const out = {};
  for (const f of flat(fields)) {
    if (f.type === 'hint' || f.type === 'chips') continue;
    const el = form.querySelector('#f_' + f.k);
    if (f.type === 'check') out[f.k] = el.checked;
    else if (f.type === 'rating') out[f.k] = +(form.querySelector(`input[name="f_${f.k}"]:checked`)?.value || 0);
    else if (f.type === 'location') out[f.k] = FORM.loc;
    else if (f.type === 'voice') out[f.k] = FORM.memos;
    else if (f.type === 'photos') out[f.k] = { drop: $$(`#ph_${f.k} .t.gone:not(.new)`, form).map(x => x.dataset.pid), add: (FORM.files[f.k] || []).map(x => x.file) };
    else if (f.type === 'decimal') { const s = el.value.trim().replace(/\s/g, ''); out[f.k] = s === '' ? null : parseFloat(s.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s); }
    else out[f.k] = el.value.trim();
  }
  return out;
}
function formSheet({ title, fields, values = {}, onSave, onDelete, delAsk, delLabel = 'Löschen', onPick, onReverse, center, pin }) {
  const s = openSheet(`<form novalidate>${head(title)}<div class="sheet-body"><p class="form-err" id="formErr" role="alert"></p>${fields.map(f => fieldHtml(f, values)).join('')}</div><div class="sheet-foot">${onDelete ? `<button type="button" class="btn ghost danger" data-del>${ico('trash')} ${esc(delLabel)}</button>` : ''}<button type="submit" class="btn primary">Speichern</button></div></form>`);
  const form = s.el.querySelector('form');
  const ctx = FORM = { s, loc: null, files: {}, onPick, onReverse, pin, map: null, marker: null, results: [] };
  s.onClose = () => { stopVoice(); if (FORM === ctx) FORM = null; };
  const vf = flat(fields).find(f => f.type === 'voice');
  if (vf) { ctx.memos = [...(values[vf.k] || [])]; drawMemos(); }
  const lf = flat(fields).find(f => f.type === 'location');
  if (lf) initLoc(s, values[lf.k], center);
  for (const r of $$('.rating', form)) {
    const paint = () => { const v = +(r.querySelector('input:checked')?.value || 0); $$('label', r).forEach((l, i) => l.classList.toggle('on', i < v)); };
    r.addEventListener('click', e => { const lab = e.target.closest('label'); if (!lab) return; const inp = document.getElementById(lab.htmlFor); if (inp.checked) { e.preventDefault(); inp.checked = false; paint(); } });
    r.addEventListener('change', paint);
  }
  for (const box of $$('.pick-chips', s.el)) $('#' + box.dataset.for, s.el)?.addEventListener('input', e => $$('.chip', box).forEach(c => c.classList.toggle('on', c.dataset.v === e.target.value)));
  for (const f of flat(fields).filter(f => f.type === 'photos')) {
    form.querySelector('#f_' + f.k).addEventListener('change', e => {
      const box = form.querySelector('#ph_' + f.k);
      const list = ctx.files[f.k] ??= [];
      if (f.single) { list.length = 0; $$('.t.new', box).forEach(x => x.remove()); $$('.t', box).forEach(x => x.classList.add('gone')); }
      for (const file of e.target.files) {
        const key = U.uid();
        list.push({ key, file });
        const url = URL.createObjectURL(file);
        box.querySelector('.pick').insertAdjacentHTML('beforebegin', file.type.startsWith('video/') ? `<div class="t new vid" data-key="${key}"><video src="${url}#t=0.5" muted playsinline preload="metadata"></video><button type="button" data-act="phToggle" aria-label="Video entfernen">${ico('close')}</button></div>` : `<div class="t new" data-key="${key}"><img src="${url}" alt=""><button type="button" data-act="phToggle" aria-label="Foto entfernen">${ico('close')}</button></div>`);
      }
      e.target.value = '';
    });
  }
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const vals = collect(form, fields);
    let bad = null;
    for (const f of flat(fields)) {
      if (!f.req) continue;
      const empty = vals[f.k] == null || vals[f.k] === '' || Number.isNaN(vals[f.k]);
      form.querySelector('#f_' + f.k)?.closest('.fld')?.classList.toggle('err', empty);
      if (empty && !bad) bad = f;
    }
    const err = form.querySelector('#formErr');
    if (bad) { err.textContent = `Bitte „${bad.label}“ ausfüllen.`; form.querySelector('#f_' + bad.k)?.focus(); return; }
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true; btn.textContent = 'Speichert …';
    try { await onSave(vals); closeSheet(s); refresh(); }
    catch (x) { console.error(x); err.textContent = x.message || 'Speichern fehlgeschlagen'; btn.disabled = false; btn.textContent = 'Speichern'; s.el.querySelector('.sheet-body').scrollTop = 0; }
  });
  form.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (await ask(delAsk || 'Wirklich löschen?')) { await onDelete(); closeSheet(s); refresh(); }
  });
  if (!matchMedia('(pointer:coarse)').matches) setTimeout(() => form.querySelector('.sheet-body input:not([type=search]):not([type=file]), .sheet-body textarea')?.focus(), 280);
  return s;
}

// Ortsauswahl im Formular
function initLoc(s, v, center) {
  const el = $('#locMap', s.el);
  const last = !center && D?.t && mapViews()[D.t.id];
  const c = center || last?.c || D?.t.center;
  const m = makeMap(el, { center: v ? [v.lat, v.lng] : c || [30, 0], zoom: v ? 15 : last ? Math.max(last.z, 12) : c ? 10 : 2, layers: false });
  s.maps.push(m);
  FORM.map = m;
  if (v) setLoc(v.lat, v.lng);
  m.on('click', e => setLoc(e.latlng.lat, e.latlng.lng, false, true));
  fixSize(m);
  $('#locLink', s.el).addEventListener('input', e => {
    const val = e.target.value;
    const p = U.parseLocation(val);
    if (p) { setLoc(p[0], p[1], true, true); toast('Standort aus dem Link übernommen'); }
    else if (/goo\.gl|maps\.app/.test(val)) toast('Kurzlinks kann die App nicht lesen – öffne den Link im Browser und kopiere die lange Adresse.', 5000);
  });
  $('#locQ', s.el).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); A.locSearch(); } });
}
function setLoc(lat, lng, fly, reverse) {
  if (!FORM?.map) return;
  FORM.loc = { lat, lng };
  if (FORM.marker) FORM.marker.setLatLng([lat, lng]);
  else FORM.marker = L.marker([lat, lng], { icon: pinIcon(FORM.pin || 'other', { hotel: FORM.pin === 'hotel' }), draggable: true }).addTo(FORM.map)
    .on('dragend', e => { const p = e.target.getLatLng(); setLoc(p.lat, p.lng, false, true); });
  if (fly) FORM.map.setView([lat, lng], Math.max(FORM.map.getZoom(), 15));
  const t = $('#locTxt', FORM.s.el); if (t) t.textContent = U.fCoord(lat, lng);
  if (reverse && FORM.onReverse) { const ctx = FORM; U.reverseGeocode(lat, lng).then(r => { if (r && FORM === ctx) ctx.onReverse(r); }); }
}

const placeOpts = () => [['', '—'], ...(D?.places || []).map(p => [p.id, pLabel(p)])];

function tripForm(t, pre) {
  const cover = t?.coverId && D?.photos.find(p => p.id === t.coverId);
  formSheet({
    title: t ? 'Reise bearbeiten' : 'Neue Reise',
    fields: [
      { k: 'title', label: 'Name der Reise', req: true, ph: 'z. B. Fuerteventura' },
      { k: 'destination', label: 'Reiseziel', ph: 'Insel, Stadt oder Region' },
      { type: 'row', fields: [{ k: 'start', label: 'Von', type: 'date', req: true }, { k: 'end', label: 'Bis', type: 'date', req: true }] },
      { k: 'startTime', label: 'Abflug / Start um (für den Countdown, optional)', type: 'time' },
      { k: 'countdown', label: 'Countdown bis zur Abreise anzeigen', type: 'check', def: true },
      { k: 'loc', label: 'Wo auf der Karte?', type: 'location', hint: 'Damit die Karten dieser Reise gleich am richtigen Ort starten.' },
      { type: 'row', fields: [{ k: 'companions', label: 'Mitreisende', ph: 'Wer ist dabei?' }, { k: 'currency', label: 'Währung vor Ort', type: 'select', opts: CURRENCIES.map(c => [c, c]), def: 'EUR' }] },
      { k: 'cover', label: 'Titelbild', type: 'photos', single: true },
      { k: 'notes', label: 'Notizen', type: 'textarea', ph: 'Flugdaten, Mietwagen, Ideen …' }
    ],
    values: t ? { ...t, loc: t.center ? { lat: t.center[0], lng: t.center[1] } : null, cover: cover ? [cover] : [] } : { countdown: true, ...pre },
    center: t?.center || (pre?.loc ? [pre.loc.lat, pre.loc.lng] : undefined),
    pin: 'sight',
    onPick: x => { fill('#f_destination', x.label.split(',').slice(0, 2).join(',').trim()); fill('#f_title', x.name); },
    onSave: async v => {
      if (v.end < v.start) throw new Error('Das Enddatum liegt vor dem Startdatum.');
      const o = t ? { ...t } : { id: U.uid(), packing: [] };
      Object.assign(o, { title: v.title, destination: v.destination, start: v.start, end: v.end, startTime: v.startTime, countdown: v.countdown, companions: v.companions, currency: v.currency, notes: v.notes, center: v.loc ? [v.loc.lat, v.loc.lng] : null });
      if (v.cover.drop.includes(o.coverId)) o.coverId = null;
      await db.put('trips', o);
      if (v.cover.add.length) { const ids = await addPhotos(v.cover.add, o.id); if (ids[0]) { o.coverId = ids[0]; await db.put('trips', o); } }
      persistOnce();
      if (!t) location.hash = `#/trip/${o.id}`;
    },
    onDelete: t ? async () => { logAdd({ t: 'delete', title: t.title, id: t.id }); await db.deleteTrip(t.id); location.hash = ''; } : null,
    delLabel: 'Reise löschen',
    delAsk: t ? `„${t.title}“ mit allen Orten, Fotos, Routen und Einträgen löschen? Du kannst sie 30 Tage lang in den Einstellungen zurückholen.` : ''
  });
}

const BOOKED_VIA = ['Booking.com', 'Check24', 'TUI', 'Expedia', 'HolidayCheck', 'Airbnb', 'Ab-in-den-Urlaub', 'Lastminute.de', 'Reisebüro', 'Direkt beim Hotel'];
function hotelForm(h) {
  formSheet({
    title: h ? 'Unterkunft bearbeiten' : 'Unterkunft hinterlegen',
    fields: [
      { k: 'name', label: 'Name', req: true, ph: 'Hotel, Apartment, Finca …' },
      { k: 'loc', label: 'Lage', type: 'location' },
      { k: 'address', label: 'Adresse' },
      { type: 'row', fields: [{ k: 'checkIn', label: 'Check-in', type: 'date' }, { k: 'checkInTime', label: 'ab Uhrzeit', type: 'time' }] },
      { type: 'row', fields: [{ k: 'checkOut', label: 'Check-out', type: 'date' }, { k: 'checkOutTime', label: 'bis Uhrzeit', type: 'time' }] },
      { type: 'row', fields: [{ k: 'room', label: 'Zimmernummer', ph: 'z. B. 214' }, { k: 'booking', label: 'Buchungsnummer' }] },
      { type: 'row', fields: [{ k: 'bookedOn', label: 'Gebucht am', type: 'date' }, { k: 'bookedVia', label: 'Gebucht bei', ph: 'Antippen oder tippen', ac: false }] },
      { type: 'chips', target: 'bookedVia', opts: BOOKED_VIA },
      { type: 'row', fields: [{ k: 'phone', label: 'Telefon', type: 'tel' }, { k: 'wifi', label: 'WLAN / Passwort' }] },
      { k: 'website', label: 'Website', type: 'url', ph: 'https://' },
      { k: 'rating', label: 'Bewertung', type: 'rating' },
      { k: 'notes', label: 'Notizen', type: 'textarea', ph: 'Frühstückszeiten, Pool, Handtuchkarte, Tipps …' },
      { k: 'staffHint', type: 'hint', label: 'Personal mit Namen trägst du nach dem Speichern direkt an der Unterkunft ein.' }
    ],
    values: h ? { ...h, loc: ll(h) } : { checkIn: D.t.start, checkOut: D.t.end },
    pin: 'hotel',
    onPick: x => { fill('#f_name', x.name); fill('#f_address', x.label); },
    onReverse: r => fill('#f_address', r.label),
    onSave: async v => {
      const { loc, ...rest } = v;
      const o = h ? { ...h } : { id: U.uid(), tripId: D.t.id };
      Object.assign(o, rest, { lat: loc?.lat ?? null, lng: loc?.lng ?? null });
      await db.put('hotels', o); persistOnce();
    },
    onDelete: h ? async () => { await db.del('hotels', h.id); for (const p of D.people.filter(p => p.hotelId === h.id)) { delete p.hotelId; await db.put('people', p); } } : null,
    delLabel: 'Entfernen', delAsk: 'Diese Unterkunft entfernen? Eingetragene Personen bleiben unter „Menschen“ erhalten.'
  });
}

function personForm(p, hotelId) {
  formSheet({
    title: p ? 'Person bearbeiten' : 'Person hinzufügen',
    fields: [
      { k: 'name', label: 'Name', req: true },
      { k: 'role', label: 'Wer ist das?', ph: 'z. B. Rezeption, Kellner, Tauchlehrerin' },
      { k: 'where', label: 'Wo kennengelernt?', type: 'select', opts: [['', '—'], ...D.hotels.map(h => ['h:' + h.id, h.name]), ...D.places.map(x => ['p:' + x.id, x.name])] },
      { k: 'contact', label: 'Kontakt (optional)', ph: 'Instagram, Telefon, E-Mail' },
      { k: 'note', label: 'Notiz', type: 'textarea', rows: 3, ph: 'Woran du dich erinnern möchtest' }
    ],
    values: p ? { ...p, where: p.hotelId ? 'h:' + p.hotelId : p.placeId ? 'p:' + p.placeId : '' } : { where: hotelId ? 'h:' + hotelId : '' },
    onSave: async v => {
      const o = p ? { ...p } : { id: U.uid(), tripId: D.t.id };
      const { where, ...rest } = v;
      Object.assign(o, rest);
      delete o.hotelId; delete o.placeId;
      if (where.startsWith('h:')) o.hotelId = where.slice(2);
      if (where.startsWith('p:')) o.placeId = where.slice(2);
      await db.put('people', o);
    },
    onDelete: p ? () => db.del('people', p.id) : null, delAsk: p ? `${p.name} entfernen?` : ''
  });
}

function placeForm(p, preset = {}) {
  const photos = p ? D.photos.filter(x => x.placeId === p.id) : [];
  formSheet({
    title: p ? 'Ort bearbeiten' : 'Neuer Ort',
    fields: [
      { k: 'name', label: 'Name', req: true, ph: 'z. B. Strandbar, Restaurant, Düne' },
      { type: 'row', fields: [{ k: 'cat', label: 'Kategorie', type: 'select', opts: Object.entries(CATS).map(([k, v]) => [k, v.label]), def: 'food' }, { k: 'status', label: 'Status', type: 'select', opts: [['visited', 'Waren wir'], ['wish', 'Wollen wir hin']], def: 'visited' }] },
      { k: 'loc', label: 'Ort auf der Karte', type: 'location' },
      { type: 'row', fields: [{ k: 'date', label: 'Datum', type: 'date' }, { k: 'fav', label: 'Favorit', type: 'check' }] },
      { k: 'rating', label: 'Bewertung', type: 'rating' },
      { k: 'prices', label: 'Preise', ph: 'z. B. Paella 16 €, Cocktail 8 €' },
      { k: 'address', label: 'Adresse' },
      { k: 'link', label: 'Link', type: 'url', ph: 'Website, Speisekarte …' },
      { k: 'notes', label: 'Notizen', type: 'textarea', ph: 'Was war besonders? Was sollte man bestellen?' },
      { k: 'photos', label: 'Fotos', type: 'photos', hint: p ? 'Entfernte Fotos bleiben in der Fotogalerie der Reise.' : '' }
    ],
    values: p ? { ...p, loc: ll(p), photos } : { date: defDate(), ...preset },
    pin: p?.cat || 'food',
    onPick: x => { fill('#f_name', x.name); fill('#f_address', x.label); },
    onReverse: r => fill('#f_address', r.label),
    onSave: async v => {
      const { loc, photos: ph, ...rest } = v;
      const o = p ? { ...p } : { id: U.uid(), tripId: D.t.id, comments: [] };
      Object.assign(o, rest, { lat: loc?.lat ?? null, lng: loc?.lng ?? null });
      await db.put('places', o);
      await applyPhotos(ph, { placeId: o.id });
      persistOnce();
    },
    onDelete: p ? () => deletePlace(p.id) : null, delAsk: 'Diesen Ort löschen? Fotos bleiben in der Galerie.'
  });
}
async function deletePlace(id) {
  for (const s of ['photos', 'people', 'expenses']) for (const o of await db.byTrip(s, D.t.id)) if (o.placeId === id) { delete o.placeId; await db.put(s, o); }
  await db.del('places', id);
}
async function applyPhotos(val, link) {
  const [k, id] = Object.entries(link)[0];
  for (const pid of val.drop) { const ph = await db.get('photos', pid); if (ph && ph[k] === id) { delete ph[k]; await db.put('photos', ph); } }
  if (val.add.length) await addPhotos(val.add, D.t.id, link);
}

function entryForm(e, { dictate = false } = {}) {
  const photos = e ? D.photos.filter(x => x.entryId === e.id) : [];
  const s = formSheet({
    title: e ? 'Eintrag bearbeiten' : 'Neuer Tagebucheintrag',
    fields: [
      { k: 'date', label: 'Tag', type: 'date', req: true },
      { k: 'title', label: 'Überschrift', ph: 'z. B. Dünen von Corralejo' },
      { k: 'text', label: 'Was habt ihr erlebt?', type: 'textarea', rows: 8 },
      { k: 'memos', type: 'voice', target: 'text' },
      { type: 'row', fields: [{ k: 'mood', label: 'Stimmung', type: 'select', opts: MOODS.map((m, i) => [i || '', m || '—']) }, { k: 'weather', label: 'Wetter', ph: 'z. B. 23 °C, sonnig, windig' }] },
      { k: 'photos', label: 'Fotos', type: 'photos' }
    ],
    values: e ? { ...e, photos } : { date: defDate() },
    onSave: async v => {
      const { photos: ph, ...rest } = v;
      const o = e ? { ...e } : { id: U.uid(), tripId: D.t.id, comments: [] };
      Object.assign(o, rest, { mood: +v.mood || 0 });
      if (!o.text && !o.title && !o.memos.length && !ph.add.length) throw new Error('Der Eintrag ist noch leer – schreib, diktiere oder nimm eine Sprachnotiz auf.');
      await db.put('entries', o);
      await applyPhotos(ph, { entryId: o.id });
      persistOnce();
    },
    onDelete: e ? async () => { for (const ph of D.photos.filter(x => x.entryId === e.id)) { delete ph.entryId; await db.put('photos', ph); } await db.del('entries', e.id); } : null,
    delAsk: 'Diesen Eintrag löschen? Fotos bleiben in der Galerie.'
  });
  if (dictate) startDictation($('#f_text', s.el), $('#dictBtn', s.el));
}

// ---------- Sprache: Diktieren und Sprachnotizen ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const memoUrls = new Map();
function memoUrl(m) { let u = memoUrls.get(m.id); if (!u) { u = URL.createObjectURL(m.blob); memoUrls.set(m.id, u); } return u; }
const fMemo = ms => { const s = Math.round((ms || 0) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
let dict = null, recorder = null;
const glue = (a, b) => !b.trim() ? a : !a.trim() ? b.trim().replace(/^./, c => c.toUpperCase()) : `${a.replace(/\s+$/, '')}${/[.!?]$/.test(a.trim()) ? ' ' + b.trim().replace(/^./, c => c.toUpperCase()) : ' ' + b.trim()}`;
function startDictation(ta, btn) {
  if (!ta) return;
  if (dict) { dict.want = false; dict.r.stop(); return; }
  if (!SR) { toast('Diktieren wird von diesem Browser nicht unterstützt – nutze die Mikrofon-Taste der Tastatur.', 5000); return; }
  if (recorder) recorder.stop();
  const r = new SR();
  r.lang = 'de-DE'; r.interimResults = true; r.continuous = false;
  const st = dict = { r, want: true, text: ta.value, session: '', silent: 0 };
  const label = btn?.innerHTML;
  const show = () => { ta.value = glue(st.text, st.session); ta.scrollTop = ta.scrollHeight; };
  r.onresult = e => { st.session = [...e.results].map(x => x[0].transcript).join(''); st.silent = 0; show(); };
  r.onerror = e => {
    if (e.error === 'no-speech') { if (++st.silent >= 2) st.want = false; return; }
    if (e.error === 'aborted') return;
    st.want = false;
    toast(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Das Mikrofon wurde nicht erlaubt.' : e.error === 'network' ? 'Diktieren braucht eine Internetverbindung.' : 'Diktieren unterbrochen: ' + e.error, 5000);
  };
  r.onend = () => {
    st.text = glue(st.text, U.tidyText(st.session)); st.session = ''; ta.value = st.text;
    if (st.want && dict === st) { try { r.start(); return; } catch { /* Neustart nicht möglich */ } }
    if (dict === st) dict = null;
    if (btn?.isConnected) { btn.classList.remove('on'); btn.innerHTML = label; }
  };
  try { r.start(); } catch { dict = null; toast('Diktieren konnte nicht starten'); return; }
  if (btn) { btn.classList.add('on'); btn.innerHTML = `${ico('stop', 'sm')} Diktieren beenden`; }
  toast('Sprich jetzt – ich schreibe mit', 2500);
}
async function toggleMemo(btn) {
  if (recorder) { recorder.stop(); return; }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toast('Sprachaufnahmen werden von diesem Browser nicht unterstützt', 4000); return; }
  if (dict) { dict.want = false; dict.r.stop(); }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch { toast('Das Mikrofon wurde nicht erlaubt.', 4000); return; }
  const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported?.(t)) || '';
  const mr = new MediaRecorder(stream, type ? { mimeType: type } : {});
  const chunks = [], t0 = Date.now(), ctx = FORM, label = btn.innerHTML;
  const timer = setInterval(() => { if (btn.isConnected) btn.innerHTML = `${ico('stop', 'sm')} Aufnahme beenden · ${fMemo(Date.now() - t0)}`; }, 500);
  mr.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  mr.onstop = () => {
    clearInterval(timer); stream.getTracks().forEach(t => t.stop()); recorder = null;
    if (btn.isConnected) { btn.classList.remove('on'); btn.innerHTML = label; }
    const blob = new Blob(chunks, { type: mr.mimeType || type || 'audio/webm' });
    if (!blob.size || !ctx || FORM !== ctx) return;
    ctx.memos.push({ id: U.uid(), blob, dur: Date.now() - t0, at: Date.now() });
    drawMemos();
  };
  mr.start(1000); recorder = mr;
  btn.classList.add('on'); btn.innerHTML = `${ico('stop', 'sm')} Aufnahme beenden · 0:00`;
}
function stopVoice() { if (dict) { dict.want = false; try { dict.r.stop(); } catch { /* egal */ } } if (recorder) recorder.stop(); }
function drawMemos() {
  const box = $('#memoList');
  if (box && FORM?.memos) box.innerHTML = FORM.memos.map(m => `<div class="memo">${ico('mic', 'sm')}<audio controls preload="metadata" src="${memoUrl(m)}"></audio><span>${fMemo(m.dur)}</span><button type="button" class="icon-btn" data-act="memoDel" data-id="${esc(m.id)}" aria-label="Sprachnotiz entfernen">${ico('trash', 'sm')}</button></div>`).join('');
}

function expenseForm(x) {
  formSheet({
    title: x ? 'Ausgabe bearbeiten' : 'Neue Ausgabe',
    fields: [
      { k: 'title', label: 'Wofür?', req: true, ph: 'z. B. Abendessen, Mietwagen, Bootstour' },
      { type: 'row', fields: [{ k: 'amount', label: 'Betrag', type: 'decimal', req: true, ph: '0,00' }, { k: 'currency', label: 'Währung', type: 'select', opts: CURRENCIES.map(c => [c, c]) }] },
      { type: 'row', fields: [{ k: 'date', label: 'Datum', type: 'date' }, { k: 'cat', label: 'Kategorie', type: 'select', opts: Object.entries(EXP_CATS) }] },
      { k: 'placeId', label: 'Ort (optional)', type: 'select', opts: placeOpts() }
    ],
    values: x || { date: defDate(), currency: D.t.currency || 'EUR', cat: 'food' },
    onSave: async v => {
      const o = x ? { ...x } : { id: U.uid(), tripId: D.t.id };
      Object.assign(o, v);
      await db.put('expenses', o);
    },
    onDelete: x ? () => db.del('expenses', x.id) : null
  });
}

function photoForm(p) {
  formSheet({
    title: 'Foto bearbeiten',
    fields: [
      { k: 'caption', label: 'Bildunterschrift', type: 'textarea', rows: 3 },
      { k: 'placeId', label: 'Gehört zum Ort', type: 'select', opts: placeOpts() },
      { k: 'entryId', label: 'Gehört zum Tagebucheintrag', type: 'select', opts: [['', '—'], ...D.entries.map(e => [e.id, `${U.fShort(e.date)} · ${e.title || 'Eintrag'}`])] },
      { k: 'loc', label: 'Aufnahmeort', type: 'location' }
    ],
    values: { ...p, loc: ll(p) },
    onSave: async v => {
      const o = await db.get('photos', p.id);
      o.caption = v.caption;
      for (const k of ['placeId', 'entryId']) { if (v[k]) o[k] = v[k]; else delete o[k]; }
      if (v.loc) { o.lat = v.loc.lat; o.lng = v.loc.lng; } else { delete o.lat; delete o.lng; }
      await db.put('photos', o);
      await reopenLb(o.id);
    }
  });
}

function routeForm(r) {
  formSheet({
    title: 'Route bearbeiten',
    fields: [{ k: 'name', label: 'Name', req: true }, { k: 'date', label: 'Datum', type: 'date' }, { k: 'color', label: 'Farbe', type: 'select', opts: ROUTE_COLORS.map((c, i) => [c, ['Koralle', 'Atlantik', 'Pink', 'Sonne', 'Grün', 'Violett'][i]]) }],
    values: r,
    onSave: async v => { await db.put('routes', { ...(await db.get('routes', r.id)), ...v }); },
    onDelete: () => db.del('routes', r.id), delAsk: 'Diese Route löschen?'
  });
}

// ---------- GPS-Aufzeichnung ----------
const rec = { active: false, route: null, watch: null, lock: null, saver: null, onPoint: null, dist: 0 };
async function wake() { try { rec.lock = await navigator.wakeLock?.request('screen'); } catch { /* nicht unterstützt */ } }
document.addEventListener('visibilitychange', () => {
  if (!rec.active) return;
  if (document.visibilityState === 'visible') wake(); else saveRec();
});
function beginRec(r) {
  Object.assign(rec, { active: true, route: r, dist: U.pathLength(r.points) });
  try { ls.setItem('rj.rec', r.id); } catch { /* egal */ }
  rec.warned = false;
  rec.watch = navigator.geolocation.watchPosition(onPos, e => {
    if (e.code === 1) { toast('GPS: ' + geoErr(e), 5000); A.stopRec(); }
    else if (!rec.warned) { rec.warned = true; toast('GPS-Signal ist gerade schwach – die Aufzeichnung läuft weiter', 4000); }
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 60000 });
  rec.saver = setInterval(saveRec, 15000);
  wake(); showRecBar();
}
function onPos(p) {
  const { latitude, longitude, accuracy } = p.coords;
  if (accuracy > 50) return;
  const pts = rec.route.points;
  const pt = [+latitude.toFixed(6), +longitude.toFixed(6), p.timestamp];
  const last = pts.at(-1);
  if (last) { const d = U.dist(last, pt); if (d < Math.max(5, accuracy / 2)) return; rec.dist += d; }
  pts.push(pt);
  rec.onPoint?.(pt);
}
async function saveRec() { if (!rec.active) return; const r = rec.route; r.distance = rec.dist; await db.put('routes', r); }
async function finishRoute(r) {
  r.active = false;
  r.distance = U.pathLength(r.points);
  const t = r.points.map(p => p[2]).filter(Boolean);
  r.duration = t.length > 1 ? t.at(-1) - t[0] : 0;
  if (r.points.length < 2) { await db.del('routes', r.id); toast('Zu wenige GPS-Punkte – nichts gespeichert'); }
  else { await db.put('routes', r); toast(`Route gespeichert: ${U.fKm(r.distance)}`); }
}
function showRecBar() {
  const b = $('#recbar');
  b.hidden = !rec.active;
  b.innerHTML = rec.active ? `<span class="pulse"></span><span id="recInfo"></span><button data-act="stopRec">Stopp</button>` : '';
  updRecBar();
}
function updRecBar() { const i = $('#recInfo'); if (i && rec.active) i.textContent = `Aufzeichnung · ${U.fKm(rec.dist)} · ${U.fClock(Date.now() - rec.route.startedAt)}`; }
async function resumeRec() {
  let id; try { id = ls.getItem('rj.rec'); } catch { return; }
  if (!id) return;
  const r = await db.get('routes', id);
  if (!r?.active) { try { ls.removeItem('rj.rec'); } catch { /* egal */ } return; }
  const s = openSheet(`${head('Aufzeichnung unterbrochen')}<div class="sheet-body"><p>Die Route „${esc(r.name)}“ wurde unterbrochen (bisher ${U.fKm(U.pathLength(r.points))}). Möchtest du weiter aufzeichnen?</p></div><div class="sheet-foot"><button class="btn" data-end>Beenden & speichern</button><button class="btn primary" data-go>Weiter aufzeichnen</button></div>`);
  s.el.querySelector('[data-go]').onclick = () => { closeSheet(s); beginRec(r); refresh(); };
  s.el.querySelector('[data-end]').onclick = async () => { closeSheet(s); try { ls.removeItem('rj.rec'); } catch { /* egal */ } await finishRoute(r); refresh(); };
}


// ---------- Google-Zeitachse importieren ----------
async function importTimeline(file) {
  toast('Zeitachse wird gelesen …', 60000);
  let data;
  try { data = JSON.parse(await file.text()); } catch { toast('Die Datei konnte nicht gelesen werden. Wähle die exportierte Zeitachsen-Datei (.json).', 6000); return; }
  const { pts, visits } = U.parseTimeline(data);
  const t = D.t;
  const from = U.parseDate(t.start).getTime(), to = U.parseDate(U.addDays(t.end, 1)).getTime();
  let P = pts.filter(p => p[2] >= from && p[2] < to);
  let V = visits.filter(v => v.end > from && v.start < to && v.end - v.start >= 6e5 && !/HOME|WORK/.test(v.type));
  const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
  const ref = t.center || (P.length ? [med(P.map(p => p[0])), med(P.map(p => p[1]))] : V.length ? [V[0].lat, V[0].lng] : null);
  const near = ll => !ref || U.dist(ref, ll) < 150e3;
  P = P.filter(near); V = V.filter(v => near([v.lat, v.lng]));
  if (!P.length && !V.length) { toast(`In der Datei gibt es keine Zeitachsen-Daten vom ${U.fShort(t.start)} bis ${U.fShort(t.end)}.`, 6000); return; }
  // Tagesrouten
  const days = new Map();
  for (const p of P) { const k = U.dateStr(new Date(p[2])); if (!days.has(k)) days.set(k, []); const a = days.get(k); const l = a.at(-1); if (!l || l[0] !== p[0] || l[1] !== p[1]) a.push(p); }
  const done = new Set(D.routes.filter(r => r.tlDay).map(r => r.tlDay));
  const routes = [...days].filter(([k, a]) => a.length > 1 && !done.has(k)).map(([k, a]) => ({ day: k, pts: a, km: U.pathLength(a) }));
  // Besuche zusammenfassen (gleicher Ort mehrfach besucht)
  const list = [];
  for (const v of V.sort((a, b) => a.start - b.start)) {
    const same = list.find(x => (v.pid && x.pid === v.pid) || U.dist([x.lat, x.lng], [v.lat, v.lng]) < 60);
    if (same) { same.times.push([v.start, v.end]); continue; }
    const hotel = D.hotels.find(h => h.lat != null && U.dist([h.lat, h.lng], [v.lat, v.lng]) < 150);
    if (D.places.some(p => p.lat != null && U.dist([p.lat, p.lng], [v.lat, v.lng]) < 60)) continue;
    list.push({ ...v, times: [[v.start, v.end]], cat: 'other', hotel: hotel?.name });
  }
  if (!routes.length && !list.length) { toast('Alles aus diesem Zeitraum ist schon importiert.', 4000); return; }
  const when = x => x.times.map(([a, b]) => `${U.fWeek(U.dateStr(new Date(a)))}, ${U.fTime(a)}–${U.fTime(b)}`).slice(0, 2).join(' · ') + (x.times.length > 2 ? ` · und ${x.times.length - 2}× mehr` : '');
  const s = openSheet(`${head('Google-Zeitachse')}<div class="sheet-body">
    <p>Gefunden vom ${esc(U.fShort(t.start))} bis ${esc(U.fDate(t.end))}:</p>
    ${routes.length ? `<label class="check-row"><input type="checkbox" id="tlRoutes" checked><span><b>${plural(routes.length, 'Tagesroute', 'Tagesrouten')}</b> · ${U.fKm(routes.reduce((a, r) => a + r.km, 0))} insgesamt</span></label>` : ''}
    ${list.length ? `<h4 class="sub">Besuchte Orte</h4><p class="hint" style="margin-bottom:8px">Hake an, was ins Journal soll, und gib den Orten Namen. Vorschläge kommen von OpenStreetMap.</p>
    ${list.map((x, i) => `<div class="tl-row"><input type="checkbox" id="tl${i}" ${x.hotel ? '' : 'checked'} aria-label="Ort übernehmen"><div><input class="tl-name" id="tln${i}" placeholder="${x.name ? '' : 'Name wird gesucht …'}" value="${esc(x.name || '')}" aria-label="Name des Ortes"><small id="tls${i}">${esc(when(x))}${x.hotel ? ' · bei deiner Unterkunft' : ''}</small></div></div>`).join('')}` : ''}
    <p class="hint" style="margin-top:14px">Die Datei wird nur auf deinem Handy ausgewertet.</p>
  </div><div class="sheet-foot"><button class="btn" data-act="closeSheet">Abbrechen</button><button class="btn primary" id="tlGo">Importieren</button></div>`);
  for (const i of list.keys()) $('#tln' + i, s.el).addEventListener('input', e => { e.target.dataset.touched = 1; });
  // Namen nacheinander nachschlagen (höchstens 1 Anfrage pro Sekunde)
  (async () => {
    for (const [i, x] of list.entries()) {
      if (!s.el.isConnected) return;
      if (x.name) continue;
      const r = await U.reverseGeocode(x.lat, x.lng);
      const inp = $('#tln' + i, s.el);
      if (r) { x.cat = U.guessCategory(r.category, r.type); x.address = r.label; x.area = r.area; const sm = $('#tls' + i, s.el); if (sm && r.area?.town) sm.textContent = `${r.area.town} · ${sm.textContent}`; if (inp && !inp.dataset.touched && !inp.value) inp.value = r.name || r.label.split(',').slice(0, 2).join(',').trim(); }
      if (inp) inp.placeholder = 'Name eingeben';
      await new Promise(res => setTimeout(res, 1100));
    }
  })();
  $('#tlGo', s.el).onclick = async () => {
    let nr = 0, np = 0;
    if (routes.length && $('#tlRoutes', s.el)?.checked) for (const r of routes) {
      await db.put('routes', { id: U.uid(), tripId: t.id, name: `Zeitachse · ${U.fWeek(r.day)}`, date: r.day, points: r.pts, source: 'timeline', tlDay: r.day, color: ROUTE_COLORS[(D.routes.length + nr) % ROUTE_COLORS.length], distance: r.km, duration: 0 });
      nr++;
    }
    for (const [i, x] of list.entries()) {
      if (!$('#tl' + i, s.el)?.checked) continue;
      const name = $('#tln' + i, s.el).value.trim() || 'Besuchter Ort';
      await db.put('places', { id: U.uid(), tripId: t.id, name, cat: x.cat, status: 'visited', date: U.dateStr(new Date(x.start)), lat: x.lat, lng: x.lng, address: x.address || '', ...(x.area ? { area: { ...x.area, lat: x.lat, lng: x.lng } } : {}), notes: `Laut Google-Zeitachse: ${when(x)}`, comments: [], source: 'timeline' });
      np++;
    }
    closeSheet(s); persistOnce();
    toast(`Importiert: ${plural(nr, 'Route', 'Routen')}, ${plural(np, 'Ort', 'Orte')}`, 4000);
    refresh();
  };
}

// ---------- Backup ----------
async function exportBackup() {
  toast('Backup wird erstellt …', 60000);
  const data = { app: 'reisejournal', version: 1, exportedAt: new Date().toISOString(), stores: {} };
  const files = [];
  for (const s of [...STORES, ...GLOBAL]) {
    const rows = await db.all(s);
    if (s === 'photos') {
      data.stores.photos = rows.map(({ blob, thumb, ...r }) => r);
      for (const p of rows) { files.push({ name: `photos/${p.id}.${p.video ? 'vid' : 'jpg'}`, data: p.blob }); if (p.thumb) files.push({ name: `thumbs/${p.id}.jpg`, data: p.thumb }); }
    } else if (s === 'entries') {
      data.stores.entries = rows.map(e => ({ ...e, memos: (e.memos || []).map(({ blob, ...m }) => { files.push({ name: `audio/${m.id}`, data: blob }); return { ...m, type: blob.type }; }) }));
    } else data.stores[s] = rows;
  }
  files.unshift({ name: 'reisejournal.json', data: JSON.stringify(data) });
  const zip = await U.makeZip(files);
  toast(`Backup fertig (${fmtBytes(zip.size)})`);
  await U.saveFile(zip, `Reisejournal-Backup-${U.today()}.zip`);
}
// ---------- Reise aus einer geteilten Rückblick-Datei wiederherstellen ----------
const DE_MON = { jan: 1, feb: 2, mär: 3, mae: 3, mar: 3, apr: 4, mai: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, nov: 11, dez: 12 };
const monOf = w => DE_MON[(w || '').toLowerCase().slice(0, 3)] || 0;
const pad2 = n => String(n).padStart(2, '0');
function dataUrlFile(src, name, ts) {
  const [head, b64] = src.split(',');
  const bin = atob(b64), arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new File([arr], name, { type: (head.match(/data:([^;]+)/) || [])[1] || 'image/jpeg', lastModified: ts });
}
function parseReview(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const art = doc.querySelector('article.review');
  if (!art) throw new Error('Das ist keine Rückblick-Datei aus dem Reisejournal.');
  const txt = el => (el?.textContent || '').trim();
  const title = txt(art.querySelector('.rv-hero-in h1')) || 'Wiederhergestellte Reise';
  const parts = txt(art.querySelector('.rv-hero-in p')).split(' · ');
  const range = parts.findLast(x => /\d{4}/.test(x)) || '';
  const destination = parts.filter(x => x !== range).join(' · ');
  const ds = [...range.matchAll(/(\d{1,2})\.\s*([A-Za-zÄäÖöÜü]+)?\.?\s*(\d{4})?/g)].map(m => ({ d: +m[1], m: monOf(m[2]), y: +m[3] || 0 }));
  if (!ds.length) throw new Error('Die Reisedaten konnten nicht gelesen werden.');
  const E = ds.at(-1), S = ds[0];
  if (!S.m) S.m = E.m;
  if (!S.y) S.y = S.m > E.m ? E.y - 1 : E.y;
  const iso = o => `${o.y}-${pad2(o.m)}-${pad2(o.d)}`;
  const start = iso(S), end = iso(E);
  const dayIso = (d, m) => iso({ d, m, y: m > E.m ? E.y - 1 : E.y });
  // Kategorie über das Symbol erkennen
  const pathCat = {};
  for (const k of Object.keys(CATS)) { const d = (ico(k).match(/d="([^"]+)"/) || [])[1]; if (d && !pathCat[d]) pathCat[d] = k; }
  const catOf = el => pathCat[el?.querySelector('path')?.getAttribute('d')] || 'other';
  const places = new Map(), photos = [], seen = new Map(), entries = [], dayKm = [];
  const addPhoto = (src, date, extra = {}) => {
    if (!src?.startsWith('data:image')) return;
    if (seen.has(src)) { Object.assign(seen.get(src), extra); return; }
    const o = { src, date, ...extra }; seen.set(src, o); photos.push(o);
  };
  const cover = art.querySelector('img.rv-cover')?.getAttribute('src');
  for (const sec of art.querySelectorAll('.rv-day')) {
    const m = txt(sec.querySelector('.rv-day-head span')).match(/(\d{1,2})\.\s*([A-Za-zÄäÖöÜü]+)/);
    if (!m) continue;
    const date = dayIso(+m[1], monOf(m[2]));
    const km = txt(sec.querySelector('.rv-meta')).match(/([\d.,]+)\s*(km|m) unterwegs/);
    if (km) dayKm.push({ date, m: parseFloat(km[1].replace(/\./g, '').replace(',', '.')) * (km[2] === 'km' ? 1000 : 1) });
    for (const pl of sec.querySelectorAll('.rv-pl')) { const n = txt(pl); if (!places.has(n)) places.set(n, { label: n, cat: catOf(pl), date }); }
    for (const e of sec.querySelectorAll('.rv-entry')) entries.push({ date, title: txt(e.querySelector('h4')), mood: Math.max(0, MOODS.indexOf(txt(e.querySelector('.rv-mood')))), text: txt(e.querySelector('p')) });
    for (const img of sec.querySelectorAll('.rv-grid img')) addPhoto(img.getAttribute('src'), date);
  }
  for (const el of art.querySelectorAll('.rv-place')) {
    const b = txt(el.querySelector('b')), fav = b.startsWith('♥'), n = b.replace(/^♥\s*/, '');
    const sm = [...el.querySelectorAll('small')].map(txt);
    const p = places.get(n) || { label: n, cat: catOf(el.querySelector('.rv-place-ico')) };
    Object.assign(p, { fav, rating: (sm[0]?.match(/★/g) || []).length, prices: sm[1] || '' });
    places.set(n, p);
    const img = el.querySelector('img')?.getAttribute('src');
    if (img) addPhoto(img, p.date || start, { place: n });
  }
  let map = { routes: [], places: [], center: null };
  for (const sc of doc.querySelectorAll('script')) { const m = sc.textContent.match(/var d=(\{[\s\S]*?\});/); if (m) { try { map = JSON.parse(m[1]); } catch { /* egal */ } } }
  for (const mp of map.places || []) {
    const p = places.get(mp.n) || { label: mp.n, cat: Object.keys(CATS).find(k => CATS[k].color === mp.c) || 'other' };
    p.lat = mp.ll[0]; p.lng = mp.ll[1];
    places.set(mp.n, p);
  }
  for (const p of places.values()) p.name = p.label.split(' · ')[0];
  // Routen den Tagen über die Strecke zuordnen
  const free = [...dayKm];
  const routes = (map.routes || []).map(r => {
    const pts = r.p.map(x => [x[0], x[1]]);
    const len = U.pathLength(pts);
    let best = -1, err = Infinity;
    free.forEach((d, i) => { const e = Math.abs(d.m - len) / Math.max(d.m, len, 1); if (e < err) { err = e; best = i; } });
    const date = best >= 0 && err < 0.2 ? free.splice(best, 1)[0].date : start;
    return { points: pts, color: r.c, distance: len, date };
  });
  return { title, destination, start, end, center: map.center, cover, places: [...places.values()], entries, photos, routes };
}
async function importReviewFile(file) {
  toast('Rückblick wird gelesen …', 60000);
  const r = parseReview(await file.text());
  toast('Rückblick gelesen', 800);
  const trips = await db.all('trips');
  const same = trips.find(t => t.title === r.title && t.start === r.start);
  const orphan = same ? null : (await orphanTrips(trips)).find(o => o.start && o.start <= r.end && o.end >= r.start);
  const msg = `„${r.title}“ (${U.fRange(r.start, r.end)}) wiederherstellen?\n\nIn der Datei: ${plural(r.places.length, 'Ort', 'Orte')}, ${plural(r.routes.length, 'Route', 'Routen')}, ${plural(r.entries.length, 'Tagebucheintrag', 'Tagebucheinträge')}, ${plural(r.photos.length + (r.cover ? 1 : 0), 'Foto', 'Fotos')}.${same ? '\n\nDie Reise gibt es schon – es wird nur ergänzt, was fehlt.' : ''}`;
  if (!await ask(msg, 'Wiederherstellen', false)) return;
  const id = same?.id || orphan?.id || U.uid();
  const t = same || { id, title: r.title, destination: r.destination, start: r.start, end: r.end, startTime: '', countdown: true, center: r.center, currency: 'EUR', companions: '', notes: '', packing: [], restored: 'review' };
  await db.put('trips', t);
  const has = async st => (await db.all(st)).filter(x => x.tripId === id);
  const oldPlaces = await has('places'), oldRoutes = await has('routes'), oldEntries = await has('entries'), oldPhotos = await has('photos'), oldHotels = await has('hotels');
  const placeIds = {};
  let nP = 0, nR = 0, nE = 0;
  for (const p of r.places) {
    const ex = oldPlaces.find(x => normName(x.name) === normName(p.name) && (x.date || '') === (p.date || '') || (x.lat != null && p.lat != null && Math.abs(x.lat - p.lat) < 2e-4 && Math.abs(x.lng - p.lng) < 2e-4));
    if (ex) { placeIds[p.label] = ex.id; continue; }
    const o = { id: U.uid(), tripId: id, name: p.name, cat: p.cat, status: 'visited', date: p.date || '', lat: p.lat ?? null, lng: p.lng ?? null, fav: !!p.fav, rating: p.rating || 0, prices: p.prices || '', notes: '', comments: [], source: 'review' };
    if (o.lat == null) { delete o.lat; delete o.lng; }
    await db.put('places', o); placeIds[p.label] = o.id; nP++;
  }
  if (!oldHotels.length) {
    const h = r.places.find(p => p.cat === 'hotel' && p.lat != null);
    if (h) await db.put('hotels', { id: U.uid(), tripId: id, name: h.name, checkIn: r.start, checkOut: r.end, lat: h.lat, lng: h.lng, address: '', source: 'review' });
  }
  if (!oldRoutes.length) for (const [i, x] of r.routes.entries()) { await db.put('routes', { id: U.uid(), tripId: id, name: `Route · ${U.fWeek(x.date)}`, date: x.date, points: x.points, color: x.color || ROUTE_COLORS[i % ROUTE_COLORS.length], distance: x.distance, duration: 0, source: 'review' }); nR++; }
  for (const e of r.entries) {
    if (oldEntries.some(x => x.date === e.date && (x.title || '') === e.title)) continue;
    await db.put('entries', { id: U.uid(), tripId: id, date: e.date, title: e.title, text: e.text, mood: e.mood, weather: '', memos: [], comments: [], source: 'review' }); nE++;
  }
  let nF = 0;
  if (!oldPhotos.length) {
    const noon = d => U.parseDate(d).getTime() + 12 * 36e5;
    if (r.cover) { const [cid] = await addPhotos([dataUrlFile(r.cover, 'titelbild.jpg', noon(r.start))], id); if (cid) { t.coverId = cid; await db.put('trips', t); nF++; } }
    for (const [i, ph] of r.photos.entries()) {
      const ids = await addPhotos([dataUrlFile(ph.src, `rueckblick-${i + 1}.jpg`, noon(ph.date) + i * 6e4)], id, ph.place && placeIds[ph.place] ? { placeId: placeIds[ph.place] } : {});
      nF += ids.length;
    }
  }
  persistOnce();
  toast(`Wiederhergestellt: ${plural(nP, 'Ort', 'Orte')}, ${plural(nR, 'Route', 'Routen')}, ${plural(nE, 'Eintrag', 'Einträge')}, ${plural(nF, 'Foto', 'Fotos')}`, 6000);
  closeAll();
  location.hash = `#/trip/${id}`;
}

// Die automatisch angelegte, unberührte Beispielreise nicht doppelt behalten
async function dropSample(stores) {
  const incoming = new Set((stores.trips || []).map(t => t.id));
  if (!incoming.size) return;
  for (const t of await db.all('trips')) {
    if (!t.seed || incoming.has(t.id) || t.updatedAt !== t.createdAt) continue;
    let used = false;
    for (const s of STORES) if (s !== 'trips' && (await db.byTrip(s, t.id)).length) used = true;
    if (!used) { logAdd({ t: 'delete', title: t.title, id: t.id }); await db.del('trips', t.id); }
  }
}

// ---------- Automatische Sicherung (privates GitHub-Repository) ----------
// Alles weg, obwohl in der App nichts gelöscht wurde: von selbst den vollständigsten Stand aus der Sicherung holen
async function autoRestore() {
  if (!B.connected() || !B.info().counts?.trips || (await db.count('trips')) || (await db.trashedTrips()).length) return;
  if (logRead().some(x => x.t === 'delete' && x.at > B.info().at)) return;
  const l = await B.snapshots(); if (!l.length) return;
  const size = x => x.entries + x.photos + x.places;
  await cloudTake(l.reduce((a, b) => size(b) > size(a) ? b : a).name);
}
let restoring = false;
function cloudText() {
  const s = B.status, at = B.info().at, last = at ? `Zuletzt vollständig gesichert: ${fLogTime(at)}.` : 'Noch nie vollständig gesichert.';
  if (B.connected() && B.info().open && !restoring) return ['warn', 'Zurückholen wurde unterbrochen', 'Es fehlen noch Daten. Tipp hier, dann geht es weiter.'];
  switch (s.state) {
    case 'ok': return ['ok', 'Alles gesichert', `Stand ${fLogTime(at)} in deinem privaten GitHub-Speicher.${B.info().big ? ` ${plural(B.info().big, 'großes Video ist', 'große Videos sind')} nur auf dem Handy.` : ''}`];
    case 'busy': return ['busy', s.total ? `Fotos werden gesichert: ${s.done} von ${s.total}` : 'Wird gesichert …', 'Lass die App kurz offen.'];
    case 'wait': return ['busy', 'Neue Änderungen, Sicherung folgt gleich', last];
    case 'offline': return ['warn', 'Noch nicht gesichert: kein Internet', `${last} Es geht von selbst weiter.`];
    case 'empty': return ['warn', 'Auf dem Handy sind keine Daten', 'In der Sicherung wurde nichts überschrieben.'];
    case 'error': return ['warn', 'Sicherung klappt gerade nicht', `${s.msg} ${last}`];
    default: return ['warn', 'Deine Reisen sind nicht gesichert', 'Sie liegen nur auf diesem Handy.'];
  }
}
function cloudBar() {
  const [c, a, b] = cloudText();
  const act = !B.connected() ? 'cloudSetup' : B.info().open && !restoring ? 'cloudResume' : B.status.state === 'empty' ? 'cloudRestore' : c === 'warn' ? 'cloudRun' : 'settings';
  const label = { cloudSetup: 'Einrichten', cloudRestore: 'Zurückholen', cloudResume: 'Weiter', cloudRun: 'Nochmal' }[act];
  return `<button class="cloud ${c}" data-act="${act}"><i></i><span><b>${esc(a)}</b>${c === 'ok' ? '' : `<small>${esc(b)}</small>`}</span>${label ? `<em>${label}</em>` : ''}</button>`;
}
function cloudBox() {
  const [c, a, b] = cloudText();
  return `<div class="cloud ${c}"><i></i><span><b>${esc(a)}</b><small>${esc(b)}</small></span></div>
    <div class="btns">${B.connected() ? `<button class="btn sea" data-act="cloudRun">Jetzt sichern</button><button class="btn" data-act="cloudRestore">Daten zurückholen</button><button class="btn ghost" data-act="cloudOff">Trennen</button>` : '<button class="btn sea" data-act="cloudSetup">Sicherung einrichten</button>'}</div>`;
}
B.listen(() => { const x = $('#cloudBar'); if (x) x.innerHTML = cloudBar(); const y = $('#cloudBox'); if (y) y.innerHTML = cloudBox(); });
function cloudSetup() {
  closeAll();
  const s = openSheet(`${head('Sicherung einrichten')}<form class="cloud-form" novalidate><div class="sheet-body cloud-setup">
    <p>Danach landet jede Änderung von selbst in deinem privaten GitHub-Speicher. Das machst du nur einmal. Öffne die Links am besten in Chrome.</p>
    <h3>1. Privaten Speicher anlegen</h3>
    <ol><li><a href="https://github.com/new?name=${B.REPO}&visibility=private" target="_blank" rel="noopener">Diese GitHub-Seite öffnen</a>. Der Name muss <b>${B.REPO}</b> sein.</li><li>Prüfen, dass <b>Private</b> gewählt ist, dann <b>Create repository</b>.</li></ol>
    <h3>2. Schlüssel anlegen</h3>
    <ol><li><a href="https://github.com/settings/personal-access-tokens/new?name=Reisejournal&expires_in=none&contents=write" target="_blank" rel="noopener">Diese GitHub-Seite öffnen</a>.</li><li>Bei <b>Expiration</b> „No expiration“ wählen.</li><li>Bei <b>Repository access</b>: <b>Only select repositories</b>, dann nur <b>${B.REPO}</b> auswählen.</li><li>Bei <b>Permissions</b> muss <b>Contents</b> auf <b>Read and write</b> stehen.</li><li>Unten <b>Generate token</b>, dann den Schlüssel kopieren.</li></ol>
    <h3>3. Verbinden</h3>
    <input type="text" name="username" value="Reisejournal Sicherung" autocomplete="username" hidden>
    <div class="fld"><label for="cTok">Schlüssel</label><input id="cTok" type="password" autocomplete="current-password" placeholder="github_pat_…"><p class="hint">Bleibt nur auf diesem Handy. Schick ihn niemandem. Speichert Chrome ihn als Passwort, brauchst du auf einem neuen Handy keinen neuen.</p></div>
    <p class="cloud-err" id="cErr" role="alert" hidden></p></div>
    <div class="sheet-foot"><button class="btn primary" id="cOk" type="submit">Verbinden</button></div></form>`);
  const err = $('#cErr', s.el), ok = $('#cOk', s.el);
  const fail = m => { err.textContent = m; err.hidden = !m; if (m) err.scrollIntoView({ block: 'center' }); };
  $('.cloud-form', s.el).addEventListener('submit', async e => {
    e.preventDefault();
    const tok = $('#cTok', s.el).value.trim();
    if (!/^(github_pat_|ghp_)\w{20,}$/.test(tok)) { fail('Das ist kein vollständiger GitHub-Schlüssel. Er beginnt mit „github_pat_“.'); return; }
    ok.disabled = true; fail('');
    try {
      await B.connect(tok);
      closeAll(); toast('Sicherung verbunden'); await render();
      const c = Object.fromEntries(await storeCounts());
      const old = await B.snapshots().catch(() => []);
      if (old.length && old[0].entries + old[0].photos + old[0].places > c.entries + c.photos + c.places) await cloudRestore(); else B.run(true);
    } catch (x) { fail(x.message); ok.disabled = false; }
  });
}
async function cloudRestore() {
  closeAll();
  toast('Sicherungen werden gesucht …', 60000);
  let l;
  try { l = await B.snapshots(); } catch (e) { toast(e instanceof TypeError ? 'Kein Internet' : e.message, 6000); return; }
  toast(l.length ? 'Sicherungen gefunden' : 'Es gibt noch keine Sicherung', l.length ? 600 : 5000);
  if (!l.length) return;
  // Neueste Stände, dazu immer der mit den meisten Einträgen und Fotos
  const size = x => x.entries + x.photos + x.places;
  const best = l.reduce((a, b) => size(b) > size(a) ? b : a);
  const show = l.filter((x, i) => !i || size(x) !== size(l[i - 1]) || x.trips !== l[i - 1].trips).slice(0, 12);
  if (show.includes(best)) show.splice(show.indexOf(best), 1);
  show.unshift(best); // der vollständigste Stand steht oben
  openSheet(`${head('Daten zurückholen')}<div class="sheet-body"><p>Welchen Stand möchtest du? Es wird nur ergänzt. Was auf dem Handy neuer ist, bleibt.</p><div class="snap">${show.map(x => `<button class="btn" data-act="cloudTake" data-name="${esc(x.name)}"><b>${esc(new Date(x.at).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }))}</b><small>${esc([plural(x.trips, 'Reise', 'Reisen'), plural(x.entries, 'Eintrag', 'Einträge'), plural(x.places, 'Ort', 'Orte'), plural(x.photos, 'Foto', 'Fotos')].join(' · '))}${x === best ? ' · am vollständigsten' : ''}</small></button>`).join('')}</div></div>`);
}
async function cloudTake(name) {
  closeAll(); restoring = true;
  try {
    toast('Daten werden zurückgeholt …', 600000);
    const r = await B.restore(name, { before: dropSample, progress: (a, b) => toast(`Foto ${a} von ${b} wird zurückgeholt …`, 600000) });
    restoring = false;
    lossWarn = null; persistOnce(); await render();
    if (r.lost) await ask(`Zurückgeholt, aber ${plural(r.lost, 'Foto, Video oder Sprachnotiz fehlt', 'Fotos, Videos oder Sprachnotizen fehlen')} in der Sicherung. Sie waren noch nicht fertig hochgeladen.`, 'OK', false, true);
    toast(r.rows ? 'Deine Daten sind wieder da' : 'Es war schon alles auf dem Handy', 5000);
  } catch (e) { restoring = false; await render(); toast(e instanceof TypeError ? 'Internet unterbrochen. Tipp oben auf „Weiter“, dann geht es weiter.' : e.message, 7000); }
}

async function importBackup(file) {
  if (/\.(html?|_)$/i.test(file.name) || file.type === 'text/html' || /^\s*</.test(await file.slice(0, 200).text())) return importReviewFile(file);
  try {
    toast('Backup wird gelesen …', 60000);
    const files = await U.readZip(file);
    if (!files['reisejournal.json']) throw new Error('Das ist kein Reisejournal-Backup.');
    const data = JSON.parse(new TextDecoder().decode(files['reisejournal.json']));
    if (data.app !== 'reisejournal') throw new Error('Das ist kein Reisejournal-Backup.');
    const n = (data.stores.trips || []).length;
    toast('Backup gelesen', 1000);
    if (!await ask(`Backup vom ${new Date(data.exportedAt).toLocaleDateString('de-DE')} mit ${plural(n, 'Reise', 'Reisen')} einspielen? Vorhandene Daten bleiben erhalten, gleiche Einträge werden aktualisiert.`, 'Einspielen', false)) return;
    await dropSample(data.stores);
    for (const s of [...STORES, ...GLOBAL]) for (const row of data.stores[s] || []) {
      if (s === 'photos') {
        const b = files[`photos/${row.id}.${row.video ? 'vid' : 'jpg'}`]; if (!b) continue;
        row.blob = new Blob([b], { type: row.video ? row.mime || 'video/mp4' : 'image/jpeg' });
        const th = files[`thumbs/${row.id}.jpg`];
        row.thumb = th ? new Blob([th], { type: 'image/jpeg' }) : row.video ? null : row.blob;
      }
      if (s === 'entries') row.memos = (row.memos || []).map(m => { const a = files[`audio/${m.id}`]; return a ? { ...m, blob: new Blob([a], { type: m.type || 'audio/webm' }) } : null; }).filter(Boolean);
      await db.raw(s, row);
    }
    persistOnce();
    toast('Backup eingespielt');
    closeAll(); render();
  } catch (e) { toast(e.message || 'Backup konnte nicht gelesen werden', 5000); }
}
const fmtBytes = b => b > 1e9 ? `${U.num(b / 1e9, 1)} GB` : b > 1e6 ? `${U.num(b / 1e6, 0)} MB` : `${U.num(b / 1e3, 0)} KB`;

async function openSettings() {
  const est = await navigator.storage?.estimate?.().catch(() => null);
  const persisted = await navigator.storage?.persisted?.().catch(() => false);
  const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const counts = Object.fromEntries(await storeCounts());
  openSheet(`${head('Einstellungen & Backup')}<div class="sheet-body settings">
    <div class="ver-box"><b>App-Version ${APP_VERSION}</b><span>${persisted ? 'Speicher im Browser: dauerhaft' : '⚠️ Speicher im Browser: nicht dauerhaft'}</span><span>Gespeichert auf diesem Gerät: ${plural(counts.trips, 'Reise', 'Reisen')} · ${plural(counts.places, 'Ort', 'Orte')} · ${plural(counts.photos, 'Foto', 'Fotos')} · ${plural(counts.entries, 'Tagebucheintrag', 'Tagebucheinträge')} · ${plural(counts.routes, 'Route', 'Routen')}</span><span>${vault.ok && !vault.err ? 'Zweite Kopie auf dem Handy: aktiv' : `⚠️ Zweite Kopie auf dem Handy: ${esc(vault.err || 'nicht möglich')}`}</span><small>${esc(location.host + location.pathname)} · ${esc(Object.entries(counts).map(([k, n]) => `${k} ${n}`).join(' · '))}</small></div>
    <details class="logbox"><summary>Verlauf auf diesem Gerät</summary><ol>${logRead().slice(-25).reverse().map(x => `<li><b>${esc(fLogTime(x.at))}</b> · V${x.v} · ${x.t === 'start' ? `geöffnet: ${plural(x.trips, 'Reise', 'Reisen')}${x.titles?.length ? ` (${esc(x.titles.join(', '))})` : ''}, ${x.entries} Einträge, ${x.photos} Fotos${x.persisted === false ? ', Speicher nicht dauerhaft' : ''}${x.newDb ? ', <b>Datenbank neu angelegt</b>' : ''}${x.last ? `, davor zuletzt am ${esc(fLogTime(x.last.at))}: ${x.last.trips} Reisen, ${x.last.entries} Einträge, ${x.last.photos} Fotos` : ''}${x.healed ? `, <b>${x.healed} fehlende Datensätze aus der Handy-Kopie zurückgeholt</b>` : ''}${x.noCopy ? `, keine Handy-Kopie (${esc(x.noCopy)})` : ''}${x.dataLoss ? `, Browser meldet Datenverlust: ${esc(x.dataLoss)}` : ''}` : x.t === 'delete' ? `Reise „${esc(x.title)}“ gelöscht` : x.t === 'loss' ? `<span class="warn">fehlt seit ${x.seen ? esc(fLogTime(x.seen)) : 'dem letzten Öffnen'}: Reisen ${x.from.trips}→${x.to.trips}, Einträge ${x.from.entries}→${x.to.entries}, Fotos ${x.from.photos}→${x.to.photos}${x.byApp ? '' : ' (nicht über „Löschen“)'}</span>` : esc(x.t)}</li>`).join('') || '<li>Noch nichts aufgezeichnet.</li>'}</ol></details>
    <h3>Automatische Sicherung</h3><div id="cloudBox">${cloudBox()}</div>
    <div id="trashBox"></div>
    <h3>Als App installieren</h3>
    ${standalone ? '<p>Das Reisejournal läuft als installierte App.</p>'
      : iOS ? '<p>Tippe in Safari unten auf „Teilen“ und dann auf „Zum Home-Bildschirm“. Danach startet das Reisejournal wie eine normale App, auch ohne Internet.</p>'
      : installPrompt ? `<button class="btn primary" data-act="install">${ico('plus')} App installieren</button>`
      : '<p>Wähle im Browser-Menü „App installieren“ oder „Zum Startbildschirm hinzufügen“.</p>'}
    <h3>Deine Daten</h3>
    <p>Ohne die automatische Sicherung liegen Reisen, Fotos und Routen nur auf diesem Gerät. Zusätzlich kannst du hier jederzeit ein Backup als Datei erstellen.</p>
    ${est ? `<p class="muted small">Belegt: ${fmtBytes(est.usage || 0)}${est.quota ? ` von ca. ${fmtBytes(est.quota)}` : ''}</p>` : ''}
    <p class="muted small">${persisted ? 'Dauerhafter Speicher ist aktiv. Eine Sicherung außerhalb des Handys ersetzt das nicht.' : 'Dauerhafter Speicher ist noch nicht bestätigt. Als installierte App ist er am sichersten.'}</p>
    <div class="btns"><button class="btn sea" data-act="exportBackup">${ico('share')} Backup erstellen</button><button class="btn" data-act="importBackup">${ico('upload')} Backup einspielen</button><button class="btn" data-act="importReview">${ico('heart')} Reise aus Rückblick-Datei</button>${persisted ? '' : '<button class="btn" data-act="persist">Speicher dauerhaft sichern</button>'}</div>
    <h3>GPS-Routen</h3>
    <p>Die Aufzeichnung läuft, solange das Reisejournal geöffnet ist; der Bildschirm bleibt dabei an. Wird das Handy gesperrt, pausiert sie – öffnest du die App wieder, geht es weiter. Für lange Touren eignet sich eine Tracking-App, deren GPX-Datei du hier importierst.</p>
    <h3>Quellen</h3>
    <p class="muted small">Karten © OpenStreetMap-Mitwirkende · Satellitenbilder © Esri · Ortssuche über Nominatim (OpenStreetMap)</p>
  </div>`);
  const tr = await db.trashedTrips().catch(() => []), box = $('#trashBox');
  if (tr.length && box) box.innerHTML = `<h3>Papierkorb</h3><p class="muted small">Gelöschte Reisen bleiben 30 Tage hier.</p>${tr.map(t => `<div class="btns"><button class="btn" data-act="untrash" data-id="${esc(t.id)}">„${esc(t.title)}“ zurückholen</button><span class="muted small">gelöscht ${esc(fLogTime(t.at))}</span></div>`).join('')}`;
}

function openQuickAdd() {
  const recHere = rec.active;
  const items = [['addPlace', 'pin', 'Ort / Pin'], ['addEntry', 'book', 'Tagebuch'], ['voiceEntry', 'mic', 'Per Sprache'], ['addPhotos', 'camera', 'Fotos'], ['addExpense', 'wallet', 'Ausgabe'], ['addPerson', 'users', 'Person'], ['addHotel', 'bed', 'Unterkunft'], ['addCar', 'car', 'Mietwagen'], [recHere ? 'stopRec' : 'startRec', 'route', recHere ? 'Aufzeichnung stoppen' : 'Route aufzeichnen'], ['importGpx', 'upload', 'GPX importieren'], ['importTimeline', 'map', 'Google-Zeitachse']];
  openSheet(`${head('Hinzufügen')}<div class="sheet-body"><div class="quick">${items.map(([a, i, l]) => `<button class="q" data-act="${a}" data-close="1">${ico(i)}<span>${l}</span></button>`).join('')}</div></div>`);
}

// ---------- Aktionen ----------
const A = {
  closeSheet: () => closeSheet(),
  settings: openSettings,
  cloudSetup: () => cloudSetup(),
  cloudRestore: () => cloudRestore(),
  cloudTake: ({ name }) => cloudTake(name),
  cloudResume: () => cloudTake(B.info().open),
  untrash: async ({ id }) => { toast('Reise wird zurückgeholt …', 60000); await db.untrash(id); logAdd({ t: 'untrash' }); closeAll(); await render(); toast('Die Reise ist wieder da'); },
  cloudRun: () => B.run(true),
  cloudOff: async () => { if (await ask('Automatische Sicherung trennen? Die Sicherungen auf GitHub bleiben, aber neue Änderungen werden nicht mehr gesichert.', 'Trennen')) { B.disconnect(); render(); } },
  newTrip: () => tripForm(),
  inspF: ({ k, v }) => {
    ui.insp[k] = ['kind', 'travel', 'len'].includes(k) ? v || null : v ? +v : null;
    for (const b of document.querySelectorAll(`[data-act=inspF][data-k=${k}]`)) b.classList.toggle('on', b.dataset.v === v);
    if (k === 'len') $('#inspAsk')?.classList.toggle('open', !v);
    try { ls.setItem('rj.insp', JSON.stringify(ui.insp)); } catch { /* egal */ }
    renderInspList();
  },
  inspClimate: ({ id }) => inspClimate(id),
  inspPlan: ({ id }) => inspPlan(id),
  ideaNew: () => ideaForm(),
  ideaEdit: async ({ id }) => { await loadIdeas(); ideaForm(ideas.find(x => x.id === id)); },
  ideaToggle: ({ id }) => ideaToggle(id),
  ideaPlan: ({ id }) => ideaPlan(id),
  editTrip: () => tripForm(D.t),
  quickAdd: openQuickAdd,
  addHotel: () => hotelForm(),
  addCar: () => carForm(),
  editCar: ({ id }) => carForm(D.cars.find(c => c.id === id)),
  carPark: ({ id }) => carPark(id),
  async carPhotos({ id }) { const files = await pickFiles('image/*,video/*', true); if (files.length) { await addPhotos(files, D.t.id, { carId: id }); refresh(); } },
  packTpl: openPackTemplates,
  packUse: ({ id }) => usePackTemplate(id),
  async packTplDel({ id }) { const x = await db.get('templates', id); if (x && await ask(`Vorlage „${x.name}“ löschen?`)) { await db.del('templates', id); closeAll(); openPackTemplates(); } },
  packSave: savePackTemplate,
  tipSave: ({ id }) => saveTip(id),
  rescueTrip: ({ id }) => rescueTrip(id),
  lossOk: () => { lossWarn = null; refresh(); },
  tipMore: (_, el) => el.classList.toggle('open'),
  tipsReload: () => { tipsState.err = ''; if (D) { D.t.tips = null; refresh(); } },
  tipJump: ({ k }) => { document.getElementById('tk-' + k)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
  shareTrip: shareOptions,
  printReview: () => { document.body.classList.add('printing'); setTimeout(() => { print(); document.body.classList.remove('printing'); }, 400); },
  async packReset() { for (const i of D.t.packing || []) i.done = false; await db.put('trips', D.t); refresh(); },
  editHotel: ({ id }) => hotelForm(D.hotels.find(h => h.id === id)),
  addPerson: ({ hotel }) => personForm(null, hotel),
  editPerson: ({ id }) => { const p = D.people.find(x => x.id === id); if (p) { if (sheets.length) closeSheet(); personForm(p); } },
  addPlace: () => placeForm(),
  editPlace: async ({ id }) => { const p = await db.get('places', id); closeAll(); placeForm(p); },
  delPlace: async ({ id }) => { if (await ask('Diesen Ort löschen? Fotos bleiben in der Galerie.')) { await deletePlace(id); closeAll(); refresh(); } },
  place: ({ id }) => openPlace(id),
  placeHere: ({ lat, lng }) => { tripMap?.closePopup(); placeForm(null, { loc: { lat: +lat, lng: +lng } }); },
  placeFilter: ({ f }) => { ui.placeFilter = f; drawPlaces(); },
  showOnMap: ({ lat, lng }) => { ui.focus = [+lat, +lng]; goTab('map'); },
  addEntry: () => entryForm(),
  voiceEntry: () => entryForm(null, { dictate: !!SR }),
  dictate: ({ target }, el) => startDictation(document.getElementById(target), el),
  memoRec: (_, el) => toggleMemo(el),
  pickChip: ({ v }, el) => {
    const box = el.closest('.pick-chips'), inp = $('#' + box.dataset.for);
    inp.value = inp.value === v ? '' : v;
    $$('.chip', box).forEach(c => c.classList.toggle('on', c.dataset.v === inp.value));
  },
  tidy: ({ target }) => {
    const ta = document.getElementById(target); if (!ta || !ta.value.trim()) return;
    const before = ta.value, after = U.tidyText(before, { commands: false });
    if (after === before.trim()) { toast('Der Text ist schon sauber'); return; }
    ta.value = after; ta.dataset.undo = before;
    toast('Text aufgeräumt');
  },
  memoDel: async ({ id }) => { if (!FORM?.memos || !await ask('Diese Sprachnotiz entfernen?')) return; FORM.memos = FORM.memos.filter(m => m.id !== id); drawMemos(); },
  editEntry: ({ id }) => entryForm(D.entries.find(e => e.id === id)),
  addExpense: () => expenseForm(),
  editExpense: ({ id }) => expenseForm(D.expenses.find(e => e.id === id)),
  expAll: () => { ui.expAll = !ui.expAll; refresh(); },
  comments: ({ store, id }) => openComments(store, id),
  async addComment({ store, id }) {
    const ta = document.getElementById('cmt-' + id);
    const text = ta?.value.trim();
    if (!text) { ta?.focus(); return; }
    const o = await db.get(store, id);
    o.comments = [...(o.comments || []), { id: U.uid(), text, at: Date.now() }];
    await db.put(store, o);
    const box = document.querySelector(`[data-comments="${store}:${CSS.escape(id)}"]`);
    if (box) box.outerHTML = commentsHtml(store, o);
  },
  async delComment({ store, id, c }) {
    if (!await ask('Kommentar löschen?')) return;
    const o = await db.get(store, id);
    o.comments = (o.comments || []).filter(x => x.id !== c);
    await db.put(store, o);
    const box = document.querySelector(`[data-comments="${store}:${CSS.escape(id)}"]`);
    if (box) box.outerHTML = commentsHtml(store, o);
  },
  addPhotos: () => pickFiles().then(fs => addPhotos(fs, D.t.id)).then(ids => { if (ids.length) refresh(); }),
  addPlacePhotos: ({ id }) => pickFiles().then(async fs => {
    if (!(await addPhotos(fs, D.t.id, { placeId: id })).length) return;
    const s = sheets.find(x => x.placeId === id);
    if (s) { s.onClose = null; closeSheet(s); }
    await refresh(); openPlace(id);
  }),
  lb: ({ scope, sid, id }) => {
    const all = D?.photos || [];
    const list = scope === 'car' ? (D?.carPhotos || []).filter(p => p.carId === sid) : scope === 'place' ? all.filter(p => p.placeId === sid) : scope === 'entry' ? all.filter(p => p.entryId === sid) : all;
    openLightbox(list, id);
  },
  dups: openDups,
  selStart: async () => { sel = new Set(); await refresh(); selBar(); },
  selEnd: async () => { sel = null; await refresh(); },
  selPick: ({ id }) => {
    if (!sel) return;
    sel.has(id) ? sel.delete(id) : sel.add(id);
    const b = document.querySelector(`[data-act=selPick][data-id="${CSS.escape(id)}"]`);
    b?.classList.toggle('sel', sel.has(id)); b?.setAttribute('aria-pressed', sel.has(id)); selBar();
  },
  selDel: async () => {
    const ids = [...(sel || [])]; if (!ids.length) return;
    if (!await ask(`${plural(ids.length, 'Foto', 'Fotos')} endgültig löschen?`)) return;
    await deletePhotos(ids); sel = null; await refresh(); toast(`${plural(ids.length, 'Foto', 'Fotos')} gelöscht`);
  },
  lbClose: closeLightbox,
  lbEdit: () => { const p = lbPhoto(); if (p) photoForm(p); },
  lbComments: () => { const p = lbPhoto(); if (p) openComments('photos', p.id, () => reopenLb(p.id)); },
  async lbCover() {
    const p = lbPhoto(); if (!p || !D) return;
    D.t.coverId = p.id; await db.put('trips', D.t);
    toast('Als Titelbild der Reise gesetzt'); refresh();
  },
  async lbDelete() {
    const p = lbPhoto(); if (!p) return;
    if (!await ask('Dieses Foto endgültig löschen?')) return;
    await db.del('photos', p.id); dropUrls(p.id);
    if (D?.t.coverId === p.id) { D.t.coverId = null; await db.put('trips', D.t); }
    const rest = LB.list.filter(x => x.id !== p.id);
    const next = rest[Math.min(LB.i, rest.length - 1)];
    closeLightbox(); await refresh();
    if (next) openLightbox(rest, next.id);
  },
  delPack: async ({ id }) => { D.t.packing = (D.t.packing || []).filter(i => i.id !== id); await db.put('trips', D.t); refresh(); },
  async startRec() {
    if (rec.active) { toast('Es läuft bereits eine Aufzeichnung'); return; }
    if (!navigator.geolocation) { toast('GPS ist auf diesem Gerät nicht verfügbar'); return; }
    const r = { id: U.uid(), tripId: D.t.id, name: `Route vom ${U.fWeek(U.today())}`, date: U.today(), points: [], source: 'gps', color: ROUTE_COLORS[D.routes.length % ROUTE_COLORS.length], active: true, startedAt: Date.now() };
    await db.put('routes', r);
    beginRec(r);
    toast('Aufzeichnung läuft – lass die App geöffnet', 4000);
    persistOnce();
    refresh();
  },
  async stopRec() {
    if (!rec.active) return;
    navigator.geolocation.clearWatch(rec.watch); clearInterval(rec.saver);
    try { await rec.lock?.release(); } catch { /* egal */ }
    const r = rec.route;
    Object.assign(rec, { active: false, route: null, lock: null, onPoint: null });
    try { ls.removeItem('rj.rec'); } catch { /* egal */ }
    showRecBar();
    await finishRoute(r);
    refresh();
  },
  importGpx: () => pickFiles('.gpx,application/gpx+xml,application/xml,text/xml,application/octet-stream', true).then(async fs => {
    let n = 0;
    for (const f of fs) {
      try {
        const g = U.parseGpx(await f.text());
        const pts = g.points.map(p => [+p[0].toFixed(6), +p[1].toFixed(6), p[2]]);
        const times = pts.map(p => p[2]).filter(Boolean);
        await db.put('routes', { id: U.uid(), tripId: D.t.id, name: g.name || f.name.replace(/\.gpx$/i, ''), date: times[0] ? U.dateStr(new Date(times[0])) : defDate(), points: pts, source: 'gpx', color: ROUTE_COLORS[(D.routes.length + n) % ROUTE_COLORS.length], distance: U.pathLength(pts), duration: times.length > 1 ? times.at(-1) - times[0] : 0 });
        n++;
      } catch (e) { toast(`${f.name}: ${e.message}`, 4000); }
    }
    if (n) { toast(`${plural(n, 'Route', 'Routen')} importiert`); refresh(); }
  }),
  importTimeline: () => pickFiles('.json,application/json,text/plain,application/octet-stream', false).then(([f]) => f && importTimeline(f)),
  routeMenu: ({ id }) => {
    const r = D.routes.find(x => x.id === id); if (!r) return;
    openSheet(`${head(r.name)}<div class="sheet-body"><p class="muted">${esc(U.fWeek(r.date))} · ${U.fKm(r.distance || 0)}${r.duration ? ' · ' + U.fDur(r.duration) : ''} · ${r.points.length} Punkte</p><div class="btns"><button class="btn sea" data-act="routeShow" data-id="${esc(id)}">${ico('map', 'sm')} Auf der Karte</button><button class="btn" data-act="routeEdit" data-id="${esc(id)}">${ico('edit', 'sm')} Bearbeiten</button><button class="btn" data-act="routeExport" data-id="${esc(id)}">${ico('share', 'sm')} GPX exportieren</button></div></div>`);
  },
  routeShow: ({ id }) => { ui.focusRoute = id; goTab('map'); },
  routeEdit: ({ id }) => { closeSheet(); routeForm(D.routes.find(x => x.id === id)); },
  routeExport: ({ id }) => { const r = D.routes.find(x => x.id === id); U.saveFile(new Blob([U.buildGpx(r)], { type: 'application/gpx+xml' }), `${r.name.replace(/[^\w\-äöüÄÖÜß ]+/g, '').trim() || 'Route'}.gpx`); },
  mapAll: () => {
    const m = tripMap; if (!m) return;
    if (m._rjAll?.isValid()) m.fitBounds(m._rjAll, { padding: [50, 50], maxZoom: 15 });
    else toast('Noch nichts auf der Karte');
  },
  mapLocate: () => {
    const m = tripMap; if (!m) return;
    toast('Standort wird gesucht …');
    m.once('locationfound', e => { L.circle(e.latlng, { radius: e.accuracy, weight: 1, fillOpacity: .08 }).addTo(m); L.marker(e.latlng, { icon: meIcon(), zIndexOffset: 1000 }).addTo(m); toast('Du bist hier'); });
    m.once('locationerror', e => toast('Standort nicht verfügbar: ' + e.message, 4000));
    m.locate({ setView: true, maxZoom: 16, enableHighAccuracy: true });
  },
  async locSearch() {
    const q = $('#locQ')?.value.trim(); if (!q) return;
    const p = U.parseLocation(q);
    if (p) { setLoc(p[0], p[1], true, true); return; }
    const res = $('#locRes');
    res.innerHTML = '<p class="hint" style="padding:8px 12px">Suche …</p>';
    try {
      const m = FORM?.map;
      const b = m && m.getZoom() >= 6 ? m.getBounds() : null;
      const r = await U.geocode(q, b ? [b.getWest(), b.getNorth(), b.getEast(), b.getSouth()].map(x => x.toFixed(4)).join(',') : '');
      if (FORM) FORM.results = r;
      res.innerHTML = r.length ? r.map((x, i) => `<button type="button" data-act="locPick" data-i="${i}"><b>${esc(x.name)}</b>${esc(x.label)}</button>`).join('') : '<p class="hint" style="padding:8px 12px">Nichts gefunden. Versuch es mit Ort und Stadt, z. B. „Strandbar Corralejo“.</p>';
    } catch { res.innerHTML = '<p class="hint" style="padding:8px 12px">Suche gerade nicht möglich – bist du offline? Tippe den Ort einfach auf der Karte an.</p>'; }
  },
  locPick: ({ i }) => { const x = FORM?.results[i]; if (!x) return; setLoc(x.lat, x.lng, true); $('#locRes').innerHTML = ''; FORM.onPick?.(x); },
  locMe: () => {
    if (!navigator.geolocation) { toast('GPS ist auf diesem Gerät nicht verfügbar'); return; }
    toast('Standort wird gesucht …');
    navigator.geolocation.getCurrentPosition(p => { setLoc(p.coords.latitude, p.coords.longitude, true, true); toast('Standort übernommen'); }, e => toast('Standort: ' + geoErr(e), 4000), { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
  },
  locClear: () => { if (!FORM) return; FORM.loc = null; FORM.marker?.remove(); FORM.marker = null; $('#locTxt').textContent = 'Kein Ort gesetzt'; },
  phToggle: (_, el) => {
    const t = el.closest('.t');
    if (t.classList.contains('new')) { for (const list of Object.values(FORM?.files || {})) { const i = list.findIndex(x => x.key === t.dataset.key); if (i >= 0) list.splice(i, 1); } t.remove(); }
    else t.classList.toggle('gone');
  },
  exportBackup: () => exportBackup().catch(e => toast('Backup fehlgeschlagen: ' + e.message, 5000)),
  importBackup: () => pickFiles(DOCS, false).then(([f]) => f && importBackup(f)),
  importReview: () => pickFiles(DOCS, false).then(([f]) => f && importReviewFile(f)),
  persist: async () => { const ok = await navigator.storage?.persist?.().catch(() => false); toast(ok ? 'Speicher ist jetzt dauerhaft gesichert' : 'Der Browser hat es abgelehnt – installiere das Reisejournal als App.', 5000); closeSheet(); },
  install: async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice.catch(() => {}); installPrompt = null; closeSheet(); }
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = A[el.dataset.act];
  if (!fn) return;
  e.preventDefault();
  if (el.dataset.close) closeSheet();
  Promise.resolve(fn(el.dataset, el)).catch(err => { console.error(err); toast(err.message || 'Da ist etwas schiefgelaufen', 4000); });
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (sheets.length) closeSheet(); else closeLightbox(); return; }
  if (LB && !sheets.length && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); lbMove(e.key === 'ArrowRight' ? 1 : -1); return; }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button][data-act]')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('change', async e => {
  const id = e.target.dataset?.pack;
  if (!id || !D) return;
  const it = (D.t.packing || []).find(i => i.id === id);
  if (!it) return;
  it.done = e.target.checked;
  await db.put('trips', D.t);
  refresh();
});
document.addEventListener('submit', async e => {
  if (e.target.dataset.form !== 'pack') return;
  e.preventDefault();
  const inp = $('#packText');
  const text = inp.value.trim();
  if (!text || !D) return;
  D.t.packing = [...(D.t.packing || []), { id: U.uid(), text, done: false }];
  await db.put('trips', D.t);
  await refresh();
  $('#packText')?.focus();
});
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; });

// Countdown und Aufzeichnungsanzeige jede Sekunde aktualisieren
setInterval(() => {
  for (const el of $$('[data-cd]')) {
    const ms = +el.dataset.cd - Date.now();
    if (ms <= 0) { refresh(); break; }
    const p = U.countdownParts(ms);
    $$('b', el).forEach((b, i) => { const v = String([p.d, p.h, p.m, p.s][i]); if (b.textContent !== v) b.textContent = v; });
  }
  updRecBar();
}, 1000);

// ---------- Protokoll (nur auf diesem Gerät), damit sich verschwundene Daten nachvollziehen lassen ----------
const LOG_KEY = 'rj.log';
function logRead() { try { return JSON.parse(ls.getItem(LOG_KEY)) || []; } catch { return []; } }
function logAdd(e) { try { const l = logRead(); l.push({ at: Date.now(), v: APP_VERSION, ...e }); ls.setItem(LOG_KEY, JSON.stringify(l.slice(-60))); } catch { /* egal */ } }
let lossWarn = null;
// Letzten Stand nach jeder Änderung festhalten, damit auch ein Verlust nach der ersten Eingabe auffällt
let lastT = 0;
async function noteLast() {
  try {
    const c = Object.fromEntries(await storeCounts());
    const l = { at: Date.now(), trips: c.trips, entries: c.entries, photos: c.photos, titles: (await db.all('trips')).map(t => t.title).slice(0, 12) };
    ls.setItem('rj.last', JSON.stringify(l));
  } catch { /* egal */ }
}
addEventListener('rj-change', () => { clearTimeout(lastT); lastT = setTimeout(noteLast, 800); });
const readLast = () => { try { return JSON.parse(ls.getItem('rj.last')); } catch { return null; } };
async function logStart() {
  const c = Object.fromEntries(await storeCounts());
  const persisted = await navigator.storage?.persisted?.().catch(() => null);
  const seen = logRead().filter(x => x.t === 'start').at(-1), last = readLast();
  const prev = last && (!seen || last.at > seen.at) ? last : seen;
  const titles = (await db.all('trips')).map(t => t.title).slice(0, 12);
  const dels = prev ? logRead().filter(x => x.t === 'delete' && x.at > prev.at) : [];
  // Warnen nur, wenn mehr Reisen fehlen als in der App gelöscht wurden – oder Einträge/Fotos auf einen Schlag weg sind
  const tripsGone = prev && prev.trips - c.trips > dels.length;
  const bulkGone = prev && !dels.length && prev.entries + prev.photos >= 5 && c.entries + c.photos < (prev.entries + prev.photos) / 2;
  if (tripsGone || bulkGone) {
    lossWarn = { prev, now: c, dels };
    logAdd({ t: 'loss', seen: prev.at, from: { trips: prev.trips, entries: prev.entries, photos: prev.photos }, to: { trips: c.trips, entries: c.entries, photos: c.photos }, byApp: dels.length });
  }
  logAdd({ t: 'start', last: last && (vault.healed || lossWarn) ? { at: last.at, trips: last.trips, entries: last.entries, photos: last.photos } : undefined, healed: vault.healed || undefined, noCopy: vault.ok ? undefined : vault.err || 'nein', newDb: dbInfo.created || undefined, dataLoss: dbInfo.dataLoss || undefined, trips: c.trips, places: c.places, entries: c.entries, photos: c.photos, routes: c.routes, persisted, titles });
}
const fLogTime = ms => new Date(ms).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
function lossHtml() {
  if (!lossWarn) return '';
  const { prev, now, dels } = lossWarn;
  const lost = [['trips', 'Reise', 'Reisen'], ['entries', 'Tagebucheintrag', 'Tagebucheinträge'], ['photos', 'Foto', 'Fotos']].filter(([k]) => now[k] < prev[k]).map(([k, a, b]) => plural(prev[k] - now[k], a, b));
  return `<section class="sec"><div class="card rescue"><h3>${ico('heart', 'fill')} Seit dem letzten Öffnen fehlt etwas</h3><p>Am ${esc(fLogTime(prev.at))} noch gespeichert: ${esc(plural(prev.trips, 'Reise', 'Reisen'))}${prev.titles?.length ? ` (${esc(prev.titles.join(', '))})` : ''}. Seitdem verschwunden: ${esc(lost.join(', '))}.</p><p class="small">${dels.length ? `In der App gelöscht wurde dazwischen: ${esc(dels.map(d => `„${d.title}“ am ${fLogTime(d.at)}`).join(', '))}.` : 'Über „Löschen“ in der App ist das nicht passiert. Mach bitte einen Screenshot vom Verlauf in den Einstellungen, damit sich die Ursache finden lässt.'}</p>${B.connected() ? '<button class="btn primary" data-act="cloudRestore">Aus der Sicherung zurückholen</button> ' : ''}<button class="btn" data-act="lossOk">Verstanden</button></div></section>`;
}

addEventListener('rj-db-blocked', () => {
  app.innerHTML = `<div class="wrap"><div class="empty">${ico('settings')}<h2>Kurz neu starten, bitte</h2><p>Das Reisejournal wurde aktualisiert, aber eine ältere Version der App ist noch im Hintergrund geöffnet. Deine Reisen sind sicher gespeichert – sie werden nur gerade nicht angezeigt.</p><p style="text-align:left;max-width:420px;margin:12px auto"><b>So geht’s:</b><br>1. Öffne die Übersicht der zuletzt benutzten Apps (Viereck-Taste oder vom unteren Rand nach oben wischen und halten).<br>2. Wische das Reisejournal weg – und auch Chrome, falls die App dort in einem Tab offen ist.<br>3. Öffne das Reisejournal wieder.</p></div></div>`;
});
(async () => {
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  try { await logStart(); } catch (e) { console.error(e); }
  B.start();
  await render();
  if (vault.healed) toast(`${plural(vault.healed, 'fehlender Datensatz', 'fehlende Datensätze')} automatisch zurückgeholt`, 6000);
  autoRestore().catch(console.error);
  if (route.shared) takeShared();
  resumeRec().catch(() => {});
})();
