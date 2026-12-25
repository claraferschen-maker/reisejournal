// Reisetipps aus freien Quellen: OpenStreetMap (Overpass), Wikipedia/Wikidata, Wikivoyage,
// dazu Sonnenzeiten (lokal berechnet), Zeitzone (Open-Meteo) und eine kleine Länder-Tabelle.
import { dist } from './util.js';

export const TIPS_VERSION = 1;
export const KINDS = {
  sight: { label: 'Sehenswert', cat: 'sight', color: '#7a4fc9' },
  photo: { label: 'Fotospots', cat: 'view', color: '#e0457b' },
  beach: { label: 'Strände', cat: 'beach', color: '#1597c9' },
  nature: { label: 'Natur & Wandern', cat: 'nature', color: '#3f8f2a' }
};

const json = async (u, opt) => { const r = await fetch(u, opt); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };
const W = (host, params) => `https://${host}/w/api.php?format=json&formatversion=2&origin=*&${params}`;

// ---------- OpenStreetMap ----------
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const TYPE = [
  ['tourism', 'viewpoint', 'photo', 'Aussichtspunkt'],
  ['man_made', 'lighthouse', 'photo', 'Leuchtturm'],
  ['natural', 'beach', 'beach', 'Strand'],
  ['natural', 'peak', 'nature', 'Berg'],
  ['natural', 'volcano', 'nature', 'Vulkan'],
  ['natural', 'cave_entrance', 'nature', 'Höhle'],
  ['natural', 'arch', 'nature', 'Felsbogen'],
  ['natural', 'dune', 'nature', 'Dünen'],
  ['leisure', 'nature_reserve', 'nature', 'Naturschutzgebiet'],
  ['tourism', 'museum', 'sight', 'Museum'],
  ['historic', 'castle', 'sight', 'Burg / Festung'],
  ['historic', 'fort', 'sight', 'Festung'],
  ['historic', 'ruins', 'sight', 'Ruine'],
  ['historic', 'archaeological_site', 'sight', 'Ausgrabungsstätte'],
  ['historic', 'monument', 'sight', 'Denkmal'],
  ['historic', 'church', 'sight', 'Kirche'],
  ['historic', 'windmill', 'sight', 'Windmühle'],
  ['man_made', 'windmill', 'sight', 'Windmühle'],
  ['tourism', 'attraction', 'sight', 'Sehenswürdigkeit']
];
export async function fetchSpots(lat, lng, radius) {
  const a = `(around:${radius},${lat.toFixed(4)},${lng.toFixed(4)})`;
  const q = `[out:json][timeout:30];(
nwr["tourism"~"^(attraction|viewpoint|museum)$"]["name"]${a};
nwr["natural"~"^(beach|peak|volcano|cave_entrance|arch|dune)$"]["name"]${a};
nwr["historic"~"^(castle|fort|ruins|archaeological_site|monument|church|windmill)$"]["name"]${a};
nwr["man_made"~"^(lighthouse|windmill)$"]["name"]${a};
nwr["leisure"="nature_reserve"]["name"]${a};
);out center tags 600;`;
  let last;
  for (const u of OVERPASS) {
    try {
      const j = await json(u, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
      return parseSpots(j.elements || [], [lat, lng]);
    } catch (e) { last = e; }
  }
  throw last || new Error('OpenStreetMap nicht erreichbar');
}
export function parseSpots(elements, center) {
  const out = [];
  for (const e of elements) {
    const t = e.tags || {};
    const ty = TYPE.find(([k, v]) => t[k] === v);
    if (!ty) continue;
    const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon;
    if (lat == null) continue;
    const name = t['name:de'] || t.name;
    if (!name || /^\d+$/.test(name)) continue;
    const wp = /^(de|en):(.+)$/.exec(t.wikipedia || '');
    const s = {
      id: `${e.type[0]}${e.id}`, name, kind: ty[2], type: ty[3], lat: +lat.toFixed(6), lng: +lng.toFixed(6),
      km: Math.round(dist(center, [lat, lng]) / 100) / 10,
      ele: t.ele && /^\d+(\.\d+)?$/.test(t.ele) ? Math.round(+t.ele) : null,
      qid: /^Q\d+$/.test(t.wikidata || '') ? t.wikidata : null,
      wp: wp ? { lang: wp[1], title: wp[2] } : null,
      web: /^https?:\/\//.test(t.website || '') ? t.website : null
    };
    s.score = (s.qid || s.wp ? 6 : 0) + (t.tourism === 'attraction' ? 1 : 0) + (t['name:de'] ? 1 : 0) + (s.ele && s.ele > 300 ? 1 : 0) - s.km / 40;
    out.push(s);
  }
  // Doppelte (gleicher Name, nah beieinander) zusammenfassen – die bekanntere Variante behalten
  out.sort((a, b) => b.score - a.score);
  const kept = [];
  for (const s of out) if (!kept.some(k => k.name.toLowerCase() === s.name.toLowerCase() && dist([k.lat, k.lng], [s.lat, s.lng]) < 1500)) kept.push(s);
  const limit = { sight: 14, photo: 12, beach: 12, nature: 12 };
  const res = [];
  for (const k of Object.keys(limit)) res.push(...kept.filter(s => s.kind === k).slice(0, limit[k]));
  return res;
}

// ---------- Wikipedia (Beschreibung + Foto) ----------
export async function enrichWiki(spots) {
  const ids = [...new Set(spots.filter(s => s.qid && !s.wp).map(s => s.qid))];
  for (let i = 0; i < ids.length; i += 50) {
    const j = await json(W('www.wikidata.org', `action=wbgetentities&props=sitelinks&sitefilter=dewiki|enwiki&ids=${ids.slice(i, i + 50).join('|')}`));
    for (const s of spots) {
      const sl = j.entities?.[s.qid]?.sitelinks;
      if (!sl || s.wp) continue;
      if (sl.dewiki) s.wp = { lang: 'de', title: sl.dewiki.title };
      else if (sl.enwiki) s.wp = { lang: 'en', title: sl.enwiki.title };
    }
  }
  for (const lang of ['de', 'en']) {
    const list = spots.filter(s => s.wp?.lang === lang);
    for (let i = 0; i < list.length; i += 20) {
      const part = list.slice(i, i + 20);
      const j = await json(W(`${lang}.wikipedia.org`, `action=query&redirects=1&prop=extracts|pageimages&exintro=1&explaintext=1&exsentences=3&exlimit=20&piprop=thumbnail&pithumbsize=480&pilimit=20&titles=${encodeURIComponent(part.map(s => s.wp.title).join('|'))}`));
      const map = {};
      for (const n of [...(j.query?.normalized || []), ...(j.query?.redirects || [])]) map[n.from] = n.to;
      const pages = Object.fromEntries((j.query?.pages || []).map(p => [p.title, p]));
      for (const s of part) {
        let t = s.wp.title; for (let k = 0; k < 3 && map[t]; k++) t = map[t];
        const p = pages[t];
        if (!p || p.missing) continue;
        s.wiki = { lang, title: p.title, url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`, text: (p.extract || '').replace(/\s*\([^()]*\)/, '').trim().slice(0, 420), img: p.thumbnail?.source || null };
      }
    }
  }
  return spots;
}

// ---------- Wikivoyage (Reiseführer-Abschnitte) ----------
const WANT = /^(Sehenswürdigkeiten|Aktivitäten|Ausflüge|Küche|Nachtleben|Einkaufen|Praktische Hinweise|Sicherheit|Gesundheit|Klima|Mobilität|Sprache)$/;
export async function fetchVoyage(names, lat, lng) {
  const V = 'de.wikivoyage.org';
  let title = null;
  for (const n of names.filter(Boolean)) {
    const j = await json(W(V, `action=query&list=search&srwhat=nearmatch&srlimit=1&srsearch=${encodeURIComponent(n)}`)).catch(() => null);
    title = j?.query?.search?.[0]?.title; if (title) break;
  }
  if (!title && lat != null) {
    const j = await json(W(V, `action=query&list=geosearch&gsradius=10000&gslimit=1&gscoord=${lat}|${lng}`)).catch(() => null);
    title = j?.query?.geosearch?.[0]?.title;
  }
  if (!title) return null;
  const [intro, secs] = await Promise.all([
    json(W(V, `action=query&redirects=1&prop=extracts&exintro=1&explaintext=1&titles=${encodeURIComponent(title)}`)),
    json(W(V, `action=parse&redirects=1&prop=sections&page=${encodeURIComponent(title)}`))
  ]);
  const page = intro.query?.pages?.[0];
  const realTitle = page?.title || title;
  const sections = [];
  for (const s of (secs.parse?.sections || []).filter(x => x.toclevel === 1 && WANT.test(x.line.replace(/<[^>]+>/g, '').trim())).slice(0, 9)) {
    const j = await json(W(V, `action=parse&prop=text&disableeditsection=1&disabletoc=1&page=${encodeURIComponent(realTitle)}&section=${s.index}`)).catch(() => null);
    const blocks = htmlToBlocks(j?.parse?.text || '');
    if (blocks.length) sections.push({ title: s.line.replace(/<[^>]+>/g, '').trim(), blocks });
  }
  return { title: realTitle, url: `https://${V}/wiki/${encodeURIComponent(realTitle.replace(/ /g, '_'))}`, intro: (page?.extract || '').trim().slice(0, 900), sections };
}
// Wandelt das HTML eines Abschnitts in einfache Text-Blöcke um (kein fremdes HTML in der App)
export function htmlToBlocks(html) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  doc.querySelectorAll('style, script, table, .mw-editsection, .noprint, sup.reference, .mw-empty-elt, figure, .thumb, .listing-metadata, .listing-coordinates').forEach(x => x.remove());
  const out = []; let n = 0;
  for (const el of doc.querySelectorAll('h2, h3, h4, p, li')) {
    if (el.tagName === 'LI' && el.querySelector('li')) continue;           // nur innerste Listenpunkte
    const text = el.textContent.replace(/\s+/g, ' ').replace(/\[\d+\]/g, '').trim();
    if (!text || text.length < 3) continue;
    const b = /^H[234]$/.test(el.tagName) ? { h: text } : el.tagName === 'LI' ? { li: text } : { p: text };
    if (b.h && el.tagName === 'H2') continue;
    out.push(b); n += text.length;
    if (n > 5000) { out.push({ p: '…' }); break; }
  }
  return out;
}

// ---------- Land und Zeitzone ----------
export async function fetchPlaceInfo(lat, lng) {
  const [nom, om] = await Promise.all([
    json(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=de&lat=${lat}&lon=${lng}`).catch(() => null),
    json(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}&daily=sunrise&forecast_days=1&timezone=auto`).catch(() => null)
  ]);
  const a = nom?.address || {};
  return { cc: a.country_code || null, country: a.country || '', area: a.island || a.city || a.town || a.county || a.state || '', tz: om?.timezone || null };
}

// ---------- Sonnenauf- und -untergang (Näherung, auf ca. 1–2 Minuten genau) ----------
export function sunTimes(day, lat, lng) {
  const r = Math.PI / 180;
  const Jd = Date.parse(day + 'T12:00:00Z') / 864e5 + 2440587.5;
  const n = Math.ceil(Jd - 2451545 + 0.0008);
  const Js = n - lng / 360;
  const M = (357.5291 + 0.98560028 * Js) % 360;
  const C = 1.9148 * Math.sin(M * r) + 0.02 * Math.sin(2 * M * r) + 0.0003 * Math.sin(3 * M * r);
  const lam = (M + C + 180 + 102.9372) % 360;
  const Jt = 2451545 + Js + 0.0053 * Math.sin(M * r) - 0.0069 * Math.sin(2 * lam * r);
  const sd = Math.sin(lam * r) * Math.sin(23.4397 * r);
  const cd = Math.cos(Math.asin(sd));
  const cw = (Math.sin(-0.833 * r) - Math.sin(lat * r) * sd) / (Math.cos(lat * r) * cd);
  if (cw > 1 || cw < -1) return null;                    // Polarnacht / Mitternachtssonne
  const w = Math.acos(cw) / r / 360;
  const toDate = J => new Date((J - 2440587.5) * 864e5);
  return { rise: toDate(Jt - w), set: toDate(Jt + w) };
}
export const fClockTz = (d, tz) => new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', ...(tz ? { timeZone: tz } : {}) }).format(d);
// Zeitverschiebung in Stunden zwischen Reiseziel und Gerät an einem Tag
export function tzDiff(tz, day) {
  if (!tz) return null;
  try {
    const d = new Date(day + 'T12:00:00Z');
    const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(d).find(x => x.type === 'timeZoneName')?.value || 'GMT';
    const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(p);
    const dest = m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +(m[3] || 0)) : 0;
    return (dest - -d.getTimezoneOffset()) / 60;
  } catch { return null; }
}

// ---------- Gut zu wissen (Auswahl beliebter Reiseländer) ----------
// cur, Steckdose, Notruf, Verkehr (r/l), Trinkgeld, Hallo / Danke
const C = (cur, plug, sos, side, tip, words) => ({ cur, plug, sos, side, tip, words });
const EU = 'Typ C/F, 230 V – passt für deutsche Stecker';
export const COUNTRIES = {
  es: C('Euro', EU, '112', 'r', 'Aufrunden, im Restaurant 5–10 %', 'Hola · Gracias'),
  pt: C('Euro', EU, '112', 'r', 'Aufrunden, im Restaurant 5–10 %', 'Olá · Obrigado/Obrigada'),
  it: C('Euro', 'Typ C/F/L, 230 V – deutsche Schuko-Stecker passen nicht überall, Adapter hilft', '112', 'r', 'Coperto oft auf der Rechnung, sonst aufrunden', 'Ciao · Grazie'),
  fr: C('Euro', 'Typ C/E, 230 V – flache Stecker passen, Schuko meist auch', '112', 'r', 'Service ist inklusive, aufrunden ist nett', 'Bonjour · Merci'),
  gr: C('Euro', EU, '112', 'r', '5–10 %', 'Jassas · Efcharistó'),
  hr: C('Euro', EU, '112', 'r', 'ca. 10 %', 'Bok · Hvala'),
  at: C('Euro', EU, '112', 'r', '5–10 %', 'Servus · Danke'),
  ch: C('Schweizer Franken', 'Typ J, 230 V – Adapter nötig (flache Eurostecker passen)', '112 (Rettung 144)', 'r', 'Service inklusive, aufrunden', 'Grüezi · Merci'),
  nl: C('Euro', EU, '112', 'r', 'Aufrunden, 5–10 %', 'Hallo · Dank je wel'),
  be: C('Euro', 'Typ C/E, 230 V', '112', 'r', 'Service inklusive, aufrunden', 'Bonjour/Hallo · Merci/Dank u'),
  dk: C('Dänische Krone', 'Typ C/F/K, 230 V', '112', 'r', 'Service inklusive', 'Hej · Tak'),
  se: C('Schwedische Krone', EU, '112', 'r', 'Service inklusive, aufrunden', 'Hej · Tack'),
  no: C('Norwegische Krone', EU, '112 (Rettung 113)', 'r', 'Service inklusive, aufrunden', 'Hei · Takk'),
  is: C('Isländische Krone', EU, '112', 'r', 'Nicht üblich', 'Halló · Takk'),
  gb: C('Pfund Sterling', 'Typ G, 230 V – Adapter nötig', '999 oder 112', 'l', '10–12,5 %, oft schon als „Service charge“ auf der Rechnung', 'Hello · Thank you'),
  ie: C('Euro', 'Typ G, 230 V – Adapter nötig', '112 oder 999', 'l', 'ca. 10 %', 'Hello · Thank you'),
  mt: C('Euro', 'Typ G, 230 V – Adapter nötig', '112', 'l', '5–10 %', 'Bongu · Grazzi'),
  cy: C('Euro', 'Typ G, 230 V – Adapter nötig', '112', 'l', 'ca. 10 %', 'Jassas · Efcharistó'),
  de: C('Euro', EU, '112 (Polizei 110)', 'r', '5–10 %', 'Hallo · Danke'),
  pl: C('Złoty', 'Typ C/E, 230 V', '112', 'r', 'ca. 10 %', 'Dzień dobry · Dziękuję'),
  cz: C('Tschechische Krone', 'Typ C/E, 230 V', '112', 'r', 'ca. 10 %', 'Dobrý den · Děkuji'),
  hu: C('Forint', EU, '112', 'r', 'ca. 10 % (manchmal schon auf der Rechnung)', 'Szia · Köszönöm'),
  tr: C('Türkische Lira', EU, '112', 'r', '5–10 %', 'Merhaba · Teşekkürler'),
  eg: C('Ägyptisches Pfund', 'Typ C/F, 220 V', 'Polizei 122, Rettung 123', 'r', 'Bakschisch ist üblich, im Restaurant ca. 10 %', 'Salam · Schukran'),
  ma: C('Dirham', 'Typ C/E, 220 V', 'Polizei 19, Rettung 15', 'r', 'ca. 10 %', 'Salam · Schukran / Merci'),
  tn: C('Tunesischer Dinar', 'Typ C/E, 230 V', 'Polizei 197, Rettung 190', 'r', 'ca. 10 %', 'Aslema · Schukran / Merci'),
  us: C('US-Dollar', 'Typ A/B, 120 V – Adapter nötig', '911', 'r', '18–20 % im Restaurant werden erwartet', 'Hello · Thank you'),
  ca: C('Kanadischer Dollar', 'Typ A/B, 120 V – Adapter nötig', '911', 'r', '15–20 % im Restaurant', 'Hello / Bonjour · Thank you / Merci'),
  mx: C('Mexikanischer Peso', 'Typ A/B, 127 V – Adapter nötig', '911', 'r', '10–15 %', 'Hola · Gracias'),
  do: C('Dominikanischer Peso', 'Typ A/B, 110 V – Adapter nötig', '911', 'r', '10 % Service oft inklusive, etwas extra ist üblich', 'Hola · Gracias'),
  th: C('Baht', 'Typ A/B/C/O, 230 V – flache Eurostecker passen meist', 'Touristenpolizei 1155', 'l', 'Aufrunden, ca. 10 % im Restaurant', 'Sawasdee · Khop khun'),
  id: C('Rupiah', EU, '112', 'l', '5–10 %', 'Halo · Terima kasih'),
  jp: C('Yen', 'Typ A/B, 100 V – Adapter nötig', 'Polizei 110, Rettung 119', 'l', 'Kein Trinkgeld – kann sogar unhöflich wirken', 'Konnichiwa · Arigatō'),
  ae: C('Dirham (AED)', 'Typ G, 230 V – Adapter nötig', 'Polizei 999, Rettung 998', 'r', '10–15 %', 'Marhaba · Schukran'),
  za: C('Rand', 'Typ M/N, 230 V – Adapter nötig', '112 (Handy), Polizei 10111', 'l', '10–15 %', 'Hello · Thank you'),
  au: C('Australischer Dollar', 'Typ I, 230 V – Adapter nötig', '000', 'l', 'Nicht erwartet, aufrunden ist nett', "G'day · Thanks"),
  nz: C('Neuseeland-Dollar', 'Typ I, 230 V – Adapter nötig', '111', 'l', 'Nicht erwartet', 'Kia ora · Thank you'),
  cv: C('Kap-Verde-Escudo', EU, 'Polizei 132, Rettung 130', 'r', 'ca. 10 %', 'Olá · Obrigado/Obrigada')
};
