// Automatische Sicherung in die Dropbox der Nutzerin (App-Ordner, Anmeldung per PKCE ohne Geheimnis).
// Jeder Stand ist eine neue Datei. Diese Datei enthält bewusst keinen Löschbefehl: alte Stände bleiben immer erhalten.
import { db, STORES, GLOBAL } from './db.js';
import { ls, CLOUD_ROOT } from './env.js';

const API = 'https://api.dropboxapi.com', CONTENT = 'https://content.dropboxapi.com';
const LS = 'rj.cloud', CHUNK = 8 * 1024 * 1024;
const WAIT = 10000, MAX_WAIT = 120000;

const read = () => { try { return JSON.parse(ls.getItem(LS)) || {}; } catch { return {}; } };
let S = read();
const save = o => { S = { ...S, ...o }; ls.setItem(LS, JSON.stringify(S)); };

// state: off | ok | wait | busy | offline | empty | error
export const status = { state: S.rt ? 'wait' : 'off', msg: '', done: 0, total: 0 };
let onStatus = () => {};
export const listen = fn => { onStatus = fn; };
const set = o => { Object.assign(status, o); onStatus(status); };
export const connected = () => !!S.rt;
export const info = () => ({ key: S.key || '', at: S.at || 0, counts: S.counts || null, open: S.open || '' });

