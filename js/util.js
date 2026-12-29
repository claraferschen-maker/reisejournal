// Hilfsfunktionen: Text, Datum, Geo, Fotos, GPX, ZIP

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- Datum ----------
const pad = n => String(n).padStart(2, '0');
export const dateStr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => dateStr(new Date());
export function parseDate(s, time) {
  if (!s) return null;
  const [y, m, d] = s.split('-').map(Number);
  const [h, mi] = (time || '00:00').split(':').map(Number);
  return new Date(y, m - 1, d, h || 0, mi || 0);
}
const dayMs = 864e5;
export const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / dayMs);
export const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return dateStr(d); };

const fmtLong = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
const fmtShort = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' });
const fmtWeek = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
const fmtTime = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });
const fmtStamp = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const fDate = s => s ? fmtLong.format(parseDate(s)) : '';
export const fShort = s => s ? fmtShort.format(parseDate(s)) : '';
export const fWeek = s => s ? fmtWeek.format(parseDate(s)) : '';
export const fTime = t => t ? fmtTime.format(new Date(t)) : '';
export const fStamp = t => t ? fmtStamp.format(new Date(t)) : '';
export function fRange(a, b) {
  if (!a) return '';
  if (!b || a === b) return fDate(a);
  const A = parseDate(a), B = parseDate(b);
  if (A.getFullYear() === B.getFullYear()) return `${fShort(a)} – ${fDate(b)}`;
  return `${fDate(a)} – ${fDate(b)}`;
}

// Status einer Reise: bevor, während, danach
export function tripStatus(t, now = new Date()) {
  const start = parseDate(t.start, t.startTime);
  const startDay = parseDate(t.start);
  const endDay = parseDate(t.end || t.start); endDay.setDate(endDay.getDate() + 1);
  const total = daysBetween(t.start, t.end || t.start) + 1;
  if (now < startDay || (t.startTime && now < start)) return { phase: 'soon', ms: start - now, total };
  if (now < endDay) return { phase: 'now', day: daysBetween(t.start, dateStr(now)) + 1, total };
  return { phase: 'past', ago: daysBetween(t.end || t.start, dateStr(now)), total };
}

export function countdownParts(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 };
}

// ---------- Zahlen ----------
export function money(n, cur = 'EUR', digits) {
  const o = digits === 0 ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {};
  try { return new Intl.NumberFormat('de-DE', { style: 'currency', currency: cur || 'EUR', ...o }).format(n || 0); }
  catch { return `${(n || 0).toFixed(2)} ${cur}`; }
}
export const num = (n, d = 1) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: d }).format(n);
export const fKm = m => m < 1000 ? `${Math.round(m)} m` : `${num(m / 1000, 1)} km`;
export function fDur(ms) {
  const m = Math.round(ms / 60000);
  if (m < 1) return 'unter 1 Min.';
  return m < 60 ? `${m} Min.` : `${Math.floor(m / 60)} Std. ${m % 60} Min.`;
}
export const fClock = ms => { const s = Math.floor(ms / 1000); return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };

// ---------- Geo ----------
export function dist(a, b) {
  const R = 6371e3, r = Math.PI / 180;
  const dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
export function pathLength(pts) {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]);
  return s;
}
export const fCoord = (lat, lng) => `${num(lat, 5)}, ${num(lng, 5)}`;
export const gmaps = (lat, lng) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

