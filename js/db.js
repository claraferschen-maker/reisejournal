// Lokale Datenbank (IndexedDB). Alles bleibt auf diesem Gerät.
import { DB_NAME as NAME } from './env.js';
const VERSION = 2;
export const STORES = ['trips', 'hotels', 'places', 'entries', 'photos', 'routes', 'people', 'expenses', 'cars'];
export const GLOBAL = ['templates']; // gehören zu keiner Reise (z. B. Packlisten-Vorlagen)

// Wurde die Datenbank gerade (neu) angelegt? Dann hatte der Browser vorher keine – wichtig, um Datenverlust zu verstehen.
export const dbInfo = { created: false, dataLoss: '' };
const touched = () => dispatchEvent(new Event('rj-change'));

let opening;
function open() {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, VERSION);
    req.onupgradeneeded = e => {
      const d = req.result;
      if (!e.oldVersion) dbInfo.created = true;
      if (e.dataLoss && e.dataLoss !== 'none') dbInfo.dataLoss = `${e.dataLoss} ${e.dataLossMessage || ''}`.trim();
      for (const s of STORES) {
        if (d.objectStoreNames.contains(s)) continue;
        const os = d.createObjectStore(s, { keyPath: 'id' });
        if (s !== 'trips') os.createIndex('tripId', 'tripId');
      }
      for (const s of GLOBAL) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' });
    };
    req.onsuccess = () => { const d = req.result; d.onversionchange = () => { d.close(); location.reload(); }; resolve(d); };
    // Eine ältere, noch geöffnete Instanz der App hält die Datenbank fest: Bescheid geben statt still zu warten
    req.onblocked = () => dispatchEvent(new Event('rj-db-blocked'));
    req.onerror = () => reject(req.error);
  });
  return opening;
}

async function run(store, mode, fn) {
  const d = await open();
  return new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    let out;
    const req = fn(t.objectStore(store));
    if (req) req.onsuccess = () => { out = req.result; };
    t.oncomplete = () => { resolve(out); if (mode === 'readwrite') touched(); };
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const db = {
  get: (s, id) => run(s, 'readonly', o => o.get(id)),
  all: s => run(s, 'readonly', o => o.getAll()),
  count: s => run(s, 'readonly', o => o.count()),
  byTrip: (s, tripId) => run(s, 'readonly', o => o.index('tripId').getAll(tripId)),
  async put(s, v) { v.updatedAt = Date.now(); v.createdAt ??= v.updatedAt; await run(s, 'readwrite', o => o.put(v)); return v; },
  raw: (s, v) => run(s, 'readwrite', o => o.put(v)),
  del: (s, id) => run(s, 'readwrite', o => o.delete(id)),
  clear: s => run(s, 'readwrite', o => o.clear()),
  async deleteTrip(id) {
    for (const s of STORES) {
      if (s === 'trips') continue;
      const rows = await db.byTrip(s, id);
      for (const r of rows) await db.del(s, r.id);
    }
    await db.del('trips', id);
  }
};