// ---------- Anmeldung ----------
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function authUrl(key) {
  if (!S.verifier) save({ verifier: b64url(crypto.getRandomValues(new Uint8Array(48))) });
  save({ key });
  const ch = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(S.verifier)));
  return `https://www.dropbox.com/oauth2/authorize?${new URLSearchParams({ client_id: key, response_type: 'code', code_challenge: ch, code_challenge_method: 'S256', token_access_type: 'offline' })}`;
}
let token = null;
async function tokenCall(params) {
  const r = await fetch(`${API}/oauth2/token`, { method: 'POST', body: new URLSearchParams({ client_id: S.key, ...params }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error_description || j.error || 'Anmeldung fehlgeschlagen'), { auth: r.status === 400 || r.status === 401 });
  token = { v: j.access_token, until: Date.now() + (j.expires_in - 120) * 1000 };
  return j;
}
export async function connect(code) {
  let j;
  try { j = await tokenCall({ grant_type: 'authorization_code', code: code.trim(), code_verifier: S.verifier || '' }); }
  catch (e) { throw new Error(e.auth ? 'Der Code wurde nicht angenommen. Er gilt nur kurz und nur einmal – hol dir über den Dropbox-Knopf einen neuen.' : 'Dropbox ist gerade nicht erreichbar.'); }
  if (!j.refresh_token) throw new Error('Dropbox hat keine dauerhafte Anmeldung erlaubt. Bitte nochmal verbinden.');
  save({ rt: j.refresh_token, verifier: null, hash: null });
  known = null; dirty = true;
  set({ state: 'wait', msg: '' });
}
export function disconnect() { save({ rt: null, verifier: null, hash: null, open: null }); token = null; known = null; clearTimeout(timer); set({ state: 'off', msg: '' }); }
async function auth() {
  if (!token || token.until < Date.now()) {
    try { await tokenCall({ grant_type: 'refresh_token', refresh_token: S.rt }); }
    catch (e) { if (e.auth) throw new Error('Die Verbindung zu Dropbox ist abgelaufen. Bitte neu verbinden.'); throw e; }
  }
  return `Bearer ${token.v}`;
}

// ---------- Dropbox-Aufrufe ----------
async function call(base, path, { arg, body, raw } = {}, tries = 4) {
  const h = { Authorization: await auth() };
  if (base === CONTENT) { h['Dropbox-API-Arg'] = JSON.stringify(arg); if (body !== undefined) h['Content-Type'] = 'application/octet-stream'; }
  else h['Content-Type'] = 'application/json';
  const r = await fetch(`${base}/2/files/${path}`, { method: 'POST', headers: h, body: base === CONTENT ? body : JSON.stringify(arg) });
  if (r.ok) return raw ? r.blob() : r.json();
  const t = await r.text();
  if ((r.status === 429 || r.status >= 500) && tries > 1) {
    await new Promise(ok => setTimeout(ok, 1000 * Math.min(30, +r.headers.get('Retry-After') || 5 - tries)));
    return call(base, path, { arg, body, raw }, tries - 1);
  }
  if (r.status === 401 && !/missing_scope/.test(t) && tries > 1) { token = null; return call(base, path, { arg, body, raw }, 1); }
  const e = new Error(/missing_scope/.test(t) ? 'Der Dropbox-App fehlen Rechte. Setz unter „Permissions“ die Haken bei files.content.write und files.content.read und verbinde neu.'
    : /insufficient_space/.test(t) ? 'Deine Dropbox ist voll.'
    : `Dropbox meldet einen Fehler (${r.status}).`);
  e.notFound = /not_found/.test(t);
  throw e;
}
async function list(dir) {
  const out = [];
  try {
    let j = await call(API, 'list_folder', { arg: { path: `${CLOUD_ROOT}/${dir}`, limit: 2000 } });
    for (;;) { out.push(...j.entries); if (!j.has_more) break; j = await call(API, 'list_folder/continue', { arg: { cursor: j.cursor } }); }
  } catch (e) { if (!e.notFound) throw e; }
  return out;
}
async function upload(path, blob) {
  const commit = { path: `${CLOUD_ROOT}/${path}`, mode: 'add', autorename: true, mute: true };
  if (blob.size <= CHUNK) return call(CONTENT, 'upload', { arg: commit, body: blob });
  const { session_id } = await call(CONTENT, 'upload_session/start', { arg: { close: false }, body: blob.slice(0, CHUNK) });
  let o = CHUNK;
  for (; blob.size - o > CHUNK; o += CHUNK) await call(CONTENT, 'upload_session/append_v2', { arg: { cursor: { session_id, offset: o }, close: false }, body: blob.slice(o, o + CHUNK) });
  return call(CONTENT, 'upload_session/finish', { arg: { cursor: { session_id, offset: o }, commit }, body: blob.slice(o) });
}
const download = path => call(CONTENT, 'download', { arg: { path: `${CLOUD_ROOT}/${path}` }, raw: true });

// ---------- Sichern ----------
const photoFile = p => `medien/${p.id}.${p.video ? 'vid' : 'jpg'}`;
async function collect() {
  const stores = {}, media = [];
  for (const s of [...STORES, ...GLOBAL]) {
    const rows = await db.all(s);
    if (s === 'photos') stores[s] = rows.map(({ blob, thumb, ...r }) => {
      if (blob) media.push([photoFile(r), blob]);
      if (thumb) media.push([`medien/${r.id}.klein.jpg`, thumb]);
      return { ...r, _thumb: !!thumb };
    });
    else if (s === 'entries') stores[s] = rows.map(e => ({ ...e, memos: (e.memos || []).map(({ blob, ...m }) => { if (blob) media.push([`medien/${m.id}.ton`, blob]); return { ...m, type: blob?.type || m.type }; }) }));
    else stores[s] = rows;
  }
  return { stores, media, counts: Object.fromEntries(Object.entries(stores).map(([k, v]) => [k, v.length])) };
}
const hashOf = async str => b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)));