// Koordinaten aus einem Google-Maps-Link oder "28.1, -14.2" lesen
export function parseLocation(text) {
  if (!text) return null;
  const t = decodeURIComponent(text.trim());
  const pats = [/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /@(-?\d+\.\d+),(-?\d+\.\d+)/, /[?&](?:q|query|ll|center|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/, /^(-?\d{1,2}\.\d+)\s*[,; ]\s*(-?\d{1,3}\.\d+)$/];
  for (const p of pats) {
    const m = t.match(p);
    if (m) {
      const lat = +m[1], lng = +m[2];
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return [lat, lng];
    }
  }
  return null;
}

// Ortssuche über OpenStreetMap (Nominatim)
// Ort, Viertel und Straße aus einer Nominatim-Adresse
export function areaOf(a) {
  if (!a) return null;
  return {
    town: a.town || a.village || a.city || a.municipality || a.hamlet || '',
    quarter: a.suburb || a.neighbourhood || a.quarter || a.city_district || '',
    street: [a.road || a.pedestrian || a.square || a.footway || '', a.house_number || ''].filter(Boolean).join(' ')
  };
}
export async function geocode(q, viewbox = '') {
  const u = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&accept-language=de&q=${encodeURIComponent(q)}${viewbox ? `&viewbox=${viewbox}` : ''}`;
  const r = await fetch(u, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('Suche nicht erreichbar');
  return (await r.json()).map(x => ({ name: x.name || x.display_name.split(',')[0], label: x.display_name, lat: +x.lat, lng: +x.lon, area: areaOf(x.address) }));
}
export async function reverseGeocode(lat, lng) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=de&lat=${lat}&lon=${lng}`);
    if (!r.ok) return null;
    const x = await r.json();
    return { name: x.name || '', label: x.display_name || '', category: x.category || '', type: x.type || '', area: areaOf(x.address) };
  } catch { return null; }
}

// ---------- EXIF (Aufnahmedatum und GPS aus JPEG) ----------
export function readExif(buf) {
  const v = new DataView(buf);
  if (v.byteLength < 4 || v.getUint16(0) !== 0xFFD8) return {};
  let off = 2;
  while (off + 4 < v.byteLength) {
    const marker = v.getUint16(off);
    const len = v.getUint16(off + 2);
    if (marker === 0xFFE1 && v.getUint32(off + 4) === 0x45786966) return parseTiff(v, off + 10);
    if ((marker & 0xFF00) !== 0xFF00 || marker === 0xFFDA) break;
    off += 2 + len;
  }
  return {};
}
function parseTiff(v, start) {
  try {
    const le = v.getUint16(start) === 0x4949;
    const u16 = o => v.getUint16(start + o, le), u32 = o => v.getUint32(start + o, le);
    const ifd = o => {
      const n = u16(o), tags = {};
      for (let i = 0; i < n; i++) {
        const e = o + 2 + i * 12;
        tags[u16(e)] = { type: u16(e + 2), count: u32(e + 4), at: e + 8 };
      }
      return tags;
    };
    const str = t => { const o = t.count > 4 ? u32(t.at) : t.at; let s = ''; for (let i = 0; i < t.count - 1; i++) s += String.fromCharCode(v.getUint8(start + o + i)); return s; };
    const rats = t => { const o = u32(t.at); const out = []; for (let i = 0; i < t.count; i++) { const d = u32(o + i * 8 + 4); out.push(d ? u32(o + i * 8) / d : 0); } return out; };
    const out = {};
    const ifd0 = ifd(u32(4));
    if (ifd0[0x8769]) {
      const ex = ifd(u32(ifd0[0x8769].at));
      const dt = ex[0x9003] || ex[0x9004];
      if (dt) {
        const m = str(dt).match(/(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2})/);
        if (m) out.takenAt = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]).getTime();
      }
    }
    if (ifd0[0x8825]) {
      const g = ifd(u32(ifd0[0x8825].at));
      if (g[2] && g[4]) {
        const dms = a => a[0] + a[1] / 60 + a[2] / 3600;
        let lat = dms(rats(g[2])), lng = dms(rats(g[4]));
        const latRef = g[1] ? String.fromCharCode(v.getUint8(start + g[1].at)) : 'N';
        const lngRef = g[3] ? String.fromCharCode(v.getUint8(start + g[3].at)) : 'E';
        if (latRef === 'S') lat = -lat;
        if (lngRef === 'W') lng = -lng;
        if (lat || lng) { out.lat = lat; out.lng = lng; }
      }
    }
    return out;
  } catch { return {}; }
}

