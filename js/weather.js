// Wetter pro Reisetag über Open-Meteo (kostenlos, ohne Schlüssel).
// Vorhersage für bis zu 16 Tage voraus und die letzten ~3 Monate, ältere Tage aus dem Archiv.
import { addDays, today } from './util.js';

const CODES = [
  [[0], '☀️', 'sonnig'],
  [[1], '🌤️', 'überwiegend sonnig'],
  [[2], '⛅', 'teils bewölkt'],
  [[3], '☁️', 'bewölkt'],
  [[45, 48], '🌫️', 'neblig'],
  [[51, 53, 55, 56, 57], '🌦️', 'Nieselregen'],
  [[80], '🌦️', 'vereinzelte Schauer'],
  [[61, 63, 81], '🌧️', 'Regen'],
  [[65, 66, 67, 82], '🌧️', 'starker Regen'],
  [[71, 73, 75, 77, 85, 86], '❄️', 'Schnee'],
  [[95, 96, 99], '⛈️', 'Gewitter']
];
export function wInfo(code) {
  const hit = CODES.find(([cs]) => cs.includes(code));
  return hit ? { icon: hit[1], text: hit[2] } : { icon: '🌡️', text: '' };
}
const r0 = n => n == null ? '' : Math.round(n);
export const wShort = w => w ? `${wInfo(w.c).icon} ${r0(w.max)}°` : '';
export function wLong(w) {
  if (!w) return '';
  const i = wInfo(w.c);
  const bits = [`${r0(w.max)}° / ${r0(w.min)}°`, i.text];
  if (w.sun != null) bits.push(`${fHours(w.sun)} Sonne`);
  if (w.rain >= 0.5) bits.push(`${String(Math.round(w.rain * 10) / 10).replace('.', ',')} mm Regen`);
  if (w.wind >= 30) bits.push(`windig (${r0(w.wind)} km/h)`);
  return `${i.icon} ${bits.join(', ')}`;
}
export const fHours = h => `${String(Math.round(h * 2) / 2).replace('.', ',')} Std.`;
export const SUNNY = w => w && w.c <= 2 && (w.rain || 0) < 1;
export const RAINY = w => w && (w.rain || 0) >= 1;

export const WX_VERSION = 2;
const DAILY = 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,sunshine_duration,daylight_duration';
const PRECIP = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99];
// Open-Meteo liefert als Tages-Code das UNGÜNSTIGSTE Wetter des Tages: eine bewölkte Stunde
// macht den ganzen Tag „bewölkt“. Deshalb bestimmen wir die Bewölkung über die Sonnenstunden.
export function dayCode(code, rain, sunS, dayS) {
  if (code >= 95) return code;                                   // Gewitter bleibt Gewitter
  if (PRECIP.includes(code) && rain >= 1) return code;           // es hat wirklich geregnet
  const ratio = sunS != null && dayS ? sunS / dayS : null;
  if (ratio == null) return code;
  if (PRECIP.includes(code) && rain >= 0.3) return 80;           // ein kurzer Schauer
  if ((code === 45 || code === 48) && ratio < 0.3) return code;  // Nebel
  return ratio >= 0.75 ? 0 : ratio >= 0.5 ? 1 : ratio >= 0.25 ? 2 : 3;
}
async function call(base, lat, lng, a, b) {
  const u = `${base}?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}&daily=${DAILY}&timezone=auto&start_date=${a}&end_date=${b}`;
  const r = await fetch(u);
  if (!r.ok) throw new Error(r.status === 429 ? 'Wetterdienst ist gerade überlastet' : 'Wetter nicht erreichbar');
  const j = await r.json();
  const d = j.daily || {};
  const out = {};
  (d.time || []).forEach((t, i) => {
    if (d.weather_code[i] == null) return;
    const rain = d.precipitation_sum[i] || 0, sunS = d.sunshine_duration?.[i], dayS = d.daylight_duration?.[i];
    out[t] = { c: dayCode(d.weather_code[i], rain, sunS, dayS), raw: d.weather_code[i], max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], rain, wind: d.wind_speed_10m_max[i] || 0, sun: sunS != null ? Math.round(sunS / 360) / 10 : null };
  });
  return out;
}

// Liefert { days: { 'YYYY-MM-DD': {c,max,min,rain,wind,fc} } } für den Reisezeitraum (soweit verfügbar)
export async function fetchWeather(lat, lng, start, end) {
  const t = today();
  const archEnd = addDays(t, -80);     // bis hier: Archiv
  const fcStart = addDays(t, -79);     // ab hier: Vorhersage-API (enthält auch die letzten Tage)
  const fcEnd = addDays(t, 15);
  const days = {};
  if (start <= archEnd) Object.assign(days, await call('https://archive-api.open-meteo.com/v1/archive', lat, lng, start, end < archEnd ? end : archEnd));
  const a = start > fcStart ? start : fcStart, b = end < fcEnd ? end : fcEnd;
  if (a <= b) {
    const fc = await call('https://api.open-meteo.com/v1/forecast', lat, lng, a, b);
    for (const [k, v] of Object.entries(fc)) days[k] = { ...v, fc: k >= t };
  }
  return days;
}

// Braucht die Reise (neue) Wetterdaten?
export function weatherDue(t, loc) {
  if (!loc) return false;
  const td = today();
  if (t.start > addDays(td, 15)) return false;            // zu weit in der Zukunft
  const w = t.weather;
  if (!w || w.v !== WX_VERSION || Math.abs(w.lat - loc[0]) > 0.05 || Math.abs(w.lng - loc[1]) > 0.05) return true;
  const age = Date.now() - (w.at || 0);
  for (let d = t.start; d <= t.end; d = addDays(d, 1)) {
    if (d > addDays(td, 15)) break;
    const x = w.days?.[d];
    if (!x) return age > 36e5;                               // fehlt: höchstens stündlich neu versuchen
    if (x.fc && age > 3 * 36e5) return true;                 // Vorhersage älter als 3 Std.
  }
  return false;
}
