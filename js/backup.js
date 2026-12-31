// Automatische Sicherung in ein privates GitHub-Repository der Nutzerin. Der Schlüssel liegt nur auf dem Handy und gilt nur für dieses Repository.
// Jeder Stand ist eine neue Datei. Diese Datei enthält bewusst keinen Löschbefehl: alte Stände bleiben immer erhalten.
import { db, STORES, GLOBAL } from './db.js';
import { ls, CLOUD_ROOT, TEST } from './env.js';

const API = 'https://api.github.com', ROOT = CLOUD_ROOT.slice(1);
export const REPO = 'reisejournal-daten';
const LS = 'rj.cloud2', MAX = 40e6, BATCH = 6e6, BATCH_N = 20;
const WAIT = 10000, MAX_WAIT = 120000;

const read = () => { try { return JSON.parse(ls.getItem(LS)) || {}; } catch { return {}; } };
let S = read();
const save = o => { S = { ...S, ...o }; ls.setItem(LS, JSON.stringify(S)); };

// Wurde die Sicherung schon in der Testversion verbunden, übernimmt die richtige App nur diese Verbindung (eigener Ordner, eigene Daten).
if (!TEST && !('rt' in S)) try { const t = JSON.parse(localStorage.getItem('test.' + LS)); if (t?.rt && t.repo) save({ rt: t.rt, repo: t.repo, branch: t.branch }); } catch { /* dann eben neu verbinden */ }

// state: off | ok | wait | busy | offline | empty | error
export const status = { state: S.rt ? 'wait' : 'off', msg: '', done: 0, total: 0 };
let onStatus = () => {};
export const listen = fn => { onStatus = fn; };
const set = o => { Object.assign(status, o); onStatus(status); };
export const connected = () => !!S.rt;
export const info = () => ({ big: S.big || 0, at: S.at || 0, counts: S.counts || null, open: S.open || '' });

// ---------- Verbindung ----------
export async function connect(token) {
  token = token.trim();
  const j = async path => {
    let r;
    try { r = await fetch(`${API}${path}`, { headers: head(token), cache: 'no-store' }); } catch { throw new Error('GitHub ist gerade nicht erreichbar.'); }
    if (r.status === 401) throw new Error('GitHub nimmt den Schlüssel nicht an. Kopier ihn bitte noch einmal ganz.');
    return r.ok ? r.json() : null;
  };
  const me = await j('/user');
  if (!me) throw new Error('Der Schlüssel funktioniert nicht. Bitte leg einen neuen an.');
  const repo = await j(`/repos/${me.login}/${REPO}`);
  if (!repo) throw new Error(`Der Schlüssel findet „${REPO}“ nicht. Gibt es das Repository, und hast du es beim Schlüssel ausgewählt?`);
  // Tagebuch und Fotos dürfen nie öffentlich landen
  if (repo.private !== true) throw new Error(`„${REPO}“ ist öffentlich. Stell es auf „Private“, sonst könnten andere deine Fotos sehen.`);
  if (repo.permissions && repo.permissions.push === false) throw new Error('Der Schlüssel darf nur lesen. Setz bei „Contents“ die Einstellung „Read and write“.');
  save({ rt: token, repo: repo.full_name, branch: repo.default_branch || 'main', hash: null });
  known = null; dirty = true;
  set({ state: 'wait', msg: '' });
}
export function disconnect() { save({ rt: null, hash: null, open: null }); known = null; clearTimeout(timer); set({ state: 'off', msg: '' }); }