// ---------- Fotos ----------
function loadImg(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { resolve(img); setTimeout(() => URL.revokeObjectURL(url), 1000); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Bild konnte nicht gelesen werden')); };
    img.src = url;
  });
}
function scale(img, max, q) {
  const r = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * r); c.height = Math.round(img.naturalHeight * r);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(b => res({ blob: b, w: c.width, h: c.height }), 'image/jpeg', q));
}
// Foto verkleinern (spart Speicher) und Vorschaubild erzeugen
export async function processPhoto(file) {
  let exif = {};
  try { exif = readExif(await file.slice(0, 256 * 1024).arrayBuffer()); } catch { /* ohne EXIF */ }
  const img = await loadImg(file);
  const full = await scale(img, 2048, 0.85);
  const thumb = await scale(img, 480, 0.78);
  return { blob: full.blob, thumb: thumb.blob, w: full.w, h: full.h, takenAt: exif.takenAt || file.lastModified || Date.now(), lat: exif.lat, lng: exif.lng };
}

// ---------- Doppelte Fotos ----------
// Kleines Farbraster als Fingerabdruck: Kopien (auch von WhatsApp neu komprimierte) haben fast dasselbe Raster.
const SIG = 24;
export async function photoSig(blob) {
  const img = await loadImg(blob);
  // Erst auf das Vierfache verkleinern, dann blockweise mitteln: glatter, darum unempfindlich gegen Größe und Kompression
  const B = SIG * 4, half = document.createElement('canvas'), c = document.createElement('canvas');
  half.width = half.height = B * 2; c.width = c.height = B;
  const h = half.getContext('2d'), x = c.getContext('2d', { willReadFrequently: true });
  h.imageSmoothingQuality = x.imageSmoothingQuality = 'high';
  h.drawImage(img, 0, 0, B * 2, B * 2); x.drawImage(half, 0, 0, B, B);
  const d = x.getImageData(0, 0, B, B).data, px = new Float32Array(SIG * SIG * 4);
  for (let i = 0; i < d.length; i++) { const n = i >> 2; px[((n / B >> 2) * SIG + (n % B >> 2)) * 4 + (i & 3)] += d[i] / 16; }
  return { ratio: img.naturalWidth / img.naturalHeight, px };
}
export function samePhoto(a, b) {
  if (Math.abs(a.ratio / b.ratio - 1) > 0.03) return false;
  const n = SIG * SIG, limit = 5 * n * 3;
  let diff = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
  for (let i = 0; i < n * 4; i += 4) {
    diff += Math.abs(a.px[i] - b.px[i]) + Math.abs(a.px[i + 1] - b.px[i + 1]) + Math.abs(a.px[i + 2] - b.px[i + 2]);
    if (diff > limit) return false;
    const p = a.px[i] + a.px[i + 1] + a.px[i + 2], q = b.px[i] + b.px[i + 1] + b.px[i + 2];
    sa += p; sb += q; saa += p * p; sbb += q * q; sab += p * q;
  }
  // Muster muss auch übereinstimmen, sonst gälten z. B. zwei verschiedene Himmelsfotos als gleich
  const va = saa - sa * sa / n, vb = sbb - sb * sb / n;
  return va < n || vb < n ? diff < n : (sab - sa * sb / n) / Math.sqrt(va * vb) > 0.985;
}