let known = null, dirty = true, running = null, timer = 0, firstDirty = 0;
export function changed() {
  dirty = true;
  if (!S.rt || busyRestore) return;
  if (!running) set({ state: 'wait', msg: '' });
  firstDirty ||= Date.now();
  clearTimeout(timer);
  timer = setTimeout(() => run().catch(() => {}), Math.max(0, Math.min(WAIT, firstDirty + MAX_WAIT - Date.now())));
}
export function run(force) {
  if (!S.rt || busyRestore) return Promise.resolve();
  if (running) return running;
  if (!dirty && !force) return Promise.resolve();
  clearTimeout(timer);
  running = work().finally(() => { running = null; if (dirty && status.state !== 'error' && status.state !== 'offline') changed(); });
  return running;
}
async function work() {
  dirty = false; firstDirty = 0;
  if (navigator.onLine === false) { dirty = true; set({ state: 'offline', msg: '' }); return; }
  set({ state: 'busy', msg: '', done: 0, total: 0 });
  try {
    const { stores, media, counts } = await collect();
    // Leeres Handy nie als neuen Stand sichern
    if (!STORES.some(s => counts[s])) { set({ state: 'empty', msg: '' }); return; }
    const hash = await hashOf(JSON.stringify(stores));
    // Zuerst Texte und Orte (klein und unersetzlich), dann Fotos und Videos
    if (hash !== S.hash) {
      const at = new Date().toISOString();
      await upload(`stand/${at.replace(/[:.]/g, '-')}_r${counts.trips}_e${counts.entries}_o${counts.places}_f${counts.photos}.json`, new Blob([JSON.stringify({ app: 'reisejournal', version: 1, exportedAt: at, counts, stores })]));
      save({ hash, counts });
    }
    known ??= new Map((await list('medien')).map(f => [f.name, f.size]));
    const todo = media.filter(([p, b]) => known.get(p.slice(7)) !== b.size);
    set({ total: todo.length });
    for (const [p, b] of todo) {
      if (!known.has(p.slice(7))) { await upload(p, b); known.set(p.slice(7), b.size); }
      set({ done: status.done + 1 });
    }
    save({ at: Date.now() });
    set({ state: 'ok', msg: '' });
  } catch (e) {
    dirty = true; known = null;
    if (!S.rt) return; // inzwischen getrennt
    clearTimeout(timer); timer = setTimeout(() => run().catch(() => {}), 60000);
    set(e instanceof TypeError ? { state: 'offline', msg: '' } : { state: 'error', msg: e.message });
  }
}

// ---------- Zurückholen ----------
let busyRestore = false;
export async function snapshots() {
  return (await list('stand')).map(f => {
    const m = f.name.match(/^(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d)-(\d{3})Z_r(\d+)_e(\d+)_o(\d+)_f(\d+)/);
    return m && { name: f.name, at: Date.parse(`${m[1]}T${m[2]}:${m[3]}:${m[4]}.${m[5]}Z`), trips: +m[6], entries: +m[7], places: +m[8], photos: +m[9] };
  }).filter(Boolean).sort((a, b) => b.at - a.at);
}
// Ergänzt nur: Was auf dem Handy neuer ist, bleibt. Liefert {rows, media, lost}.
export async function restore(name, { before, progress = () => {} } = {}) {
  if (running) await running;
  busyRestore = true;
  save({ open: name }); // merken, falls das Zurückholen unterbrochen wird
  try {
    const data = JSON.parse(await (await download(`stand/${name}`)).text());
    if (data.app !== 'reisejournal') throw new Error('Diese Sicherung ist nicht lesbar.');
    await before?.(data.stores);
    const res = { rows: 0, media: 0, lost: 0 };
    const get = async p => { try { const b = await download(p); res.media++; return b; } catch (e) { if (e.notFound) return null; throw e; } };
    const order = [...STORES, ...GLOBAL].filter(s => s !== 'photos').concat('photos');
    for (const s of order) {
      const rows = data.stores[s] || [];
      for (const [i, row] of rows.entries()) {
        const cur = await db.get(s, row.id);
        if (cur && (cur.updatedAt || 0) >= (row.updatedAt || 0)) continue;
        if (s === 'photos') {
          progress(i + 1, rows.length);
          const { _thumb, ...r } = row;
          const b = cur?.blob || await get(photoFile(r));
          if (!b) { res.lost++; continue; }
          r.blob = cur?.blob || new Blob([b], { type: r.video ? r.mime || 'video/mp4' : 'image/jpeg' });
          const t = _thumb ? cur?.thumb || await get(`medien/${r.id}.klein.jpg`) : null;
          r.thumb = t ? new Blob([t], { type: 'image/jpeg' }) : r.video ? null : r.blob;
          await db.raw(s, r);
        } else {
          if (s === 'entries') {
            const memos = [];
            for (const m of row.memos || []) { const a = cur?.memos?.find(x => x.id === m.id)?.blob || await get(`medien/${m.id}.ton`); if (a) memos.push({ ...m, blob: new Blob([a], { type: m.type || 'audio/webm' }) }); else res.lost++; }
            row.memos = memos;
          }
          await db.raw(s, row);
        }
        res.rows++;
      }
    }
    save({ open: null });
    return res;
  } finally { busyRestore = false; changed(); }
}

export function start() {
  addEventListener('rj-change', changed);
  addEventListener('online', () => { if (dirty) run(); });
  document.addEventListener('visibilitychange', () => { if (dirty) run(); });
  if (S.rt) run();
}
