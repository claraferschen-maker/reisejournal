// Zweite, unabhängige Kopie aller Daten als einzelne Dateien im privaten Dateispeicher der App (OPFS).
// Fehlt beim Start etwas in der Datenbank, das niemand in der App gelöscht hat, wird es von hier zurückgeholt.
// Löschen in der App verschiebt nur in den Papierkorb (30 Tage).
//   zeilen/<store>/<id>~<updatedAt>.json   aktueller Datensatz
//   papierkorb/<store>/<id>~<gelöscht am>.json
//   medien/<name>                          Fotos, Videos, Sprachnotizen (ändern sich nie)
import { DB_NAME } from './env.js';

const KEEP = 30 * 864e5;
export const vault = { ok: false, healed: 0, lost: 0, err: '' };
let root = null, chain = Promise.resolve();
const dirs = new Map();
const dir = async path => {
  if (!dirs.has(path)) dirs.set(path, (async () => { let d = root; for (const p of path.split('/')) d = await d.getDirectoryHandle(p, { create: true }); return d; })());
  return dirs.get(path);
};
const names = async path => { const out = []; for await (const n of (await dir(path)).keys()) out.push(n); return out; };
async function write(path, name, data) {
  const w = await (await (await dir(path)).getFileHandle(name, { create: true })).createWritable();
  try { await w.write(data); await w.close(); } catch (e) { await w.abort?.().catch(() => {}); throw e; }
}
const read = async (path, name) => (await (await dir(path)).getFileHandle(name)).getFile();
const has = async (path, name) => { try { return (await read(path, name)).size > 0; } catch { return false; } };
const rm = async (path, name) => { try { await (await dir(path)).removeEntry(name); } catch { /* schon weg */ } };
const parse = n => { const m = n.match(/^(.+)~(\d+)\.json$/); return m && { id: m[1], at: +m[2], name: n }; };
// Verzeichnisinhalt je Speicher, im Arbeitsspeicher gehalten: id → {at, name}
const index = {};
const enc = id => encodeURIComponent(id);

export function split(s, row) {
  const media = [];
  if (s === 'photos') { const { blob, thumb, ...r } = row; if (blob) media.push([`${enc(r.id)}.bild`, blob]); if (thumb) media.push([`${enc(r.id)}.klein`, thumb]); return { row: { ...r, _b: blob?.type, _t: thumb ? thumb.type || 'image/jpeg' : null }, media }; }
  if (s === 'entries' && row.memos?.length) return { row: { ...row, memos: row.memos.map(({ blob, ...m }) => { if (blob) media.push([`${enc(m.id)}.ton`, blob]); return { ...m, _b: blob?.type }; }) }, media };
  return { row, media };
}
async function join(s, row) {
  const get = async (n, type) => { try { const f = await read('medien', n); return f.size ? new Blob([await f.arrayBuffer()], { type }) : null; } catch { return null; } };
  if (s === 'photos') { const { _b, _t, ...r } = row; r.blob = await get(`${enc(r.id)}.bild`, _b || 'image/jpeg'); if (!r.blob) return null; r.thumb = _t ? await get(`${enc(r.id)}.klein`, _t) : null; return r; }
  if (s === 'entries' && row.memos?.length) { const memos = []; for (const { _b, ...m } of row.memos) { const blob = await get(`${enc(m.id)}.ton`, _b || 'audio/webm'); if (blob) memos.push({ ...m, blob }); } return { ...row, memos }; }
  return row;
}
const queue = fn => { const p = chain.then(fn); chain = p.catch(e => { vault.err = `${e.name}: ${e.message}`; console.error(e); }); return p; };
export const idle = () => chain;