// ---------- GPX ----------
export function parseGpx(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Keine gültige GPX-Datei');
  const tracks = [];
  const name = doc.querySelector('trk > name, metadata > name, rte > name')?.textContent?.trim();
  for (const seg of [...doc.querySelectorAll('trkseg'), ...doc.querySelectorAll('rte')]) {
    const pts = [...seg.querySelectorAll('trkpt, rtept')].map(p => {
      const t = p.querySelector('time')?.textContent;
      return [+p.getAttribute('lat'), +p.getAttribute('lon'), t ? Date.parse(t) : null];
    }).filter(p => isFinite(p[0]) && isFinite(p[1]));
    if (pts.length > 1) tracks.push(pts);
  }
  if (!tracks.length) throw new Error('Keine Route in der Datei gefunden');
  return { name, points: tracks.flat() };
}
export function buildGpx(route) {
  const pts = route.points.map(p => `<trkpt lat="${p[0]}" lon="${p[1]}">${p[2] ? `<time>${new Date(p[2]).toISOString()}</time>` : ''}</trkpt>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Reisejournal" xmlns="http://www.topografix.com/GPX/1/1">\n<trk><name>${esc(route.name)}</name><trkseg>\n${pts}\n</trkseg></trk>\n</gpx>`;
}

// ---------- ZIP (ohne Kompression) für Backups ----------
const crcTable = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = crcTable[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

export async function makeZip(files) { // files: [{name, data: Uint8Array|Blob|string}]
  const enc = new TextEncoder();
  const parts = [], central = [];
  let offset = 0;
  for (const f of files) {
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data instanceof Blob ? new Uint8Array(await f.data.arrayBuffer()) : f.data;
    const name = enc.encode(f.name);
    const crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    parts.push(h, name, f.data instanceof Blob ? f.data : data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true);
    c.setUint32(42, offset, true);
    central.push(c, name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((s, p) => s + p.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, size, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}

export async function readZip(blob) {
  const buf = await blob.arrayBuffer();
  const v = new DataView(buf);
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Keine gültige Backup-Datei');
  const count = v.getUint16(e + 10, true);
  let p = v.getUint32(e + 16, true);
  const dec = new TextDecoder();
  const out = {};
  for (let i = 0; i < count; i++) {
    const method = v.getUint16(p + 10, true);
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true), extra = v.getUint16(p + 30, true), comment = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(buf, p + 46, nameLen));
    const lName = v.getUint16(local + 26, true), lExtra = v.getUint16(local + 28, true);
    const start = local + 30 + lName + lExtra;
    if (method !== 0) throw new Error('Die Backup-Datei wurde nachträglich verändert (komprimiert).');
    out[name] = new Uint8Array(buf, start, size);
    p += 46 + nameLen + extra + comment;
  }
  return out;
}

// Datei teilen (Handy) oder herunterladen (Computer)
export async function saveFile(blob, filename) {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer:coarse)').matches) {
    try { await navigator.share({ files: [file], title: filename }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// ---------- Diktierten Text aufräumen ----------
// Entfernt Füllwörter und Stotterer, setzt gesprochene Satzzeichen und Großschreibung.
const NL = '(?<!\\p{L})', NR = '(?!\\p{L})';
const w = s => new RegExp(NL + '(?:' + s + ')' + NR, 'giu');
export function tidyText(text, { commands = true } = {}) {
  let t = String(text || '');
  if (commands) {
    t = t.replace(/\s*(?<!\p{L})neue[rn]? (?:absatz|zeile)(?!\p{L})[.,]?\s*/giu, '\n\n')
      .replace(/\s*(?<!\p{L})(?:punkt)(?!\p{L})/giu, '.')
      .replace(/\s*(?<!\p{L})(?:komma)(?!\p{L})/giu, ',')
      .replace(/\s*(?<!\p{L})(?:fragezeichen)(?!\p{L})/giu, '?')
      .replace(/\s*(?<!\p{L})(?:ausrufezeichen)(?!\p{L})/giu, '!')
      .replace(/\s*(?<!\p{L})(?:doppelpunkt)(?!\p{L})/giu, ':');
  }
  t = t.replace(w('ä+h*m*|ä+hm+|ö+h*m+|ö+h+|e+h+m+|hm+|mhm|ah+m+'), '')    // äh, ähm, öhm, hm …
    .replace(/(?<!\p{L})(\p{L}+)(?:[ ]+\1)+(?!\p{L})/giu, '$1')           // "wir wir" → "wir"
    .replace(/[ \t]+/g, ' ')
    .replace(/ +([.,!?:;])/g, '$1')
    .replace(/([,.!?:;])(?=\p{L})/gu, '$1 ')
    .replace(/,\s*([.!?])/g, '$1')
    .replace(/([.!?])\s*,/g, '$1')
    .replace(/([^.!?:\n])[ ]*\n\n/g, '$1.\n\n')
    .replace(/([.!?])\1+/g, '$1')
    .replace(/^[ ,.]+/gm, '')
    .replace(/ *\n */g, '\n')
    .trim();
  // Großschreibung am Satzanfang
  t = t.replace(/(^|[.!?]\s+|\n\s*)(\p{Ll})/gu, (m, a, b) => a + b.toUpperCase());
  if (t && !/[.!?:…"“)]$/.test(t)) t += '.';
  return t;
}

// ---------- Google-Zeitachse lesen ----------
// Unterstützt: Android-Export (semanticSegments/rawSignals), iPhone-Export (Liste),
// ältere Takeout-Dateien (Records.json "locations", Semantic Location History "timelineObjects").
const llStr = s => { const m = String(s ?? '').match(/(-?\d+(?:\.\d+)?)\s*°?\s*,\s*(-?\d+(?:\.\d+)?)/); return m ? [+m[1], +m[2]] : null; };
const llE7 = o => o?.latitudeE7 != null ? [o.latitudeE7 / 1e7, o.longitudeE7 / 1e7] : o?.latE7 != null ? [o.latE7 / 1e7, o.lngE7 / 1e7] : null;
const ts = (iso, ms) => { const t = Date.parse(iso); return isFinite(t) ? t : isFinite(+ms) && ms != null ? +ms : NaN; };
export function parseTimeline(data) {
  const pts = [], visits = [];
  const add = (ll, t) => { if (ll && isFinite(t) && Math.abs(ll[0]) <= 90 && Math.abs(ll[1]) <= 180) pts.push([+ll[0].toFixed(6), +ll[1].toFixed(6), t]); };
  const segs = Array.isArray(data) ? data : data?.semanticSegments || [];
  for (const s of segs) {
    const st = ts(s.startTime), en = ts(s.endTime);
    for (const p of s.timelinePath || []) add(llStr(p.point), p.time ? ts(p.time) : st + (+p.durationMinutesOffsetFromStartTime || 0) * 6e4);
    const c = s.visit?.topCandidate;
    const ll = c && llStr(c.placeLocation?.latLng ?? c.placeLocation);
    if (ll) visits.push({ lat: ll[0], lng: ll[1], start: st, end: en, type: c.semanticType || '', pid: c.placeId || c.placeID || '' });
  }
  for (const r of data?.rawSignals || []) { const p = r.position; if (p && (p.accuracyMeters ?? 0) <= 100) add(llStr(p.LatLng ?? p.latLng), ts(p.timestamp)); }
  for (const l of data?.locations || []) if ((l.accuracy ?? 0) <= 100) add(llE7(l), ts(l.timestamp, l.timestampMs));
  for (const o of data?.timelineObjects || []) {
    const v = o.placeVisit;
    if (v) { const ll = llE7(v.location); if (ll) visits.push({ lat: ll[0], lng: ll[1], start: ts(v.duration?.startTimestamp, v.duration?.startTimestampMs), end: ts(v.duration?.endTimestamp, v.duration?.endTimestampMs), name: v.location.name || '', address: v.location.address || '', pid: v.location.placeId || '', type: v.location.semanticType || '' }); }
    const a = o.activitySegment;
    if (a) for (const p of a.simplifiedRawPath?.points || []) add(llE7(p), ts(p.timestamp, p.timestampMs));
  }
  pts.sort((a, b) => a[2] - b[2]);
  return { pts, visits: visits.filter(v => isFinite(v.start) && isFinite(v.end)) };
}
export function guessCategory(cat = '', type = '') {
  const t = `${cat}/${type}`;
  if (/restaurant|fast_food|food_court|biergarten/.test(t)) return 'food';
  if (/cafe|bar|pub|ice_cream|nightclub/.test(t)) return 'cafe';
  if (/beach/.test(t)) return 'beach';
  if (/^amenity\/(fuel|charging_station)/.test(t)) return 'fuel';
  if (/^amenity\/(parking|parking_space|motorcycle_parking)/.test(t)) return 'parking';
  if (/^amenity\/pharmacy|^shop\/chemist|^healthcare\/pharmacy/.test(t)) return 'pharmacy';
  if (/^shop\/(supermarket|convenience|greengrocer|grocery)/.test(t)) return 'super';
  if (/^tourism\/(hotel|guest_house|hostel|motel|apartment|chalet|camp_site)|^leisure\/resort/.test(t)) return 'hotel';
  if (/viewpoint/.test(t)) return 'view';
  if (/^shop|marketplace|mall/.test(t)) return 'shop';
  if (/museum|attraction|monument|castle|church|place_of_worship|artwork|memorial|ruins|lighthouse|historic/.test(t)) return 'sight';
  if (/water_park|dive|surf|sports|marina|zoo|theme_park|golf/.test(t)) return 'act';
  if (/^natural|nature_reserve|peak|volcano|dune|cliff|park/.test(t)) return 'nature';
  return 'other';
}