// ---------- GitHub-Aufrufe ----------
const head = t => ({ Authorization: `Bearer ${t}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });
const pause = ms => new Promise(ok => setTimeout(ok, ms));
async function call(path, { method = 'GET', body, raw } = {}, tries = 4) {
  const h = head(S.rt);
  if (raw) h.Accept = 'application/vnd.github.raw+json';
  if (body) h['Content-Type'] = 'application/json';
  const r = await fetch(`${API}${path}`, { method, headers: h, body: body && JSON.stringify(body), cache: 'no-store' });
  if (r.ok) return raw ? r.blob() : r.json();
  const t = await r.text();
  if ((r.status === 429 || r.status >= 500 || r.status === 403 && /rate limit/i.test(t)) && tries > 1) { await pause(1000 * Math.min(60, +r.headers.get('Retry-After') || (5 - tries) * 2)); return call(path, { method, body, raw }, tries - 1); }
  const e = new Error(r.status === 401 ? 'Der GitHub-Schlüssel ist abgelaufen oder gelöscht. Bitte neu verbinden.'
    : /rate limit/i.test(t) ? 'GitHub bremst gerade. Es geht gleich von selbst weiter.'
    : r.status === 403 ? 'Der GitHub-Schlüssel darf nicht schreiben. Setz bei „Contents“ die Einstellung „Read and write“.'
    : `GitHub meldet einen Fehler (${r.status}).`);
  e.status = r.status; e.notFound = r.status === 404;
  throw e;
}
const repoUrl = () => `/repos/${S.repo}`;
const b64 = blob => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.slice(f.result.indexOf(',') + 1)); f.onerror = () => no(f.error); f.readAsDataURL(blob); });
async function list(dir) {
  let t;
  try { t = await call(`${repoUrl()}/git/trees/${encodeURIComponent(S.branch)}?recursive=1`); }
  catch (e) {
    if (e.status !== 409 && !e.notFound) throw e;
    // Leeres Repository oder weg? Nur „leer“ ist in Ordnung.
    try { await call(repoUrl()); } catch (x) { throw x.notFound ? new Error(`„${REPO}“ ist auf GitHub nicht mehr zu finden.`) : x; }
    return [];
  }
  if (t.truncated) throw new Error('Die Sicherung ist zu groß, um sie zu lesen.');
  const pre = `${ROOT}/${dir}/`;
  return t.tree.filter(f => f.type === 'blob' && f.path.startsWith(pre)).map(f => ({ name: f.path.slice(pre.length), size: f.size }));
}
// Legt eine neue Datei an. Ohne „sha“ lehnt GitHub das Überschreiben vorhandener Dateien ab.
const upload = async (path, blob) => {
  const body = { message: 'Sicherung', content: await b64(blob) };
  for (let i = 0; ; i++) {
    try { return await call(`${repoUrl()}/contents/${ROOT}/${path}`, { method: 'PUT', body }); }
    catch (e) { if (e.status === 422) return null; if (e.status !== 409 || i > 2) throw e; await pause(800); }
  }
};
// Mehrere Bilder in einem Schritt (schneller und ohne an GitHubs Stundengrenze zu stoßen)
async function uploadMany(files) {
  if (files.length > 1) try {
    const ref = await call(`${repoUrl()}/git/ref/heads/${encodeURIComponent(S.branch)}`);
    const additions = [];
    for (const [p, b] of files) additions.push({ path: `${ROOT}/${p}`, contents: await b64(b) });
    const r = await call('/graphql', { method: 'POST', body: {
      query: 'mutation($input:CreateCommitOnBranchInput!){createCommitOnBranch(input:$input){commit{oid}}}',
      variables: { input: { branch: { repositoryNameWithOwner: S.repo, branchName: S.branch }, message: { headline: 'Sicherung Bilder' }, expectedHeadOid: ref.object.sha, fileChanges: { additions } } } } });
    if (r.data?.createCommitOnBranch?.commit?.oid) return;
  } catch (e) { if (e instanceof TypeError || e.status === 401) throw e; }
  for (const [p, b] of files) await upload(p, b); // sonst einzeln
}
const download = path => call(`${repoUrl()}/contents/${ROOT}/${path}?ref=${encodeURIComponent(S.branch)}`, { raw: true });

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
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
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
    const fresh = media.filter(([p]) => !known.has(p.slice(7)));
    const todo = fresh.filter(([, b]) => b.size <= MAX), big = fresh.length - todo.length;
    set({ total: todo.length });
    while (todo.length) {
      const part = []; let size = 0;
      while (todo.length && part.length < BATCH_N && (!part.length || size + todo[0][1].size <= BATCH)) { size += todo[0][1].size; part.push(todo.shift()); }
      await uploadMany(part);
      for (const [p, b] of part) known.set(p.slice(7), b.size);
      set({ done: status.done + part.length });
    }
    save({ big });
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