async function save(s, value) {
  const { row, media } = split(s, value);
  // Zuerst die Bilder, dann der Datensatz: was in der Kopie steht, ist immer vollständig
  for (const [n, b] of media) if (!await has('medien', n)) await write('medien', n, b);
  const old = index[s].get(value.id), at = value.updatedAt || 0, name = `${enc(value.id)}~${at}.json`;
  await write(`zeilen/${s}`, name, JSON.stringify(row));
  index[s].set(value.id, { at, name });
  if (old && old.name !== name) await rm(`zeilen/${s}`, old.name);
}
async function trash(s, id) {
  const o = index[s].get(id); if (!o) return;
  const f = await read(`zeilen/${s}`, o.name);
  await write(`papierkorb/${s}`, `${enc(id)}~${Date.now()}.json`, await f.text());
  await rm(`zeilen/${s}`, o.name); index[s].delete(id);
}
export const mirrorPut = (s, v) => vault.ok ? queue(() => save(s, v)) : Promise.resolve();
export const mirrorDel = (s, id) => vault.ok ? queue(() => trash(s, id)) : Promise.resolve();

// Beim Start: Datenbank und Kopie abgleichen. raw = Zugriff auf die Datenbank ohne Rückspiegelung
export async function openVault(stores, raw) {
  try {
    const fs = await navigator.storage.getDirectory();
    root = await fs.getDirectoryHandle(`${DB_NAME}-kopie`, { create: true });
    for (const s of stores) {
      index[s] = new Map();
      for (const n of await names(`zeilen/${s}`)) { const p = parse(n); if (!p) continue; p.id = decodeURIComponent(p.id); const o = index[s].get(p.id); if (!o || o.at < p.at) index[s].set(p.id, p); }
    }
    vault.ok = true;
  } catch (e) { vault.err = `${e.name}: ${e.message}`; return; }
  await queue(async () => {
    for (const s of stores) {
      const rows = new Map((await raw.all(s)).map(r => [r.id, r]));
      for (const [id, o] of [...index[s]]) if (!rows.has(id)) {
        let v = null;
        try { v = await join(s, JSON.parse(await (await read(`zeilen/${s}`, o.name)).text())); } catch (e) { console.error(e); }
        if (v) { await raw.put(s, v); vault.healed++; } else vault.lost++;
      }
    }
  }).catch(() => {});
  // Was in der Kopie noch fehlt oder dort älter ist, im Hintergrund nachtragen; danach alten Papierkorb leeren
  queue(async () => {
    for (const s of stores) for (const r of await raw.all(s)) { const o = index[s].get(r.id); if (!o || o.at < (r.updatedAt || 0)) await save(s, r); }
    for (const s of stores) for (const n of await names(`papierkorb/${s}`)) {
      const p = parse(n); if (!p || Date.now() - p.at < KEEP) continue;
      if (!index[s].has(decodeURIComponent(p.id))) {
        const row = JSON.parse(await (await read(`papierkorb/${s}`, n)).text());
        if (s === 'photos') { await rm('medien', `${p.id}.bild`); await rm('medien', `${p.id}.klein`); }
        for (const m of row.memos || []) await rm('medien', `${enc(m.id)}.ton`);
      }
      await rm(`papierkorb/${s}`, n);
    }
  }).catch(() => {});
}

export async function trashedTrips() {
  if (!vault.ok) return [];
  await chain;
  const out = new Map();
  for (const n of await names('papierkorb/trips')) { const p = parse(n); if (!p || index.trips.has(decodeURIComponent(p.id))) continue; const t = JSON.parse(await (await read('papierkorb/trips', n)).text()); if (t.seed && t.updatedAt === t.createdAt) continue; if (!out.has(t.id) || out.get(t.id).at < p.at) out.set(t.id, { id: t.id, title: t.title, start: t.start, end: t.end, at: p.at }); }
  return [...out.values()].sort((a, b) => b.at - a.at);
}
// Reise mit allem zurückholen, was zusammen mit ihr gelöscht wurde
export async function untrash(id, stores, put) {
  await chain;
  const at = (await trashedTrips()).find(t => t.id === id)?.at; if (!at) return 0;
  let n = 0;
  for (const s of stores) for (const f of await names(`papierkorb/${s}`)) {
    const p = parse(f); if (!p || Math.abs(p.at - at) > 10 * 60e3) continue;
    const row = JSON.parse(await (await read(`papierkorb/${s}`, f)).text());
    if ((s === 'trips' ? row.id : row.tripId) !== id || index[s].has(row.id)) continue;
    const v = await join(s, row); if (!v) continue;
    await put(s, v); await chain; await rm(`papierkorb/${s}`, f); n++;
  }
  return n;
}
