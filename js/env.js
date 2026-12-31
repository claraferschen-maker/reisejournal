// Testversion (eigener Pfad „reisejournal-test“) und Live-App teilen sich dieselbe Adresse und damit den Browser-Speicher.
// Darum bekommt die Testversion überall eigene Namen: Datenbank, Einstellungen, Zwischenspeicher, Sicherungs-Ordner.
export const TEST = /\/reisejournal-test\//.test(location.pathname);
export const DB_NAME = TEST ? 'reisejournal-test' : 'reisejournal';
export const SHARED_CACHE = TEST ? 'rjtest-shared' : 'rj-shared';
export const CLOUD_ROOT = TEST ? '/test' : '/reisejournal';
const K = k => (TEST ? 'test.' : '') + k;
export const ls = {
  getItem: k => localStorage.getItem(K(k)),
  setItem: (k, v) => localStorage.setItem(K(k), v),
  removeItem: k => localStorage.removeItem(K(k))
};
